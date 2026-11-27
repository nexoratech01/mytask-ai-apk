import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Task } from '../types/task';
import { getTaskReminderTriggerMs } from './timeUtils';

const CHANNEL_ID = 'mytask_reminders_high';

function hashTaskIdToInt(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash % 2000000000) + 100;
}

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initNativeNotifications(
  onAction?: (taskId: string, actionId: string) => void,
): Promise<boolean> {
  if (!isNativeMobileApp()) return false;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return false;
    }

    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'MyTask AI Reminders',
      description: 'High-priority lock-screen task reminders and alarms',
      importance: 5, // High / Heads-up & lock-screen banner
      visibility: 1, // Public on lock screen
      vibration: true,
      lights: true,
      lightColor: '#A78BFA',
    });

    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: 'TASK_REMINDER_ACTIONS',
          actions: [
            { id: 'complete', title: 'Complete' },
            { id: 'snooze5', title: 'Snooze 5m' },
          ],
        },
      ],
    });

    if (onAction) {
      await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        const taskId = String(ev.notification.extra?.taskId || '');
        if (taskId) {
          onAction(taskId, ev.actionId);
        }
      });
    }

    return true;
  } catch {
    return false;
  }
}

export async function syncNativeTaskReminders(tasks: Task[]): Promise<void> {
  if (!isNativeMobileApp()) return;

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const nowMs = Date.now();
    const toSchedule = tasks
      .filter((t) => t.status === 'Pending')
      .map((t) => {
        const triggerMs = getTaskReminderTriggerMs(t);
        return { task: t, triggerMs };
      })
      .filter(
        (item): item is { task: Task; triggerMs: number } =>
          item.triggerMs !== null && item.triggerMs > nowMs + 1500,
      )
      .slice(0, 50);

    if (toSchedule.length === 0) return;

    await LocalNotifications.schedule({
      notifications: toSchedule.map(({ task, triggerMs }) => ({
        id: hashTaskIdToInt(task.id),
        title: `⏰ ${task.title}`,
        body: `${task.priority} Priority · ${task.time || 'Scheduled now'}${
          task.location ? ` · ${task.location}` : ''
        }`,
        channelId: CHANNEL_ID,
        actionTypeId: 'TASK_REMINDER_ACTIONS',
        extra: { taskId: task.id },
        schedule: {
          at: new Date(triggerMs),
          allowWhileIdle: true, // Fires even when mobile screen is locked / Doze mode
        },
      })),
    });
  } catch {
    // Ignore native scheduling failures gracefully
  }
}

export async function triggerNativeTestNotification(task: Task): Promise<void> {
  if (!isNativeMobileApp()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 999999,
          title: `⏰ ${task.title}`,
          body: `${task.priority} Priority · Lock-screen reminder preview`,
          channelId: CHANNEL_ID,
          actionTypeId: 'TASK_REMINDER_ACTIONS',
          extra: { taskId: task.id },
          schedule: {
            at: new Date(Date.now() + 1500),
            allowWhileIdle: true,
          },
        },
      ],
    });
  } catch {
    // ignore
  }
}
