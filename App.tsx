import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Download,
  Home,
  Mic,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  AppScreen,
  BackupSnapshot,
  ReminderSettings,
  Task,
  UserProfile,
} from './types/task';
import {
  getLocalTimeStr,
  getLocalTodayStr,
  isTaskDueForReminder,
} from './utils/timeUtils';
import { playReminderChime, sendBrowserNotification } from './utils/reminderSound';
import {
  initNativeNotifications,
  syncNativeTaskReminders,
  triggerNativeTestNotification,
} from './utils/nativeNotifications';
import { downloadAppsScriptZip } from './gas/downloadGasZip';
import { ReminderBanner } from './components/ReminderBanner';
import { DashboardHome } from './components/DashboardHome';
import { VoiceAssistantScreen } from './components/VoiceAssistantScreen';
import { CalendarScreen } from './components/CalendarScreen';
import { AnalyticsScreen } from './components/AnalyticsScreen';
import { ProfileAndBackupScreen } from './components/ProfileAndBackupScreen';
import { TaskModal } from './components/TaskModal';
import { GasSetupGuideModal } from './components/GasSetupGuideModal';

const STORAGE_KEYS = {
  TASKS: 'mytask_ai_tasks_v2',
  BACKUPS: 'mytask_ai_backups_v2',
  SETTINGS: 'mytask_ai_settings_v2',
  PROFILE: 'mytask_ai_profile_v2',
};

function createInitialTasks(): Task[] {
  const today = getLocalTodayStr();
  const nowIso = new Date().toISOString();
  const future = new Date(Date.now() + 25 * 60 * 1000);
  const futureTime = getLocalTimeStr(future);

  return [
    {
      id: 't-1',
      title: 'Dashboard Design for Admin',
      date: today,
      time: futureTime,
      endTime: '',
      location: 'Zoom Meeting Room',
      category: 'Zoom Meet',
      priority: 'High',
      isPriorityChecklist: true,
      reminderMinutes: 5,
      notes: 'Finalize dark-violet analytics widgets and mobile navigation bar.',
      status: 'Pending',
      snoozeUntil: null,
      reminderDismissedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 't-2',
      title: 'Design Assets Export',
      date: today,
      time: '11:30',
      endTime: '12:15',
      location: 'Figma Studio',
      category: 'Work',
      priority: 'High',
      isPriorityChecklist: true,
      reminderMinutes: 15,
      notes: 'Prepare SVG icons and mobile UI illustrations.',
      status: 'Completed',
      snoozeUntil: null,
      reminderDismissedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 't-3',
      title: 'HR Catch-Up Call',
      date: today,
      time: '14:00',
      endTime: '14:45',
      location: 'Google Meet',
      category: 'Google Meet',
      priority: 'Medium',
      isPriorityChecklist: true,
      reminderMinutes: 15,
      notes: 'Weekly sprint onboarding alignment.',
      status: 'Pending',
      snoozeUntil: null,
      reminderDismissedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 't-4',
      title: 'Marketing Huddle & Review',
      date: today,
      time: '16:30',
      endTime: '17:15',
      location: 'Google Meet',
      category: 'Google Meet',
      priority: 'Low',
      isPriorityChecklist: true,
      reminderMinutes: 5,
      notes: 'Review weekly launch metrics.',
      status: 'Pending',
      snoozeUntil: null,
      reminderDismissedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [tasks, setTasks] = useState<Task[]>(() =>
    loadJson<Task[]>(STORAGE_KEYS.TASKS, createInitialTasks()),
  );
  const [backups, setBackups] = useState<BackupSnapshot[]>(() =>
    loadJson<BackupSnapshot[]>(STORAGE_KEYS.BACKUPS, []),
  );
  const [settings, setSettings] = useState<ReminderSettings>(() =>
    loadJson<ReminderSettings>(STORAGE_KEYS.SETTINGS, {
      soundEnabled: true,
      browserNotifications: false,
      defaultLeadMinutes: 5,
      autoDailyBackup: true,
    }),
  );
  const [user, setUser] = useState<UserProfile>(() =>
    loadJson<UserProfile>(STORAGE_KEYS.PROFILE, {
      name: 'Alamin Hossain',
      email: 'workspace@mytask.ai',
      planLabel: 'Pro',
    }),
  );

  const [activeReminder, setActiveReminder] = useState<Task | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(undefined);
  const [guideOpen, setGuideOpen] = useState(false);

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiReportLoading, setAiReportLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Initialize Capacitor Native Lock-Screen Notifications when running inside APK
  useEffect(() => {
    void initNativeNotifications((taskId, actionId) => {
      if (actionId === 'complete') {
        handleCompleteReminder(taskId);
      } else if (actionId === 'snooze5') {
        handleSnoozeTask(taskId, 5);
      }
    });
  }, []);

  // Persist to localStorage and sync Android lock-screen alarms
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    void syncNativeTaskReminders(tasks);
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.BACKUPS, JSON.stringify(backups));
  }, [backups]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(user));
  }, [user]);

  // Continuous Popup Reminder Engine
  useEffect(() => {
    const check = () => {
      if (activeReminder) return;
      const nowMs = Date.now();
      const dueTask = tasks.find((t) => isTaskDueForReminder(t, nowMs));
      if (dueTask) {
        setActiveReminder(dueTask);
        if (settings.soundEnabled) {
          playReminderChime();
        }
        if (settings.browserNotifications) {
          void sendBrowserNotification(
            `Task Reminder: ${dueTask.title}`,
            `${dueTask.priority} Priority · ${dueTask.time || 'Due now'}`,
          );
        }
      }
    };

    check();
    const id = window.setInterval(check, 3000);
    return () => window.clearInterval(id);
  }, [tasks, activeReminder, settings.soundEnabled, settings.browserNotifications]);

  const handleCreateOrUpdateTask = (
    payload: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
    existingId?: string,
  ): Task => {
    const nowIso = new Date().toISOString();
    if (existingId) {
      let updatedTask: Task | null = null;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== existingId) return t;
          updatedTask = {
            ...t,
            ...payload,
            updatedAt: nowIso,
          };
          return updatedTask;
        }),
      );
      notify('Task updated.');
      return updatedTask!;
    }

    const created: Task = {
      ...payload,
      id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setTasks((prev) => [created, ...prev]);
    notify('Task & reminder saved.');
    return created;
  };

  const handleToggleStatus = (taskId: string) => {
    const nowIso = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: t.status === 'Completed' ? 'Pending' : 'Completed',
              snoozeUntil: null,
              updatedAt: nowIso,
            }
          : t,
      ),
    );
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (activeReminder?.id === taskId) {
      setActiveReminder(null);
    }
    notify('Task deleted.');
  };

  const handleSnoozeTask = (taskId: string, minutes: number) => {
    const snoozeIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    if (taskId === 'preview-sample') {
      setActiveReminder(null);
      notify(`Preview reminder snoozed for ${minutes} min.`);
      return;
    }
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              snoozeUntil: snoozeIso,
              reminderDismissedAt: null,
              updatedAt: new Date().toISOString(),
            }
          : t,
      ),
    );
    if (activeReminder?.id === taskId) {
      setActiveReminder(null);
    }
    notify(`Reminder snoozed for ${minutes} min.`);
  };

  const handleDismissReminder = (taskId: string) => {
    if (taskId !== 'preview-sample') {
      const nowIso = new Date().toISOString();
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, reminderDismissedAt: nowIso } : t,
        ),
      );
    }
    setActiveReminder(null);
  };

  const handleCompleteReminder = (taskId: string) => {
    if (taskId !== 'preview-sample') {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: 'Completed',
                snoozeUntil: null,
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
      notify('Task completed!');
    }
    setActiveReminder(null);
  };

  const handleTriggerTestReminder = () => {
    const candidate = tasks.find((t) => t.status === 'Pending') || {
      id: 'preview-sample',
      title: 'Dashboard Design for Admin',
      date: getLocalTodayStr(),
      time: getLocalTimeStr(),
      endTime: '',
      location: 'Zoom Meeting Room',
      category: 'Zoom Meet',
      priority: 'High' as const,
      isPriorityChecklist: true,
      reminderMinutes: 0,
      notes: 'Popup reminder banner preview.',
      status: 'Pending' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setActiveReminder(candidate);
    if (settings.soundEnabled) {
      playReminderChime();
    }
    void triggerNativeTestNotification(candidate);
  };

  const handleFetchAiReport = async () => {
    setAiReportLoading(true);
    try {
      const res = await fetch('/api/ai-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks }),
      });
      const data = (await res.json()) as { report?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to generate AI report.');
      setAiReport(data.report || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to generate AI report.', true);
    } finally {
      setAiReportLoading(false);
    }
  };

  const handleCreateBackup = (reason = 'Manual Snapshot') => {
    const snap: BackupSnapshot = {
      id: `BKP-${Date.now().toString(36).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      reason,
      taskCount: tasks.length,
      completedCount: tasks.filter((t) => t.status === 'Completed').length,
      tasks: structuredClone(tasks),
    };
    setBackups((prev) => [snap, ...prev].slice(0, 20));
    notify('Backup snapshot saved.');
  };

  const handleRestoreBackup = (snapshotId: string) => {
    const snap = backups.find((b) => b.id === snapshotId);
    if (!snap) return;
    setTasks(structuredClone(snap.tasks));
    notify(`Restored ${snap.taskCount} tasks from ${snap.id}.`);
  };

  const navItems: { id: AppScreen; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="h-5 w-5" /> },
    { id: 'calendar', label: 'Calendar', icon: <CalendarDays className="h-5 w-5" /> },
    { id: 'assistant', label: 'AI Voice', icon: <Mic className="h-5 w-5" /> },
    { id: 'analytics', label: 'Analytic', icon: <BarChart3 className="h-5 w-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" /> },
  ];

  return (
    <div className="app-canvas min-h-screen text-[#f6f3ff] flex flex-col lg:flex-row">
      {/* Screen Popup Reminder Banner */}
      <ReminderBanner
        task={activeReminder}
        onComplete={handleCompleteReminder}
        onSnooze={handleSnoozeTask}
        onDismiss={handleDismissReminder}
      />

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:justify-between border-r border-violet-400/15 bg-[#0e0a1a]/90 px-5 py-6 sticky top-0 h-screen">
        <div className="space-y-8">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-600/30">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              MyTask AI
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setScreen(item.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold transition-all ${
                    active
                      ? 'bg-violet-600/25 text-white border border-violet-400/30 shadow-[0_0_20px_rgba(139,92,246,0.2)]'
                      : 'text-violet-200/70 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <span className={active ? 'text-fuchsia-300' : 'text-violet-300/70'}>
                    {item.icon}
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Apps Script Export Quick Box in Desktop Sidebar */}
        <div className="rounded-2xl border border-violet-400/20 bg-[#171128] p-4 space-y-2.5">
          <p className="font-display text-xs font-bold text-white">
            Google Apps Script Export
          </p>
          <p className="text-[11px] text-violet-200/70 leading-relaxed">
            Run on script.google.com with private Google Sheet backup.
          </p>
          <button
            onClick={() => {
              void downloadAppsScriptZip();
              notify('Downloading MyTask-AI-AppsScript.zip');
            }}
            className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-2 text-xs font-bold text-white hover:brightness-110 transition-all"
          >
            <Download className="h-3.5 w-3.5" />
            Download ZIP
          </button>
          <button
            onClick={() => setGuideOpen(true)}
            className="flex w-full min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-violet-400/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-white/10 transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Setup Guide
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-10">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {screen === 'home' && (
            <DashboardHome
              user={user}
              tasks={tasks}
              aiReport={aiReport}
              aiReportLoading={aiReportLoading}
              onRefreshAiReport={() => void handleFetchAiReport()}
              onOpenNewTask={() => {
                setEditingTask(null);
                setModalDefaultDate(undefined);
                setTaskModalOpen(true);
              }}
              onOpenVoice={() => setScreen('assistant')}
              onEditTask={(t) => {
                setEditingTask(t);
                setTaskModalOpen(true);
              }}
              onToggleTaskStatus={handleToggleStatus}
              onDeleteTask={handleDeleteTask}
              onTriggerTestReminder={handleTriggerTestReminder}
              onSnoozeTask={handleSnoozeTask}
              onOpenCalendar={() => setScreen('calendar')}
              onOpenProfile={() => setScreen('profile')}
            />
          )}

          {screen === 'calendar' && (
            <CalendarScreen
              tasks={tasks}
              onAddTaskForDate={(dateStr) => {
                setEditingTask(null);
                setModalDefaultDate(dateStr);
                setTaskModalOpen(true);
              }}
              onToggleStatus={handleToggleStatus}
              onEditTask={(t) => {
                setEditingTask(t);
                setTaskModalOpen(true);
              }}
            />
          )}

          {screen === 'assistant' && (
            <VoiceAssistantScreen
              onBack={() => setScreen('home')}
              onTaskCreated={(payload) => handleCreateOrUpdateTask(payload)}
              onEditCreatedTask={(created) => {
                setEditingTask(created);
                setTaskModalOpen(true);
              }}
              onNotify={notify}
            />
          )}

          {screen === 'analytics' && (
            <AnalyticsScreen tasks={tasks} onGoHome={() => setScreen('home')} />
          )}

          {screen === 'profile' && (
            <ProfileAndBackupScreen
              user={user}
              onUpdateUser={setUser}
              tasks={tasks}
              backups={backups}
              settings={settings}
              onUpdateSettings={setSettings}
              onCreateBackup={handleCreateBackup}
              onRestoreBackup={handleRestoreBackup}
              onTestReminderBanner={handleTriggerTestReminder}
              onOpenSetupGuide={() => setGuideOpen(true)}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar with premium large glowing icons */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[76px] border-t border-violet-400/25 bg-[#0c0818]/95 backdrop-blur-2xl px-2 pb-[env(safe-area-inset-bottom)] flex items-center justify-around shadow-[0_-10px_35px_rgba(0,0,0,0.55)]"
        aria-label="Mobile navigation"
      >
        <button
          onClick={() => setScreen('home')}
          className={`flex min-w-[60px] min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
            screen === 'home' ? 'text-white' : 'text-violet-300/65 hover:text-violet-100'
          }`}
        >
          <span
            className={`flex h-9 w-11 items-center justify-center rounded-2xl transition-all ${
              screen === 'home'
                ? 'bg-gradient-to-br from-violet-500/35 to-fuchsia-500/25 text-white ring-1 ring-violet-300/40 shadow-[0_0_16px_rgba(167,139,250,0.4)]'
                : ''
            }`}
          >
            <Home className="h-[24px] w-[24px]" strokeWidth={2.2} />
          </span>
          <span>Home</span>
        </button>

        <button
          onClick={() => setScreen('calendar')}
          className={`flex min-w-[60px] min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
            screen === 'calendar' ? 'text-white' : 'text-violet-300/65 hover:text-violet-100'
          }`}
        >
          <span
            className={`flex h-9 w-11 items-center justify-center rounded-2xl transition-all ${
              screen === 'calendar'
                ? 'bg-gradient-to-br from-violet-500/35 to-fuchsia-500/25 text-white ring-1 ring-violet-300/40 shadow-[0_0_16px_rgba(167,139,250,0.4)]'
                : ''
            }`}
          >
            <CalendarDays className="h-[24px] w-[24px]" strokeWidth={2.2} />
          </span>
          <span>Calendar</span>
        </button>

        {/* Center Floating Glowing AI Voice Orb Button */}
        <button
          onClick={() => setScreen('assistant')}
          className="-mt-8 flex h-16 w-16 items-center justify-center rounded-full border-2 border-violet-300/80 bg-gradient-to-b from-violet-500 via-purple-700 to-[#1f1238] text-white shadow-[0_0_0_6px_rgba(167,139,250,0.18),0_0_32px_rgba(192,132,252,0.75)] active:scale-95 transition-transform"
          aria-label="Open AI Voice Assistant"
        >
          <Sparkles className="h-7 w-7" strokeWidth={2.2} />
        </button>

        <button
          onClick={() => setScreen('analytics')}
          className={`flex min-w-[60px] min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
            screen === 'analytics' ? 'text-white' : 'text-violet-300/65 hover:text-violet-100'
          }`}
        >
          <span
            className={`flex h-9 w-11 items-center justify-center rounded-2xl transition-all ${
              screen === 'analytics'
                ? 'bg-gradient-to-br from-violet-500/35 to-fuchsia-500/25 text-white ring-1 ring-violet-300/40 shadow-[0_0_16px_rgba(167,139,250,0.4)]'
                : ''
            }`}
          >
            <BarChart3 className="h-[24px] w-[24px]" strokeWidth={2.2} />
          </span>
          <span>Analytic</span>
        </button>

        <button
          onClick={() => setScreen('profile')}
          className={`flex min-w-[60px] min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
            screen === 'profile' ? 'text-white' : 'text-violet-300/65 hover:text-violet-100'
          }`}
        >
          <span
            className={`flex h-9 w-11 items-center justify-center rounded-2xl transition-all ${
              screen === 'profile'
                ? 'bg-gradient-to-br from-violet-500/35 to-fuchsia-500/25 text-white ring-1 ring-violet-300/40 shadow-[0_0_16px_rgba(167,139,250,0.4)]'
                : ''
            }`}
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-6 w-6 rounded-full object-cover ring-1 ring-violet-200/70"
              />
            ) : (
              <User className="h-[24px] w-[24px]" strokeWidth={2.2} />
            )}
          </span>
          <span>Profile</span>
        </button>
      </nav>

      {/* Modals */}
      <TaskModal
        isOpen={taskModalOpen}
        editingTask={editingTask}
        defaultDate={modalDefaultDate}
        defaultLeadMinutes={settings.defaultLeadMinutes}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleCreateOrUpdateTask}
      />

      <GasSetupGuideModal
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        onNotify={(msg) => notify(msg)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            toast.isError
              ? 'border-rose-400/40 bg-rose-950/90 text-rose-100'
              : 'border-violet-400/40 bg-[#22163b]/95 text-violet-100'
          }`}
          role="status"
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
