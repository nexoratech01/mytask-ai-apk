import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, Flame, Layers } from 'lucide-react';
import type { Task } from '../types/task';
import { buildLast7DaysCompletion } from '../utils/timeUtils';

interface AnalyticsScreenProps {
  tasks: Task[];
  onGoHome: () => void;
}

export const AnalyticsScreen: React.FC<AnalyticsScreenProps> = ({ tasks, onGoHome }) => {
  const summary = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const pending = tasks.filter((t) => t.status === 'Pending').length;
    const highPriority = tasks.filter(
      (t) => t.priority === 'High' && t.status === 'Pending',
    ).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    const byPriority = {
      High: tasks.filter((t) => t.priority === 'High').length,
      Medium: tasks.filter((t) => t.priority === 'Medium').length,
      Low: tasks.filter((t) => t.priority === 'Low').length,
    };

    const bars = buildLast7DaysCompletion(tasks);

    return { total, completed, pending, highPriority, rate, byPriority, bars };
  }, [tasks]);

  const highShare = summary.total ? Math.max(10, Math.round((summary.byPriority.High / summary.total) * 100)) : 25;
  const medShare = summary.total ? Math.max(10, Math.round((summary.byPriority.Medium / summary.total) * 100)) : 35;
  const lowShare = summary.total ? Math.max(10, Math.round((summary.byPriority.Low / summary.total) * 100)) : 25;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Analytics</h2>
          <p className="text-xs text-violet-200/70">
            Real-time task completion rate and priority balance
          </p>
        </div>
        <button
          onClick={onGoHome}
          className="min-h-[40px] rounded-xl border border-violet-400/25 bg-[#171128] px-3.5 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/20 transition-colors whitespace-nowrap shrink-0"
        >
          View Tasks
        </button>
      </div>

      {/* Multi-segment Analytics Card matching Screen 3 */}
      <section className="rounded-3xl border border-violet-400/20 bg-gradient-to-br from-[#1f1735] to-[#140f23] p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white">Performance Summary</h3>
          <span className="font-mono text-sm font-bold text-fuchsia-300 tabular-nums">
            {summary.rate}%
          </span>
        </div>

        {/* Multi-color segmented progress bar from reference screenshot */}
        <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-[#291f42] gap-1">
          <div
            className="h-full rounded-full bg-violet-400 transition-all"
            style={{ width: `${highShare}%` }}
            title="High Priority"
          />
          <div
            className="h-full rounded-full bg-cyan-400 transition-all"
            style={{ width: `${medShare}%` }}
            title="Medium Priority"
          />
          <div
            className="h-full rounded-full bg-lime-400 transition-all"
            style={{ width: `${lowShare}%` }}
            title="Low Priority"
          />
          <div
            className="h-full flex-1 rounded-full bg-amber-400/80"
            title="Completed Share"
          />
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-violet-200/70">
              <Layers className="h-3.5 w-3.5 text-violet-400" />
              <span>Total tasks</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
              {summary.total}
            </p>
          </div>

          <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-violet-200/70">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Completed</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
              {summary.completed}
            </p>
          </div>

          <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-violet-200/70">
              <BarChart3 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Ongoing tasks</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
              {summary.pending}
            </p>
          </div>

          <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-violet-200/70">
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              <span>Urgent pending</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-rose-300 tabular-nums">
              {summary.highPriority}
            </p>
          </div>
        </div>
      </section>

      {/* 7-Day Completion Activity */}
      <section className="rounded-3xl border border-violet-400/18 bg-[#171128] p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-sm font-bold text-white">7-Day Completion Activity</h3>
          <span className="text-xs text-violet-200/65">Daily completed tasks</span>
        </div>

        <div className="flex items-end justify-between gap-3 h-36 pt-4">
          {summary.bars.map((bar, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
              <span className="font-mono text-[11px] text-violet-200/80 tabular-nums">
                {bar.count}
              </span>
              <div className="w-full max-w-[34px] flex-1 flex items-end justify-center">
                <div
                  className="w-full rounded-t-xl rounded-b-md bg-gradient-to-t from-violet-600 via-purple-500 to-fuchsia-300 transition-all duration-300"
                  style={{ height: `${bar.pct}%` }}
                />
              </div>
              <span className="text-xs font-medium text-violet-300/70">{bar.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
