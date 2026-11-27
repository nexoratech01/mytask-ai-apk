import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  Clock,
  FileText,
  Mic,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Edit3,
  Video,
} from 'lucide-react';
import type { Task, UserProfile } from '../types/task';
import {
  buildLast7DaysCompletion,
  formatReadableDate,
  formatTimeRange,
  getLocalTodayStr,
} from '../utils/timeUtils';
import { AiBotIllustration } from './AiBotIllustration';

interface DashboardHomeProps {
  user: UserProfile;
  tasks: Task[];
  aiReport: string | null;
  aiReportLoading: boolean;
  onRefreshAiReport: () => void;
  onOpenNewTask: () => void;
  onOpenVoice: () => void;
  onEditTask: (task: Task) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onTriggerTestReminder: () => void;
  onSnoozeTask: (taskId: string, minutes: number) => void;
  onOpenCalendar: () => void;
  onOpenProfile?: () => void;
}

type FilterKey = 'All' | 'Pending' | 'High' | 'Completed';

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  user,
  tasks,
  aiReport,
  aiReportLoading,
  onRefreshAiReport,
  onOpenNewTask,
  onOpenVoice,
  onEditTask,
  onToggleTaskStatus,
  onDeleteTask,
  onTriggerTestReminder,
  onSnoozeTask,
  onOpenCalendar,
  onOpenProfile,
}) => {
  const [filter, setFilter] = useState<FilterKey>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayStr = getLocalTodayStr();

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const pending = tasks.filter((t) => t.status === 'Pending');
    const urgentToday = pending.filter(
      (t) => t.priority === 'High' && (!t.date || t.date <= todayStr),
    ).length;
    const activeReminders = pending.filter(
      (t) => t.reminderMinutes >= 0 && Boolean(t.date) && Boolean(t.time),
    ).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    const priorityChecklist = tasks
      .filter((t) => t.isPriorityChecklist || t.priority === 'High')
      .slice(0, 5);

    const bars = buildLast7DaysCompletion(tasks);

    return {
      total,
      completed,
      pendingCount: pending.length,
      urgentToday,
      activeReminders,
      pct,
      priorityChecklist,
      bars,
    };
  }, [tasks, todayStr]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (filter === 'Pending' && t.status !== 'Pending') return false;
        if (filter === 'Completed' && t.status !== 'Completed') return false;
        if (filter === 'High' && (t.priority !== 'High' || t.status !== 'Pending')) return false;
        if (q) {
          const haystack = `${t.title} ${t.category} ${t.location} ${t.notes}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Pending' ? -1 : 1;
        return (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99') ||
          (a.time || '99:99').localeCompare(b.time || '99:99');
      });
  }, [tasks, filter, searchQuery]);

  const greetingLabel = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const initials = useMemo(() => {
    return (
      user.name
        .split(' ')
        .map((s) => s[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'AI'
    );
  }, [user.name]);

  const todayDisplay = useMemo(() => {
    return new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  }, []);

  // SVG Ring Math for Completed card
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (ringCircumference * stats.pct) / 100;

  return (
    <div className="space-y-6">
      {/* Top Greeting Bar */}
      <header className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-3 min-w-0 text-left group"
          title="Edit profile & picture"
        >
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-violet-300/50 shadow-lg shadow-violet-600/30 group-hover:ring-fuchsia-300 transition-all"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-purple-700 text-sm font-extrabold text-white ring-2 ring-violet-300/40 shadow-lg shadow-violet-600/30 group-hover:ring-fuchsia-300 transition-all">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs text-violet-200/70">{greetingLabel}</p>
            <h1 className="truncate font-display text-base font-bold text-white">
              {user.name}
            </h1>
          </div>
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onOpenVoice}
            className="hidden sm:inline-flex min-h-[42px] items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="h-3.5 w-3.5 text-fuchsia-300" />
            Voice Task
          </button>

          <button
            onClick={onOpenNewTask}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/25 bg-[#1b142d] text-white hover:bg-violet-600/30 transition-colors"
            aria-label="Create new task"
            title="Create new task"
          >
            <Plus className="h-5 w-5" />
          </button>

          <button
            onClick={onTriggerTestReminder}
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/25 bg-[#1b142d] text-white hover:bg-violet-600/30 transition-colors"
            aria-label="Preview popup reminder banner"
            title="Preview popup reminder banner"
          >
            <Bell className="h-4.5 w-4.5" />
            {stats.activeReminders > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {stats.activeReminders}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Desktop 2-column Hero + Overview split, stacked cleanly on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Hero AI Analysis Card */}
        <section className="lg:col-span-6 rounded-3xl border border-violet-400/25 bg-gradient-to-br from-[#2d1c4d] via-[#1c1332] to-[#130e22] p-5 sm:p-6 shadow-[0_18px_45px_rgba(0,0,0,0.4)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-violet-100/90 tabular-nums">
              <CalendarDays className="h-4 w-4 text-violet-300" />
              <span>{todayDisplay}</span>
            </div>

            <button
              onClick={onRefreshAiReport}
              disabled={aiReportLoading}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-violet-300/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-white/15 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-fuchsia-300" />
              {aiReportLoading ? 'Analyzing…' : 'AI-Report'}
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-violet-200/80">
                Today&apos;s <span className="text-violet-300 font-semibold">AI</span> Analysis
              </p>
              <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold leading-snug text-white text-balance">
                You Have{' '}
                <span className="tabular-nums">{stats.urgentToday}</span>{' '}
                {stats.urgentToday === 1 ? 'Task' : 'Tasks'}{' '}
                <span className="text-fuchsia-300">Urgent</span> For Today.
              </h2>
              <p className="mt-2.5 text-xs sm:text-sm text-violet-200/75 leading-relaxed">
                {aiReport ||
                  'Click AI-Report for a live Gemini summary, or tap the glowing AI Orb to schedule by voice.'}
              </p>
            </div>

            <div className="shrink-0">
              <AiBotIllustration size={92} className="drop-shadow-[0_10px_24px_rgba(139,92,246,0.4)]" />
            </div>
          </div>
        </section>

        {/* Overview Bento Grid matching uploaded screenshot */}
        <section className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Priority Task Interactive Checklist */}
          <div className="rounded-3xl border border-violet-400/18 bg-[#171128] p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-white">Priority Task</h3>
              <span className="font-mono text-xs text-violet-300/70 tabular-nums">
                {stats.priorityChecklist.length}
              </span>
            </div>

            {stats.priorityChecklist.length === 0 ? (
              <p className="text-xs text-violet-200/60 py-6 text-center">
                Pin high-priority tasks here for quick daily tracking.
              </p>
            ) : (
              <div className="space-y-1.5">
                {stats.priorityChecklist.map((item) => {
                  const isDone = item.status === 'Completed';
                  return (
                    <button
                      key={item.id}
                      onClick={() => onToggleTaskStatus(item.id)}
                      className="group flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-white/5 transition-colors min-h-[40px]"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isDone
                            ? 'border-violet-400 bg-violet-500 text-white'
                            : 'border-violet-400/50 bg-transparent group-hover:border-violet-300'
                        }`}
                      >
                        {isDone && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span
                        className={`truncate text-xs font-medium ${
                          isDone ? 'line-through text-violet-300/45' : 'text-violet-100'
                        }`}
                      >
                        {item.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Stack: In Progress + Completed with 7-day bar chart */}
          <div className="grid grid-rows-[auto_1fr] gap-3.5">
            {/* In Progress Card */}
            <div className="rounded-3xl border border-violet-400/18 bg-[#171128] p-4 flex items-center gap-3.5">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10">
                <svg width="32" height="32" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="13" stroke="#2d2248" strokeWidth="3.5" fill="none" />
                  <circle
                    cx="18"
                    cy="18"
                    r="13"
                    stroke="#a3e635"
                    strokeWidth="3.5"
                    strokeDasharray="10 6"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </div>
              <div>
                <p className="font-display text-sm font-bold text-white">In Progress</p>
                <p className="mt-0.5 text-xs text-violet-200/70 tabular-nums">
                  {stats.pendingCount} {stats.pendingCount === 1 ? 'task' : 'tasks'}
                </p>
              </div>
            </div>

            {/* Completed Card with Ring + Mini Bar Chart */}
            <div className="rounded-3xl border border-violet-400/18 bg-[#171128] p-4 flex flex-col justify-between">
              <div className="flex items-center gap-3">
                <div className="relative h-12 w-12 shrink-0">
                  <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
                    <circle
                      cx="22"
                      cy="22"
                      r={ringRadius}
                      stroke="#2a2042"
                      strokeWidth="4.5"
                      fill="none"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r={ringRadius}
                      stroke="#a78bfa"
                      strokeWidth="4.5"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white tabular-nums">
                    {stats.pct}%
                  </span>
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-white">Completed</p>
                  <p className="text-xs text-violet-200/70 tabular-nums">
                    {stats.completed}/{stats.total} task
                  </p>
                </div>
              </div>

              {/* 7-day completion bar chart */}
              <div className="mt-3 flex items-end justify-between gap-2 pt-1" aria-label="7 day completion trend">
                {stats.bars.map((bar, idx) => (
                  <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                    <div className="w-full flex items-end justify-center h-10">
                      <div
                        className="w-2.5 sm:w-3 rounded-full bg-gradient-to-t from-violet-600 to-fuchsia-300 transition-all duration-300"
                        style={{ height: `${bar.pct}%` }}
                        title={`${bar.count} completed`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-violet-300/60">{bar.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* All Tasks Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-lg font-bold text-white">All Tasks</h3>
            <button
              onClick={onOpenCalendar}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-violet-300/80 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Open calendar view"
              title="Open calendar view"
            >
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-violet-300/60" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks…"
                className="w-full rounded-xl border border-violet-400/20 bg-[#161026] py-2 pl-8 pr-3 text-xs text-white placeholder:text-violet-300/45 focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Segmented Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Pending', 'High', 'Completed'] as FilterKey[]).map((key) => {
            const label =
              key === 'Pending' ? 'In Progress' : key === 'High' ? 'Urgent' : key;
            const active = filter === key;
            return (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/30'
                    : 'border border-violet-400/15 bg-[#171128] text-violet-200/75 hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Task Cards Grid */}
        {filteredTasks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-violet-400/25 bg-[#140f23]/60 p-8 text-center">
            <Sparkles className="mx-auto h-7 w-7 text-violet-400/70" />
            <p className="mt-2 text-sm font-semibold text-white">No tasks found</p>
            <p className="mt-1 text-xs text-violet-200/65">
              Speak a command with the AI Voice Orb or tap &ldquo;Create Task&rdquo;.
            </p>
            <div className="mt-4 flex justify-center gap-2.5">
              <button
                onClick={onOpenVoice}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white"
              >
                <Mic className="h-3.5 w-3.5" />
                Speak Task
              </button>
              <button
                onClick={onOpenNewTask}
                className="min-h-[40px] rounded-xl border border-violet-400/25 bg-white/5 px-4 py-2 text-xs font-semibold text-violet-100"
              >
                Add Manually
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTasks.map((task) => {
              const isDone = task.status === 'Completed';
              const isDeleting = confirmDeleteId === task.id;
              return (
                <article
                  key={task.id}
                  className={`rounded-3xl border border-violet-400/18 bg-gradient-to-br from-[#1d1533] to-[#140f22] p-4 transition-opacity ${
                    isDone ? 'opacity-60' : ''
                  }`}
                >
                  {/* Top metadata row: clean unboxed text with separators */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        task.priority === 'High'
                          ? 'text-rose-400'
                          : task.priority === 'Low'
                            ? 'text-emerald-400'
                            : 'text-violet-300'
                      }`}
                    >
                      {task.priority}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-sky-300/90">
                      <Video className="h-3.5 w-3.5" />
                      {task.category || 'Work'}
                    </span>
                  </div>

                  <h4
                    className={`mt-2.5 font-display text-base font-bold leading-snug ${
                      isDone ? 'line-through text-violet-200/55' : 'text-white'
                    }`}
                  >
                    {task.title}
                  </h4>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-violet-200/70 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-violet-400" />
                      {formatTimeRange(task.time, task.endTime)}
                    </span>
                    {task.date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Due: {formatReadableDate(task.date)}</span>
                      </>
                    )}
                    {task.reminderMinutes >= 0 && task.time && !isDone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-fuchsia-300/90">
                          <AlarmClock className="h-3 w-3" />
                          {task.reminderMinutes === 0
                            ? 'Alert on time'
                            : `${task.reminderMinutes}m early`}
                        </span>
                      </>
                    )}
                  </div>

                  {task.notes && (
                    <p className="mt-2 line-clamp-2 text-xs text-violet-200/60">
                      {task.notes}
                    </p>
                  )}

                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3">
                    <button
                      onClick={() => onToggleTaskStatus(task.id)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isDone
                          ? 'border border-violet-400/25 bg-white/5 text-violet-200'
                          : 'bg-violet-600/30 border border-violet-400/30 text-violet-100 hover:bg-violet-600/50'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isDone ? 'Reopen' : 'Complete'}
                    </button>

                    {!isDone && (
                      <button
                        onClick={() => onSnoozeTask(task.id, 5)}
                        className="min-h-[36px] rounded-xl px-2.5 py-1.5 text-xs font-medium text-violet-200/75 hover:bg-white/5 hover:text-white transition-colors whitespace-nowrap shrink-0"
                        title="Remind me in 5 minutes"
                      >
                        Remind +5m
                      </button>
                    )}

                    <button
                      onClick={() => onEditTask(task)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-violet-200/75 hover:bg-white/5 hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    {isDeleting ? (
                      <div className="ml-auto flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            onDeleteTask(task.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] rounded-xl bg-rose-500/20 border border-rose-400/40 px-2.5 py-1 text-xs font-semibold text-rose-200"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-xl px-2 py-1 text-xs text-violet-300/70"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(task.id)}
                        className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-300/80 hover:bg-rose-500/10 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0"
                        aria-label={`Delete ${task.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
