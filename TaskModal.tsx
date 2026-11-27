import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Task, TaskCategory, TaskPriority } from '../types/task';
import { getLocalTimeStr, getLocalTodayStr } from '../utils/timeUtils';

interface TaskModalProps {
  isOpen: boolean;
  editingTask: Task | null;
  defaultDate?: string;
  defaultLeadMinutes: number;
  onClose: () => void;
  onSave: (
    payload: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
    existingId?: string,
  ) => void;
}

const CATEGORIES: TaskCategory[] = [
  'Zoom Meet',
  'Google Meet',
  'Work',
  'Personal',
  'Finance',
  'Health',
];

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  editingTask,
  defaultDate,
  defaultLeadMinutes,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getLocalTodayStr());
  const [time, setTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<string>('Work');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [reminderMinutes, setReminderMinutes] = useState<number>(defaultLeadMinutes);
  const [isPriorityChecklist, setIsPriorityChecklist] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDate(editingTask.date || getLocalTodayStr());
      setTime(editingTask.time || '');
      setEndTime(editingTask.endTime || '');
      setLocation(editingTask.location || '');
      setCategory(editingTask.category || 'Work');
      setPriority(editingTask.priority || 'Medium');
      setReminderMinutes(editingTask.reminderMinutes ?? defaultLeadMinutes);
      setIsPriorityChecklist(Boolean(editingTask.isPriorityChecklist));
      setNotes(editingTask.notes || '');
    } else {
      const next = new Date();
      next.setMinutes(next.getMinutes() + 10);
      setTitle('');
      setDate(defaultDate || getLocalTodayStr());
      setTime(getLocalTimeStr(next));
      setEndTime('');
      setLocation('');
      setCategory('Work');
      setPriority('Medium');
      setReminderMinutes(defaultLeadMinutes);
      setIsPriorityChecklist(false);
      setNotes('');
    }
  }, [isOpen, editingTask, defaultDate, defaultLeadMinutes]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave(
      {
        title: title.trim(),
        date,
        time,
        endTime,
        location: location.trim(),
        category,
        priority,
        reminderMinutes,
        isPriorityChecklist,
        notes: notes.trim(),
        snoozeUntil: null,
        reminderDismissedAt: null,
      },
      editingTask?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl border border-violet-400/30 bg-[#171128] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="font-display text-lg font-bold text-white">
            {editingTask ? 'Edit Task' : 'Create New Task'}
          </h3>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-violet-200 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
              Task Title
            </label>
            <input
              type="text"
              required
              maxLength={250}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dashboard Design for Admin"
              className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3.5 py-2.5 text-sm text-white placeholder:text-violet-300/40 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white [color-scheme:dark] focus:border-violet-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Start Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white [color-scheme:dark] focus:border-violet-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white [color-scheme:dark] focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white focus:border-violet-400 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white focus:border-violet-400 focus:outline-none"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Popup Banner Reminder
              </label>
              <select
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white focus:border-violet-400 focus:outline-none"
              >
                <option value={0}>At scheduled time</option>
                <option value={5}>5 minutes before</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
                <option value={-1}>No reminder</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
                Location / Link
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Office or Meet link"
                className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3 py-2.5 text-xs text-white placeholder:text-violet-300/40 focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 pt-1 text-xs font-medium text-violet-100 cursor-pointer">
            <input
              type="checkbox"
              checked={isPriorityChecklist}
              onChange={(e) => setIsPriorityChecklist(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-500"
            />
            Pin to Home &ldquo;Priority Task&rdquo; checklist
          </label>

          <div>
            <label className="block text-xs font-semibold text-violet-200/80 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context…"
              className="w-full rounded-xl border border-violet-400/25 bg-[#0f0b1c] px-3.5 py-2 text-xs text-white placeholder:text-violet-300/40 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 hover:brightness-110 transition-all"
            >
              {editingTask ? 'Update Task' : 'Save Task & Reminder'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-violet-400/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-violet-200 hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
