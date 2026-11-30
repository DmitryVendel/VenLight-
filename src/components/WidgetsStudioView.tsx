import React, {useState} from 'react';
import {Check, Code2, Copy, ExternalLink, Smartphone} from 'lucide-react';
import type {SavedLocation, SlotStatus, WidgetConfig, WidgetSize, WidgetTheme} from '../types/schedule';
import type {KyivClock} from '../utils/scheduleMath';
import {AndroidWidgetRenderer} from './AndroidWidgetRenderer';

interface WidgetsStudioViewProps {
  location: SavedLocation;
  slots: SlotStatus[];
  clock: KyivClock;
  config: WidgetConfig;
  onChangeConfig: (next: WidgetConfig) => void;
}

const SIZES: Array<{id: WidgetSize; label: string; desc: string}> = [
  {id: '2x1', label: '2×1 Компакт', desc: 'Статус і таймер'},
  {id: '4x1', label: '4×1 Смуга', desc: 'Лінійна шкала 24г'},
  {id: '4x2', label: '4×2 Циферблат', desc: 'Кільце + інтервали'},
  {id: '4x3', label: '4×3 Картка дня', desc: 'Повний огляд'},
];

const THEMES: Array<{id: WidgetTheme; label: string}> = [
  {id: 'espresso', label: 'VenLight'},
  {id: 'amoled', label: 'AMOLED'},
  {id: 'frosted', label: 'Скло'},
  {id: 'solar', label: 'Бурштин'},
];

export const WidgetsStudioView: React.FC<WidgetsStudioViewProps> = ({
  location,
  slots,
  clock,
  config,
  onChangeConfig,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedKotlin, setCopiedKotlin] = useState(false);
  const [showKotlin, setShowKotlin] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const widgetUrl = `${origin}/?widget=1&size=${config.size}&source=${location.source}&queue=${encodeURIComponent(location.queue)}&label=${encodeURIComponent(location.label)}&theme=${config.theme}&opacity=${config.opacity}`;

  const kotlinSnippet = `// Jetpack Glance Widget for Android (AppWidget)
// Queue: ${location.queue} (${location.source === 'mk' ? 'off.energy.mk.ua' : 'info.dpem.mk.ua'})
class VenLightOutageWidget : GlanceAppWidget() {
  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val apiUrl = "${origin}/api/schedules"
    // Fetch JSON -> sources.${location.source}.days[0].queues["${location.queue}"]
    provideContent {
      GlanceTheme {
        Column(
          modifier = GlanceModifier.fillMaxSize()
            .background(Color(0xFF1C1712))
            .padding(14.dp)
        ) {
          Text("VenLight · Черга ${location.queue}", style = TextStyle(color = ColorProvider(Color(0xFFF4EFE6))))
          Spacer(GlanceModifier.height(6.dp))
          Text("Оновлення кожні 15 хв через WorkManager", style = TextStyle(color = ColorProvider(Color(0xFFB3AA9D))))
        }
      }
    }
  }
}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(widgetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyKotlin = async () => {
    try {
      await navigator.clipboard.writeText(kotlinSnippet);
      setCopiedKotlin(true);
      setTimeout(() => setCopiedKotlin(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#221D17] rounded-3xl p-4 sm:p-5 border border-white/[0.04]">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#F4EFE6] flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#F7D046]" />
              Віджети на робочий стіл Android
            </h2>
            <p className="text-xs text-[#A89F91] mt-0.5">
              Живий попередній перегляд для «{location.label}» · Черга {location.queue}
            </p>
          </div>
        </div>

        {/* Size Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
          {SIZES.map((s) => {
            const active = config.size === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeConfig({...config, size: s.id})}
                className={`min-h-[52px] px-3 py-2 rounded-2xl text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2E271E] border-[#F7D046] text-[#F4EFE6]'
                    : 'bg-[#1A1612] border-white/5 text-[#A89F91] hover:bg-[#262019]'
                }`}
              >
                <div className="text-xs font-bold">{s.label}</div>
                <div className="text-[11px] opacity-75">{s.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Android Launcher Live Preview Canvas */}
        <div
          className="relative rounded-3xl p-5 sm:p-6 overflow-hidden border border-white/10 flex flex-col items-center justify-center min-h-[300px]"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, #3E3323 0%, #1C1713 55%, #0F0D0A 100%)',
          }}
        >
          {/* Subtle phone launcher clock & app icons simulation */}
          <div className="w-full max-w-[360px] flex items-center justify-between text-xs text-white/60 font-tabular mb-4 px-1">
            <span>{clock.timeLabel} · Київ</span>
            <span>4G · 84%</span>
          </div>

          <div className="w-full flex justify-center">
            <AndroidWidgetRenderer
              location={location}
              slots={slots}
              clock={clock}
              config={config}
            />
          </div>

          <div className="w-full max-w-[360px] grid grid-cols-4 gap-3 mt-6 opacity-45 pointer-events-none">
            {['Телефон', 'Повідомлення', 'Камера', 'VenLight'].map((app) => (
              <div key={app} className="flex flex-col items-center gap-1">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/10" />
                <span className="text-[10px] text-white/75 truncate">{app}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Customization Controls */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#A89F91]">Тема віджета</span>
            <div className="grid grid-cols-4 gap-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeConfig({...config, theme: t.id})}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    config.theme === t.id
                      ? 'bg-[#F7D046] text-[#16130F]'
                      : 'bg-[#1A1612] text-[#CEC6BA] hover:bg-[#2A231C]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#A89F91]">Непрозорість фону</span>
              <span className="font-bold font-tabular text-[#F4EFE6]">{config.opacity}%</span>
            </div>
            <input
              type="range"
              min={65}
              max={100}
              value={config.opacity}
              onChange={(e) => onChangeConfig({...config, opacity: Number(e.target.value)})}
              className="w-full accent-[#F7D046] h-2 bg-[#1A1612] rounded-lg cursor-pointer"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {[
            {key: 'showCountdown' as const, label: 'Зворотний відлік'},
            {key: 'showSwitching' as const, label: 'Слоти перемикання'},
            {key: 'showTotals' as const, label: 'Баланс +/− год'},
          ].map(({key, label}) => {
            const active = config[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeConfig({...config, [key]: !active})}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#364A2C] border-[#95BE7E]/40 text-[#95BE7E]'
                    : 'bg-[#1A1612] border-white/5 text-[#A89F91]'
                }`}
              >
                {active ? '✓ ' : ''}
                {label}
              </button>
            );
          })}
        </div>

        {/* Android Home Screen Integration Actions */}
        <div className="mt-5 pt-4 border-t border-white/10 space-y-3">
          <p className="text-xs text-[#B8B0A4] leading-relaxed">
            Для додавання на екран Android через <strong>WebWidget</strong>, <strong>Hermit</strong>{' '}
            або ярлик Chrome скопіюйте або відкрийте автономний URL віджета — він оновлюється автоматично:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={widgetUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-4 rounded-2xl bg-[#F7D046] hover:bg-[#FCE068] text-[#16130F] font-bold text-xs flex items-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Відкрити живий віджет
            </a>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[44px] px-4 rounded-2xl bg-[#2B241D] hover:bg-[#383027] text-[#F4EFE6] font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              {copiedUrl ? <Check className="w-4 h-4 text-[#95BE7E]" /> : <Copy className="w-4 h-4" />}
              {copiedUrl ? 'Посилання скопійовано' : 'Копіювати URL віджета'}
            </button>
            <button
              type="button"
              onClick={() => setShowKotlin((s) => !s)}
              className="min-h-[44px] px-4 rounded-2xl bg-[#1A1612] hover:bg-[#2B241D] text-[#CEC6BA] font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Code2 className="w-4 h-4" />
              Android Glance код
            </button>
          </div>

          {showKotlin && (
            <div className="rounded-2xl bg-[#14110D] border border-white/10 p-3.5 mt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#F7D046]">
                  VenLightOutageWidget.kt (Jetpack Glance)
                </span>
                <button
                  type="button"
                  onClick={handleCopyKotlin}
                  className="text-xs font-semibold text-[#CEC6BA] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {copiedKotlin ? <Check className="w-3.5 h-3.5 text-[#95BE7E]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKotlin ? 'Скопійовано' : 'Копіювати'}
                </button>
              </div>
              <pre className="text-[11px] text-[#B8B0A4] font-tabular overflow-x-auto leading-relaxed">
                {kotlinSnippet}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
