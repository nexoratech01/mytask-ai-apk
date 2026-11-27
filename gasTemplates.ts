export const GAS_APPSSCRIPT_JSON = `{
  "timeZone": "Asia/Karachi",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/script.scriptapp"
  ]
}
`;

export const GAS_CODE_GS = `/**
 * MyTask AI — Complete Google Apps Script Backend
 * Features:
 *  - Private per-user Google Sheet database ("MyTask AI — <email>")
 *  - Automatic & manual Google Sheet Backup ("Backup_History" + Drive folder)
 *  - Gemini Voice Task & Reminder Parser (Urdu, Roman Urdu, English)
 *  - Daily AI Urgent Task Briefing
 *
 * Setup: Add GEMINI_API_KEY in Project Settings > Script Properties.
 */

const APP = {
  NAME: 'MyTask AI',
  VERSION: '2.0.0',
  MODEL: 'gemini-2.5-flash',
  TASKS_SHEET: 'Tasks',
  BACKUP_SHEET: 'Backup_History',
  BACKUP_FOLDER: 'MyTask AI Backups',
  HEADERS: [
    'TaskID',
    'Title',
    'TaskDate',
    'TaskTime',
    'EndTime',
    'Location',
    'Category',
    'Priority',
    'IsPriorityChecklist',
    'ReminderMinutes',
    'Notes',
    'Status',
    'PhotoURL',
    'SnoozeUntil',
    'CreatedAt',
    'UpdatedAt'
  ],
  BACKUP_HEADERS: ['BackupID', 'CreatedAt', 'Reason', 'TaskCount', 'CompletedCount', 'DriveBackupURL', 'PayloadJSON']
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP.NAME + ' — Voice Task & Reminder Studio')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Initial app bootstrap. Deploy as: Execute as User accessing the web app. */
function getBootstrap() {
  const user = getCurrentUser_();
  const ss = getUserDatabase_(user.email);
  let savedProfile = {};
  try {
    const raw = PropertiesService.getUserProperties().getProperty('MYTASK_PROFILE');
    if (raw) savedProfile = JSON.parse(raw);
  } catch (e) {}

  return {
    appName: APP.NAME,
    version: APP.VERSION,
    user: {
      email: user.email,
      name: savedProfile.name || formatDisplayName_(user.email),
      role: savedProfile.role || 'Pro Workspace',
      avatarUrl: savedProfile.avatarUrl || ''
    },
    sheetUrl: ss.getUrl(),
    tasks: readTasks_(ss),
    backups: readBackups_(ss),
    hasAutoBackup: hasDailyBackupTrigger_(),
    timezone: Session.getScriptTimeZone() || 'Asia/Karachi'
  };
}

/** Saves per-user display name, role, and optional resized avatar data URL. */
function saveUserProfile(profile) {
  const user = getCurrentUser_();
  const clean = {
    name: String((profile && profile.name) || formatDisplayName_(user.email)).trim().slice(0, 80),
    role: String((profile && profile.role) || 'Pro Workspace').trim().slice(0, 80),
    avatarUrl: String((profile && profile.avatarUrl) || '')
  };
  if (clean.avatarUrl.length > 250000) {
    throw new Error('Profile image is too large. Please pick a smaller photo.');
  }
  PropertiesService.getUserProperties().setProperty('MYTASK_PROFILE', JSON.stringify(clean));
  return {
    ok: true,
    user: {
      email: user.email,
      name: clean.name,
      role: clean.role,
      avatarUrl: clean.avatarUrl
    }
  };
}

function saveTask(task) {
  const user = getCurrentUser_();
  const ss = getUserDatabase_(user.email);
  if (!task || !String(task.title || '').trim()) {
    throw new Error('Task title is required.');
  }

  const now = new Date();
  const id = String(task.id || Utilities.getUuid());
  const sheet = ss.getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  let row = -1;

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === id) {
      row = i + 1;
      break;
    }
  }

  const existing = row > 0 ? values[row - 1] : null;
  const priority = ['Low', 'Medium', 'High'].includes(task.priority) ? task.priority : 'Medium';
  const status = existing ? String(existing[11] || 'Pending') : (['Pending', 'Completed', 'Cancelled'].includes(task.status) ? task.status : 'Pending');

  const record = [
    id,
    String(task.title).trim().slice(0, 250),
    String(task.date || ''),
    String(task.time || ''),
    String(task.endTime || ''),
    String(task.location || '').slice(0, 500),
    String(task.category || 'Work').slice(0, 80),
    priority,
    Boolean(task.isPriorityChecklist),
    task.reminderMinutes === undefined || task.reminderMinutes === null ? 5 : Number(task.reminderMinutes),
    String(task.notes || '').slice(0, 2000),
    status,
    String(task.photoUrl || (existing ? existing[12] : '') || ''),
    String(task.snoozeUntil || ''),
    existing ? existing[14] : now,
    now
  ];

  if (row > 0) {
    sheet.getRange(row, 1, 1, record.length).setValues([record]);
  } else {
    sheet.appendRow(record);
  }

  return { ok: true, task: recordToTask_(record) };
}

function setTaskStatus(id, status) {
  const user = getCurrentUser_();
  if (!['Pending', 'Completed', 'Cancelled'].includes(status)) {
    throw new Error('Invalid task status.');
  }
  const sheet = getUserDatabase_(user.email).getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.getRange(i + 1, 12).setValue(status);
      if (status === 'Completed') {
        sheet.getRange(i + 1, 14).setValue('');
      }
      sheet.getRange(i + 1, 16).setValue(new Date());
      return { ok: true };
    }
  }
  throw new Error('Task not found.');
}

function togglePriorityChecklist(id, isChecked) {
  const user = getCurrentUser_();
  const sheet = getUserDatabase_(user.email).getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.getRange(i + 1, 12).setValue(isChecked ? 'Completed' : 'Pending');
      sheet.getRange(i + 1, 16).setValue(new Date());
      return { ok: true };
    }
  }
  throw new Error('Task not found.');
}

function snoozeTask(id, minutes) {
  const user = getCurrentUser_();
  const mins = Math.max(1, Math.min(180, Number(minutes) || 5));
  const snoozeUntil = new Date(Date.now() + mins * 60 * 1000).toISOString();
  const sheet = getUserDatabase_(user.email).getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.getRange(i + 1, 14).setValue(snoozeUntil);
      sheet.getRange(i + 1, 16).setValue(new Date());
      return { ok: true, snoozeUntil: snoozeUntil };
    }
  }
  throw new Error('Task not found.');
}

function deleteTask(id) {
  const user = getCurrentUser_();
  const sheet = getUserDatabase_(user.email).getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return { ok: true };
    }
  }
  throw new Error('Task not found.');
}

/** Uploads an optional image to the signed-in user's Drive. */
function uploadTaskPhoto(dataUrl, fileName) {
  getCurrentUser_();
  if (!dataUrl || dataUrl.length > 5 * 1024 * 1024) {
    throw new Error('Image is missing or too large (max 5 MB).');
  }
  const match = String(dataUrl).match(/^data:(image\\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) throw new Error('Only JPG, PNG and WEBP images are supported.');
  const bytes = Utilities.base64Decode(match[2]);
  const blob = Utilities.newBlob(bytes, match[1], String(fileName || 'task-photo').slice(0, 100));
  const file = DriveApp.createFile(blob);
  return { ok: true, url: file.getUrl(), fileId: file.getId() };
}

/** Natural language voice parser (Urdu, Roman Urdu, English) via Gemini. */
function parseVoiceCommand(transcript) {
  getCurrentUser_();
  const text = String(transcript || '').trim();
  if (!text) throw new Error('Voice command is empty.');
  if (text.length > 2000) throw new Error('Please keep the command under 2,000 characters.');

  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) {
    throw new Error('GEMINI_API_KEY is missing. Add it in Apps Script > Project Settings > Script Properties.');
  }

  const tz = Session.getScriptTimeZone() || 'Asia/Karachi';
  const now = new Date();
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const currentTime = Utilities.formatDate(now, tz, 'HH:mm');

  const prompt = [
    'You are the AI voice task & reminder scheduler for MyTask AI.',
    'Understand Urdu, Roman Urdu, English, and mixed-language commands.',
    'Current date is ' + today + ', current local time is ' + currentTime + ' (' + tz + ').',
    'Resolve relative dates/times like "today", "aaj", "kal", "tomorrow", "subah", "shaam", "in 10 minutes", "abhi 2 minute baad".',
    'If the user asks to set a reminder or speak a task, set autoCreate to true.',
    'Return ONLY valid JSON with these exact keys:',
    '{"title":"string","date":"YYYY-MM-DD","time":"HH:mm or empty","endTime":"HH:mm or empty","location":"string or empty","category":"Zoom Meet|Google Meet|Work|Personal|Finance|Health","priority":"Low|Medium|High","isPriorityChecklist":true,"reminderMinutes":5,"notes":"string","autoCreate":true,"needsClarification":false,"clarificationQuestion":"","assistantReply":"short friendly confirmation"}',
    'User voice transcript: ' + text
  ].join('\\n');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(APP.MODEL) + ':generateContent?key=' + encodeURIComponent(key);

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    })
  });

  const status = response.getResponseCode();
  const body = response.getContentText();
  if (status < 200 || status >= 300) {
    throw new Error('Gemini API error (' + status + '): ' + body.slice(0, 400));
  }

  const parsed = JSON.parse(body);
  const output = parsed.candidates?.[0]?.content?.parts?.map(function(p) { return p.text || ''; }).join('') || '';
  const clean = output.replace(/^\`\`\`(?:json)?\\s*/i, '').replace(/\\s*\`\`\`$/, '').trim();
  const task = JSON.parse(clean);

  return {
    ok: true,
    task: {
      title: String(task.title || text.slice(0, 80)),
      date: String(task.date || today),
      time: String(task.time || ''),
      endTime: String(task.endTime || ''),
      location: String(task.location || ''),
      category: String(task.category || 'Work'),
      priority: ['Low', 'Medium', 'High'].includes(task.priority) ? task.priority : 'Medium',
      isPriorityChecklist: Boolean(task.isPriorityChecklist),
      reminderMinutes: task.reminderMinutes === undefined ? 5 : Number(task.reminderMinutes),
      notes: String(task.notes || '')
    },
    autoCreate: task.autoCreate !== false,
    needsClarification: Boolean(task.needsClarification),
    clarificationQuestion: String(task.clarificationQuestion || ''),
    assistantReply: String(task.assistantReply || 'Task scheduled!')
  };
}

/** Generates a concise AI productivity & urgent-task briefing from current tasks. */
function getAiDailyReport() {
  const user = getCurrentUser_();
  const ss = getUserDatabase_(user.email);
  const tasks = readTasks_(ss);
  const pending = tasks.filter(function(t) { return t.status === 'Pending'; });
  const urgent = pending.filter(function(t) { return t.priority === 'High'; });
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');

  if (!key) {
    return {
      ok: true,
      report: 'You have ' + urgent.length + ' high-priority tasks and ' + pending.length + ' total pending tasks. Start with your top urgent item first.'
    };
  }

  const summaryInput = pending.slice(0, 15).map(function(t) {
    return '- [' + t.priority + '] ' + t.title + (t.date ? ' (' + t.date + ' ' + t.time + ')' : '');
  }).join('\\n');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(APP.MODEL) + ':generateContent?key=' + encodeURIComponent(key);

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{
          text: 'Give a crisp 2-sentence executive AI daily briefing for these pending tasks:\\n' + (summaryInput || 'No pending tasks.')
        }]
      }],
      generationConfig: { temperature: 0.4 }
    })
  });

  if (response.getResponseCode() >= 200 && response.getResponseCode() < 300) {
    const parsed = JSON.parse(response.getContentText());
    const text = parsed.candidates?.[0]?.content?.parts?.map(function(p) { return p.text || ''; }).join('') || '';
    if (text.trim()) return { ok: true, report: text.trim() };
  }
  return {
    ok: true,
    report: 'You have ' + urgent.length + ' urgent tasks and ' + pending.length + ' pending tasks today.'
  };
}

/** Creates a Google Sheet backup snapshot in Backup_History AND Drive folder. */
function createSheetBackup(reason) {
  const user = getCurrentUser_();
  const ss = getUserDatabase_(user.email);
  const tasks = readTasks_(ss);
  const now = new Date();
  const tz = Session.getScriptTimeZone() || 'Asia/Karachi';
  const stamp = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');
  const backupId = Utilities.getUuid().slice(0, 8).toUpperCase();
  const completedCount = tasks.filter(function(t) { return t.status === 'Completed'; }).length;

  // Create a dedicated Drive spreadsheet snapshot inside "MyTask AI Backups"
  let driveUrl = '';
  try {
    const folder = getOrCreateBackupFolder_();
    const copy = ss.copy('MyTask AI Backup — ' + stamp);
    const file = DriveApp.getFileById(copy.getId());
    folder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
    driveUrl = copy.getUrl();
  } catch (e) {
    driveUrl = ss.getUrl();
  }

  const backupSheet = ss.getSheetByName(APP.BACKUP_SHEET);
  backupSheet.appendRow([
    backupId,
    now.toISOString(),
    String(reason || 'Manual Backup'),
    tasks.length,
    completedCount,
    driveUrl,
    JSON.stringify(tasks)
  ]);

  return {
    ok: true,
    backup: {
      id: backupId,
      createdAt: now.toISOString(),
      reason: String(reason || 'Manual Backup'),
      taskCount: tasks.length,
      completedCount: completedCount,
      driveUrl: driveUrl
    }
  };
}

function restoreSheetBackup(backupId) {
  const user = getCurrentUser_();
  const ss = getUserDatabase_(user.email);
  const backupSheet = ss.getSheetByName(APP.BACKUP_SHEET);
  const rows = backupSheet.getDataRange().getValues();
  let targetJson = null;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(backupId)) {
      targetJson = String(rows[i][6] || '');
      break;
    }
  }
  if (!targetJson) throw new Error('Backup snapshot not found.');

  const tasks = JSON.parse(targetJson);
  const taskSheet = ss.getSheetByName(APP.TASKS_SHEET);
  taskSheet.clearContents();
  taskSheet.appendRow(APP.HEADERS);
  taskSheet.getRange(1, 1, 1, APP.HEADERS.length).setFontWeight('bold');

  tasks.forEach(function(t) {
    taskSheet.appendRow([
      t.id, t.title, t.date || '', t.time || '', t.endTime || '',
      t.location || '', t.category || 'Work', t.priority || 'Medium',
      Boolean(t.isPriorityChecklist), t.reminderMinutes === undefined ? 5 : Number(t.reminderMinutes),
      t.notes || '', t.status || 'Pending', t.photoUrl || '', t.snoozeUntil || '',
      t.createdAt || new Date().toISOString(), new Date().toISOString()
    ]);
  });

  return { ok: true, tasks: readTasks_(ss) };
}

function toggleAutoDailyBackup(enable) {
  removeDailyBackupTrigger_();
  if (enable) {
    ScriptApp.newTrigger('runAutomatedDailyBackup')
      .timeBased()
      .everyDays(1)
      .atHour(2)
      .create();
  }
  return { ok: true, hasAutoBackup: Boolean(enable) };
}

function runAutomatedDailyBackup() {
  try {
    createSheetBackup('Scheduled Daily Auto-Backup');
  } catch (e) {
    Logger.log('Automated backup skipped: ' + e.message);
  }
}

function hasDailyBackupTrigger_() {
  return ScriptApp.getProjectTriggers().some(function(t) {
    return t.getHandlerFunction() === 'runAutomatedDailyBackup';
  });
}

function removeDailyBackupTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'runAutomatedDailyBackup') {
      ScriptApp.deleteTrigger(t);
    }
  });
}

function getOrCreateBackupFolder_() {
  const iter = DriveApp.getFoldersByName(APP.BACKUP_FOLDER);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(APP.BACKUP_FOLDER);
}

function getCurrentUser_() {
  const email = Session.getActiveUser().getEmail();
  if (!email) {
    throw new Error('Google account email could not be verified. Deploy as "Execute as: User accessing the web app".');
  }
  return { email: email.toLowerCase() };
}

function formatDisplayName_(email) {
  return String(email || 'User')
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\\b\\w/g, function(c) { return c.toUpperCase(); });
}

function getUserDatabase_(email) {
  const props = PropertiesService.getUserProperties();
  let id = props.getProperty('MYTASK_DB_ID');
  let ss;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { id = null; }
  }
  if (!id) {
    ss = SpreadsheetApp.create('MyTask AI — ' + (email || 'My Tasks'));
    props.setProperty('MYTASK_DB_ID', ss.getId());
  }

  let taskSheet = ss.getSheetByName(APP.TASKS_SHEET);
  if (!taskSheet) {
    taskSheet = ss.insertSheet(APP.TASKS_SHEET);
    taskSheet.appendRow(APP.HEADERS);
    taskSheet.setFrozenRows(1);
    taskSheet.getRange(1, 1, 1, APP.HEADERS.length).setFontWeight('bold');
  }

  let backupSheet = ss.getSheetByName(APP.BACKUP_SHEET);
  if (!backupSheet) {
    backupSheet = ss.insertSheet(APP.BACKUP_SHEET);
    backupSheet.appendRow(APP.BACKUP_HEADERS);
    backupSheet.setFrozenRows(1);
    backupSheet.getRange(1, 1, 1, APP.BACKUP_HEADERS.length).setFontWeight('bold');
  }

  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }
  return ss;
}

function readTasks_(ss) {
  const sheet = ss.getSheetByName(APP.TASKS_SHEET);
  const values = sheet.getDataRange().getValues();
  return values.slice(1).filter(function(r) { return r[0]; }).map(recordToTask_);
}

function readBackups_(ss) {
  const sheet = ss.getSheetByName(APP.BACKUP_SHEET);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  return values.slice(1).filter(function(r) { return r[0]; }).reverse().slice(0, 15).map(function(r) {
    return {
      id: String(r[0]),
      createdAt: String(r[1]),
      reason: String(r[2]),
      taskCount: Number(r[3] || 0),
      completedCount: Number(r[4] || 0),
      driveUrl: String(r[5] || '')
    };
  });
}

function recordToTask_(r) {
  return {
    id: String(r[0]),
    title: String(r[1]),
    date: formatSheetDate_(r[2]),
    time: formatSheetTime_(r[3]),
    endTime: formatSheetTime_(r[4]),
    location: String(r[5] || ''),
    category: String(r[6] || 'Work'),
    priority: String(r[7] || 'Medium'),
    isPriorityChecklist: Boolean(r[8]),
    reminderMinutes: r[9] === '' || r[9] === null || r[9] === undefined ? 5 : Number(r[9]),
    notes: String(r[10] || ''),
    status: String(r[11] || 'Pending'),
    photoUrl: String(r[12] || ''),
    snoozeUntil: String(r[13] || ''),
    createdAt: r[14] instanceof Date ? r[14].toISOString() : String(r[14] || ''),
    updatedAt: r[15] instanceof Date ? r[15].toISOString() : String(r[15] || '')
  };
}

function formatSheetDate_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Karachi', 'yyyy-MM-dd');
  }
  return String(val);
}

function formatSheetTime_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Karachi', 'HH:mm');
  }
  return String(val);
}
`;

export const GAS_INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <base target="_top">
  <meta charset="utf-8">
  <meta name="theme-color" content="#0b0814">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
  <title>MyTask AI</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
    :root {
      --bg: #0b0814;
      --surface: #151023;
      --surface-2: #1c1530;
      --border: rgba(167, 139, 250, 0.16);
      --text: #f7f4ff;
      --muted: #9e93b8;
      --violet: #a78bfa;
      --violet-deep: #7c3aed;
      --orchid: #e879f9;
      --cyan: #38bdf8;
      --green: #34d399;
      --amber: #fbbf24;
      --rose: #fb7185;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body { margin: 0; min-height: 100%; background: var(--bg); color: var(--text); font-family: 'DM Sans', system-ui, sans-serif; }
    body {
      background:
        radial-gradient(ellipse 75% 40% at 50% -10%, rgba(124, 58, 237, 0.30), transparent 70%),
        radial-gradient(ellipse 45% 35% at 95% 25%, rgba(232, 121, 249, 0.10), transparent 65%),
        #0b0814;
      padding-bottom: 102px;
    }
    h1, h2, h3, .display { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
    .mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    button, input, select, textarea { font: inherit; }
    button { cursor: pointer; }

    .shell { width: min(100%, 520px); margin: 0 auto; padding: 18px 18px 24px; min-height: 100vh; }
    @media (min-width: 900px) {
      .shell { width: min(100%, 960px); padding: 28px 28px 110px; }
    }

    /* Popup Reminder Banner */
    .reminder-banner {
      position: fixed; top: 14px; left: 50%; transform: translate(-50%, -140%);
      width: min(94%, 490px); z-index: 60;
      background: linear-gradient(135deg, rgba(46, 28, 79, 0.97), rgba(20, 14, 34, 0.98));
      border: 1px solid rgba(192, 132, 252, 0.45);
      border-radius: 20px; padding: 14px 16px;
      box-shadow: 0 20px 55px rgba(0, 0, 0, 0.7), 0 0 32px rgba(167, 139, 250, 0.25);
      backdrop-filter: blur(18px);
      transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .reminder-banner.show { transform: translate(-50%, 0); }
    .rb-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .rb-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: #f0abfc; }
    .rb-title { font-size: 15px; font-weight: 700; margin: 6px 0 4px; color: #fff; }
    .rb-meta { font-size: 12px; color: #c4b5fd; margin-bottom: 10px; }
    .rb-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .rb-btn { border: 1px solid rgba(167, 139, 250, 0.25); background: rgba(255,255,255,0.06); color: #f5f3ff; border-radius: 10px; padding: 7px 12px; font-size: 12px; font-weight: 600; }
    .rb-btn.primary { background: linear-gradient(135deg, #8b5cf6, #d946ef); border-color: transparent; color: #fff; }

    /* Screens */
    .screen { display: none; animation: fadeIn 0.25s ease; }
    .screen.active { display: block; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

    /* Top Bar */
    .topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
    .user-row { display: flex; align-items: center; gap: 12px; }
    .avatar {
      width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; overflow: hidden;
      background: linear-gradient(135deg, #c084fc, #6d28d9); border: 2px solid rgba(216, 180, 254, 0.55);
      font-weight: 800; color: #fff; font-size: 15px; box-shadow: 0 0 22px rgba(139, 92, 246, 0.35); flex-shrink: 0;
    }
    .avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .avatar-wrap { position: relative; flex-shrink: 0; }
    .avatar-cam {
      position: absolute; right: -3px; bottom: -3px; width: 24px; height: 24px; border-radius: 50%;
      border: 1.5px solid rgba(216, 180, 254, 0.65); background: #7c3aed; color: #fff;
      display: grid; place-items: center; padding: 0; box-shadow: 0 2px 10px rgba(0,0,0,0.5);
    }
    .greeting { font-size: 12px; color: var(--muted); }
    .username { font-size: 15px; font-weight: 700; margin-top: 2px; }
    .top-actions { display: flex; gap: 8px; }
    .icon-circle {
      width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--border);
      background: linear-gradient(145deg, #241b3d, #151023); color: #fff; font-size: 18px;
      display: grid; place-items: center; position: relative;
    }
    .bell-count {
      position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 5px;
      border-radius: 99px; background: #ec4899; color: #fff; font-size: 10px; font-weight: 700;
      display: none; place-items: center;
    }
    .bell-count.show { display: grid; }

    /* Hero AI Analysis Card */
    .hero {
      border-radius: 22px; padding: 18px; border: 1px solid rgba(167, 139, 250, 0.28);
      background: radial-gradient(circle at 88% 28%, rgba(139, 92, 246, 0.36), transparent 44%),
                  linear-gradient(135deg, #2b1b4a 0%, #19122d 62%, #130e21 100%);
      box-shadow: 0 14px 36px rgba(0,0,0,0.35);
      display: grid; grid-template-columns: 1fr auto; gap: 14px; align-items: center;
    }
    .hero-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .hero-date { font-size: 12px; color: #ddd6fe; font-weight: 600; }
    .ai-report-btn {
      border: 1px solid rgba(196, 181, 253, 0.28); background: rgba(255,255,255,0.06);
      color: #ede9fe; border-radius: 10px; padding: 5px 10px; font-size: 11px; font-weight: 600;
    }
    .hero-eyebrow { font-size: 12px; color: #c4b5fd; margin-bottom: 4px; }
    .hero h2 { margin: 0; font-size: 20px; line-height: 1.3; letter-spacing: -0.3px; }
    .hero h2 span { color: #f0abfc; }
    .hero-brief { margin-top: 8px; font-size: 12px; color: #b7abd4; line-height: 1.45; }

    /* Overview Bento Grid matching screenshot */
    .bento { display: grid; grid-template-columns: 1.08fr 1fr; gap: 12px; margin-top: 16px; }
    @media (max-width: 410px) { .bento { grid-template-columns: 1fr; } }
    .card {
      background: linear-gradient(155deg, #1b152d, #130f21);
      border: 1px solid var(--border); border-radius: 20px; padding: 14px;
    }
    .priority-card { display: flex; flex-direction: column; gap: 8px; }
    .card-title { font-size: 13px; font-weight: 700; color: #f5f3ff; margin-bottom: 2px; display: flex; justify-content: space-between; align-items: center; }
    .prio-item {
      display: flex; align-items: center; gap: 9px; padding: 6px 4px; border-radius: 10px;
      background: transparent; border: 0; color: #e9e4f8; text-align: left; width: 100%; font-size: 12px;
    }
    .prio-check {
      width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid #8b5cf6; flex-shrink: 0;
      display: grid; place-items: center; font-size: 10px; color: #fff;
    }
    .prio-item.done .prio-check { background: #8b5cf6; border-color: #8b5cf6; }
    .prio-item.done span.txt { text-decoration: line-through; color: var(--muted); }

    .right-stack { display: grid; gap: 12px; }
    .stat-row { display: flex; align-items: center; gap: 11px; }
    .stat-num { font-size: 20px; font-weight: 800; }
    .stat-sub { font-size: 11px; color: var(--muted); }
    .mini-bars { display: flex; align-items: flex-end; gap: 6px; height: 42px; margin-top: 10px; }
    .mini-bar {
      flex: 1; border-radius: 99px;
      background: linear-gradient(180deg, #c084fc, #7c3aed);
      min-height: 8px; opacity: 0.9;
    }

    /* Section Header & Filters */
    .sec-head { display: flex; align-items: center; justify-content: space-between; margin: 22px 0 10px; }
    .sec-head h3 { margin: 0; font-size: 16px; font-weight: 700; }
    .filters { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    .tab-btn {
      border: 1px solid var(--border); background: #161125; color: var(--muted);
      border-radius: 10px; padding: 7px 13px; font-size: 12px; font-weight: 600;
    }
    .tab-btn.active { background: #6d28d9; border-color: #a78bfa; color: #fff; }

    /* Task Cards */
    .task-grid { display: grid; gap: 10px; }
    @media (min-width: 720px) { .task-grid { grid-template-columns: 1fr 1fr; } }
    .task-card {
      background: linear-gradient(145deg, #1b142d, #130f21);
      border: 1px solid var(--border); border-radius: 18px; padding: 14px;
    }
    .task-card.done { opacity: 0.58; }
    .task-top { display: flex; align-items: center; justify-content: space-between; font-size: 11px; margin-bottom: 8px; }
    .prio-lbl { font-weight: 700; }
    .prio-lbl.High { color: var(--rose); }
    .prio-lbl.Medium { color: var(--violet); }
    .prio-lbl.Low { color: var(--green); }
    .cat-lbl { color: #a5b4fc; font-weight: 600; }
    .task-title { font-size: 15px; font-weight: 700; margin-bottom: 6px; }
    .task-meta { font-size: 11px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 10px; }
    .task-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.06); margin-top: 11px; padding-top: 10px; }
    .btn-sm { border: 1px solid var(--border); background: #231a3d; color: #ede9fe; border-radius: 9px; padding: 5px 10px; font-size: 11px; font-weight: 600; }
    .btn-ghost { border: 0; background: transparent; color: var(--muted); font-size: 11px; padding: 4px 6px; }
    .btn-ghost.danger { color: var(--rose); }

    /* Voice Assistant Screen */
    .voice-wrap { min-height: calc(100vh - 150px); display: flex; flex-direction: column; align-items: center; text-align: center; padding-top: 10px; }
    .voice-headline { font-size: 22px; font-weight: 700; line-height: 1.35; max-width: 340px; margin: 28px auto 10px; }
    .voice-sub { font-size: 13px; color: var(--muted); max-width: 320px; line-height: 1.5; }
    .orb-box { position: relative; width: 210px; height: 210px; margin: 26px auto; display: grid; place-items: center; }
    .orb-ring1, .orb-ring2 {
      position: absolute; inset: 4px; border-radius: 50%; border: 1.5px dashed rgba(167, 139, 250, 0.55);
      animation: spin 20s linear infinite;
    }
    .orb-ring2 { inset: 22px; border: 1px solid rgba(232, 121, 249, 0.45); animation: spin 13s linear infinite reverse; }
    .orb-box.listening .orb-ring1 { animation-duration: 3.5s; border-color: #f0abfc; }
    .orb-core {
      width: 90px; height: 90px; border-radius: 50%; display: grid; place-items: center;
      background: radial-gradient(circle, #6d28d9, #1e1336 72%);
      box-shadow: 0 0 42px rgba(167, 139, 250, 0.55); z-index: 2;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .voice-controls { display: flex; align-items: center; justify-content: center; gap: 22px; margin-top: auto; padding-bottom: 18px; }
    .mic-btn {
      width: 68px; height: 68px; border-radius: 50%; border: 1px solid #c4b5fd;
      background: radial-gradient(circle at 30% 25%, #7c3aed, #1e1233); color: #fff; font-size: 24px;
      box-shadow: 0 0 0 8px rgba(167, 139, 250, 0.14), 0 0 32px rgba(167, 139, 250, 0.55);
    }
    .mic-btn.listening { background: radial-gradient(circle, #db2777, #4c1d95); }

    /* Bottom Nav with large glowing SVG icons */
    .bottom-nav {
      position: fixed; bottom: 0; left: 50%; transform: translateX(-50%);
      width: min(100%, 520px); height: 78px; z-index: 40;
      background: rgba(12, 8, 24, 0.96); backdrop-filter: blur(20px);
      border-top: 1px solid rgba(167, 139, 250, 0.25);
      display: flex; align-items: center; justify-content: space-around; padding: 6px 8px;
      box-shadow: 0 -10px 35px rgba(0, 0, 0, 0.55);
    }
    @media (min-width: 900px) {
      .bottom-nav { width: 520px; bottom: 16px; border: 1px solid rgba(167, 139, 250, 0.25); border-radius: 24px; }
    }
    .nav-btn {
      border: 0; background: transparent; color: var(--muted); display: flex; flex-direction: column;
      align-items: center; gap: 3px; font-size: 11px; font-weight: 600; min-width: 60px; padding: 4px 0;
    }
    .nav-icon-pill {
      display: flex; align-items: center; justify-content: center;
      width: 44px; height: 34px; border-radius: 14px; transition: all 0.2s ease;
    }
    .nav-btn svg { width: 24px; height: 24px; stroke: currentColor; fill: none; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
    .nav-btn.active { color: #fff; }
    .nav-btn.active .nav-icon-pill {
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.36), rgba(217, 70, 239, 0.24));
      border: 1px solid rgba(196, 181, 253, 0.42);
      box-shadow: 0 0 16px rgba(167, 139, 250, 0.4);
      color: #fff;
    }
    .nav-orb {
      width: 60px; height: 60px; margin-top: -30px; border-radius: 50%;
      border: 2px solid rgba(216, 180, 254, 0.85);
      background: radial-gradient(circle at 30% 25%, #8b5cf6, #1b1130 75%);
      color: #fff; display: grid; place-items: center;
      box-shadow: 0 0 0 6px rgba(167, 139, 250, 0.16), 0 0 30px rgba(192, 132, 252, 0.72);
    }
    .nav-orb svg { width: 26px; height: 26px; stroke: #fff; fill: none; stroke-width: 2.2; }

    /* Profile & Backup */
    .settings-group { background: var(--surface); border: 1px solid var(--border); border-radius: 18px; padding: 14px; margin-top: 14px; }
    .setting-line { display: flex; align-items: center; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.06); gap: 10px; }
    .setting-line:last-child { border-bottom: 0; }
    .btn-primary {
      width: 100%; border: 0; border-radius: 12px; padding: 12px 16px;
      background: linear-gradient(135deg, #8b5cf6, #c084fc); color: #160c29; font-weight: 700;
    }
    .btn-secondary {
      border: 1px solid var(--border); background: #211839; color: #f5f3ff; border-radius: 10px; padding: 9px 13px; font-weight: 600; font-size: 12px;
    }

    /* Modal */
    .modal {
      display: none; position: fixed; inset: 0; z-index: 50; background: rgba(7, 5, 14, 0.82);
      backdrop-filter: blur(10px); padding: 16px; align-items: center; justify-content: center; overflow: auto;
    }
    .modal.show { display: flex; }
    .modal-box {
      width: min(100%, 460px); background: #18122b; border: 1px solid rgba(167,139,250,0.3);
      border-radius: 22px; padding: 18px; max-height: 92vh; overflow: auto;
    }
    .field { display: grid; gap: 5px; margin: 11px 0; }
    .field label { font-size: 11px; color: var(--muted); font-weight: 600; }
    .field input, .field select, .field textarea {
      width: 100%; background: #0f0b1c; border: 1px solid rgba(167,139,250,0.22);
      border-radius: 10px; padding: 10px 12px; color: #fff; outline: none;
    }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .toast {
      display: none; position: fixed; bottom: 92px; left: 50%; transform: translateX(-50%); z-index: 70;
      background: #251a40; border: 1px solid #8b5cf6; color: #f5f3ff; padding: 10px 16px; border-radius: 12px; font-size: 12px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
    .toast.error { background: #3b1728; border-color: #fb7185; color: #ffe4e6; }
    .empty { padding: 22px; text-align: center; border: 1px dashed var(--border); border-radius: 16px; color: var(--muted); font-size: 12px; }
  </style>
</head>
<body>

<!-- Screen Popup Reminder Banner -->
<div id="reminderBanner" class="reminder-banner" role="alert">
  <div class="rb-head">
    <span class="rb-badge">⏰ TASK REMINDER</span>
    <span id="rbPriority" class="prio-lbl High">High</span>
  </div>
  <div id="rbTitle" class="rb-title">Upcoming Task</div>
  <div id="rbMeta" class="rb-meta">Scheduled now</div>
  <div class="rb-actions">
    <button class="rb-btn primary" onclick="completeActiveReminder()">✓ Complete</button>
    <button class="rb-btn" onclick="snoozeActiveReminder(5)">Snooze 5m</button>
    <button class="rb-btn" onclick="snoozeActiveReminder(15)">15m</button>
    <button class="rb-btn" onclick="dismissActiveReminder()">Dismiss</button>
  </div>
</div>

<div class="shell">
  <!-- HOME SCREEN -->
  <section id="screen-home" class="screen active">
    <header class="topbar">
      <div class="user-row">
        <div class="avatar" id="avatarInitials">AI</div>
        <div>
          <div class="greeting" id="greetingTime">Good morning</div>
          <div class="username" id="userName">MyTask Workspace</div>
        </div>
      </div>
      <div class="top-actions">
        <button class="icon-circle" onclick="openNewTaskModal()" aria-label="Add Task">＋</button>
        <button class="icon-circle" onclick="triggerTestReminder()" aria-label="Test Reminder Banner">
          🔔
          <span id="bellBadge" class="bell-count">0</span>
        </button>
      </div>
    </header>

    <div class="hero">
      <div>
        <div class="hero-top">
          <span class="hero-date" id="todayDateLabel">Today</span>
          <button class="ai-report-btn" onclick="fetchAiReport()">✦ AI-Report</button>
        </div>
        <div class="hero-eyebrow">Today's AI Analysis</div>
        <h2>You Have <span id="urgentCount">0</span> Tasks <span>Urgent</span> For Today.</h2>
        <div class="hero-brief" id="aiBriefText">Tap AI-Report for a live Gemini summary of your schedule.</div>
      </div>
      <svg width="78" height="84" viewBox="0 0 80 86" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="botBody" x1="14" y1="10" x2="66" y2="78" gradientUnits="userSpaceOnUse">
            <stop stop-color="#F5F3FF"/><stop offset="1" stop-color="#C4B5FD"/>
          </linearGradient>
        </defs>
        <circle cx="40" cy="44" r="34" fill="#8B5CF6" fill-opacity="0.16"/>
        <rect x="20" y="18" width="40" height="30" rx="14" fill="url(#botBody)"/>
        <rect x="25" y="25" width="30" height="15" rx="7" fill="#1E1336"/>
        <circle cx="34" cy="32.5" r="3" fill="#38BDF8"/>
        <circle cx="46" cy="32.5" r="3" fill="#38BDF8"/>
        <rect x="38" y="9" width="4" height="9" rx="2" fill="#E879F9"/>
        <circle cx="40" cy="8" r="4" fill="#F0ABFC"/>
        <rect x="23" y="51" width="34" height="24" rx="11" fill="url(#botBody)"/>
        <circle cx="40" cy="63" r="5" fill="#7C3AED"/>
      </svg>
    </div>

    <div class="bento">
      <div class="card priority-card">
        <div class="card-title"><span>Priority Task</span><span class="mono" style="font-size:11px;color:var(--muted)" id="prioCountLbl">0</span></div>
        <div id="priorityChecklist"></div>
      </div>
      <div class="right-stack">
        <div class="card">
          <div class="stat-row">
            <svg width="34" height="34" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="14" stroke="#2d2248" stroke-width="4" fill="none"/>
              <circle cx="18" cy="18" r="14" stroke="#a78bfa" stroke-width="4" stroke-dasharray="16 8" stroke-linecap="round" fill="none"/>
            </svg>
            <div>
              <div style="font-size:12px;color:var(--muted)">In Progress</div>
              <div class="stat-num mono" id="inProgressCount">0</div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="stat-row">
            <svg width="42" height="42" viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="17" stroke="#2d2248" stroke-width="5" fill="none"/>
              <circle id="doneRing" cx="22" cy="22" r="17" stroke="#a78bfa" stroke-width="5" stroke-dasharray="107" stroke-dashoffset="107" stroke-linecap="round" transform="rotate(-90 22 22)" fill="none"/>
              <text id="donePctText" x="22" y="25" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">0%</text>
            </svg>
            <div>
              <div style="font-size:12px;font-weight:700">Completed</div>
              <div class="stat-sub mono" id="doneRatioText">0/0 task</div>
            </div>
          </div>
          <div class="mini-bars" id="miniBars"></div>
        </div>
      </div>
    </div>

    <div class="sec-head">
      <h3>All Tasks</h3>
      <button class="btn-sm" onclick="openNewTaskModal()">＋ New Task</button>
    </div>

    <div class="filters">
      <button class="tab-btn active" onclick="setFilter('All', this)">All</button>
      <button class="tab-btn" onclick="setFilter('Pending', this)">In Progress</button>
      <button class="tab-btn" onclick="setFilter('High', this)">Urgent</button>
      <button class="tab-btn" onclick="setFilter('Completed', this)">Completed</button>
    </div>

    <div id="taskList" class="task-grid"><div class="empty">Loading your private Google Sheet tasks…</div></div>
  </section>

  <!-- CALENDAR SCREEN -->
  <section id="screen-calendar" class="screen">
    <div class="topbar">
      <strong>Calendar Schedule</strong>
      <button class="btn-sm" onclick="openNewTaskModal()">＋ Add</button>
    </div>
    <div id="calendarList"></div>
  </section>

  <!-- AI VOICE ASSISTANT SCREEN -->
  <section id="screen-assistant" class="screen">
    <div class="topbar">
      <button class="icon-circle" onclick="navigate('home')">‹</button>
      <select id="voiceLang" class="btn-secondary">
        <option value="en-PK" selected>English / Roman Urdu</option>
        <option value="ur-PK">Urdu (اردو)</option>
        <option value="en-US">English (US)</option>
      </select>
    </div>
    <div class="voice-wrap">
      <div class="voice-headline" id="voicePromptText">Hey AI, tell me your task and reminder time</div>
      <div class="voice-sub" id="voiceSubText">Speak in Urdu, Roman Urdu, or English. Example: "Kal subah 10 baje Zoom meeting set kr do high priority"</div>

      <div class="orb-box" id="voiceOrb">
        <div class="orb-ring1"></div>
        <div class="orb-ring2"></div>
        <div class="orb-core">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8">
            <rect x="4" y="6" width="16" height="12" rx="5"></rect>
            <circle cx="9.5" cy="11.5" r="1.2" fill="#38bdf8"></circle>
            <circle cx="14.5" cy="11.5" r="1.2" fill="#38bdf8"></circle>
            <path d="M12 3v3"></path>
          </svg>
        </div>
      </div>

      <div id="voiceTimer" class="mono" style="font-size:13px;color:#c4b5fd;margin-bottom:14px">00:00</div>

      <div class="voice-controls">
        <button class="icon-circle" onclick="promptManualVoiceText()" aria-label="Type command">⌨</button>
        <button id="micBtn" class="mic-btn" onclick="toggleVoice()" aria-label="Toggle microphone">🎙</button>
        <button class="icon-circle" onclick="cancelVoice()" aria-label="Cancel">✕</button>
      </div>
    </div>
  </section>

  <!-- ANALYTICS SCREEN -->
  <section id="screen-analytics" class="screen">
    <div class="topbar">
      <strong>Productivity Analytics</strong>
      <button class="btn-sm" onclick="navigate('home')">Dashboard</button>
    </div>
    <div class="card">
      <div class="card-title"><span>Performance Overview</span><span class="mono" id="analyticsPct">0%</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <div><div class="stat-sub">Total Tasks</div><div class="stat-num mono" id="aTotal">0</div></div>
        <div><div class="stat-sub">Completed</div><div class="stat-num mono" style="color:var(--green)" id="aDone">0</div></div>
        <div><div class="stat-sub">In Progress</div><div class="stat-num mono" style="color:var(--violet)" id="aPending">0</div></div>
        <div><div class="stat-sub">High Priority</div><div class="stat-num mono" style="color:var(--rose)" id="aHigh">0</div></div>
      </div>
    </div>
  </section>

  <!-- PROFILE & GOOGLE SHEET BACKUP SCREEN -->
  <section id="screen-profile" class="screen">
    <div class="topbar">
      <strong>Profile &amp; Sheet Backup</strong>
      <a id="openSheetLink" href="#" target="_blank" class="btn-sm" style="text-decoration:none">Open Sheet ↗</a>
    </div>

    <div class="card">
      <input type="file" id="avatarUploadInput" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="handleGasAvatarUpload(event)">
      <div style="display:flex;align-items:center;gap:14px">
        <div class="avatar-wrap">
          <div class="avatar" id="profileAvatar" style="width:58px;height:58px;font-size:18px">AI</div>
          <button type="button" class="avatar-cam" onclick="$('avatarUploadInput').click()" aria-label="Upload profile photo" title="Upload photo">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
          </button>
        </div>
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:8px">
            <div style="font-weight:700;font-size:16px" id="profileName">My Account</div>
            <button type="button" class="btn-secondary" style="padding:4px 9px;font-size:11px" onclick="toggleGasProfileEdit()">Edit</button>
          </div>
          <div style="font-size:12px;color:var(--muted);overflow-wrap:anywhere" id="profileEmail">Loading…</div>
          <div style="font-size:11px;color:#f0abfc;margin-top:2px" id="profileRole">Pro Workspace</div>
        </div>
        <span style="font-size:11px;font-weight:700;color:#e9d5ff;background:#5b21b6;padding:4px 10px;border-radius:8px">Pro</span>
      </div>

      <div id="profileEditForm" style="display:none;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.08)">
        <div class="two">
          <div class="field" style="margin:4px 0"><label>Full Name</label><input id="pEditName" placeholder="Your name"></div>
          <div class="field" style="margin:4px 0"><label>Role / Title</label><input id="pEditRole" placeholder="e.g. Project Manager"></div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <button type="button" class="btn-primary" style="width:auto;padding:9px 16px;font-size:12px" onclick="saveGasProfile()">Save Profile</button>
          <button type="button" class="btn-secondary" onclick="$('avatarUploadInput').click()">Upload Photo</button>
          <button type="button" class="btn-secondary" style="color:#fda4af" onclick="removeGasAvatar()">Remove Photo</button>
          <button type="button" class="btn-ghost" onclick="toggleGasProfileEdit(false)">Cancel</button>
        </div>
      </div>
    </div>

    <div class="settings-group">
      <div class="card-title">Popup Reminder Settings</div>
      <div class="setting-line">
        <div><div style="font-size:13px;font-weight:600">Reminder Sound Chime</div><div style="font-size:11px;color:var(--muted)">Play audio tone with popup banner</div></div>
        <input type="checkbox" id="soundToggle" checked onchange="saveLocalPrefs()">
      </div>
      <div class="setting-line">
        <div><div style="font-size:13px;font-weight:600">Preview Popup Banner</div><div style="font-size:11px;color:var(--muted)">Test screen banner &amp; chime right now</div></div>
        <button class="btn-secondary" onclick="triggerTestReminder()">Test Banner</button>
      </div>
    </div>

    <div class="settings-group">
      <div class="card-title">Google Sheet Backup Center</div>
      <div class="setting-line">
        <div><div style="font-size:13px;font-weight:600">Auto Daily Backup (2:00 AM)</div><div style="font-size:11px;color:var(--muted)">Saves daily copy in Drive "MyTask AI Backups"</div></div>
        <input type="checkbox" id="autoBackupToggle" onchange="toggleAutoBackup(this.checked)">
      </div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="btn-primary" onclick="backupNow()" id="backupNowBtn">Backup to Google Sheet Now</button>
        <button class="btn-secondary" onclick="exportCsv()">CSV</button>
      </div>
      <div id="backupHistoryList" style="margin-top:14px;display:grid;gap:8px"></div>
    </div>
  </section>
</div>

<!-- Bottom Navigation Bar with Large Glowing SVG Icons -->
<nav class="bottom-nav" aria-label="Bottom Navigation">
  <button class="nav-btn active" data-page="home" onclick="navigate('home')">
    <span class="nav-icon-pill"><svg viewBox="0 0 24 24"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/></svg></span>
    <span>Home</span>
  </button>
  <button class="nav-btn" data-page="calendar" onclick="navigate('calendar')">
    <span class="nav-icon-pill"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span>
    <span>Calendar</span>
  </button>
  <button class="nav-orb" onclick="navigate('assistant')" aria-label="AI Voice Assistant">
    <svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z"/></svg>
  </button>
  <button class="nav-btn" data-page="analytics" onclick="navigate('analytics')">
    <span class="nav-icon-pill"><svg viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg></span>
    <span>Analytic</span>
  </button>
  <button class="nav-btn" data-page="profile" onclick="navigate('profile')">
    <span class="nav-icon-pill"><svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>
    <span>Profile</span>
  </button>
</nav>

<!-- Task Modal -->
<div id="taskModal" class="modal" onclick="if(event.target===this)closeTaskModal()">
  <div class="modal-box">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h3 style="margin:0" id="modalTitle">New Task</h3>
      <button class="btn-ghost" onclick="closeTaskModal()" style="font-size:20px;color:#fff">×</button>
    </div>
    <form onsubmit="submitTaskForm(event)">
      <input type="hidden" id="fId">
      <div class="field"><label>Task Title</label><input id="fTitle" required maxlength="250" placeholder="e.g. Dashboard design review"></div>
      <div class="two">
        <div class="field"><label>Date</label><input id="fDate" type="date"></div>
        <div class="field"><label>Start Time</label><input id="fTime" type="time"></div>
      </div>
      <div class="two">
        <div class="field"><label>Category</label>
          <select id="fCategory"><option>Zoom Meet</option><option>Google Meet</option><option>Work</option><option>Personal</option><option>Finance</option><option>Health</option></select>
        </div>
        <div class="field"><label>Priority</label>
          <select id="fPriority"><option>Low</option><option selected>Medium</option><option>High</option></select>
        </div>
      </div>
      <div class="two">
        <div class="field"><label>Popup Reminder</label>
          <select id="fReminder">
            <option value="0">At task time</option>
            <option value="5" selected>5 mins before</option>
            <option value="15">15 mins before</option>
            <option value="30">30 mins before</option>
            <option value="-1">No reminder</option>
          </select>
        </div>
        <div class="field"><label>Location / Link</label><input id="fLocation" placeholder="Office or Meet link"></div>
      </div>
      <div class="field"><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="fPriorityCheck" style="width:auto"> Pin to Priority Checklist</label></div>
      <div class="field"><label>Notes</label><textarea id="fNotes" rows="2" placeholder="Optional details…"></textarea></div>
      <button class="btn-primary" type="submit" id="fSaveBtn" style="margin-top:8px">Save Task</button>
    </form>
  </div>
</div>

<div id="toast" class="toast"></div>

<script>
  let tasks = [];
  let backups = [];
  let currentFilter = 'All';
  let activeReminderTask = null;
  let dismissedMap = {};
  let listening = false;
  let recognition = null;
  let voiceInterval = null;
  let voiceSeconds = 0;

  const $ = id => document.getElementById(id);

  function showToast(msg, isError) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (isError ? ' error' : '');
    t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 4500);
  }

  function runGas(fn, args, onOk) {
    if (!window.google || !google.script || !google.script.run) {
      showToast('Open the deployed Google Apps Script Web App URL.', true);
      return;
    }
    google.script.run
      .withSuccessHandler(onOk || (() => {}))
      .withFailureHandler(err => showToast((err && err.message) || String(err), true))[fn](...(args || []));
  }

  function playChime() {
    if (!$('soundToggle').checked) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      [587.33, 880, 1174.66].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.11);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + i * 0.11 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.11 + 0.5);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.11);
        osc.stop(ctx.currentTime + i * 0.11 + 0.55);
      });
    } catch (e) {}
  }

  let userProfile = { name: 'My Account', email: '', role: 'Pro Workspace', avatarUrl: '' };

  function applyUserProfile(u) {
    if (!u) return;
    userProfile = { ...userProfile, ...u };
    const name = userProfile.name || 'User';
    const initials = name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase() || 'AI';
    $('userName').textContent = name;
    $('profileName').textContent = name;
    $('profileEmail').textContent = userProfile.email || '';
    $('profileRole').textContent = userProfile.role || 'Pro Workspace';
    const avatarHtml = userProfile.avatarUrl
      ? '<img src="' + esc(userProfile.avatarUrl) + '" alt="' + esc(name) + '">'
      : esc(initials);
    $('avatarInitials').innerHTML = avatarHtml;
    $('profileAvatar').innerHTML = avatarHtml;
  }

  function toggleGasProfileEdit(force) {
    const form = $('profileEditForm');
    const show = typeof force === 'boolean' ? force : form.style.display === 'none';
    if (show) {
      $('pEditName').value = userProfile.name || '';
      $('pEditRole').value = userProfile.role || '';
    }
    form.style.display = show ? 'block' : 'none';
  }

  function saveGasProfile(overrideAvatar) {
    const payload = {
      name: $('pEditName').value.trim() || userProfile.name,
      role: $('pEditRole').value.trim() || 'Pro Workspace',
      avatarUrl: overrideAvatar !== undefined ? overrideAvatar : userProfile.avatarUrl
    };
    runGas('saveUserProfile', [payload], res => {
      applyUserProfile(res.user);
      toggleGasProfileEdit(false);
      showToast('Profile saved!');
    });
  }

  function removeGasAvatar() {
    runGas('saveUserProfile', [{ name: userProfile.name, role: userProfile.role, avatarUrl: '' }], res => {
      applyUserProfile(res.user);
      showToast('Profile photo removed.');
    });
  }

  function handleGasAvatarUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function() {
      const img = new Image();
      img.onload = function() {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        runGas('saveUserProfile', [{ name: userProfile.name, role: userProfile.role, avatarUrl: dataUrl }], res => {
          applyUserProfile(res.user);
          showToast('Profile picture updated!');
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function init() {
    const now = new Date();
    const h = now.getHours();
    $('greetingTime').textContent = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    $('todayDateLabel').textContent = now.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
    $('soundToggle').checked = localStorage.getItem('mytask_sound') !== 'false';

    runGas('getBootstrap', [], data => {
      tasks = data.tasks || [];
      backups = data.backups || [];
      applyUserProfile(data.user || {});
      $('openSheetLink').href = data.sheetUrl || '#';
      $('autoBackupToggle').checked = Boolean(data.hasAutoBackup);
      render();
      renderBackups();
    });

    setInterval(checkReminders, 5000);
  }

  function saveLocalPrefs() {
    localStorage.setItem('mytask_sound', $('soundToggle').checked ? 'true' : 'false');
  }

  function checkReminders() {
    const nowMs = Date.now();
    for (const t of tasks) {
      if (t.status !== 'Pending') continue;
      let triggerMs = null;
      if (t.snoozeUntil) {
        triggerMs = Date.parse(t.snoozeUntil);
      } else if (t.reminderMinutes >= 0 && t.date && t.time) {
        triggerMs = Date.parse(t.date + 'T' + t.time + ':00') - t.reminderMinutes * 60000;
      }
      if (!triggerMs || isNaN(triggerMs)) continue;
      if (nowMs >= triggerMs && nowMs - triggerMs < 12 * 3600000 && (dismissedMap[t.id] || 0) < triggerMs) {
        showReminderBanner(t);
        break;
      }
    }
  }

  function showReminderBanner(t) {
    activeReminderTask = t;
    $('rbTitle').textContent = t.title;
    $('rbPriority').textContent = t.priority;
    $('rbPriority').className = 'prio-lbl ' + t.priority;
    $('rbMeta').textContent = [t.date, t.time, t.location || t.category].filter(Boolean).join(' · ');
    $('reminderBanner').classList.add('show');
    playChime();
  }

  function triggerTestReminder() {
    const sample = tasks.find(t => t.status === 'Pending') || {
      id: 'preview',
      title: 'Daily Standup & Task Review',
      priority: 'High',
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toTimeString().slice(0, 5),
      category: 'Zoom Meet'
    };
    showReminderBanner(sample);
  }

  function dismissActiveReminder() {
    if (activeReminderTask) dismissedMap[activeReminderTask.id] = Date.now();
    $('reminderBanner').classList.remove('show');
    activeReminderTask = null;
  }

  function completeActiveReminder() {
    if (!activeReminderTask) return;
    if (activeReminderTask.id !== 'preview') toggleTaskStatus(activeReminderTask.id, 'Completed');
    dismissActiveReminder();
  }

  function snoozeActiveReminder(mins) {
    if (!activeReminderTask) return;
    const targetId = activeReminderTask.id;
    dismissActiveReminder();
    if (targetId === 'preview') {
      showToast('Snoozed preview reminder for ' + mins + ' minutes.');
      return;
    }
    runGas('snoozeTask', [targetId, mins], res => {
      const t = tasks.find(x => x.id === targetId);
      if (t) t.snoozeUntil = res.snoozeUntil;
      showToast('Reminder snoozed for ' + mins + ' minutes.');
    });
  }

  function navigate(page) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $('screen-' + page).classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    if (page === 'calendar') renderCalendar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setFilter(f, btn) {
    currentFilter = f;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    render();
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  function render() {
    const total = tasks.length;
    const done = tasks.filter(t => t.status === 'Completed').length;
    const pending = tasks.filter(t => t.status === 'Pending');
    const urgent = pending.filter(t => t.priority === 'High').length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    $('urgentCount').textContent = urgent;
    $('inProgressCount').textContent = pending.length + ' tasks';
    $('doneRatioText').textContent = done + '/' + total + ' task';
    $('donePctText').textContent = pct + '%';
    $('doneRing').setAttribute('stroke-dashoffset', String(107 - (107 * pct / 100)));

    const upcomingReminders = pending.filter(t => t.reminderMinutes >= 0 && t.date && t.time).length;
    $('bellBadge').textContent = upcomingReminders;
    $('bellBadge').classList.toggle('show', upcomingReminders > 0);

    // Priority checklist (up to 5)
    const prioItems = tasks.filter(t => t.isPriorityChecklist || t.priority === 'High').slice(0, 5);
    $('prioCountLbl').textContent = prioItems.length;
    $('priorityChecklist').innerHTML = prioItems.length
      ? prioItems.map(t => '<button class="prio-item ' + (t.status === 'Completed' ? 'done' : '') + '" onclick="toggleTaskStatus(\\'' + esc(t.id) + '\\', \\'' + (t.status === 'Completed' ? 'Pending' : 'Completed') + '\\')"><span class="prio-check">' + (t.status === 'Completed' ? '✓' : '') + '</span><span class="txt" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(t.title) + '</span></button>').join('')
      : '<div class="stat-sub">No priority tasks yet.</div>';

    // 7-day bars
    const bars = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const ds = d.toISOString().slice(0, 10);
      const c = tasks.filter(t => t.status === 'Completed' && (t.date === ds || (t.updatedAt || '').slice(0, 10) === ds)).length;
      const h = Math.min(40, 10 + c * 9);
      bars.push('<div class="mini-bar" style="height:' + h + 'px"></div>');
    }
    $('miniBars').innerHTML = bars.join('');

    // Analytics
    $('aTotal').textContent = total;
    $('aDone').textContent = done;
    $('aPending').textContent = pending.length;
    $('aHigh').textContent = urgent;
    $('analyticsPct').textContent = pct + '%';

    // Task cards
    const shown = tasks.filter(t => {
      if (currentFilter === 'All') return true;
      if (currentFilter === 'High') return t.priority === 'High' && t.status === 'Pending';
      return t.status === currentFilter;
    }).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99:99').localeCompare(b.time || '99:99'));

    $('taskList').innerHTML = shown.length ? shown.map(t => \`
      <article class="task-card \${t.status === 'Completed' ? 'done' : ''}">
        <div class="task-top">
          <span class="prio-lbl \${esc(t.priority)}">\${esc(t.priority)}</span>
          <span class="cat-lbl">\${esc(t.category || 'Work')}</span>
        </div>
        <div class="task-title">\${esc(t.title)}</div>
        <div class="task-meta">
          \${t.time ? '<span>🕒 ' + esc(t.time) + '</span>' : ''}
          \${t.date ? '<span>📅 ' + esc(t.date) + '</span>' : ''}
          \${t.reminderMinutes >= 0 && t.time ? '<span>⏰ ' + (t.reminderMinutes === 0 ? 'On time' : t.reminderMinutes + 'm early') + '</span>' : ''}
          \${t.location ? '<span>📍 ' + esc(t.location) + '</span>' : ''}
        </div>
        <div class="task-actions">
          <button class="btn-sm" onclick="toggleTaskStatus('\${esc(t.id)}','\${t.status === 'Completed' ? 'Pending' : 'Completed'}')">\${t.status === 'Completed' ? 'Reopen' : '✓ Complete'}</button>
          <button class="btn-ghost" onclick="editTask('\${esc(t.id)}')">Edit</button>
          <button class="btn-ghost danger" onclick="removeTask('\${esc(t.id)}')">Delete</button>
        </div>
      </article>
    \`).join('') : '<div class="empty">No tasks match this filter. Tap ＋ or use the AI Voice Orb to add one.</div>';
  }

  function renderCalendar() {
    const dated = tasks.filter(t => t.date).slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (!dated.length) { $('calendarList').innerHTML = '<div class="empty">No scheduled dates yet.</div>'; return; }
    let html = '', last = '';
    dated.forEach(t => {
      if (t.date !== last) { last = t.date; html += '<div style="margin:14px 0 8px;font-weight:700;color:#c4b5fd">' + esc(t.date) + '</div>'; }
      html += '<div class="card" style="margin-bottom:8px"><div style="font-weight:700">' + esc(t.title) + '</div><div class="stat-sub">' + esc(t.time || 'Anytime') + ' · ' + esc(t.priority) + ' · ' + esc(t.status) + '</div></div>';
    });
    $('calendarList').innerHTML = html;
  }

  function renderBackups() {
    const host = $('backupHistoryList');
    if (!backups.length) {
      host.innerHTML = '<div class="stat-sub">No backups created yet. Tap "Backup to Google Sheet Now" above.</div>';
      return;
    }
    host.innerHTML = backups.map(b => \`
      <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 10px;border:1px solid var(--border);border-radius:12px;gap:8px">
        <div style="min-width:0">
          <div style="font-size:12px;font-weight:700">\${esc(b.reason)} (\${b.taskCount} tasks)</div>
          <div style="font-size:11px;color:var(--muted)" class="mono">\${esc(b.createdAt.slice(0, 16).replace('T', ' '))}</div>
        </div>
        <div style="display:flex;gap:6px">
          \${b.driveUrl ? '<a href="' + esc(b.driveUrl) + '" target="_blank" class="btn-secondary" style="text-decoration:none">Sheet ↗</a>' : ''}
          <button class="btn-secondary" onclick="restoreBackup('\${esc(b.id)}')">Restore</button>
        </div>
      </div>
    \`).join('');
  }

  function openNewTaskModal() {
    $('fId').value = '';
    $('modalTitle').textContent = 'New Task';
    $('fTitle').value = '';
    $('fDate').value = new Date().toISOString().slice(0, 10);
    $('fTime').value = '';
    $('fLocation').value = '';
    $('fCategory').value = 'Work';
    $('fPriority').value = 'Medium';
    $('fReminder').value = '5';
    $('fPriorityCheck').checked = false;
    $('fNotes').value = '';
    $('taskModal').classList.add('show');
  }

  function editTask(id) {
    const t = tasks.find(x => x.id === id);
    if (!t) return;
    $('fId').value = t.id;
    $('modalTitle').textContent = 'Edit Task';
    $('fTitle').value = t.title;
    $('fDate').value = t.date || '';
    $('fTime').value = t.time || '';
    $('fLocation').value = t.location || '';
    $('fCategory').value = t.category || 'Work';
    $('fPriority').value = t.priority || 'Medium';
    $('fReminder').value = String(t.reminderMinutes ?? 5);
    $('fPriorityCheck').checked = Boolean(t.isPriorityChecklist);
    $('fNotes').value = t.notes || '';
    $('taskModal').classList.add('show');
  }

  function closeTaskModal() { $('taskModal').classList.remove('show'); }

  function submitTaskForm(e) {
    e.preventDefault();
    const btn = $('fSaveBtn');
    btn.disabled = true; btn.textContent = 'Saving…';
    const payload = {
      id: $('fId').value,
      title: $('fTitle').value,
      date: $('fDate').value,
      time: $('fTime').value,
      location: $('fLocation').value,
      category: $('fCategory').value,
      priority: $('fPriority').value,
      reminderMinutes: Number($('fReminder').value),
      isPriorityChecklist: $('fPriorityCheck').checked,
      notes: $('fNotes').value
    };
    runGas('saveTask', [payload], res => {
      btn.disabled = false; btn.textContent = 'Save Task';
      const idx = tasks.findIndex(x => x.id === res.task.id);
      if (idx >= 0) tasks[idx] = res.task; else tasks.unshift(res.task);
      closeTaskModal();
      render();
      showToast('Task saved to Google Sheet.');
    });
  }

  function toggleTaskStatus(id, status) {
    runGas('setTaskStatus', [id, status], () => {
      const t = tasks.find(x => x.id === id);
      if (t) t.status = status;
      render();
    });
  }

  function removeTask(id) {
    runGas('deleteTask', [id], () => {
      tasks = tasks.filter(x => x.id !== id);
      render();
      showToast('Task removed from Google Sheet.');
    });
  }

  function fetchAiReport() {
    $('aiBriefText').textContent = 'Analyzing your schedule with Gemini…';
    runGas('getAiDailyReport', [], res => {
      $('aiBriefText').textContent = res.report;
    });
  }

  function toggleVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { promptManualVoiceText(); return; }
    if (listening && recognition) { recognition.stop(); return; }

    recognition = new SR();
    recognition.lang = $('voiceLang').value;
    recognition.interimResults = false;
    recognition.onstart = () => {
      listening = true;
      voiceSeconds = 0;
      $('voiceTimer').textContent = '00:00';
      $('voiceOrb').classList.add('listening');
      $('micBtn').classList.add('listening');
      $('voicePromptText').textContent = 'Listening… Speak your task now';
      voiceInterval = setInterval(() => {
        voiceSeconds++;
        $('voiceTimer').textContent = '00:' + String(voiceSeconds).padStart(2, '0');
      }, 1000);
    };
    recognition.onend = () => stopVoiceUi();
    recognition.onerror = e => { stopVoiceUi(); showToast('Voice error: ' + e.error, true); };
    recognition.onresult = e => {
      const text = e.results[0][0].transcript;
      processVoiceTranscript(text);
    };
    recognition.start();
  }

  function stopVoiceUi() {
    listening = false;
    clearInterval(voiceInterval);
    $('voiceOrb').classList.remove('listening');
    $('micBtn').classList.remove('listening');
  }

  function cancelVoice() {
    if (listening && recognition) recognition.stop();
    stopVoiceUi();
    navigate('home');
  }

  function promptManualVoiceText() {
    const txt = window.prompt('Type your voice command (Urdu / Roman Urdu / English):', 'Kal subah 10 baje client call high priority');
    if (txt && txt.trim()) processVoiceTranscript(txt.trim());
  }

  function processVoiceTranscript(transcript) {
    $('voicePromptText').textContent = '"' + transcript + '"';
    $('voiceSubText').textContent = 'Gemini is setting up your task and reminder…';
    runGas('parseVoiceCommand', [transcript], res => {
      if (res.needsClarification) {
        $('voiceSubText').textContent = res.clarificationQuestion || 'Please try again with a clearer task.';
        return;
      }
      runGas('saveTask', [res.task], saved => {
        tasks.unshift(saved.task);
        render();
        $('voiceSubText').textContent = res.assistantReply || 'Task added with reminder!';
        showToast('Voice task created: ' + saved.task.title);
        setTimeout(() => navigate('home'), 900);
      });
    });
  }

  function backupNow() {
    const btn = $('backupNowBtn');
    btn.disabled = true; btn.textContent = 'Backing up…';
    runGas('createSheetBackup', ['Manual Backup'], res => {
      btn.disabled = false; btn.textContent = 'Backup to Google Sheet Now';
      backups.unshift(res.backup);
      renderBackups();
      showToast('Backup saved to Google Sheet & Drive!');
    });
  }

  function restoreBackup(id) {
    runGas('restoreSheetBackup', [id], res => {
      tasks = res.tasks || [];
      render();
      showToast('Tasks restored from backup ' + id);
    });
  }

  function toggleAutoBackup(enabled) {
    runGas('toggleAutoDailyBackup', [enabled], res => {
      showToast(res.hasAutoBackup ? 'Daily 2:00 AM Google Sheet backup enabled.' : 'Daily auto-backup disabled.');
    });
  }

  function exportCsv() {
    const cols = ['Title','Date','Time','Category','Priority','ReminderMinutes','Status','Location','Notes'];
    const rows = [cols.join(',')].concat(tasks.map(t => cols.map(c => {
      const k = c.charAt(0).toLowerCase() + c.slice(1);
      return '"' + String(t[k] ?? '').replace(/"/g, '""') + '"';
    }).join(',')));
    const blob = new Blob([rows.join('\\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'MyTask-AI-Backup.csv';
    a.click();
  }

  init();
</script>
</body>
</html>
`;

export const GAS_SETUP_GUIDE_MD = `# MyTask AI — Google Apps Script & Google Sheet Backup Guide

## Part 1: Google Apps Script par Run Karne Ka Triqa (Step-by-Step)

1. **Google Apps Script Open Karein:**
   - Browser mein [https://script.google.com](https://script.google.com) open karein aur apne Google account se sign in karein.
   - Top-left par **"New project"** par click karein.

2. **Manifest File (\`appsscript.json\`) Enable Karein:**
   - Left sidebar mein **Project Settings** (⚙️ gear icon) par click karein.
   - **"Show 'appsscript.json' manifest file in editor"** ko check (enable) karein.
   - Wapas **Editor** (\`< >\`) par jayein, \`appsscript.json\` open karein aur is ZIP wali \`appsscript.json\` ka code paste karke **Save** karein.

3. **Backend (\`Code.gs\`) Aur Frontend (\`Index.html\`) Paste Karein:**
   - \`Code.gs\` kholein, purana code delete karein, aur is ZIP ki \`Code.gs\` file ka poora code paste karke Save karein.
   - Left sidebar mein **Files (+)** par click karein -> **HTML** select karein -> file ka naam **\`Index\`** rakhein (exact capital \`I\`, \`Index.html\` ban jayegi).
   - Is ZIP ki \`Index.html\` ka poora code paste karke Save karein.

4. **Gemini API Key Add Karein (Voice AI ke liye):**
   - **Project Settings** (⚙️) mein niche **Script Properties** section par jayein.
   - **"Add script property"** par click karein:
     - **Property:** \`GEMINI_API_KEY\`
     - **Value:** Apni Gemini API key (Google AI Studio se le kar paste karein)
   - **"Save script properties"** par click karein.

5. **Web App Deploy Karein:**
   - Top-right par **Deploy -> New deployment** click karein.
   - Gear icon par click karke **Web app** select karein.
   - **Execute as:** \`User accessing the web app\` (taake har user ki apni private Google Sheet bane).
   - **Who has access:** \`Anyone with Google account\` (ya \`Only myself\` agar sirf apne liye chahiye).
   - **Deploy** par click karein, Google permissions **Allow** karein, aur jo **Web App URL** mile usay phone ya browser mein open karein! (Phone mein Chrome menu -> **Add to Home screen** karke bilkul mobile app ki tarah use karein.)

---

## Part 2: Google Sheet Automatic & Manual Backup Kaise Kaam Karta Hai

1. **Private Google Sheet Database:**
   - Pehli dafa app kholne par Apps Script aapke Google Drive mein automatically ek spreadsheet banata hai: \`MyTask AI — yourname@gmail.com\`.
   - Ismein 2 tabs hotay hain:
     - **\`Tasks\`**: Aapke saare daily tasks, priorities, categories, aur reminder settings live save hoti hain.
     - **\`Backup_History\`**: Har manual ya daily backup ka timestamped snapshot JSON yahan store hota hai taake aap kabhi bhi 1-click **Restore** kar sakein.

2. **Drive Folder Backup (\`MyTask AI Backups\`):**
   - Jab aap app ke **Profile -> Backup to Google Sheet Now** button dabate hain, to yeh na sirf \`Backup_History\` tab update karta hai balkay aapke Google Drive mein **\`MyTask AI Backups\`** folder ke andar poori spreadsheet ki ek alag dated copy bhi save kar deta hai.

3. **Automatic Daily Backup (2:00 AM Trigger):**
   - App ke **Profile** tab mein **"Auto Daily Backup (2:00 AM)"** toggle ON karein.
   - Apps Script automatically ek daily time-driven trigger install kar dega jo roz raat 2 baje aapki poori Google Sheet ka backup bana dega.
`;
