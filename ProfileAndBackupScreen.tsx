import React, { useRef, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  BookOpen,
  Camera,
  ChevronRight,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  BackupSnapshot,
  ReminderSettings,
  Task,
  UserProfile,
} from '../types/task';
import { downloadAppsScriptZip } from '../gas/downloadGasZip';

interface ProfileAndBackupScreenProps {
  user: UserProfile;
  onUpdateUser: (user: UserProfile) => void;
  tasks: Task[];
  backups: BackupSnapshot[];
  settings: ReminderSettings;
  onUpdateSettings: (next: ReminderSettings) => void;
  onCreateBackup: (reason?: string) => void;
  onRestoreBackup: (snapshotId: string) => void;
  onTestReminderBanner: () => void;
  onOpenSetupGuide: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ProfileAndBackupScreen: React.FC<ProfileAndBackupScreenProps> = ({
  user,
  onUpdateUser,
  tasks,
  backups,
  settings,
  onUpdateSettings,
  onCreateBackup,
  onRestoreBackup,
  onTestReminderBanner,
  onOpenSetupGuide,
  onNotify,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(user.name);
  const [draftEmail, setDraftEmail] = useState(user.email);
  const [draftRole, setDraftRole] = useState(user.role || 'Productive Workspace');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const pending = tasks.filter((t) => t.status === 'Pending').length;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const initials =
    user.name
      .split(' ')
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AI';

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please choose a JPG, PNG, or WEBP image.', true);
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onNotify('Please choose an image smaller than 8 MB.', true);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        onUpdateUser({ ...user, avatarUrl: dataUrl });
        onNotify('Profile picture updated!');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRequestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      onNotify('Browser notifications are not supported here; in-app popup banners are active!', true);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        onUpdateSettings({ ...settings, browserNotifications: true });
        onNotify('Browser notifications enabled!');
      } else {
        onUpdateSettings({ ...settings, browserNotifications: false });
        onNotify('In-app popup banner reminders remain active.');
      }
    } catch {
      onNotify('In-app popup banner reminders remain active.');
    }
  };

  const handleExportCsvForGoogleSheets = () => {
    const headers = [
      'TaskID',
      'Title',
      'Date',
      'Time',
      'EndTime',
      'Category',
      'Priority',
      'ReminderMinutes',
      'Status',
      'Location',
      'Notes',
    ];
    const rows = [
      headers.join(','),
      ...tasks.map((t) =>
        [
          t.id,
          t.title,
          t.date,
          t.time,
          t.endTime || '',
          t.category,
          t.priority,
          t.reminderMinutes,
          t.status,
          t.location,
          t.notes,
        ]
          .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
          .join(','),
      ),
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MyTask-AI-GoogleSheet-Backup-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Google Sheets CSV backup downloaded!');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      user,
      tasks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MyTask-AI-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('JSON backup exported!');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-bold text-white">Profile &amp; Sheet Backup</h2>
        <button
          onClick={onOpenSetupGuide}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-violet-400/25 bg-[#18122b] px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/20 transition-colors whitespace-nowrap shrink-0"
        >
          <BookOpen className="h-3.5 w-3.5 text-fuchsia-300" />
          Setup Guide
        </button>
      </div>

      {/* Profile Card matching Screen 3 */}
      <section className="rounded-3xl border border-violet-400/20 bg-gradient-to-br from-[#1f1735] to-[#140f23] p-5">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleAvatarFileChange}
          className="hidden"
          aria-label="Upload profile photo"
        />

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4">
          <div className="relative shrink-0">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover ring-2 ring-violet-300/55 shadow-lg shadow-violet-600/30"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-purple-700 text-lg font-extrabold text-white ring-2 ring-violet-300/45">
                {initials}
              </div>
            )}

            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-violet-300/50 bg-violet-600 text-white shadow-md hover:bg-violet-500 transition-colors"
              aria-label="Change profile picture"
              title="Change profile picture"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="min-w-0 flex-1">
            {editingProfile ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-xl border border-violet-400/30 bg-[#0e0a1a] px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                    placeholder="Your Full Name"
                  />
                  <input
                    type="email"
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    className="w-full rounded-xl border border-violet-400/30 bg-[#0e0a1a] px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                    placeholder="Email address"
                  />
                </div>
                <input
                  type="text"
                  value={draftRole}
                  onChange={(e) => setDraftRole(e.target.value)}
                  className="w-full rounded-xl border border-violet-400/30 bg-[#0e0a1a] px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                  placeholder="Role or workspace title (e.g. Project Lead)"
                />
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateUser({
                        ...user,
                        name: draftName.trim() || user.name,
                        email: draftEmail.trim() || user.email,
                        role: draftRole.trim() || 'Productive Workspace',
                      });
                      setEditingProfile(false);
                      onNotify('Profile updated.');
                    }}
                    className="min-h-[34px] rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-violet-500"
                  >
                    Save Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-violet-400/25 bg-white/5 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-white/10"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Upload Photo
                  </button>
                  {user.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateUser({ ...user, avatarUrl: undefined });
                        onNotify('Profile picture removed.');
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove Photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="min-h-[34px] rounded-xl px-2.5 py-1.5 text-xs text-violet-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <h3 className="truncate font-display text-base font-bold text-white">
                    {user.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(user.name);
                      setDraftEmail(user.email);
                      setDraftRole(user.role || 'Productive Workspace');
                      setEditingProfile(true);
                    }}
                    className="rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/20 hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Edit Profile
                  </button>
                </div>
                <p className="mt-0.5 truncate text-xs text-violet-200/75">{user.email}</p>
                {user.role && (
                  <p className="mt-0.5 truncate text-[11px] text-fuchsia-300/85">{user.role}</p>
                )}
              </>
            )}
          </div>
          <span className="rounded-xl bg-violet-600/80 px-3 py-1 text-xs font-bold text-white shrink-0">
            {user.planLabel}
          </span>
        </div>

        {/* Analytics mini bar matching Screen 3 */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Analytics</span>
            <span className="text-violet-200/70">Workspace totals</span>
          </div>
          <div className="mt-2.5 flex h-2 gap-1 rounded-full overflow-hidden bg-[#281e40]">
            <div className="h-full flex-1 bg-violet-400 rounded-full" />
            <div className="h-full w-1/5 bg-cyan-400 rounded-full" />
            <div className="h-full w-1/4 bg-lime-400 rounded-full" />
            <div className="h-full w-1/6 bg-amber-300 rounded-full" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-violet-200/70">Total tasks</span>
              <span className="font-mono font-bold text-white">{total}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-violet-200/70">Performance</span>
              <span className="font-mono font-bold text-white">{rate}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-violet-200/70">Ongoing tasks</span>
              <span className="font-mono font-bold text-white">{pending}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-violet-200/70">Completed</span>
              <span className="font-mono font-bold text-white">{completed}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Google Apps Script ZIP + Deployment Card */}
      <section className="rounded-3xl border border-fuchsia-400/25 bg-gradient-to-br from-[#271744] via-[#1a1230] to-[#130e22] p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Google Apps Script Package (.ZIP)
            </h3>
            <p className="mt-1 text-xs text-violet-200/75 leading-relaxed">
              Includes the upgraded <code className="font-mono text-fuchsia-300">Code.gs</code>,{' '}
              <code className="font-mono text-fuchsia-300">Index.html</code>,{' '}
              <code className="font-mono text-fuchsia-300">appsscript.json</code>, and{' '}
              <code className="font-mono text-fuchsia-300">SETUP_GUIDE.md</code> with Google Sheet backup &amp; daily auto-backup trigger.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => {
              void downloadAppsScriptZip();
              onNotify('Downloading MyTask-AI-AppsScript.zip');
            }}
            className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-600/25 hover:brightness-110 transition-all whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Download Apps Script ZIP
          </button>

          <button
            onClick={onOpenSetupGuide}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-violet-400/25 bg-white/5 px-4 py-2.5 text-xs font-semibold text-violet-100 hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            How to Run + Sheet Backup
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Android APK Builder Project Card (with Lock-Screen Local Notifications + Cloud GitHub Actions APK Build) */}
      <section className="rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#142338] via-[#171630] to-[#130e22] p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-cyan-300" />
              <h3 className="font-display text-base font-bold text-white">
                Android APK Builder Project (.ZIP)
              </h3>
            </div>
            <p className="mt-1 text-xs text-violet-200/80 leading-relaxed">
              Includes Capacitor + <code className="font-mono text-cyan-300">@capacitor/local-notifications</code> + Android lock-screen alarm permissions + a 1-click GitHub Actions Cloud APK builder (<code className="font-mono text-cyan-300">.github/workflows/build-apk.yml</code>) so you can generate <code className="font-mono text-cyan-300">app-debug.apk</code> without Android Studio.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href="/MyTask-AI-APK-Builder.zip"
            download="MyTask-AI-APK-Builder.zip"
            onClick={() => onNotify('Downloading MyTask-AI-APK-Builder.zip')}
            className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Download APK Builder ZIP
          </a>
        </div>
      </section>

      {/* Two-Column Settings: Reminders & Google Sheet Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Popup Reminder Settings */}
        <section className="rounded-3xl border border-violet-400/18 bg-[#171128] p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-white">
            Reminder &amp; Popup Banner Settings
          </h3>

          <div className="divide-y divide-white/5 text-xs">
            <div className="flex items-center justify-between py-3 gap-3">
              <div className="flex items-center gap-2.5">
                <Volume2 className="h-4 w-4 text-violet-400" />
                <div>
                  <p className="font-semibold text-white">Popup Sound Chime</p>
                  <p className="text-[11px] text-violet-200/60">Play gentle tone when banner drops</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, soundEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-violet-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between py-3 gap-3">
              <div className="flex items-center gap-2.5">
                <BellRing className="h-4 w-4 text-fuchsia-400" />
                <div>
                  <p className="font-semibold text-white">Browser Notifications</p>
                  <p className="text-[11px] text-violet-200/60">Desktop/mobile OS alert when permitted</p>
                </div>
              </div>
              <button
                onClick={() => void handleRequestNotificationPermission()}
                className="rounded-lg border border-violet-400/25 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-violet-100 hover:bg-white/10"
              >
                {settings.browserNotifications ? 'Enabled' : 'Enable'}
              </button>
            </div>

            <div className="flex items-center justify-between py-3 gap-3">
              <div className="flex items-center gap-2.5">
                <AlarmClock className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="font-semibold text-white">Default Lead Time</p>
                  <p className="text-[11px] text-violet-200/60">Pre-alert timing for new tasks</p>
                </div>
              </div>
              <select
                value={settings.defaultLeadMinutes}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultLeadMinutes: Number(e.target.value),
                  })
                }
                className="rounded-lg border border-violet-400/25 bg-[#0f0b1c] px-2.5 py-1.5 text-[11px] text-white"
              >
                <option value={0}>At task time</option>
                <option value={5}>5m before</option>
                <option value={15}>15m before</option>
                <option value={30}>30m before</option>
              </select>
            </div>
          </div>

          <button
            onClick={onTestReminderBanner}
            className="w-full min-h-[42px] rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 px-4 py-2 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition-colors"
          >
            Preview Popup Reminder Banner Now
          </button>
        </section>

        {/* Google Sheet Backup & Snapshots */}
        <section className="rounded-3xl border border-violet-400/18 bg-[#171128] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              Sheet Backup &amp; Restore
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Protected
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onCreateBackup('Manual Snapshot')}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
            >
              <History className="h-3.5 w-3.5" />
              Save Snapshot
            </button>

            <button
              onClick={handleExportCsvForGoogleSheets}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Sheets CSV
            </button>

            <button
              onClick={handleExportJson}
              className="min-h-[40px] rounded-xl border border-violet-400/20 bg-white/5 px-3 py-2 text-xs font-semibold text-violet-100 hover:bg-white/10 transition-colors"
            >
              JSON
            </button>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {backups.length === 0 ? (
              <p className="text-xs text-violet-200/60 py-3">
                No snapshots yet. Click &ldquo;Save Snapshot&rdquo; to archive your current tasks.
              </p>
            ) : (
              backups.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {snap.reason} · {snap.taskCount} tasks
                    </p>
                    <p className="font-mono text-[10px] text-violet-200/60 tabular-nums">
                      {new Date(snap.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <button
                    onClick={() => onRestoreBackup(snap.id)}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/25 transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
