import { useEffect } from 'react';
import { useAssignmentStore } from '@/store/useAssignmentStore';
import { NumericInput } from '@/components/NumericInput';

export default function Step2Drivers() {
  const { drivers, updateDriver, syncDriversFromTree } = useAssignmentStore();

  useEffect(() => {
    syncDriversFromTree();
  }, [syncDriversFromTree]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">驅動因子設定</h2>
        <p className="text-sm text-gray-500 mt-1">
          以下為樹狀圖中的葉節點（驅動因子）。請為每個因子設定歷史貢獻度與未來假設百分比。
        </p>
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        {/* 窄螢幕（<md）每列變一張卡片：路徑在上、兩個輸入欄並排在下並附欄名；≥md 維持表格。同一份 DOM，輸入狀態只有一份。 */}
        <table className="block md:table w-full md:min-w-[480px]">
          <thead className="hidden md:table-header-group">
            <tr className="border-b border-gray-200">
              <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">驅動因子路徑</th>
              <th className="text-center px-6 py-4 text-sm font-semibold text-gray-600 w-48">
                歷史貢獻度 (%)
              </th>
              <th className="text-center px-6 py-4 text-sm font-semibold text-gray-600 w-48">
                未來假設 (%)
              </th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {drivers.length === 0 ? (
              <tr className="block md:table-row">
                <td colSpan={3} className="block md:table-cell px-6 py-12 text-center text-gray-500">
                  尚無驅動因子。請先在 Step 1 建立樹狀結構。
                </td>
              </tr>
            ) : (
              drivers.map((driver, idx) => (
                <tr
                  key={driver.id}
                  className={`grid grid-cols-2 gap-x-3 gap-y-2 p-4 md:p-0 md:table-row border-b border-gray-100 ${idx % 2 === 0 ? 'bg-white/30' : ''}`}
                >
                  <td className="col-span-2 md:px-6 md:py-3">
                    <span className="text-sm text-gray-700 [overflow-wrap:anywhere]">{driver.name}</span>
                  </td>
                  <td className="md:px-6 md:py-3">
                    <span className="md:hidden block mb-1 text-xs font-medium text-gray-500">歷史貢獻度 (%)</span>
                    <div className="flex items-center md:justify-center gap-2">
                      <NumericInput
                        value={driver.historicalContribution}
                        onValueChange={(n) =>
                          updateDriver(driver.id, { historicalContribution: n })
                        }
                        className="w-full min-w-0 md:w-24 neu-input rounded-lg px-3 py-1.5 text-gray-800 text-sm text-center focus:outline-none"
                        step="0.1"
                        placeholder="0"
                      />
                      <span className="text-gray-500 text-sm">%</span>
                    </div>
                  </td>
                  <td className="md:px-6 md:py-3">
                    <span className="md:hidden block mb-1 text-xs font-medium text-gray-500">未來假設 (%)</span>
                    <div className="flex items-center md:justify-center gap-2">
                      <NumericInput
                        value={driver.futureAssumption}
                        onValueChange={(n) =>
                          updateDriver(driver.id, { futureAssumption: n })
                        }
                        className="w-full min-w-0 md:w-24 neu-input rounded-lg px-3 py-1.5 text-gray-800 text-sm text-center focus:outline-none"
                        step="0.1"
                        placeholder="0"
                      />
                      <span className="text-gray-500 text-sm">%</span>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {drivers.length > 0 && (
        <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-gray-500">
          <div>
            歷史貢獻度合計：
            <span className={`font-semibold ml-1 ${Math.abs(drivers.reduce((s, d) => s + d.historicalContribution, 0) - 100) < 0.1 ? 'text-[#22C55E]' : 'text-amber-400'}`}>
              {drivers.reduce((s, d) => s + d.historicalContribution, 0).toFixed(1)}%
            </span>
          </div>
          <div>
            未來假設合計：
            <span className={`font-semibold ml-1 ${Math.abs(drivers.reduce((s, d) => s + d.futureAssumption, 0) - 100) < 0.1 ? 'text-[#22C55E]' : 'text-amber-400'}`}>
              {drivers.reduce((s, d) => s + d.futureAssumption, 0).toFixed(1)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
