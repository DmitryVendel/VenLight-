export type SourceId = 'mk' | 'dpem';

export type SlotStatus = 'ON' | 'OFF' | 'SWITCHING' | 'MAYBE';

export interface ScheduleDay {
  date: string; // YYYY-MM-DD in Europe/Kyiv
  savedAt: string;
  queues: Record<string, SlotStatus[]>; // key: '1.1' .. '6.2', 48 slots (0..47, 30 min each)
}

export interface SourceScheduleData {
  source: SourceId;
  title: string;
  regionLabel: string;
  url: string;
  fetchedAt: string;
  isStale?: boolean;
  error?: string;
  liveOutageQueues?: Record<string, boolean>; // from off.energy.mk.ua enabled flag
  days: ScheduleDay[];
}

export interface SchedulesApiResponse {
  kyivNowIso: string;
  kyivDate: string;
  sources: {
    mk: SourceScheduleData;
    dpem: SourceScheduleData;
  };
}

export interface SavedLocation {
  id: string;
  label: string;
  icon: 'home' | 'work' | 'parents' | 'dacha' | 'zap';
  source: SourceId;
  queue: string; // '1.1' .. '6.2'
  addressHint?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  leadMinutes: number; // 10 | 15 | 30 | 60
  notifyBeforeOff: boolean;
  notifyBeforeOn: boolean;
  notifyScheduleChange: boolean;
  soundEnabled: boolean;
}

export type WidgetSize = '2x1' | '4x1' | '4x2' | '4x3';
export type WidgetTheme = 'espresso' | 'amoled' | 'frosted' | 'solar';

export interface WidgetConfig {
  size: WidgetSize;
  theme: WidgetTheme;
  opacity: number; // 65..100
  showCountdown: boolean;
  showSwitching: boolean;
  showTotals: boolean;
}

export interface DpemAddressEntry {
  queue: string;
  substation: string;
  city: string;
  streets: string;
}
