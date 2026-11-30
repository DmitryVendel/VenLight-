import React, {useState} from 'react';
import {Plus, Radio} from 'lucide-react';
import type {SchedulesApiResponse, SourceId} from '../types/schedule';
import {
  SUBQUEUES,
  computeDaySummary,
  formatHoursShort,
  formatRemainingUk,
  formatUkrainianDate,
  statusColorHex,
  statusLabelUk,
  type KyivClock,
} from '../utils/scheduleMath';

interface EnergyRadarViewProps {
  data: SchedulesApiResponse | null;
  clock: KyivClock;
  initialSource: SourceId;
  activeQueue: string;
  onSelectQueue: (source: SourceId, queue: string) => void;
}

export const EnergyRadarView: React.FC<EnergyRadarViewProps> = ({
  data,
  clock,
  initialSource,
  activeQueue,
  onSelectQueue,
}) => {
  const [source, setSource] = useState<SourceId>(initialSource);
  const [dayMode, setDayMode] = useState<'today' | 'tomorrow'>('today');

  const sourceData = data?.sources[source];
  const targetDate = dayMode === 'today' ? clock.dateStr : clock.tomorrowDateStr;
  const daySchedule =
    sourceData?.days.find((d) => d.date === targetDate) ||
    (dayMode === 'today' ? sourceData?.days[0] : sourceData?.days[1]);

  const isToday = daySchedule ? daySchedule.date === clock.dateStr : dayMode === 'today';
  const nowPercent = (clock.totalMinutes / 1440) * 100;

  return (
    <div className="space-y-4">
      <div className="bg-[#221D17] rounded-3xl p-4 sm:p-5 border border-white/[0.04]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#F4EFE6] flex items-center gap-2">
              <Radio className="w-5 h-5 text-[#F7D046]" />
              Енергорадар усіх черг
            </h2>
            <p className="text-xs text-[#A89F91] mt-0.5">
              {daySchedule
                ? `${sourceData?.title} · ${formatUkrainianDate(daySchedule.date)}`
                : 'Очікування графіка від оператора'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-1 rounded-2xl bg-[#181410]">
              <button
                type="button"
                onClick={() => setSource('mk')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  source === 'mk' ? 'bg-[#F4EFE6] text-[#16130F]' : 'text-[#A89F91]'
                }`}
              >
                Миколаїв обл.
              </button>
              <button
                type="button"
                onClick={() => setSource('dpem')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  source === 'dpem' ? 'bg-[#F4EFE6] text-[#16130F]' : 'text-[#A89F91]'
                }`}
              >
                ДПЕМ (ЮУ)
              </button>
            </div>

            <div className="flex items-center p-1 rounded-2xl bg-[#181410]">
              <button
                type="button"
                onClick={() => setDayMode('today')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  dayMode === 'today' ? 'bg-[#F7D046] text-[#16130F]' : 'text-[#A89F91]'
                }`}
              >
                Сьогодні
              </button>
              <button
                type="button"
                onClick={() => setDayMode('tomorrow')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  dayMode === 'tomorrow' ? 'bg-[#F7D046] text-[#16130F]' : 'text-[#A89F91]'
                }`}
              >
                Завтра
              </button>
            </div>
          </div>
        </div>

        {/* Hour axis */}
        <div className="hidden sm:flex justify-between text-[10px] text-[#8E8579] font-tabular px-1 mb-2 pl-24">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>

        {!daySchedule ? (
          <div className="py-10 text-center text-sm text-[#A89F91]">
            Графік на {dayMode === 'tomorrow' ? 'завтра' : 'сьогодні'} ще не опублікований оператором.
          </div>
        ) : (
          <div className="space-y-2">
            {SUBQUEUES.map((q) => {
              const slots = daySchedule.queues[q] || [];
              const summary = computeDaySummary(slots, clock, isToday);
              const isSelected = q === activeQueue && source === initialSource;
              const liveOut = sourceData?.liveOutageQueues?.[q];

              return (
                <div
                  key={q}
                  className={`rounded-2xl p-3 border transition-colors ${
                    isSelected
                      ? 'bg-[#2C3725] border-[#95BE7E]/40'
                      : 'bg-[#1A1612] border-white/[0.04] hover:bg-[#251F19]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-11 h-8 rounded-xl bg-[#2A231C] text-[#F4EFE6] text-sm font-extrabold font-tabular flex items-center justify-center shrink-0">
                        {q}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-bold">
                          <span style={{color: statusColorHex(summary.currentStatus)}}>
                            {statusLabelUk(summary.currentStatus)}
                          </span>
                          {typeof liveOut === 'boolean' && isToday && (
                            <span className="text-[11px] font-medium text-[#A89F91]">
                              · {liveOut ? 'фактично без світла' : 'лінія під напругою'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#A89F91] font-tabular">
                          {summary.currentInterval
                            ? `до ${summary.currentInterval.endTime === '24:00' ? '00:00' : summary.currentInterval.endTime} (${formatRemainingUk(summary.remainingMinutes)})`
                            : '—'}{' '}
                          · <span className="text-[#95BE7E]">+{formatHoursShort(summary.onHours)}</span>{' '}
                          /{' '}
                          <span className="text-[#DC8B74]">
                            −{formatHoursShort(summary.offHours + summary.switchingHours)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectQueue(source, q)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#2B241D] hover:bg-[#F7D046] hover:text-[#16130F] text-xs font-bold text-[#F4EFE6] flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Обрати
                    </button>
                  </div>

                  {/* 48-slot linear timeline */}
                  <div className="relative h-3.5 rounded-lg overflow-hidden flex bg-[#120F0C]">
                    {slots.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex-1 h-full border-r border-[#16130F]/40 last:border-r-0"
                        style={{backgroundColor: statusColorHex(st)}}
                        title={`${String(Math.floor(idx / 2)).padStart(2, '0')}:${idx % 2 === 1 ? '30' : '00'} — ${statusLabelUk(st)}`}
                      />
                    ))}
                    {isToday && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_#fff]"
                        style={{left: `${nowPercent}%`}}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
