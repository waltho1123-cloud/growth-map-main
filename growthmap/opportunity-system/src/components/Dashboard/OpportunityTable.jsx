import React from 'react';
import { useOpportunity } from '../../contexts/OpportunityContext';
import { GROWTH_LEVERS, OPPORTUNITY_STATUS, OPPORTUNITY_STATUS_LABELS } from '../../utils/constants';
import { TOOL_NAME_BY_ID } from '../../utils/toolLibrary';
import { effectiveStatus, canShortlist, isShortlisted } from '../../utils/opportunityStatus';
import { computeScore, resolveArchetype, recommendedModesOf } from '../../utils/checkEngine';
import toast from 'react-hot-toast';

const STATUS_STYLE = {
  draft: 'bg-gray-100 text-gray-500',
  insight_linked: 'bg-blue-100 text-blue-700',
  evaluated: 'bg-purple-100 text-purple-700',
  shortlisted: 'bg-emerald-100 text-emerald-700',
  handed_off: 'bg-emerald-600 text-white',
  archived: 'bg-gray-200 text-gray-400',
};

export default function OpportunityTable() {
  const { state, dispatch } = useOpportunity();
  const { opportunities } = state;

  const handleEdit = (id) => dispatch({ type: 'SET_EDITING', payload: id });

  const handleDelete = (id) => {
    if (window.confirm('確定要刪除此增長機會嗎？')) {
      dispatch({ type: 'DELETE_OPPORTUNITY', payload: id });
    }
  };

  const handleShortlist = (opp) => {
    if (isShortlisted(opp)) {
      dispatch({ type: 'UPDATE_OPPORTUNITY', payload: { id: opp.id, data: { status: OPPORTUNITY_STATUS.EVALUATED } } });
      toast('已移出長清單', { icon: '↩️' });
    } else {
      if (!canShortlist(opp)) {
        toast.error('需先完成模版三四象限評分與預估營收，才能納入長清單');
        return;
      }
      dispatch({ type: 'UPDATE_OPPORTUNITY', payload: { id: opp.id, data: { status: OPPORTUNITY_STATUS.SHORTLISTED } } });
      toast.success('已納入長清單');
    }
  };

  // 排序分數（§4.4）：長清單優先，長清單內依分數高→低，其餘依來源工具編號
  const recommendedModes = recommendedModesOf(resolveArchetype(state));
  const scoreOf = (o) => computeScore(o, recommendedModes);
  const sorted = [...opportunities].sort((a, b) => {
    const aS = isShortlisted(a) ? 0 : 1;
    const bS = isShortlisted(b) ? 0 : 1;
    if (aS !== bS) return aS - bS;
    if (aS === 0) {
      // 長清單內：已採納的 AI 排序（rank）優先，否則依分數
      const ar = typeof a.rank === 'number' ? a.rank : 9999;
      const br = typeof b.rank === 'number' ? b.rank : 9999;
      if (ar !== br) return ar - br;
      return scoreOf(b) - scoreOf(a);
    }
    const aMin = a.usedTools.length ? Math.min(...a.usedTools) : 99;
    const bMin = b.usedTools.length ? Math.min(...b.usedTools) : 99;
    return aMin - bMin;
  });

  if (opportunities.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <svg className="mx-auto h-12 w-12 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M12 9v6m3-3H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-lg font-medium">尚未建立任何增長機會</p>
        <p className="text-sm mt-1">點擊上方「+ 新增增長機會」開始探索</p>
      </div>
    );
  }

  const usedToolIds = [...new Set(opportunities.flatMap((o) => o.usedTools))].sort((a, b) => a - b);

  return (
    <>
    <div className="overflow-x-auto max-lg:overflow-x-clip">
      <table className="min-w-full divide-y divide-gray-200/60 max-lg:block">
        <thead className="max-lg:hidden">
          <tr className="bg-gray-50/80 text-gray-600">
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">BCG 工具 No.</th>
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">增長機會名稱</th>
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">狀態</th>
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">分數</th>
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">成長槓桿</th>
            <th className="px-3 xl:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">成長面向</th>
            <th className="pdf-hide px-3 xl:px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider w-44 xl:w-48">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100/60 max-lg:grid max-lg:grid-cols-1 md:max-lg:grid-cols-2 max-lg:gap-3 max-lg:divide-y-0 max-lg:p-3">
          {sorted.map((opp, idx) => {
            const status = effectiveStatus(opp);
            const shortlisted = status === OPPORTUNITY_STATUS.SHORTLISTED;
            return (
              <tr
                key={opp.id}
                className={`hover:bg-white/40 transition-colors max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-2 max-lg:gap-y-2 max-lg:rounded-xl max-lg:border max-lg:border-white/60 max-lg:bg-white/50 max-lg:p-3 ${idx % 2 === 0 ? 'bg-transparent' : 'bg-white/20'}`}
              >
                <td className="px-3 xl:px-4 py-3 text-sm max-lg:order-6 max-lg:basis-full max-lg:p-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="lg:hidden mr-1 text-xs text-gray-400">BCG 工具</span>
                    {opp.usedTools.length > 0
                      ? opp.usedTools.map((toolId) => {
                          const name = TOOL_NAME_BY_ID[toolId];
                          return (
                            <span
                              key={toolId}
                              data-tip={name ? `#${toolId} ${name}` : String(toolId)}
                              className="tool-badge inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100/80 text-gray-700 cursor-default relative"
                            >
                              {toolId}
                            </span>
                          );
                        })
                      : <span className="text-gray-300">—</span>}
                  </div>
                </td>
                <td className="px-3 xl:px-4 py-3 text-sm font-medium text-gray-800 break-words [overflow-wrap:anywhere] lg:min-w-[10rem] lg:max-w-[16rem] xl:max-w-[24rem] max-lg:order-1 max-lg:basis-full max-lg:p-0 max-lg:text-base">
                  {opp.opportunityName || <span className="text-gray-300 italic">未命名</span>}
                </td>
                <td className="px-3 xl:px-4 py-3 text-sm max-lg:order-2 max-lg:p-0">
                  <span className={`inline-flex whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[status] || STATUS_STYLE.draft}`}>
                    {OPPORTUNITY_STATUS_LABELS[status] || status}
                  </span>
                </td>
                <td className="px-3 xl:px-4 py-3 text-sm font-semibold text-gray-700 whitespace-nowrap max-lg:order-3 max-lg:p-0">
                  <span className="lg:hidden mr-1 text-xs font-normal text-gray-400">分數</span>{scoreOf(opp)}
                </td>
                <td className="px-3 xl:px-4 py-3 text-sm max-lg:order-4 max-lg:p-0 max-lg:min-w-0 max-lg:max-w-full">
                  <span className="lg:hidden mr-1 text-xs text-gray-400">成長槓桿</span>
                  {opp.template1.growthLever ? (
                    <span className={`inline-flex whitespace-nowrap max-lg:whitespace-normal max-lg:[overflow-wrap:anywhere] px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      opp.template1.growthLever === GROWTH_LEVERS[0]
                        ? 'bg-blue-100/80 text-blue-800'
                        : opp.template1.growthLever === GROWTH_LEVERS[1]
                        ? 'bg-emerald-100/80 text-emerald-800'
                        : 'bg-purple-100/80 text-purple-800'
                    }`}>
                      {opp.template1.growthLever}
                    </span>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </td>
                <td className="px-3 xl:px-4 py-3 text-sm text-gray-600 whitespace-nowrap max-lg:order-5 max-lg:p-0 max-lg:whitespace-normal max-lg:min-w-0 max-lg:max-w-full max-lg:[overflow-wrap:anywhere]">
                  <span className="lg:hidden mr-1 text-xs text-gray-400">成長面向</span>
                  {opp.template1.growthDimension || <span className="text-gray-300">—</span>}
                </td>
                <td className="pdf-hide px-3 xl:px-4 py-3 text-center whitespace-nowrap max-lg:order-7 max-lg:basis-full max-lg:p-0 max-lg:text-left">
                  <div className="flex items-center justify-center gap-2 max-lg:justify-start">
                  <button
                    onClick={() => handleShortlist(opp)}
                    className={`rounded-md px-2 py-1.5 text-sm font-medium max-lg:min-h-[40px] max-lg:min-w-[56px] max-lg:border max-lg:border-gray-200 max-lg:bg-white/60 max-lg:px-4 ${shortlisted ? 'text-amber-500 hover:text-amber-700' : 'text-emerald-600 hover:text-emerald-800'}`}
                  >
                    {shortlisted ? '移出' : '納入'}
                  </button>
                  <button onClick={() => handleEdit(opp.id)} className="rounded-md px-2 py-1.5 text-gray-600 hover:text-gray-900 text-sm font-medium max-lg:min-h-[40px] max-lg:min-w-[56px] max-lg:border max-lg:border-gray-200 max-lg:bg-white/60 max-lg:px-4">編輯</button>
                  <button onClick={() => handleDelete(opp.id)} className="rounded-md px-2 py-1.5 text-red-400 hover:text-red-600 text-sm font-medium lg:ml-1 max-lg:ml-auto max-lg:min-h-[40px] max-lg:min-w-[56px] max-lg:border max-lg:border-red-200 max-lg:bg-white/60 max-lg:px-4">刪除</button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    {/* BCG tool legend — hidden on screen, shown in PDF */}
    {usedToolIds.length > 0 && (
      <div className="pdf-only px-6 py-4 border-t border-gray-200/60">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">使用的 BCG 工具</h3>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {usedToolIds.map((id) => {
            const name = TOOL_NAME_BY_ID[id];
            return (
              <span key={id} className="text-xs text-gray-600">
                <span className="font-medium text-gray-800">#{id}</span>{' '}
                {name || '—'}
              </span>
            );
          })}
        </div>
      </div>
    )}
    </>
  );
}
