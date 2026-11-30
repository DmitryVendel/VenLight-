import React, {useState} from 'react';
import type {SlotStatus} from '../types/schedule';
import {
  formatHoursShort,
  formatRemainingUk,
  slotIndexToTime,
  statusColorHex,
  statusLabelUk,
  type DaySummary,
  type KyivClock,
} from '../utils/scheduleMath';

interface RadialScheduleDialProps {
  regionLabel: string;
  queue: string;
  slots: SlotStatus[];
  summary: DaySummary;
  clock: KyivClock;
  isToday: boolean;
  liveOutageActive?: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeAnnularSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
): string {
  const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, endAngle);
  const p3 = polarToCartesian(cx, cy, rInner, endAngle);
  const p4 = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const RadialScheduleDial: React.FC<RadialScheduleDialProps> = ({
  regionLabel,
  queue,
  slots,
  summary,
  clock,
  isToday,
  liveOutageActive,
}) => {
  const [inspectedSlot, setInspectedSlot] = useState<number | null>(null);

  const cx = 180;
  const cy = 180;
  const rInner = 110;
  const rOuter = 132;
  const rTickInner = 137;
  const rTickHourOuter = 144;
  const rTickHalfOuter = 140;
  const rLabel = 158;

  const normalized =
    slots && slots.length >= 48 ? slots.slice(0, 48) : Array<SlotStatus>(48).fill('ON');

  const inspectedStatus = inspectedSlot !== null ? normalized[inspectedSlot] : null;

  const statusColor = statusColorHex(summary.currentStatus);
  const statusHeadline =
    summary.currentStatus === 'ON'
      ? 'Є СВІТЛО'
      : summary.currentStatus === 'OFF'
        ? 'БЕЗ СВІТЛА'
        : summary.currentStatus === 'SWITCHING'
          ? 'ПЕРЕМИКАННЯ'
          : 'МОЖЛИВЕ ВІДКЛЮЧЕННЯ';

  // Current time dot angle (00:00 at bottom = 90 deg, clockwise 360 deg / 1440 min)
  const nowAngle = 90 + (clock.totalMinutes / 1440) * 360;
  const dotPos = polarToCartesian(cx, cy, (rInner + rOuter) / 2, nowAngle);

  const targetEndLabel = summary.currentInterval
    ? summary.currentInterval.endSlot === 48 && summary.currentInterval.startSlot === 0
      ? 'цілу добу'
      : `до ${summary.currentInterval.endTime === '24:00' ? '00:00' : summary.currentInterval.endTime}`
    : '—';

  return (
    <div className="w-full flex flex-col items-center select-none">
      <p className="text-sm text-[#B8B0A4] mb-1.5 text-center min-h-[20px]">
        {regionLabel} <span aria-hidden="true">·</span> черга {queue}
        {typeof liveOutageActive === 'boolean' && (
          <>
            {' '}
            <span aria-hidden="true">·</span>{' '}
            <span className={liveOutageActive ? 'text-[#DC8B74]' : 'text-[#95BE7E]'}>
              {liveOutageActive ? 'фактично вимкнено' : 'живлення активне'}
            </span>
          </>
        )}
      </p>

      <div className="relative w-[336px] sm:w-[356px] max-w-full aspect-square">
        <svg
          viewBox="0 0 360 360"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`24-годинний графік для черги ${queue}`}
          onMouseLeave={() => setInspectedSlot(null)}
        >
          <defs>
            <filter id="nowGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle dark track behind segments */}
          <circle
            cx={cx}
            cy={cy}
            r={(rInner + rOuter) / 2}
            fill="none"
            stroke="#241E18"
            strokeWidth={rOuter - rInner}
          />

          {/* 48 half-hour sectors */}
          {normalized.map((status, idx) => {
            const startAngle = 90 + idx * 7.5;
            const prevStatus = normalized[(idx + 47) % 48];
            const nextStatus = normalized[(idx + 1) % 48];
            const gapStart = prevStatus !== status ? 0.55 : 0;
            const gapEnd = nextStatus !== status ? 0.55 : 0;
            const pathD = describeAnnularSector(
              cx,
              cy,
              rInner,
              rOuter,
              startAngle + gapStart,
              startAngle + 7.5 - gapEnd,
            );
            const isActiveSlot = isToday && idx === clock.slotIndex;
            const isHovered = inspectedSlot === idx;

            return (
              <path
                key={idx}
                d={pathD}
                fill={statusColorHex(status)}
                opacity={isHovered ? 1 : isActiveSlot ? 0.98 : 0.9}
                className="cursor-pointer transition-opacity duration-150"
                onMouseEnter={() => setInspectedSlot(idx)}
                onClick={() => setInspectedSlot((prev) => (prev === idx ? null : idx))}
              />
            );
          })}

          {/* Inner subtle ring divider */}
          <circle
            cx={cx}
            cy={cy}
            r={rInner - 2}
            fill="none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth="1"
          />

          {/* 48 Tick Marks & 24 Hour Labels */}
          {Array.from({length: 48}).map((_, idx) => {
            const angle = 90 + idx * 7.5;
            const isHour = idx % 2 === 0;
            const hour = idx / 2;
            const pStart = polarToCartesian(cx, cy, rTickInner, angle);
            const pEnd = polarToCartesian(
              cx,
              cy,
              isHour ? rTickHourOuter : rTickHalfOuter,
              angle,
            );
            const isCardinal = hour % 6 === 0;
            const labelPos = isHour ? polarToCartesian(cx, cy, rLabel, angle) : null;

            return (
              <g key={`tick-${idx}`}>
                <line
                  x1={pStart.x}
                  y1={pStart.y}
                  x2={pEnd.x}
                  y2={pEnd.y}
                  stroke={isHour ? 'rgba(244,239,230,0.34)' : 'rgba(244,239,230,0.16)'}
                  strokeWidth={isHour ? '1.3' : '1'}
                />
                {labelPos && (
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isCardinal ? '#F4EFE6' : '#A89F91'}
                    fontSize={isCardinal ? '12.5' : '11.5'}
                    fontWeight={isCardinal ? '700' : '500'}
                    className="font-tabular pointer-events-none"
                  >
                    {String(hour).padStart(2, '0')}
                  </text>
                )}
              </g>
            );
          })}

          {/* Current time glowing white dot */}
          {isToday && (
            <g filter="url(#nowGlow)" className="pointer-events-none">
              <circle
                cx={dotPos.x}
                cy={dotPos.y}
                r="6.2"
                fill="#FFFFFF"
                stroke="#16130F"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>

        {/* Center Readout Overlay */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center"
          aria-live="polite"
        >
          {inspectedSlot !== null && inspectedStatus ? (
            <>
              <span
                className="text-xs font-bold tracking-wider uppercase mb-1"
                style={{color: statusColorHex(inspectedStatus)}}
              >
                {statusLabelUk(inspectedStatus)}
              </span>
              <span className="text-2xl sm:text-[26px] font-bold text-[#F4EFE6] font-tabular leading-tight">
                {slotIndexToTime(inspectedSlot)}–{slotIndexToTime(inspectedSlot + 1)}
              </span>
              <span className="text-xs text-[#A89F91] mt-1.5">
                Торкніться центру, щоб скинути
              </span>
            </>
          ) : (
            <>
              <span
                className="text-[13px] font-bold tracking-wider mb-1"
                style={{color: statusColor}}
              >
                {statusHeadline}
              </span>
              <span className="text-[32px] sm:text-[34px] font-extrabold text-[#F4EFE6] leading-tight tracking-tight font-tabular">
                {targetEndLabel}
              </span>
              <span className="text-sm text-[#CEC6BA] mt-1 font-medium">
                {isToday
                  ? `Залишилось ${formatRemainingUk(summary.remainingMinutes)}`
                  : `Тривалість ${formatRemainingUk(summary.remainingMinutes)}`}
              </span>
              <div className="flex items-center gap-3.5 mt-3 text-base font-bold font-tabular">
                <span className="text-[#95BE7E]">+{formatHoursShort(summary.onHours)}</span>
                <span className="text-[#DC8B74]">
                  −{formatHoursShort(summary.offHours + summary.switchingHours)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
