import React, {useState} from 'react';
import {AlertCircle, ArrowLeftRight, Hourglass, Zap} from 'lucide-react';
import type {SlotStatus} from '../types/schedule';
import {
  buildTimelineIntervals,
  formatRemainingUk,
  formatUkrainianDate,
  statusLabelUk,
  type KyivClock,
} from '../utils/scheduleMath';

interface TimelineCardProps {
  dateStr: string;
  slots: SlotStatus[];
  clock: KyivClock;
  isToday: boolean;
}

function StatusGlyph({status}: {status: SlotStatus}) {
  switch (status) {
    case 'ON':
      return (
        <div className="w-10 h-10 rounded-full bg-[#364F2C] text-[#95BE7E] flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 fill-current" />
        </div>
      );
    case 'OFF':
      return (
        <div className="w-10 h-10 rounded-full bg-[#4B2F27] text-[#E69A84] flex items-center justify-center shrink-0">
          <Hourglass className="w-4 h-4" />
        </div>
      );
    case 'SWITCHING':
      return (
        <div className="w-10 h-10 rounded-full bg-[#332C23] text-[#F7D046] flex items-center justify-center shrink-0">
          <ArrowLeftRight className="w-4 h-4" />
        </div>
      );
    case 'MAYBE':
      return (
        <div className="w-10 h-10 rounded-full bg-[#3D311E] text-[#E5A93B] flex items-center justify-center shrink-0">
          <AlertCircle className="w-4 h-4" />
        </div>
      );
  }
}

export const TimelineCard: React.FC<TimelineCardProps> = ({
  dateStr,
  slots,
  clock,
  isToday,
}) => {
  const [showFullDay, setShowFullDay] = useState(false);

  const allIntervals = buildTimelineIntervals(slots, isToday ? clock.slotIndex : null);
  const visibleIntervals =
    isToday && !showFullDay
      ? allIntervals.filter((iv) => iv.endSlot > clock.slotIndex)
      : allIntervals;

  const headingPrefix = isToday && !showFullDay ? 'До кінця дня' : 'Графік на день';

  return (
    <section
      className="bg-[#221D17] rounded-3xl p-4 sm:p-5 border border-white/[0.04]"
      aria-label="Детальний графік інтервалів"
    >
      <div className="flex items-start justify-between gap-3 mb-4 px-1">
        <h2 className="text-[19px] sm:text-xl font-bold text-[#F4EFE6] leading-snug text-balance">
          {headingPrefix} · {formatUkrainianDate(dateStr)}
        </h2>
        {isToday && (
          <button
            type="button"
            onClick={() => setShowFullDay((v) => !v)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2D261F] hover:bg-[#383027] text-xs font-semibold text-[#CEC6BA] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {showFullDay ? 'Лише залишок' : 'Весь день'}
          </button>
        )}
      </div>

      {visibleIntervals.length === 0 ? (
        <div className="py-8 text-center text-sm text-[#A89F91]">
          На цей день інтервали ще не опубліковано.
        </div>
      ) : (
        <div className="space-y-1.5">
          {visibleIntervals.map((iv) => {
            const endTimeDisplay = iv.endTime === '24:00' ? '00:00' : iv.endTime;
            const isHighlighted = iv.isCurrent;
            const rowBg = isHighlighted
              ? iv.status === 'OFF'
                ? 'bg-[#362922]'
                : iv.status === 'SWITCHING'
                  ? 'bg-[#363020]'
                  : 'bg-[#2F4026]'
              : 'bg-transparent hover:bg-white/[0.025]';

            return (
              <div
                key={iv.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl transition-colors ${rowBg}`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <StatusGlyph status={iv.status} />
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold text-[#F4EFE6] leading-snug">
                      {statusLabelUk(iv.status)}
                    </div>
                    <div className="text-[13px] text-[#B8B0A4] leading-snug mt-0.5">
                      До {endTimeDisplay} · за графіком
                      {isHighlighted && ' · зараз за графіком'}
                      {!isHighlighted && ` · ${formatRemainingUk(iv.durationMinutes)}`}
                    </div>
                  </div>
                </div>

                <div className="text-lg font-bold text-[#F4EFE6] font-tabular shrink-0 pl-2">
                  {isHighlighted ? clock.timeLabel : iv.startTime}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
