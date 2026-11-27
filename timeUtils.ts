import type { Task } from '../types/task';

export function getLocalTodayStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalTimeStr(d: Date = new Date()): string {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTime12h(time?: string): string {
  if (!time) return '';
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimeRange(start?: string, end?: string): string {
  if (!start) return 'Anytime';
  if (!end) return formatTime12h(start);
  return `${formatTime12h(start)} - ${formatTime12h(end)}`;
}

export function formatReadableDate(dateStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
  });
}

export function formatFullDate(dateStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function getTaskReminderTriggerMs(task: Task): number | null {
  if (task.status !== 'Pending') return null;
  if (task.snoozeUntil) {
    const snoozeMs = Date.parse(task.snoozeUntil);
    if (!Number.isNaN(snoozeMs)) return snoozeMs;
  }
  if (task.reminderMinutes < 0 || !task.date || !task.time) return null;
  const due = new Date(`${task.date}T${task.time}:00`);
  if (Number.isNaN(due.getTime())) return null;
  return due.getTime() - task.reminderMinutes * 60 * 1000;
}

export function isTaskDueForReminder(task: Task, nowMs: number): boolean {
  if (task.status !== 'Pending') return false;
  const triggerMs = getTaskReminderTriggerMs(task);
  if (triggerMs === null) return false;
  if (nowMs < triggerMs) return false;
  // Don't fire reminders older than 12 hours unless explicitly snoozed recently
  if (!task.snoozeUntil && nowMs - triggerMs > 12 * 60 * 60 * 1000) return false;
  if (task.reminderDismissedAt) {
    const dismissedMs = Date.parse(task.reminderDismissedAt);
    if (!Number.isNaN(dismissedMs) && dismissedMs >= triggerMs) {
      return false;
    }
  }
  return true;
}

export function buildLast7DaysCompletion(tasks: Task[]): { label: string; count: number; pct: number }[] {
  const days: { label: string; dateStr: string; count: number }[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = getLocalTodayStr(d);
    const label = d.toLocaleDateString(undefined, { weekday: 'narrow' });
    const count = tasks.filter(
      (t) => t.status === 'Completed' && (t.date === dateStr || t.updatedAt.slice(0, 10) === dateStr),
    ).length;
    days.push({ label, dateStr, count });
  }
  const max = Math.max(3, ...days.map((d) => d.count));
  return days.map((d) => ({
    label: d.label,
    count: d.count,
    pct: Math.max(18, Math.round((d.count / max) * 100)),
  }));
}
