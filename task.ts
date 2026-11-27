export type TaskPriority = 'Low' | 'Medium' | 'High';
export type TaskStatus = 'Pending' | 'Completed' | 'Cancelled';
export type TaskCategory =
  | 'Zoom Meet'
  | 'Google Meet'
  | 'Work'
  | 'Personal'
  | 'Finance'
  | 'Health';

export interface Task {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  endTime?: string; // HH:mm
  location: string;
  category: TaskCategory | string;
  priority: TaskPriority;
  isPriorityChecklist: boolean;
  reminderMinutes: number; // -1 = disabled, 0 = at time, 5/15/30/60 = mins before
  notes: string;
  status: TaskStatus;
  snoozeUntil?: string | null;
  reminderDismissedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  reason: string;
  taskCount: number;
  completedCount: number;
  tasks: Task[];
}

export interface ReminderSettings {
  soundEnabled: boolean;
  browserNotifications: boolean;
  defaultLeadMinutes: number;
  autoDailyBackup: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
  planLabel: string;
  avatarUrl?: string;
  role?: string;
}

export type AppScreen = 'home' | 'calendar' | 'assistant' | 'analytics' | 'profile';

export interface VoiceParseResponse {
  ok: boolean;
  task: {
    title: string;
    date: string;
    time: string;
    endTime: string;
    location: string;
    category: string;
    priority: TaskPriority;
    reminderMinutes: number;
    isPriorityChecklist: boolean;
    notes: string;
  };
  autoCreate: boolean;
  needsClarification: boolean;
  clarificationQuestion: string;
  assistantReply: string;
}
