import { useState, useRef, useEffect, useCallback } from 'react';
import { TreeNodeData } from '@/types';
import { useAssignmentStore } from '@/store/useAssignmentStore';
import { useArmedConfirm } from '@/lib/useArmedConfirm';
import NodeEditor from './NodeEditor';

function countDescendants(n: TreeNodeData): number {
  return n.children.reduce((sum, c) => sum + 1 + countDescendants(c), 0);
}

interface TreeNodeProps {
  node: TreeNodeData;
  onSelect: (node: TreeNodeData) => void;
  selectedId: string | null;
  depth: number;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

function TreeNodeComponent({ node, onSelect, selectedId, depth, canMoveUp = false, canMoveDown = false }: TreeNodeProps) {
  const addNode = useAssignmentStore((s) => s.addNode);
  const removeNode = useAssignmentStore((s) => s.removeNode);
  const moveNode = useAssignmentStore((s) => s.moveNode);
  const copyNode = useAssignmentStore((s) => s.copyNode);
  const pasteNode = useAssignmentStore((s) => s.pasteNode);
  const clipboard = useAssignmentStore((s) => s.clipboard);
  const isSelected = selectedId === node.id;
  const isRoot = node.id === 'root';
  const isLeaf = node.children.length === 0;
  const hasClipboard = clipboard !== null;
  const isCopiedSource = clipboard !== null && clipboard.id === node.id;
  const nodeRef = useRef<HTMLDivElement>(null);
  const del = useArmedConfirm();
  const descendantCount = isRoot ? 0 : countDescendants(node);

  return (
    <div className="flex items-start gap-0" data-node-id={node.id}>
      {/* This node */}
      <div className="flex flex-col items-center shrink-0" ref={nodeRef}>
        <div
          onClick={() => onSelect(node)}
          className={`
            tree-node relative cursor-pointer rounded-xl px-4 py-3 min-w-[110px] max-w-[160px] text-center
            border-2 transition-all select-none
            ${isSelected
              ? 'tree-node-selected border-[#00A651] bg-[#00A651]/10 shadow-lg shadow-[#00A651]/10'
              : 'border-gray-200 bg-white/60 hover:border-gray-300'
            }
          `}
        >
          <div className="text-sm font-semibold text-gray-800 whitespace-normal break-words leading-snug">
            {node.name}
          </div>
          {isLeaf && (
            <div className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-[#00A651]" title="葉節點" />
          )}
        </div>

        {/* 窄螢幕（<lg，多為觸控）：按鈕放大到 36px、拉開間距，並限制寬度讓 5 顆折成兩列（不撐寬樹）；≥lg 維持原樣 */}
        <div
          ref={del.containerRef as React.RefObject<HTMLDivElement>}
          className={`pdf-hide flex gap-1 mt-2 max-lg:gap-2 max-lg:flex-wrap max-lg:justify-center max-lg:max-w-[160px] ${del.armed ? 'flex-wrap justify-center max-w-[160px]' : ''}`}
        >
          {del.armed ? (
            <>
              {/* 兩段式刪除確認：確定／取消；有子節點時說明連同刪除幾個 */}
              <p id={del.hintId} role="status" className="basis-full text-center text-[11px] leading-snug text-red-600">
                {descendantCount > 0 ? `將連同 ${descendantCount} 個子節點一併刪除` : '將刪除此節點'}
              </p>
              <button
                ref={del.confirmRef}
                type="button"
                aria-describedby={del.hintId}
                onClick={(e) => { e.stopPropagation(); removeNode(node.id); }}
                className="h-6 max-lg:h-9 px-2.5 max-lg:px-3 whitespace-nowrap rounded-md bg-red-500 text-white hover:bg-red-600 text-xs max-lg:text-sm font-bold transition-all"
                title="再按一次，確定刪除"
              >
                確定刪除？
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); del.disarm(e.detail === 0); }}
                className="h-6 max-lg:h-9 px-2.5 max-lg:px-3 whitespace-nowrap rounded-md bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs max-lg:text-sm font-bold transition-all"
              >
                取消
              </button>
            </>
          ) : (<>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (hasClipboard) pasteNode(node.id);
              else addNode(node.id);
            }}
            className={`w-6 h-6 max-lg:w-9 max-lg:h-9 max-lg:text-base rounded-md flex items-center justify-center text-sm font-bold transition-all ${
              hasClipboard
                ? 'bg-blue-100 text-blue-600 hover:bg-blue-200'
                : 'bg-[#00A651]/20 text-[#00A651] hover:bg-[#00A651]/30'
            }`}
            title={hasClipboard ? `貼上「${clipboard!.name}」為子節點` : '新增子節點'}
          >
            {hasClipboard ? '↓' : '+'}
          </button>
          {!isRoot && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); if (canMoveUp) moveNode(node.id, 'up'); }}
                disabled={!canMoveUp}
                className={`w-6 h-6 max-lg:w-9 max-lg:h-9 max-lg:text-base rounded-md flex items-center justify-center text-xs font-bold transition-all ${
                  canMoveUp
                    ? 'bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer'
                    : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                }`}
                title="上移"
              >
                ↑
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); if (canMoveDown) moveNode(node.id, 'down'); }}
                disabled={!canMoveDown}
                className={`w-6 h-6 max-lg:w-9 max-lg:h-9 max-lg:text-base rounded-md flex items-center justify-center text-xs font-bold transition-all ${
                  canMoveDown
                    ? 'bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer'
                    : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                }`}
                title="下移"
              >
                ↓
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); copyNode(node.id); }}
                className={`w-6 h-6 max-lg:w-9 max-lg:h-9 max-lg:text-base rounded-md flex items-center justify-center text-xs font-bold transition-all ${
                  isCopiedSource
                    ? 'bg-blue-200 text-blue-700 ring-1 ring-blue-400'
                    : 'bg-indigo-50 text-indigo-500 hover:bg-indigo-100'
                }`}
                title={isCopiedSource ? '已複製此節點（含子節點）' : '複製此節點（含子節點）'}
              >
                ⧉
              </button>
              <button
                ref={del.triggerRef}
                type="button"
                onClick={(e) => { e.stopPropagation(); del.arm(e.detail === 0); }}
                className="w-6 h-6 max-lg:w-9 max-lg:h-9 max-lg:text-base max-lg:ml-3 rounded-md bg-red-100 text-red-500 hover:bg-red-200 flex items-center justify-center text-xs font-bold transition-all"
                title="刪除節點"
                aria-label="刪除節點"
              >
                ×
              </button>
            </>
          )}
          </>)}
        </div>
      </div>

      {/* Children with connector */}
      {node.children.length > 0 && (
        <div className="flex items-center gap-0 ml-2">
          {/* Horizontal connector + branch lines */}
          <div className="flex flex-col items-center justify-center relative w-10 self-stretch">
            {/* Horizontal line from parent — extends left into the ml-2 gap and right into the trunk (overlap) */}
            <div
              className="tree-conn absolute h-[2px] bg-[#00A651]/40"
              style={{ top: 'calc(50% - 1px)', left: '-8px', width: '22px' }}
            />
            {/* Vertical trunk — only needed when 2+ children (single child connects via stub + branch) */}
            {node.children.length > 1 && (
              <div
                className="tree-conn absolute w-[2px] bg-[#00A651]/40"
                style={{
                  left: '12px',
                  top: `${100 / (node.children.length * 2 + (node.children.length - 1))}%`,
                  bottom: `${100 / (node.children.length * 2 + (node.children.length - 1))}%`,
                }}
              />
            )}
            {/* Logic badge on the connector line (shown only when there are 2+ children, like BCG) */}
            {node.children.length > 1 && (
              <div
                className={`
                  absolute w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold z-10 leading-none shadow-sm border
                  ${node.logic === 'add'
                    ? 'bg-blue-100 text-blue-600 border-blue-300'
                    : 'bg-amber-100 text-amber-600 border-amber-300'
                  }
                `}
                style={{ left: '3px', top: 'calc(50% - 10px)' }}
                title={node.logic === 'add' ? '加法' : '乘法'}
              >
                {node.logic === 'add' ? '+' : '×'}
              </div>
            )}
            {/* Horizontal branches to children (rendered per child below) */}
          </div>

          <div className="flex flex-col gap-4">
            {node.children.map((child, idx) => (
              <div key={child.id} className="flex items-center relative">
                {/* Branch line — overlaps the trunk by 2px on the left so the T-corner renders solidly */}
                <div
                  className="tree-conn absolute h-[2px] bg-[#00A651]/40"
                  style={{ top: 'calc(50% - 1px)', left: '-30px', width: '30px' }}
                />
                <TreeNodeComponent
                  node={child}
                  onSelect={onSelect}
                  selectedId={selectedId}
                  depth={depth + 1}
                  canMoveUp={idx > 0}
                  canMoveDown={idx < node.children.length - 1}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TreeView() {
  const tree = useAssignmentStore((s) => s.tree);
  const clipboard = useAssignmentStore((s) => s.clipboard);
  const clearClipboard = useAssignmentStore((s) => s.clearClipboard);
  const [selectedNode, setSelectedNode] = useState<TreeNodeData | null>(null);

  // Sync selected node data when tree changes
  const findNode = useCallback((root: TreeNodeData, id: string): TreeNodeData | null => {
    if (root.id === id) return root;
    for (const child of root.children) {
      const found = findNode(child, id);
      if (found) return found;
    }
    return null;
  }, []);

  const selectedIdRef = useRef(selectedNode?.id ?? null);
  selectedIdRef.current = selectedNode?.id ?? null;

  useEffect(() => {
    if (selectedIdRef.current) {
      const updated = findNode(tree, selectedIdRef.current);
      setSelectedNode(updated ?? null);
    }
  }, [tree, findNode]);

  // 窄螢幕（<lg）編輯面板排在樹的下方：選取節點後把面板捲到可見處，關閉後捲回樹，使用者才看得到編輯結果。
  const treeAreaRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const selectedId = selectedNode?.id ?? null;
  const isNarrow = () => window.matchMedia('(max-width: 1023px)').matches;
  useEffect(() => {
    if (selectedId && isNarrow()) {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedId]);
  const handleClose = () => {
    setSelectedNode(null);
    if (isNarrow()) treeAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // 樹比容器寬時顯示「可左右滑動」提示（只在窄螢幕、且確實有橫向溢出時）
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowX, setOverflowX] = useState(false);
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const check = () => setOverflowX(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [tree]);

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Tree Area */}
      <div className="tree-area flex-1 w-full min-w-0" ref={treeAreaRef}>
        {overflowX && (
          <p className="pdf-hide lg:hidden mb-2 text-center text-xs text-gray-500" aria-hidden="true">
            ← 樹狀圖可左右滑動 →
          </p>
        )}
        <div className="tree-scroller overflow-auto" ref={scrollerRef}>
        {clipboard && (
          <div className="pdf-hide mb-3 flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
            <span>
              已複製「<span className="font-semibold">{clipboard.name}</span>」
              {clipboard.children.length > 0 && (
                <span className="text-blue-500"> （含 {clipboard.children.length} 個子節點）</span>
              )}
              — 點擊任一節點的藍色 <span className="font-mono">↓</span> 按鈕貼上
            </span>
            <button
              onClick={clearClipboard}
              className="shrink-0 rounded-md border border-blue-300 bg-white px-2 py-0.5 text-xs text-blue-600 hover:bg-blue-100 transition-colors"
            >
              取消複製
            </button>
          </div>
        )}
        <div className="glass-card rounded-xl p-4 sm:p-8 min-h-[400px]">
          <TreeNodeComponent
            node={tree}
            onSelect={setSelectedNode}
            selectedId={selectedNode?.id ?? null}
            depth={0}
          />
        </div>
        </div>
      </div>

      {/* Editor Panel */}
      <div className="w-full lg:w-72 shrink-0" ref={editorRef}>
        <NodeEditor
          node={selectedNode}
          onClose={handleClose}
        />
      </div>
    </div>
  );
}
