import React from 'react';
import {AlertCircle, ArrowLeftRight, Hourglass, Zap} from 'lucide-react';
import type {SavedLocation, SlotStatus, WidgetConfig} from '../types/schedule';
import {
  buildTimelineIntervals,
  computeDaySummary,
  formatHoursShort,
  formatRemainingUk,
  statusColorHex,
  statusLabelUk,
  type KyivClock,
} from '../utils/scheduleMath';

interface AndroidWidgetRendererProps {
  location: SavedLocation;
  slots: SlotStatus[];
  clock: KyivClock;
  config: WidgetConfig;
  standalone?: boolean;
}

function getThemeStyles(theme: WidgetConfig['theme'], opacity: number) {
  const alpha = (opacity / 100).toFixed(2);
  switch (theme) {
    case 'amoled':
      return {
        bg: `rgba(0, 0, 0, ${alpha})`,
        border: 'rgba(255, 255, 255, 0.14)',
        text: '#FFFFFF',
        muted: '#9E9E9E',
        chip: 'rgba(255, 255, 255, 0.08)',
      };
    case 'frosted':
      return {
        bg: `rgba(38, 34, 30, ${Math.min(0.85, opacity / 100).toFixed(2)})`,
        border: 'rgba(255, 255, 255, 0.22)',
        text: '#F7F3EC',
        muted: '#C8C0B4',
        chip: 'rgba(255, 255, 255, 0.1)',
      };
    case 'solar':
      return {
        bg: `rgba(43, 35, 20, ${alpha})`,
        border: 'rgba(247, 208, 70, 0.35)',
        text: '#FAF5E8',
        muted: '#D4C5A3',
        chip: 'rgba(247, 208, 70, 0.14)',
      };
    case 'espresso':
    default:
      return {
        bg: `rgba(28, 23, 18, ${alpha})`,
        border: 'rgba(244, 239, 230, 0.1)',
        text: '#F4EFE6',
        muted: '#B3AA9D',
        chip: 'rgba(255, 255, 255, 0.06)',
      };
  }
}

function MiniStatusIcon({status, size = 16}: {status: SlotStatus; size?: number}) {
  const color = statusColorHex(status);
  if (status === 'ON') return <Zap style={{width: size, height: size, color}} className="fill-current" />;
  if (status === 'OFF') return <Hourglass style={{width: size, height: size, color}} />;
  if (status === 'SWITCHING') return <ArrowLeftRight style={{width: size, height: size, color}} />;
  return <AlertCircle style={{width: size, height: size, color}} />;
}

export const AndroidWidgetRenderer: React.FC<AndroidWidgetRendererProps> = ({
  location,
  slots,
  clock,
  config,
  standalone = false,
}) => {
  const normalized =
    slots && slots.length >= 48 ? slots.slice(0, 48) : Array<SlotStatus>(48).fill('ON');
  const displaySlots = config.showSwitching
    ? normalized
    : normalized.map((s) => (s === 'SWITCHING' ? 'OFF' : s));

  const summary = computeDaySummary(displaySlots, clock, true);
  const intervals = buildTimelineIntervals(displaySlots, clock.slotIndex).filter(
    (iv) => iv.endSlot > clock.slotIndex,
  );
  const theme = getThemeStyles(config.theme, config.opacity);
  const statusColor = statusColorHex(summary.currentStatus);
  const endTimeText = summary.currentInterval
    ? summary.currentInterval.endTime === '24:00'
      ? '00:00'
      : summary.currentInterval.endTime
    : '—';

  const containerStyle: React.CSSProperties = {
    backgroundColor: theme.bg,
    borderColor: theme.border,
    color: theme.text,
    backdropFilter: 'blur(16px)',
  };

  if (config.size === '2x1') {
    return (
      <div
        style={containerStyle}
        className={`rounded-[24px] border p-3.5 shadow-xl flex flex-col justify-between ${
          standalone ? 'w-full h-full min-h-[120px]' : 'w-[186px] h-[96px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <MiniStatusIcon status={summary.currentStatus} size={15} />
            <span className="text-xs font-bold truncate">{location.label}</span>
          </div>
          <span
            style={{backgroundColor: theme.chip}}
            className="px-1.5 py-0.5 rounded-md text-[10px] font-bold font-tabular shrink-0"
          >
            {location.queue}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-base font-extrabold font-tabular" style={{color: statusColor}}>
            до {endTimeText}
          </span>
          {config.showCountdown && (
            <span style={{color: theme.muted}} className="text-[11px] font-medium font-tabular">
              {formatRemainingUk(summary.remainingMinutes)}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (config.size === '4x1') {
    const nowPct = (clock.totalMinutes / 1440) * 100;
    return (
      <div
        style={containerStyle}
        className={`rounded-[24px] border p-3.5 shadow-xl flex flex-col justify-between ${
          standalone ? 'w-full min-h-[104px]' : 'w-full max-w-[360px] h-[102px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MiniStatusIcon status={summary.currentStatus} size={17} />
            <span className="text-sm font-extrabold truncate" style={{color: statusColor}}>
              {statusLabelUk(summary.currentStatus)} до {endTimeText}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {config.showCountdown && (
              <span style={{color: theme.muted}} className="text-xs font-semibold font-tabular">
                {formatRemainingUk(summary.remainingMinutes)}
              </span>
            )}
            <span
              style={{backgroundColor: theme.chip}}
              className="px-2 py-0.5 rounded-lg text-[11px] font-bold font-tabular"
            >
              {location.label} · {location.queue}
            </span>
          </div>
        </div>

        <div className="relative h-3 rounded-md overflow-hidden flex bg-black/30">
          {displaySlots.map((st, idx) => (
            <div
              key={idx}
              className="flex-1 h-full"
              style={{backgroundColor: statusColorHex(st)}}
            />
          ))}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_#fff]"
            style={{left: `${nowPct}%`}}
          />
        </div>
      </div>
    );
  }

  if (config.size === '4x2') {
    const upcoming = intervals.slice(0, 3);
    const radius = 34;
    const circumference = 2 * Math.PI * radius;

    return (
      <div
        style={containerStyle}
        className={`rounded-[28px] border p-4 shadow-xl flex items-center gap-4 ${
          standalone ? 'w-full min-h-[188px]' : 'w-full max-w-[360px] min-h-[178px]'
        }`}
      >
        {/* Mini Radial Dial */}
        <div className="relative w-[96px] h-[96px] shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 90 90" className="w-full h-full -rotate-90">
            {displaySlots.map((st, i) => {
              const segLen = circumference / 48;
              return (
                <circle
                  key={i}
                  cx="45"
                  cy="45"
                  r={radius}
                  fill="none"
                  stroke={statusColorHex(st)}
                  strokeWidth="8"
                  strokeDasharray={`${Math.max(1, segLen - 0.6)} ${circumference}`}
                  strokeDashoffset={-i * segLen}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-bold" style={{color: statusColor}}>
              {location.queue}
            </span>
            <span className="text-sm font-extrabold font-tabular leading-tight">
              {endTimeText}
            </span>
          </div>
        </div>

        {/* Right Info & Next Events */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold truncate" style={{color: theme.muted}}>
              {location.label}
            </span>
            {config.showTotals && (
              <span className="text-[11px] font-bold font-tabular shrink-0">
                <span className="text-[#95BE7E]">+{formatHoursShort(summary.onHours)}</span>{' '}
                <span className="text-[#DC8B74]">−{formatHoursShort(summary.offHours)}</span>
              </span>
            )}
          </div>

          <div className="space-y-1">
            {upcoming.map((iv) => (
              <div
                key={iv.id}
                style={{backgroundColor: iv.isCurrent ? theme.chip : 'transparent'}}
                className="flex items-center justify-between px-2 py-1 rounded-lg text-xs"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <MiniStatusIcon status={iv.status} size={13} />
                  <span className="font-semibold truncate">{statusLabelUk(iv.status)}</span>
                </span>
                <span className="font-tabular font-bold shrink-0 ml-2">
                  {iv.isCurrent ? `до ${iv.endTime === '24:00' ? '00:00' : iv.endTime}` : iv.startTime}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 4x3 Full Card
  const nowPct = (clock.totalMinutes / 1440) * 100;
  return (
    <div
      style={containerStyle}
      className={`rounded-[28px] border p-4 shadow-xl flex flex-col justify-between gap-3 ${
        standalone ? 'w-full min-h-[260px]' : 'w-full max-w-[360px]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MiniStatusIcon status={summary.currentStatus} size={20} />
          <div className="min-w-0">
            <div className="text-sm font-extrabold truncate" style={{color: statusColor}}>
              {statusLabelUk(summary.currentStatus)} до {endTimeText}
            </div>
            <div style={{color: theme.muted}} className="text-[11px] truncate">
              {location.label} · Черга {location.queue}
              {config.showCountdown && ` · ${formatRemainingUk(summary.remainingMinutes)}`}
            </div>
          </div>
        </div>
        {config.showTotals && (
          <div className="text-right text-xs font-bold font-tabular shrink-0">
            <div className="text-[#95BE7E]">+{formatHoursShort(summary.onHours)}</div>
            <div className="text-[#DC8B74]">−{formatHoursShort(summary.offHours)}</div>
          </div>
        )}
      </div>

      <div className="relative h-3 rounded-md overflow-hidden flex bg-black/30">
        {displaySlots.map((st, idx) => (
          <div
            key={idx}
            className="flex-1 h-full"
            style={{backgroundColor: statusColorHex(st)}}
          />
        ))}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_#fff]"
          style={{left: `${nowPct}%`}}
        />
      </div>

      <div className="space-y-1">
        {intervals.slice(0, 4).map((iv) => (
          <div
            key={iv.id}
            style={{backgroundColor: iv.isCurrent ? theme.chip : 'transparent'}}
            className="flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs"
          >
            <span className="flex items-center gap-2">
              <MiniStatusIcon status={iv.status} size={14} />
              <span className="font-semibold">{statusLabelUk(iv.status)}</span>
              <span style={{color: theme.muted}}>
                до {iv.endTime === '24:00' ? '00:00' : iv.endTime}
              </span>
            </span>
            <span className="font-tabular font-bold">
              {iv.isCurrent ? clock.timeLabel : iv.startTime}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
