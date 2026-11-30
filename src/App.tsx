import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  Download,
  Home,
  LayoutGrid,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {AndroidWidgetRenderer} from './components/AndroidWidgetRenderer';
import {EnergyRadarView} from './components/EnergyRadarView';
import {LocationPickerModal} from './components/LocationPickerModal';
import {RadialScheduleDial} from './components/RadialScheduleDial';
import {SettingsModal} from './components/SettingsModal';
import {TimelineCard} from './components/TimelineCard';
import {WidgetsStudioView} from './components/WidgetsStudioView';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {useOutageNotifications} from './hooks/useOutageNotifications';
import {usePWAInstall} from './hooks/usePWAInstall';
import type {
  NotificationSettings,
  SavedLocation,
  SchedulesApiResponse,
  SlotStatus,
  SourceId,
  WidgetConfig,
  WidgetSize,
  WidgetTheme,
} from './types/schedule';
import {computeDaySummary, getKyivClock} from './utils/scheduleMath';

const MASCOT_SRC = '/src/assets/images/venlight_cat_cable_1796027014474.jpg';

const STORAGE_KEYS = {
  locations: 'lumika_locations_v1',
  activeId: 'lumika_active_loc_v1',
  notifications: 'lumika_notifications_v1',
  widgetConfig: 'lumika_widget_cfg_v1',
  cachedData: 'lumika_cached_schedules_v1',
};

const DEFAULT_LOCATIONS: SavedLocation[] = [
  {
    id: 'loc-home-mk',
    label: 'Дім',
    icon: 'home',
    source: 'mk',
    queue: '6.1',
    addressHint: 'Миколаївська обл.',
  },
  {
    id: 'loc-dpem-yu',
    label: 'Южноукраїнськ',
    icon: 'work',
    source: 'dpem',
    queue: '1.1',
    addressHint: 'ДПЕМ Атомсервіс',
  },
];

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  enabled: true,
  leadMinutes: 15,
  notifyBeforeOff: true,
  notifyBeforeOn: true,
  notifyScheduleChange: true,
  soundEnabled: true,
};

const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  size: '4x2',
  theme: 'espresso',
  opacity: 94,
  showCountdown: true,
  showSwitching: true,
  showTotals: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function LocationIcon({icon}: {icon: SavedLocation['icon']}) {
  const cls = 'w-5 h-5 shrink-0';
  switch (icon) {
    case 'work':
      return <Briefcase className={cls} />;
    case 'parents':
      return <Users className={cls} />;
    case 'dacha':
      return <Building2 className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'home':
    default:
      return <Home className={cls} />;
  }
}

type MainTab = 'schedule' | 'radar' | 'widgets';

export default function App() {
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const isWidgetStandalone = urlParams.get('widget') === '1';

  const [locations, setLocations] = useState<SavedLocation[]>(() =>
    readStorage(STORAGE_KEYS.locations, DEFAULT_LOCATIONS),
  );
  const [activeLocId, setActiveLocId] = useState<string>(() =>
    readStorage(STORAGE_KEYS.activeId, DEFAULT_LOCATIONS[0].id),
  );
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(() =>
    readStorage(STORAGE_KEYS.notifications, DEFAULT_NOTIFICATIONS),
  );
  const [widgetConfig, setWidgetConfig] = useState<WidgetConfig>(() =>
    readStorage(STORAGE_KEYS.widgetConfig, DEFAULT_WIDGET_CONFIG),
  );

  const [schedulesData, setSchedulesData] = useState<SchedulesApiResponse | null>(() =>
    readStorage<SchedulesApiResponse | null>(STORAGE_KEYS.cachedData, null),
  );
  const [loading, setLoading] = useState(!schedulesData);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const initialTabParam = urlParams.get('tab');
  const [activeTab, setActiveTab] = useState<MainTab>(
    initialTabParam === 'radar' || initialTabParam === 'widgets' ? initialTabParam : 'schedule',
  );
  const [dayMode, setDayMode] = useState<'today' | 'tomorrow'>('today');
  const [clock, setClock] = useState(() => getKyivClock());

  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<SavedLocation | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mascotFailed, setMascotFailed] = useState(false);

  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === activeLocId) || locations[0] || DEFAULT_LOCATIONS[0],
    [activeLocId, locations],
  );

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.locations, JSON.stringify(locations));
    } catch {
      // ignore storage quota errors
    }
  }, [locations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activeId, JSON.stringify(activeLocId));
    } catch {
      // ignore
    }
  }, [activeLocId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notifSettings));
    } catch {
      // ignore
    }
  }, [notifSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.widgetConfig, JSON.stringify(widgetConfig));
    } catch {
      // ignore
    }
  }, [widgetConfig]);

  // Live Kyiv clock ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(getKyivClock());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const fetchSchedules = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    try {
      const res = await fetch(`/api/schedules${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as SchedulesApiResponse;
      setSchedulesData(json);
      setFetchError(null);
      try {
        localStorage.setItem(STORAGE_KEYS.cachedData, JSON.stringify(json));
      } catch {
        // ignore
      }
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Не вдалося завантажити графік');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSchedules(false);
    const poll = setInterval(() => {
      void fetchSchedules(false);
    }, 90000);
    return () => clearInterval(poll);
  }, [fetchSchedules]);

  const {permission, alerts, requestPermission, sendTestNotification, dismissAlert} =
    useOutageNotifications(notifSettings, activeLocation, schedulesData);

  const activeSourceData = schedulesData?.sources[activeLocation.source];
  const targetDateStr = dayMode === 'today' ? clock.dateStr : clock.tomorrowDateStr;
  const activeDay = useMemo(() => {
    if (!activeSourceData?.days?.length) return null;
    const exact = activeSourceData.days.find((d) => d.date === targetDateStr);
    if (exact) return exact;
    if (dayMode === 'today') return activeSourceData.days[0];
    return activeSourceData.days.length > 1 ? activeSourceData.days[1] : null;
  }, [activeSourceData, dayMode, targetDateStr]);

  const activeSlots: SlotStatus[] = useMemo(() => {
    if (!activeDay) return Array<SlotStatus>(48).fill('ON');
    return activeDay.queues[activeLocation.queue] || Array<SlotStatus>(48).fill('ON');
  }, [activeDay, activeLocation.queue]);

  const isViewingToday = activeDay ? activeDay.date === clock.dateStr : dayMode === 'today';
  const summary = useMemo(
    () => computeDaySummary(activeSlots, clock, isViewingToday),
    [activeSlots, clock, isViewingToday],
  );

  // Standalone Widget Mode for Android WebWidget / Hermit launchers
  if (isWidgetStandalone) {
    const wSource = (urlParams.get('source') === 'dpem' ? 'dpem' : 'mk') as SourceId;
    const wQueue = urlParams.get('queue') || activeLocation.queue;
    const wLabel = urlParams.get('label') || activeLocation.label;
    const wSize = (['2x1', '4x1', '4x2', '4x3'].includes(urlParams.get('size') || '')
      ? urlParams.get('size')
      : '4x2') as WidgetSize;
    const wTheme = (['espresso', 'amoled', 'frosted', 'solar'].includes(
      urlParams.get('theme') || '',
    )
      ? urlParams.get('theme')
      : 'espresso') as WidgetTheme;
    const wOpacity = Math.min(100, Math.max(65, Number(urlParams.get('opacity') || 95)));

    const wSourceData = schedulesData?.sources[wSource];
    const wDay =
      wSourceData?.days.find((d) => d.date === clock.dateStr) || wSourceData?.days[0] || null;
    const wSlots = wDay?.queues[wQueue] || Array<SlotStatus>(48).fill('ON');

    return (
      <div className="min-h-screen bg-[#0D0B09] p-3 flex items-center justify-center">
        <AndroidWidgetRenderer
          location={{
            id: 'standalone',
            label: wLabel,
            icon: 'home',
            source: wSource,
            queue: wQueue,
          }}
          slots={wSlots}
          clock={clock}
          config={{
            size: wSize,
            theme: wTheme,
            opacity: wOpacity,
            showCountdown: true,
            showSwitching: true,
            showTotals: true,
          }}
          standalone
        />
      </div>
    );
  }

  const handleSaveLocation = (saved: SavedLocation) => {
    setLocations((prev) => {
      const exists = prev.some((l) => l.id === saved.id);
      return exists ? prev.map((l) => (l.id === saved.id ? saved : l)) : [...prev, saved];
    });
    setActiveLocId(saved.id);
    setPickerOpen(false);
    setEditingLoc(null);
  };

  const handleDeleteLocation = (id: string) => {
    setLocations((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((l) => l.id !== id);
      if (activeLocId === id && filtered[0]) {
        setActiveLocId(filtered[0].id);
      }
      return filtered;
    });
    setPickerOpen(false);
    setEditingLoc(null);
  };

  const handleSelectFromRadar = (source: SourceId, queue: string) => {
    const existing = locations.find((l) => l.source === source && l.queue === queue);
    if (existing) {
      setActiveLocId(existing.id);
      setActiveTab('schedule');
      return;
    }
    const newLoc: SavedLocation = {
      id: `loc-${Date.now()}`,
      label: source === 'dpem' ? `ДПЕМ ${queue}` : `Черга ${queue}`,
      icon: 'zap',
      source,
      queue,
      addressHint: source === 'dpem' ? 'Південноукраїнськ' : 'Миколаївська обл.',
    };
    setLocations((prev) => [...prev, newLoc]);
    setActiveLocId(newLoc.id);
    setActiveTab('schedule');
  };

  return (
    <div className="min-h-screen bg-[#16130F] text-[#F4EFE6] flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#16130F]/92 backdrop-blur-md border-b border-white/[0.04]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#241E18] flex items-center justify-center shrink-0">
              {!mascotFailed ? (
                <img
                  src={MASCOT_SRC}
                  alt="VenLight"
                  referrerPolicy="no-referrer"
                  onError={() => setMascotFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Zap className="w-5 h-5 text-[#F7D046] fill-current" />
              )}
            </div>
            <span className="text-[22px] font-extrabold tracking-tight text-[#F4EFE6] whitespace-nowrap shrink-0">
              VenLight
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="min-h-[44px] px-3.5 rounded-2xl bg-[#F7D046] hover:bg-[#FCE068] text-[#16130F] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">Встановити</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchSchedules(true)}
              disabled={refreshing}
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#241F19] hover:bg-[#2E271F] flex items-center justify-center text-[#CEC6BA] transition-colors cursor-pointer"
              aria-label="Оновити дані"
              title="Оновити графіки"
            >
              <RefreshCw className={`w-[18px] h-[18px] ${refreshing ? 'animate-spin text-[#F7D046]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#241F19] hover:bg-[#2E271F] flex items-center justify-center text-[#CEC6BA] transition-colors cursor-pointer"
              aria-label="Налаштування та сповіщення"
              title="Налаштування"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-3 border-t border-white/[0.04]">
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`min-h-[48px] flex items-center justify-center gap-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'schedule'
                ? 'border-[#F7D046] text-[#F4EFE6]'
                : 'border-transparent text-[#8E8579] hover:text-[#CEC6BA]'
            }`}
          >
            Мій графік
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`min-h-[48px] flex items-center justify-center gap-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'radar'
                ? 'border-[#F7D046] text-[#F4EFE6]'
                : 'border-transparent text-[#8E8579] hover:text-[#CEC6BA]'
            }`}
          >
            <Radio className="w-4 h-4" />
            Енергорадар
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('widgets')}
            className={`min-h-[48px] flex items-center justify-center gap-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'widgets'
                ? 'border-[#F7D046] text-[#F4EFE6]'
                : 'border-transparent text-[#8E8579] hover:text-[#CEC6BA]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            Віджети
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* In-App Alert Banner */}
        {alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.slice(0, 2).map((alert) => (
              <div
                key={alert.id}
                className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[#2C2419] border border-[#F7D046]/40 text-sm"
              >
                <div className="flex items-start gap-3">
                  <Bell className="w-5 h-5 text-[#F7D046] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#F4EFE6]">
                      {alert.title}{' '}
                      <span className="text-xs font-normal text-[#A89F91] font-tabular">
                        · {alert.time}
                      </span>
                    </div>
                    <div className="text-xs text-[#CEC6BA] mt-0.5">{alert.body}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissAlert(alert.id)}
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#A89F91] hover:text-white cursor-pointer"
                  aria-label="Закрити сповіщення"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Saved Locations Selector Strip */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {locations.map((loc) => {
            const isActive = loc.id === activeLocation.id;
            return (
              <div
                key={loc.id}
                className={`flex items-center rounded-2xl border transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#21291D] border-[#82AA6E] text-[#F4EFE6]'
                    : 'bg-[#221D17] border-white/[0.06] text-[#CEC6BA] hover:bg-[#2A241C]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveLocId(loc.id)}
                  className="min-h-[54px] pl-3.5 pr-2 py-2 flex items-center gap-3 text-left cursor-pointer"
                >
                  <span className={isActive ? 'text-[#95BE7E]' : 'text-[#A89F91]'}>
                    <LocationIcon icon={loc.icon} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold leading-tight whitespace-nowrap">
                      {loc.label}
                    </div>
                    <div className="text-xs text-[#A89F91] leading-tight mt-0.5 whitespace-nowrap">
                      Черга {loc.queue} · {loc.source === 'dpem' ? 'ДПЕМ' : 'МОЕ'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingLoc(loc);
                    setPickerOpen(true);
                  }}
                  className="min-w-[36px] min-h-[54px] pr-2.5 flex items-center justify-center text-[#8E8579] hover:text-[#F4EFE6] cursor-pointer"
                  aria-label={`Редагувати ${loc.label}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setEditingLoc(null);
              setPickerOpen(true);
            }}
            className="w-[54px] h-[54px] rounded-2xl bg-[#F7D046] hover:bg-[#FCE068] text-[#16130F] flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer"
            aria-label="Додати локацію або чергу"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {/* Loading / Upstream Notice */}
        {loading && !schedulesData && (
          <div className="rounded-3xl bg-[#221D17] p-8 text-center text-sm text-[#A89F91]">
            Завантаження актуальних графіків з off.energy.mk.ua та info.dpem.mk.ua...
          </div>
        )}

        {fetchError && !schedulesData && (
          <div className="rounded-3xl bg-[#33221D] border border-[#DC8B74]/30 p-5 text-sm text-[#F4EFE6] flex items-center justify-between gap-3">
            <span>Помилка завантаження даних: {fetchError}</span>
            <button
              type="button"
              onClick={() => void fetchSchedules(true)}
              className="px-4 py-2 rounded-xl bg-[#F7D046] text-[#16130F] font-bold text-xs cursor-pointer"
            >
              Повторити
            </button>
          </div>
        )}

        {/* Tab Views */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Radial Dial & Day Switcher */}
            <div className="lg:col-span-5 flex flex-col items-center space-y-5">
              <RadialScheduleDial
                regionLabel={
                  activeLocation.source === 'dpem'
                    ? 'м. Південноукраїнськ (ДПЕМ)'
                    : 'Миколаївська область'
                }
                queue={activeLocation.queue}
                slots={activeSlots}
                summary={summary}
                clock={clock}
                isToday={isViewingToday}
                liveOutageActive={activeSourceData?.liveOutageQueues?.[activeLocation.queue]}
              />

              {/* Today / Tomorrow Segmented Switcher */}
              <div className="w-full max-w-[360px] p-1.5 rounded-3xl bg-[#251F19] grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setDayMode('today')}
                  className={`min-h-[46px] rounded-2xl text-sm font-bold transition-colors cursor-pointer ${
                    dayMode === 'today'
                      ? 'bg-[#F4EFE6] text-[#16130F]'
                      : 'text-[#B8B0A4] hover:text-[#F4EFE6]'
                  }`}
                >
                  Сьогодні
                </button>
                <button
                  type="button"
                  onClick={() => setDayMode('tomorrow')}
                  className={`min-h-[46px] rounded-2xl text-sm font-bold transition-colors cursor-pointer ${
                    dayMode === 'tomorrow'
                      ? 'bg-[#F4EFE6] text-[#16130F]'
                      : 'text-[#B8B0A4] hover:text-[#F4EFE6]'
                  }`}
                >
                  Завтра
                </button>
              </div>
            </div>

            {/* Right Column: Timeline Card + Source Metadata */}
            <div className="lg:col-span-7 space-y-4">
              {dayMode === 'tomorrow' && !activeDay ? (
                <div className="bg-[#221D17] rounded-3xl p-6 text-center space-y-2 border border-white/[0.04]">
                  <div className="text-base font-bold text-[#F4EFE6]">
                    Графік на завтра ще не опубліковано
                  </div>
                  <p className="text-xs text-[#A89F91]">
                    {activeLocation.source === 'dpem'
                      ? 'ДПЕМ «Атомсервіс» публікує розклад на наступну добу ввечері.'
                      : 'АТ «Миколаївобленерго» зазвичай оновлює графік на завтра після 19:00.'}
                  </p>
                </div>
              ) : (
                <TimelineCard
                  dateStr={activeDay?.date || targetDateStr}
                  slots={activeSlots}
                  clock={clock}
                  isToday={isViewingToday}
                />
              )}

              {/* Compact Legend & Source Footer */}
              <div className="px-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8E8579]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#95BE7E]" /> Є світло
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#DC8B74]" /> Без світла
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F7D046]" /> Перемикання
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E5A93B]" /> Можливе
                  </span>
                </div>
                <span className="font-tabular">
                  Джерело: {activeLocation.source === 'dpem' ? 'info.dpem.mk.ua' : 'off.energy.mk.ua'}
                </span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'radar' && (
          <EnergyRadarView
            data={schedulesData}
            clock={clock}
            initialSource={activeLocation.source}
            activeQueue={activeLocation.queue}
            onSelectQueue={handleSelectFromRadar}
          />
        )}

        {activeTab === 'widgets' && (
          <WidgetsStudioView
            location={activeLocation}
            slots={activeSlots}
            clock={clock}
            config={widgetConfig}
            onChangeConfig={setWidgetConfig}
          />
        )}
      </main>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-2xl bg-[#D9856C] px-3.5 py-2 text-xs font-bold text-[#16130F] shadow-xl">
          <WifiOff className="w-4 h-4" />
          Офлайн-режим — показано збережений графік
        </div>
      )}

      {/* Modals */}
      <LocationPickerModal
        isOpen={pickerOpen}
        editingLocation={editingLoc}
        canDelete={locations.length > 1}
        onClose={() => {
          setPickerOpen(false);
          setEditingLoc(null);
        }}
        onSave={handleSaveLocation}
        onDelete={handleDeleteLocation}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={notifSettings}
        permission={permission}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstallPwa={install}
        onRequestPermission={requestPermission}
        onSendTest={sendTestNotification}
        onUpdateSettings={setNotifSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
