import type {SlotStatus} from '../types/schedule';

export const SUBQUEUES = [
  '1.1',
  '1.2',
  '2.1',
  '2.2',
  '3.1',
  '3.2',
  '4.1',
  '4.2',
  '5.1',
  '5.2',
  '6.1',
  '6.2',
];

export interface KyivClock {
  dateStr: string; // YYYY-MM-DD
  tomorrowDateStr: string;
  hours: number;
  minutes: number;
  seconds: number;
  totalMinutes: number;
  slotIndex: number; // 0..47
  timeLabel: string; // HH:mm
}

export function getKyivClock(now = new Date()): KyivClock {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const year = Number(map.year || '2026');
  const month = Number(map.month || '11');
  const day = Number(map.day || '30');
  let hours = Number(map.hour || '0');
  if (hours === 24) hours = 0;
  const minutes = Number(map.minute || '0');
  const seconds = Number(map.second || '0');

  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  const tomorrowDateStr = tomorrow.toISOString().slice(0, 10);

  const totalMinutes = hours * 60 + minutes;
  const slotIndex = Math.min(47, Math.max(0, Math.floor(totalMinutes / 30)));
  const timeLabel = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

  return {
    dateStr,
    tomorrowDateStr,
    hours,
    minutes,
    seconds,
    totalMinutes,
    slotIndex,
    timeLabel,
  };
}

export function slotIndexToTime(slot: number): string {
  const clamped = Math.max(0, Math.min(48, slot));
  if (clamped === 48) return '24:00';
  const hh = Math.floor(clamped / 2);
  const mm = clamped % 2 === 1 ? '30' : '00';
  return `${String(hh).padStart(2, '0')}:${mm}`;
}

export interface TimelineInterval {
  id: string;
  status: SlotStatus;
  startSlot: number;
  endSlot: number; // exclusive (1..48)
  startTime: string;
  endTime: string;
  durationMinutes: number;
  isCurrent: boolean;
}

export function buildTimelineIntervals(
  slots: SlotStatus[],
  currentSlotIndex: number | null,
): TimelineInterval[] {
  if (!slots || slots.length === 0) return [];
  const normalized = slots.length >= 48 ? slots.slice(0, 48) : [...slots, ...Array(48 - slots.length).fill('ON' as SlotStatus)];

  const intervals: TimelineInterval[] = [];
  let start = 0;
  for (let i = 1; i <= 48; i++) {
    if (i === 48 || normalized[i] !== normalized[start]) {
      const status = normalized[start];
      const isCurrent =
        currentSlotIndex !== null && currentSlotIndex >= start && currentSlotIndex < i;
      intervals.push({
        id: `${start}-${i}-${status}`,
        status,
        startSlot: start,
        endSlot: i,
        startTime: slotIndexToTime(start),
        endTime: slotIndexToTime(i),
        durationMinutes: (i - start) * 30,
        isCurrent,
      });
      start = i;
    }
  }
  return intervals;
}

export interface DaySummary {
  onHours: number;
  offHours: number;
  switchingHours: number;
  maybeHours: number;
  currentStatus: SlotStatus;
  currentInterval: TimelineInterval | null;
  nextInterval: TimelineInterval | null;
  remainingMinutes: number;
}

export function computeDaySummary(
  slots: SlotStatus[],
  clock: KyivClock,
  isToday: boolean,
): DaySummary {
  const normalized =
    slots && slots.length >= 48
      ? slots.slice(0, 48)
      : Array<SlotStatus>(48).fill('ON');

  let onCount = 0;
  let offCount = 0;
  let switchingCount = 0;
  let maybeCount = 0;

  for (const s of normalized) {
    if (s === 'ON') onCount++;
    else if (s === 'OFF') offCount++;
    else if (s === 'SWITCHING') switchingCount++;
    else maybeCount++;
  }

  const intervals = buildTimelineIntervals(normalized, isToday ? clock.slotIndex : null);
  const currentInterval = isToday
    ? intervals.find((iv) => iv.isCurrent) || intervals[0] || null
    : intervals[0] || null;

  const currentIdx = currentInterval ? intervals.indexOf(currentInterval) : -1;
  const nextInterval =
    currentIdx >= 0 && currentIdx + 1 < intervals.length ? intervals[currentIdx + 1] : null;

  let remainingMinutes = 0;
  if (isToday && currentInterval) {
    remainingMinutes = Math.max(0, currentInterval.endSlot * 30 - clock.totalMinutes);
  } else if (currentInterval) {
    remainingMinutes = currentInterval.durationMinutes;
  }

  return {
    onHours: onCount * 0.5,
    offHours: offCount * 0.5,
    switchingHours: switchingCount * 0.5,
    maybeHours: maybeCount * 0.5,
    currentStatus: currentInterval?.status || 'ON',
    currentInterval,
    nextInterval,
    remainingMinutes,
  };
}

export function formatHoursShort(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded} год` : `${rounded} год`;
}

export function formatRemainingUk(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} хв`;
  if (rest === 0) return `${h} год`;
  return `${h} год ${rest} хв`;
}

export function formatUkrainianDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'Europe/Kyiv',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dt);
}

export function statusLabelUk(status: SlotStatus): string {
  switch (status) {
    case 'ON':
      return 'Є світло';
    case 'OFF':
      return 'Без світла';
    case 'SWITCHING':
      return 'Перемикання';
    case 'MAYBE':
      return 'Можливе відключення';
  }
}

export function statusColorHex(status: SlotStatus): string {
  switch (status) {
    case 'ON':
      return '#95BE7E';
    case 'OFF':
      return '#DC8B74';
    case 'SWITCHING':
      return '#F7D046';
    case 'MAYBE':
      return '#E5A93B';
  }
}
