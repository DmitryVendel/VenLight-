import {useCallback, useEffect, useRef, useState} from 'react';
import type {NotificationSettings, SavedLocation, SchedulesApiResponse} from '../types/schedule';
import {buildTimelineIntervals, getKyivClock, statusLabelUk} from '../utils/scheduleMath';

export interface InAppAlert {
  id: string;
  title: string;
  body: string;
  time: string;
  kind: 'off' | 'on' | 'change' | 'test';
}

function playNotificationTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function useOutageNotifications(
  settings: NotificationSettings,
  activeLocation: SavedLocation,
  data: SchedulesApiResponse | null,
) {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  const [alerts, setAlerts] = useState<InAppAlert[]>([]);
  const firedKeysRef = useRef<Set<string>>(new Set());
  const prevScheduleSigRef = useRef<string | null>(null);

  const requestPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'denied' as NotificationPermission;
    const res = await Notification.requestPermission();
    setPermission(res);
    return res;
  }, []);

  const triggerNotification = useCallback(
    async (title: string, body: string, kind: InAppAlert['kind'], tag: string) => {
      const clock = getKyivClock();
      setAlerts((prev) => [
        {id: `${tag}-${Date.now()}`, title, body, time: clock.timeLabel, kind},
        ...prev.slice(0, 7),
      ]);

      if (settings.soundEnabled) {
        playNotificationTone();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate([160, 80, 160]);
        }
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg) {
              await reg.showNotification(title, {
                body,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                tag,
              });
              return;
            }
          }
          new Notification(title, {body, icon: '/pwa-192x192.png', tag});
        } catch {
          // Fallback to in-app alert banner already updated above
        }
      }
    },
    [settings.soundEnabled],
  );

  const sendTestNotification = useCallback(async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await requestPermission();
    }
    await triggerNotification(
      `VenLight · ${activeLocation.label} (${activeLocation.queue})`,
      `Тестове сповіщення: попередження за ${settings.leadMinutes} хв до зміни стану світла активні.`,
      'test',
      'lumika-test',
    );
  }, [activeLocation.label, activeLocation.queue, requestPermission, settings.leadMinutes, triggerNotification]);

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  useEffect(() => {
    if (!settings.enabled || !data) return;

    const sourceData = data.sources[activeLocation.source];
    const clock = getKyivClock();
    const todayDay = sourceData.days.find((d) => d.date === clock.dateStr) || sourceData.days[0];
    if (!todayDay) return;

    const slots = todayDay.queues[activeLocation.queue];
    if (!slots) return;

    const signature = `${activeLocation.id}:${todayDay.date}:${slots.join(',')}`;
    if (
      prevScheduleSigRef.current &&
      prevScheduleSigRef.current.startsWith(`${activeLocation.id}:${todayDay.date}:`) &&
      prevScheduleSigRef.current !== signature &&
      settings.notifyScheduleChange
    ) {
      void triggerNotification(
        `Оновлено графік · ${activeLocation.label} (${activeLocation.queue})`,
        `Змінився розклад відключень на ${todayDay.date}. Перевірте актуальні години.`,
        'change',
        `change-${todayDay.date}-${Date.now()}`,
      );
    }
    prevScheduleSigRef.current = signature;

    const checkTransitions = () => {
      const nowClock = getKyivClock();
      const intervals = buildTimelineIntervals(slots, nowClock.slotIndex);
      const currentIdx = intervals.findIndex((iv) => iv.isCurrent);
      if (currentIdx === -1) return;
      const current = intervals[currentIdx];
      const next = intervals[currentIdx + 1];
      if (!next) return;

      const minsUntilNext = current.endSlot * 30 - nowClock.totalMinutes;
      if (minsUntilNext > 0 && minsUntilNext <= settings.leadMinutes) {
        const key = `${todayDay.date}-${activeLocation.id}-${next.startSlot}-${next.status}`;
        if (firedKeysRef.current.has(key)) return;

        if ((next.status === 'OFF' || next.status === 'SWITCHING') && settings.notifyBeforeOff) {
          firedKeysRef.current.add(key);
          void triggerNotification(
            `${statusLabelUk(next.status)} через ${minsUntilNext} хв`,
            `${activeLocation.label} (Черга ${activeLocation.queue}): о ${next.startTime} очікується ${statusLabelUk(next.status).toLowerCase()} до ${next.endTime}.`,
            'off',
            key,
          );
        } else if (next.status === 'ON' && settings.notifyBeforeOn) {
          firedKeysRef.current.add(key);
          void triggerNotification(
            `Світло з'явиться через ${minsUntilNext} хв`,
            `${activeLocation.label} (Черга ${activeLocation.queue}): о ${next.startTime} подача електроенергії за графіком.`,
            'on',
            key,
          );
        }
      }
    };

    checkTransitions();
    const timer = setInterval(checkTransitions, 30000);
    return () => clearInterval(timer);
  }, [activeLocation, data, settings, triggerNotification]);

  return {
    permission,
    alerts,
    requestPermission,
    sendTestNotification,
    dismissAlert,
  };
}
