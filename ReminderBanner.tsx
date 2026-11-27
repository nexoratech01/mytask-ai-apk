import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlarmClock, Check, Clock, MapPin, X } from 'lucide-react';
import type { Task } from '../types/task';
import { formatTimeRange } from '../utils/timeUtils';

interface ReminderBannerProps {
  task: Task | null;
  onComplete: (taskId: string) => void;
  onSnooze: (taskId: string, minutes: number) => void;
  onDismiss: (taskId: string) => void;
}

export const ReminderBanner: React.FC<ReminderBannerProps> = ({
  task,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  return (
    <AnimatePresence>
      {task && (
        <motion.div
          key={task.id}
          initial={{ opacity: 0, y: -90, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -90, scale: 0.96 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,500px)] rounded-2xl border border-violet-400/40 bg-[#1c1333]/95 backdrop-blur-xl p-4 shadow-[0_24px_64px_rgba(0,0,0,0.75),0_0_36px_rgba(167,139,250,0.28)]"
          role="alert"
          aria-live="assertive"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-fuchsia-300">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <AlarmClock className="h-4 w-4" />
              </span>
              <span>Task Reminder</span>
              <span className="text-violet-300/60" aria-hidden="true">·</span>
              <span
                className={
                  task.priority === 'High'
                    ? 'text-rose-300'
                    : task.priority === 'Low'
                      ? 'text-emerald-300'
                      : 'text-violet-300'
                }
              >
                {task.priority} Priority
              </span>
            </div>
            <button
              onClick={() => onDismiss(task.id)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-violet-300/70 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Dismiss reminder"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h4 className="mt-2 font-display text-base font-bold text-white leading-snug">
            {task.title}
          </h4>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-violet-200/80 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-violet-400" />
              {formatTimeRange(task.time, task.endTime)}
            </span>
            {task.date && (
              <>
                <span aria-hidden="true">·</span>
                <span>{task.date}</span>
              </>
            )}
            {(task.location || task.category) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-cyan-300" />
                  {task.location || task.category}
                </span>
              </>
            )}
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onComplete(task.id)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/25 hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Complete
            </button>
            <button
              onClick={() => onSnooze(task.id, 5)}
              className="min-h-[38px] rounded-xl border border-violet-400/25 bg-white/5 px-3 py-2 text-xs font-semibold text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Snooze 5m
            </button>
            <button
              onClick={() => onSnooze(task.id, 15)}
              className="min-h-[38px] rounded-xl border border-violet-400/25 bg-white/5 px-3 py-2 text-xs font-semibold text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              15m
            </button>
            <button
              onClick={() => onDismiss(task.id)}
              className="ml-auto min-h-[38px] rounded-xl px-3 py-2 text-xs font-medium text-violet-300/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
