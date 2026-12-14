import React, { useState } from 'react';
import { useOpportunity } from '../../contexts/OpportunityContext';
import { useNav } from '../../contexts/NavContext';
import { BCG_TOOL_LIBRARY, TOOL_NAME_BY_ID } from '../../utils/toolLibrary';
import { TOOL_ANALYSIS_STATUS } from '../../utils/constants';
import { createEmptyToolAnalysis } from '../../utils/schema';
import DynamicField from './DynamicField';
import { IMETextarea } from '../IMEInput';
import { isAiEnabled, runAiTask } from '../../lib/ai/aiClient';
import AiSuggestionCard from '../ai/AiSuggestionCard';
import { aiText } from '../../lib/ai/aiText';
import { buildAiInsightInput, buildAiOpportunityInput, buildAiContext, hasFieldSchema, showsNotes, NOTES_KEY } from '../../utils/toolAiInput';
import toast from 'react-hot-toast';

// 字串列表編輯器（主要洞察 / 機會）
function ListEditor({ title, required, items, onChange, placeholder, accent }) {
  const add = () => onChange([...items, '']);
  const update = (i, v) => onChange(items.map((x, idx) => (idx === i ? v : x)));
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i));
  const filled = items.filter((s) => s.trim()).length;

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-gray-800">
          {title} {required && <span className="text-red-500">*</span>}
          <span className={`ml-2 text-[11px] px-2 py-0.5 rounded-full font-medium ${filled > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-50 text-red-500'}`}>
            {filled} 條
          </span>
        </h3>
        <button
          type="button"
          onClick={add}
          className={`text-xs font-medium px-3 py-1.5 max-lg:py-2.5 rounded-lg border transition-colors ${accent} `}
        >
          + 新增一條
        </button>
      </div>
      {items.length === 0 && (
        <p className="text-xs text-gray-400 py-2">尚未填寫，請至少新增一條（方法論鐵則 1：工具的重點是「看到什麼新機會」）。</p>
      )}
      <div className="space-y-2">
        {items.map((val, i) => (
          <div key={i} className="flex gap-2 items-start">
            <IMETextarea
              value={val}
              onValueChange={(v) => update(i, v)}
              rows={2}
              placeholder={placeholder}
              className="flex-1 rounded-lg neu-input focus:border-emerald-500 focus:ring-emerald-500 text-sm"
            />
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label="刪除"
              className="shrink-0 text-gray-300 hover:text-red-500 transition-colors mt-2 max-lg:mt-0 max-lg:-mx-2 max-lg:p-2"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ToolAnalysis() {
  const { state, dispatch } = useOpportunity();
  const { activeToolCode, goToolLibrary } = useNav();
  const tool = BCG_TOOL_LIBRARY.find((t) => t.id === activeToolCode);

  const existing = state.toolAnalyses[activeToolCode] || createEmptyToolAnalysis();
  const [inputs, setInputs] = useState(existing.inputs || {});
  const [insights, setInsights] = useState(existing.insights || []);
  const [opps, setOpps] = useState(existing.opportunitiesNote || []);
  const [status, setStatus] = useState(existing.status);
  const [ai, setAi] = useState({ loading: false, insights: null, confidence: null, error: null });
  const [aiOpp, setAiOpp] = useState({ loading: false, items: null, confidence: null, error: null });

  if (!tool) {
    return (
      <div className="max-w-3xl mx-auto p-8 text-center text-gray-500">
        找不到工具。
        <button onClick={goToolLibrary} className="ml-2 text-emerald-600 underline">返回工具庫</button>
      </div>
    );
  }

  // 即時持久化（context 內部對 localStorage / 雲端有 debounce）
  const persist = (next, forcedStatus) => {
    const nextStatus =
      forcedStatus || (status === TOOL_ANALYSIS_STATUS.COMPLETED ? TOOL_ANALYSIS_STATUS.COMPLETED : TOOL_ANALYSIS_STATUS.IN_PROGRESS);
    const analysis = {
      inputs: next.inputs ?? inputs,
      insights: next.insights ?? insights,
      opportunitiesNote: next.opps ?? opps,
      status: nextStatus,
      updatedAt: Date.now(),
    };
    dispatch({ type: 'SET_TOOL_ANALYSIS', payload: { code: activeToolCode, analysis } });
    setStatus(nextStatus);
  };

  const setField = (key, val) => {
    const next = { ...inputs, [key]: val };
    setInputs(next);
    persist({ inputs: next });
  };
  const setInsightList = (list) => { setInsights(list); persist({ insights: list }); };
  const setOppList = (list) => { setOpps(list); persist({ opps: list }); };

  const handleComplete = () => {
    const validInsights = insights.filter((s) => s.trim());
    const validOpps = opps.filter((s) => s.trim());
    if (validInsights.length < 1 || validOpps.length < 1) {
      toast.error('需至少填寫 1 條主要洞察與 1 條機會才能標記完成');
      return;
    }
    setInsights(validInsights);
    setOpps(validOpps);
    persist({ insights: validInsights, opps: validOpps }, TOOL_ANALYSIS_STATUS.COMPLETED);
    toast.success(`已完成「${tool.name}」分析`);
  };

  // AI-01 輸入組裝：永遠可按——沒資料時走假說模式，附公司背景與本工具框架（2026-09-09 裁定）
  const aiContext = buildAiContext(state, { toolNameById: TOOL_NAME_BY_ID, currentToolId: tool.id });
  const aiInput = buildAiInsightInput(tool, inputs, aiContext);
  const handleAiInsight = async () => {
    if (!aiInput.ready) return;
    setAi({ loading: true, insights: null, confidence: null, error: null });
    try {
      const r = await runAiTask('AI-01', aiInput.payload);
      setAi({ loading: false, insights: Array.isArray(r.payload?.insights) ? r.payload.insights : [], confidence: r.confidence, error: null });
    } catch (e) {
      setAi({ loading: false, insights: null, confidence: null, error: e.message });
    }
  };
  const acceptAiInsights = () => {
    // 防護：AI 可能回物件而非字串；存入持久化陣列前一律轉安全字串（否則 trim/filter 會 crash）
    setInsightList([...insights, ...(ai.insights || []).map(aiText)]);
    setAi({ loading: false, insights: null, confidence: null, error: null });
    toast.success('已採納 AI 洞察');
  };
  const clearAi = () => setAi({ loading: false, insights: null, confidence: null, error: null });

  // AI-02 機會方向候選：依本工具的主要洞察（含剛採納者）；洞察為空走假說模式（2026-09-09）
  const aiOppInput = buildAiOpportunityInput(
    tool,
    insights,
    aiContext,
    [...opps, ...((aiContext && aiContext.opportunities) || [])]
  );
  const handleAiOpportunities = async () => {
    if (!aiOppInput.ready) return;
    setAiOpp({ loading: true, items: null, confidence: null, error: null });
    try {
      const r = await runAiTask('AI-02', aiOppInput.payload);
      setAiOpp({ loading: false, items: Array.isArray(r.payload?.opportunities) ? r.payload.opportunities : [], confidence: r.confidence, error: null });
    } catch (e) {
      setAiOpp({ loading: false, items: null, confidence: null, error: e.message });
    }
  };
  const acceptAiOpportunities = () => {
    setOppList([...opps, ...(aiOpp.items || []).map(aiText)]);
    setAiOpp({ loading: false, items: null, confidence: null, error: null });
    toast.success('已採納 AI 機會方向');
  };
  const clearAiOpp = () => setAiOpp({ loading: false, items: null, confidence: null, error: null });

  const isCompleted = status === TOOL_ANALYSIS_STATUS.COMPLETED;

  return (
    <div className="min-h-screen">
      <header className="glass-header">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <button
            onClick={goToolLibrary}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors px-2 py-1.5 -ml-2 rounded-md hover:bg-gray-100 max-xl:min-h-9 mb-2"
          >
            <span>←</span><span>返回工具庫</span>
          </button>
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-gray-700 text-white text-sm font-bold flex items-center justify-center">{tool.id}</span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-800">{tool.name}</h1>
              <p className="text-gray-400 text-xs">{tool.category}{isCompleted && ' · 已完成'}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* 工具專屬分析欄位（依 fieldSchema 動態渲染） */}
        {hasFieldSchema(tool) && (
          <div className="glass-card rounded-xl p-5 space-y-5">
            {/* fieldSchema.draft 只是給主持人的內部旗標（CLAUDE.md 記錄哪些工具欄位待確認），不對學員顯示 */}
            <h3 className="text-sm font-bold text-gray-800">工具分析</h3>
            {tool.fieldSchema.fields.map((field) => (
              <DynamicField
                key={field.key}
                field={field}
                value={inputs[field.key]}
                onChange={(v) => setField(field.key, v)}
              />
            ))}
          </div>
        )}
        {showsNotes(tool) && (
          <div className="glass-card rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-gray-800">觀察資料／研究筆記</h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              {hasFieldSchema(tool)
                ? '上方欄位之外的補充資料：市場數據、研究摘要、訪談紀錄或新聞重點貼在這裡，AI 會一併參考。'
                : '此工具屬外部觀察，沒有專屬分析欄位。把市場數據、研究摘要、訪談紀錄或新聞重點貼在這裡，AI 會據此產出洞察候選；也可以跳過，直接填寫下方主要洞察與機會。'}
            </p>
            <IMETextarea
              value={inputs[NOTES_KEY] || ''}
              onValueChange={(v) => setField(NOTES_KEY, v)}
              rows={8}
              aria-label="觀察資料／研究筆記"
              placeholder="例：2025 年台灣機能服飾市場規模約 …；前三品牌市佔 …；成長最快的區隔是 …；主要通路變化 …"
              className="w-full rounded-lg neu-input focus:border-emerald-500 focus:ring-emerald-500 text-sm"
            />
          </div>
        )}

        {/* AI 洞察生成（AI-01，人在迴路） */}
        {isAiEnabled() && (
          <div>
            <button
              onClick={handleAiInsight}
              disabled={ai.loading || !aiInput.ready}
              title={aiInput.hint || undefined}
              className="text-sm font-medium px-4 py-2 rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {aiInput.hasData ? '✨ 請 AI 依分析產洞察' : '✨ 請 AI 依公司背景提出假說洞察'}
            </button>
            {!aiInput.hasData && !ai.loading && (
              <p className="mt-2 text-xs text-amber-700">{aiInput.hint}</p>
            )}
            {(ai.loading || ai.insights || ai.error) && (
              <AiSuggestionCard
                loading={ai.loading}
                error={ai.error}
                confidence={ai.confidence}
                title="主要洞察候選"
                onAccept={acceptAiInsights}
                onReject={clearAi}
              >
                <ul className="list-disc pl-5 space-y-1">
                  {(ai.insights || []).map((s, i) => <li key={i}>{aiText(s)}</li>)}
                </ul>
              </AiSuggestionCard>
            )}
          </div>
        )}

        {/* 強制：主要洞察 + 機會（FR-02-05 / 鐵則 1） */}
        <ListEditor
          title="主要洞察"
          required
          items={insights}
          onChange={setInsightList}
          placeholder="使用此工具獲得的洞察，幫助打破既有框架…"
          accent="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
        />
        {/* AI 機會方向候選（AI-02，人在迴路）：依上方主要洞察 */}
        {isAiEnabled() && (
          <div>
            <button
              onClick={handleAiOpportunities}
              disabled={aiOpp.loading || !aiOppInput.ready}
              title={aiOppInput.hint || undefined}
              className="text-sm font-medium px-4 py-2 rounded-lg border border-amber-300 text-amber-700 hover:bg-amber-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {aiOppInput.hasData ? '✨ 請 AI 依洞察提出機會方向' : '✨ 請 AI 依公司背景提出假說機會'}
            </button>
            {!aiOppInput.hasData && !aiOpp.loading && (
              <p className="mt-2 text-xs text-amber-700">{aiOppInput.hint}</p>
            )}
            {(aiOpp.loading || aiOpp.items || aiOpp.error) && (
              <AiSuggestionCard
                loading={aiOpp.loading}
                error={aiOpp.error}
                confidence={aiOpp.confidence}
                title="機會方向候選"
                onAccept={acceptAiOpportunities}
                onReject={clearAiOpp}
              >
                <ul className="list-disc pl-5 space-y-1">
                  {(aiOpp.items || []).map((s, i) => <li key={i}>{aiText(s)}</li>)}
                </ul>
              </AiSuggestionCard>
            )}
          </div>
        )}
        <ListEditor
          title="機會"
          required
          items={opps}
          onChange={setOppList}
          placeholder="由此洞察衍生的增長機會方向…"
          accent="border-amber-300 text-amber-700 hover:bg-amber-50"
        />
      </main>

      <footer className={`glass-header sticky bottom-0 px-6 py-4 ${isAiEnabled() ? 'max-xl:pr-24' : ''}`}>
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <span className="text-xs text-gray-400">
            {isCompleted ? '此工具分析已完成，可隨時續編。' : '填寫後標記完成，供增長機會引用。'}
          </span>
          <button
            onClick={handleComplete}
            className="inline-flex shrink-0 items-center whitespace-nowrap px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-lg shadow hover:bg-emerald-700 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          >
            {isCompleted ? '更新完成內容' : '標記完成'}
          </button>
        </div>
      </footer>
    </div>
  );
}
