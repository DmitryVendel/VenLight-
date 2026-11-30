import React from 'react';
import {Bell, BellRing, Download, ExternalLink, Volume2, X} from 'lucide-react';
import type {NotificationSettings} from '../types/schedule';

interface SettingsModalProps {
  isOpen: boolean;
  settings: NotificationSettings;
  permission: NotificationPermission;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPwa: () => Promise<boolean>;
  onRequestPermission: () => Promise<NotificationPermission>;
  onSendTest: () => Promise<void>;
  onUpdateSettings: (next: NotificationSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  permission,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPwa,
  onRequestPermission,
  onSendTest,
  onUpdateSettings,
  onClose,
}) => {
  if (!isOpen) return null;

  const handleEnableToggle = async () => {
    const nextEnabled = !settings.enabled;
    if (nextEnabled && permission === 'default') {
      await onRequestPermission();
    }
    onUpdateSettings({...settings, enabled: nextEnabled});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Налаштування сповіщень та додатку"
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#1E1914] border border-white/10 p-5 sm:p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-white/15 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-[#F4EFE6]">Налаштування</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#2B241D] hover:bg-[#383027] flex items-center justify-center text-[#CEC6BA] cursor-pointer"
            aria-label="Закрити"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Notifications block */}
          <div className="rounded-2xl bg-[#262019] p-4 space-y-4 border border-white/5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#364A2C] text-[#95BE7E] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#F4EFE6]">Сповіщення про світло</div>
                  <div className="text-xs text-[#A89F91]">
                    Статус дозволу:{' '}
                    {permission === 'granted'
                      ? 'Дозволено'
                      : permission === 'denied'
                        ? 'Заблоковано в браузері'
                        : 'Потрібен дозвіл'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleEnableToggle()}
                className={`min-w-[56px] h-8 rounded-full p-1 transition-colors cursor-pointer ${
                  settings.enabled ? 'bg-[#95BE7E]' : 'bg-[#3A3229]'
                }`}
                aria-label="Увімкнути або вимкнути сповіщення"
              >
                <div
                  className={`w-6 h-6 rounded-full bg-[#16130F] transition-transform ${
                    settings.enabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#A89F91]">
                Попереджати заздалегідь (за хвилин)
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[10, 15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateSettings({...settings, leadMinutes: m})}
                    className={`min-h-[42px] rounded-xl text-xs font-bold font-tabular transition-colors cursor-pointer ${
                      settings.leadMinutes === m
                        ? 'bg-[#F7D046] text-[#16130F]'
                        : 'bg-[#1A1612] text-[#CEC6BA] hover:bg-[#312921]'
                    }`}
                  >
                    {m} хв
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {[
                {key: 'notifyBeforeOff' as const, label: 'Попереджати перед відключенням'},
                {key: 'notifyBeforeOn' as const, label: 'Сповіщати перед появою світла'},
                {key: 'notifyScheduleChange' as const, label: 'Сповіщати про зміну графіка'},
                {key: 'soundEnabled' as const, label: 'Звуковий сигнал і вібрація'},
              ].map(({key, label}) => (
                <label
                  key={key}
                  className="flex items-center justify-between py-2 cursor-pointer text-sm text-[#CEC6BA]"
                >
                  <span className="flex items-center gap-2">
                    {key === 'soundEnabled' && <Volume2 className="w-4 h-4 text-[#A89F91]" />}
                    {label}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => onUpdateSettings({...settings, [key]: e.target.checked})}
                    className="w-5 h-5 accent-[#F7D046] rounded cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void onSendTest()}
              className="w-full min-h-[44px] rounded-2xl bg-[#2E271F] hover:bg-[#3A3127] text-[#F7D046] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <BellRing className="w-4 h-4" />
              Надіслати тестове сповіщення
            </button>
          </div>

          {/* Android PWA Installation */}
          <div className="rounded-2xl bg-[#262019] p-4 space-y-2.5 border border-white/5">
            <div className="text-sm font-bold text-[#F4EFE6]">Встановлення на Android (PWA)</div>
            {isInstalled ? (
              <p className="text-xs text-[#95BE7E]">
                Додаток уже встановлено в автономному режимі.
              </p>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={() => void onInstallPwa()}
                className="w-full min-h-[46px] rounded-2xl bg-[#F7D046] hover:bg-[#FCE068] text-[#16130F] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Встановити додаток на Android
              </button>
            ) : isIOS ? (
              <p className="text-xs text-[#B8B0A4]">
                На iPhone/iPad натисніть <strong>Поділитися</strong> у Safari та оберіть{' '}
                <strong>На початковий екран</strong>.
              </p>
            ) : (
              <p className="text-xs text-[#B8B0A4]">
                Відкрийте меню браузера Chrome на Android (⋮) та натисніть{' '}
                <strong>Додати на головний екран</strong> або <strong>Встановити додаток</strong>.
              </p>
            )}
          </div>

          {/* Official Data Sources */}
          <div className="rounded-2xl bg-[#262019] p-4 space-y-2 border border-white/5">
            <div className="text-xs font-bold text-[#A89F91]">Офіційні джерела даних</div>
            <div className="flex flex-col gap-2 text-xs">
              <a
                href="https://off.energy.mk.ua/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between text-[#CEC6BA] hover:text-[#F7D046]"
              >
                <span>АТ «Миколаївобленерго» (off.energy.mk.ua)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://info.dpem.mk.ua/off_graf.html"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between text-[#CEC6BA] hover:text-[#F7D046]"
              >
                <span>ДПЕМ ПрАТ «Атомсервіс» (info.dpem.mk.ua)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
