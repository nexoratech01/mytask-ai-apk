import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, Plus, Video } from 'lucide-react';
import type { Task } from '../types/task';
import { formatFullDate, formatTimeRange, getLocalTodayStr } from '../utils/timeUtils';

interface CalendarScreenProps {
  tasks: Task[];
  onAddTaskForDate: (date: string) => void;
  onToggleStatus: (taskId: string) => void;
  onEditTask: (task: Task) => void;
}

export const CalendarScreen: React.FC<CalendarScreenProps> = ({
  tasks,
  onAddTaskForDate,
  onToggleStatus,
  onEditTask,
}) => {
  const todayStr = getLocalTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>('ALL');

  const weekStrip = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(base);
      d.setDate(base.getDate() + idx);
      const dateStr = getLocalTodayStr(d);
      const count = tasks.filter((t) => t.date === dateStr && t.status === 'Pending').length;
      return {
        dateStr,
        dayShort: d.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNum: d.getDate(),
        count,
      };
    });
  }, [tasks]);

  const grouped = useMemo(() => {
    const list =
      selectedDate === 'ALL'
        ? tasks.slice()
        : tasks.filter((t) => t.date === selectedDate);

    const dated = list
      .filter((t) => Boolean(t.date))
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const undated = selectedDate === 'ALL' ? list.filter((t) => !t.date) : [];

    const map = new Map<string, Task[]>();
    dated.forEach((t) => {
      const arr = map.get(t.date) || [];
      arr.push(t);
      map.set(t.date, arr);
    });
    if (undated.length > 0) {
      map.set('UNSCHEDULED', undated);
    }
    return Array.from(map.entries());
  }, [tasks, selectedDate]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Calendar &amp; Planner</h2>
          <p className="text-xs text-violet-200/70">
            Track upcoming tasks and scheduled reminders by day
          </p>
        </div>
        <button
          onClick={() => onAddTaskForDate(selectedDate === 'ALL' ? todayStr : selectedDate)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Schedule
        </button>
      </div>

      {/* Horizontal Date Scroller */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setSelectedDate('ALL')}
          className={`flex min-h-[58px] min-w-[64px] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors ${
            selectedDate === 'ALL'
              ? 'border-violet-400 bg-violet-600 text-white shadow-lg shadow-violet-600/25'
              : 'border-violet-400/18 bg-[#171128] text-violet-200/75 hover:text-white'
          }`}
        >
          <CalendarDays className="h-4 w-4 mb-1" />
          <span>All</span>
        </button>

        {weekStrip.map((day) => {
          const active = selectedDate === day.dateStr;
          return (
            <button
              key={day.dateStr}
              onClick={() => setSelectedDate(day.dateStr)}
              className={`flex min-h-[58px] min-w-[58px] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-colors ${
                active
                  ? 'border-violet-400 bg-violet-600 text-white shadow-lg shadow-violet-600/25'
                  : 'border-violet-400/18 bg-[#171128] text-violet-200/75 hover:text-white'
              }`}
            >
              <span className="text-[10px] font-medium opacity-80">{day.dayShort}</span>
              <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">{day.dayNum}</span>
              {day.count > 0 && (
                <span className="mt-0.5 text-[9px] font-semibold text-fuchsia-300 tabular-nums">
                  {day.count} due
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Grouped Schedule */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-violet-400/25 bg-[#140f23]/60 p-8 text-center">
          <p className="text-sm font-semibold text-white">No tasks on this day</p>
          <p className="mt-1 text-xs text-violet-200/65">
            Tap Schedule to add a task with a popup reminder.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dateKey, items]) => (
            <div key={dateKey} className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-violet-300">
                <span>
                  {dateKey === 'UNSCHEDULED'
                    ? 'Unscheduled'
                    : dateKey === todayStr
                      ? `Today · ${formatFullDate(dateKey)}`
                      : formatFullDate(dateKey)}
                </span>
                <span className="font-mono text-violet-300/60 tabular-nums">
                  {items.length} {items.length === 1 ? 'task' : 'tasks'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {items.map((t) => {
                  const isDone = t.status === 'Completed';
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border border-violet-400/18 bg-[#171128] p-3.5 ${
                        isDone ? 'opacity-55' : ''
                      }`}
                    >
                      <button
                        onClick={() => onToggleStatus(t.id)}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isDone
                            ? 'border-violet-400 bg-violet-500 text-white'
                            : 'border-violet-400/45 hover:border-violet-300'
                        }`}
                        aria-label={`Mark ${t.title} as ${isDone ? 'pending' : 'completed'}`}
                      >
                        {isDone && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        onClick={() => onEditTask(t)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`truncate font-display text-sm font-bold ${
                            isDone ? 'line-through text-violet-200/60' : 'text-white'
                          }`}
                        >
                          {t.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-violet-200/70 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-violet-400" />
                            {formatTimeRange(t.time, t.endTime)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Video className="h-3 w-3 text-sky-300" />
                            {t.category}
                          </span>
                        </div>
                      </button>

                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          t.priority === 'High'
                            ? 'text-rose-400'
                            : t.priority === 'Low'
                              ? 'text-emerald-400'
                              : 'text-violet-300'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
