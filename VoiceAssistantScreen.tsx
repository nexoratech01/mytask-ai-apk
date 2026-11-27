import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, Keyboard, Mic, Send, X } from 'lucide-react';
import type { Task, VoiceParseResponse } from '../types/task';
import { getLocalTimeStr, getLocalTodayStr } from '../utils/timeUtils';
import { AiBotIllustration } from './AiBotIllustration';

interface VoiceAssistantScreenProps {
  onBack: () => void;
  onTaskCreated: (task: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => Task;
  onEditCreatedTask: (task: Task) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_PROMPTS = [
  'Kal subah 10 baje client ke sath Zoom meeting high priority',
  'Remind me in 2 minutes to review project budget',
  'Aaj shaam 6 baje gym workout aur 15 minute pehle reminder',
];

export const VoiceAssistantScreen: React.FC<VoiceAssistantScreenProps> = ({
  onBack,
  onTaskCreated,
  onEditCreatedTask,
  onNotify,
}) => {
  const [lang, setLang] = useState<'en-PK' | 'ur-PK' | 'en-US'>('en-PK');
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [assistantMessage, setAssistantMessage] = useState(
    'Speak naturally in Urdu, Roman Urdu, or English. I will set your task and popup reminder automatically.',
  );
  const [showTextBox, setShowTextBox] = useState(false);
  const [manualText, setManualText] = useState('');
  const [lastCreatedTask, setLastCreatedTask] = useState<Task | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleParseAndSave = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;

    setTranscript(clean);
    setProcessing(true);
    setLastCreatedTask(null);
    setAssistantMessage('Understanding your command and scheduling your reminder…');

    try {
      const response = await fetch('/api/voice-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: clean,
          localDate: getLocalTodayStr(),
          localTime: getLocalTimeStr(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi',
        }),
      });

      const data = (await response.json()) as VoiceParseResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Could not parse voice command.');
      }

      if (data.needsClarification) {
        setAssistantMessage(data.clarificationQuestion || 'Please state the task more clearly.');
        onNotify(data.clarificationQuestion || 'Please clarify your task.', true);
        return;
      }

      const created = onTaskCreated({
        title: data.task.title,
        date: data.task.date,
        time: data.task.time,
        endTime: data.task.endTime || '',
        location: data.task.location || '',
        category: data.task.category || 'Work',
        priority: data.task.priority || 'Medium',
        isPriorityChecklist: Boolean(data.task.isPriorityChecklist),
        reminderMinutes:
          typeof data.task.reminderMinutes === 'number' ? data.task.reminderMinutes : 5,
        notes: data.task.notes || '',
        snoozeUntil: null,
        reminderDismissedAt: null,
      });

      setLastCreatedTask(created);
      setAssistantMessage(data.assistantReply || 'Task scheduled with popup reminder!');
      onNotify(`Scheduled: ${created.title}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice parsing failed.';
      setAssistantMessage(msg);
      onNotify(msg, true);
    } finally {
      setProcessing(false);
    }
  };

  const toggleMicrophone = () => {
    if (processing) return;

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SR) {
      setShowTextBox(true);
      onNotify('Browser speech API is unavailable here. Type your voice command below!', true);
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      setSeconds(0);
      setLastCreatedTask(null);
      setAssistantMessage('Listening… Speak your task and reminder time.');
      stopTimer();
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    };

    rec.onend = () => {
      setListening(false);
      stopTimer();
    };

    rec.onerror = (e) => {
      setListening(false);
      stopTimer();
      if (e.error === 'not-allowed') {
        setShowTextBox(true);
        onNotify('Microphone permission denied. You can type your command below instead.', true);
      } else {
        onNotify(`Voice error: ${e.error || 'unknown'}`, true);
      }
    };

    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text) {
        void handleParseAndSave(text);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setShowTextBox(true);
    }
  };

  const handleCancel = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
    }
    stopTimer();
    setListening(false);
    onBack();
  };

  const formattedTimer = `00:${String(seconds).padStart(2, '0')}`;

  return (
    <div className="min-h-[calc(100vh-140px)] flex flex-col justify-between py-2">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={handleCancel}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/25 bg-[#18122b] text-white hover:bg-violet-500/20 transition-colors"
          aria-label="Back to dashboard"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as 'en-PK' | 'ur-PK' | 'en-US')}
          aria-label="Voice recognition language"
          className="min-h-[40px] rounded-xl border border-violet-400/25 bg-[#18122b] px-3 py-2 text-xs font-semibold text-violet-100 focus:border-violet-400 focus:outline-none"
        >
          <option value="en-PK">English / Roman Urdu</option>
          <option value="ur-PK">Urdu (اردو)</option>
          <option value="en-US">English (US)</option>
        </select>
      </div>

      {/* Center AI Prompt + Glowing Waveform Petal Orb */}
      <div className="my-auto flex flex-col items-center text-center px-2 py-6">
        <h2 className="max-w-md font-display text-2xl sm:text-3xl font-bold leading-snug text-white text-balance">
          {transcript ? (
            <>
              &ldquo;<span className="text-fuchsia-300">{transcript}</span>&rdquo;
            </>
          ) : (
            <>
              Hey AI, tell me what task{' '}
              <span className="text-violet-300">we should schedule today?</span>
            </>
          )}
        </h2>

        <p className="mt-3 max-w-md text-xs sm:text-sm text-violet-200/75 leading-relaxed">
          {assistantMessage}
        </p>

        {/* Mesmerizing Petal Waveform Ring matching Screen 2 */}
        <div className="relative my-8 flex h-56 w-56 items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full bg-gradient-to-tr from-violet-600/20 via-fuchsia-500/15 to-cyan-400/20 blur-2xl ${
              listening || processing ? 'animate-orb-pulse' : ''
            }`}
          />

          <svg
            viewBox="0 0 220 220"
            className={`absolute inset-0 h-full w-full ${
              listening || processing ? 'animate-orb-fast' : 'animate-orb-slow'
            }`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="petalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#A78BFA" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#F0ABFC" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            {Array.from({ length: 12 }).map((_, i) => (
              <ellipse
                key={i}
                cx="110"
                cy="42"
                rx="22"
                ry="44"
                fill="none"
                stroke="url(#petalGrad)"
                strokeWidth="1.35"
                transform={`rotate(${i * 30} 110 110)`}
              />
            ))}
          </svg>

          <svg
            viewBox="0 0 220 220"
            className="absolute inset-3 h-[calc(100%-24px)] w-[calc(100%-24px)] animate-orb-reverse"
            aria-hidden="true"
          >
            <circle
              cx="110"
              cy="110"
              r="76"
              fill="none"
              stroke="rgba(232,121,249,0.28)"
              strokeWidth="1"
              strokeDasharray="6 8"
            />
          </svg>

          <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full border border-violet-300/35 bg-gradient-to-b from-[#2f1d54] to-[#140d24] shadow-[0_0_48px_rgba(167,139,250,0.55)]">
            <AiBotIllustration size={66} />
          </div>
        </div>

        {/* Instant Task Confirmation Card */}
        {lastCreatedTask && (
          <div className="mb-5 w-full max-w-md rounded-2xl border border-emerald-400/35 bg-emerald-950/30 p-3.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Check className="h-4 w-4" />
                Task &amp; Reminder Set
              </span>
              <button
                onClick={() => onEditCreatedTask(lastCreatedTask)}
                className="text-xs font-semibold text-violet-200 underline underline-offset-4 hover:text-white"
              >
                Edit details
              </button>
            </div>
            <p className="mt-1 font-display text-sm font-bold text-white">
              {lastCreatedTask.title}
            </p>
            <p className="mt-0.5 text-xs text-violet-200/75 tabular-nums">
              {lastCreatedTask.date || 'Today'}
              {lastCreatedTask.time ? ` · ${lastCreatedTask.time}` : ''}
              {` · ${lastCreatedTask.priority} Priority`}
            </p>
          </div>
        )}

        {/* Quick-try sample voice commands */}
        <div className="w-full max-w-lg">
          <p className="mb-2 text-[11px] font-medium text-violet-300/65">
            Tap an example or speak into your mic:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                onClick={() => void handleParseAndSave(sample)}
                disabled={processing}
                className="rounded-xl border border-violet-400/20 bg-[#18122b] px-3 py-2 text-[11px] text-violet-100/90 hover:border-violet-400/45 hover:bg-violet-500/15 transition-colors text-left"
              >
                &ldquo;{sample}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {/* Optional Keyboard Fallback Drawer */}
        {showTextBox && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualText.trim()) {
                void handleParseAndSave(manualText);
                setManualText('');
              }
            }}
            className="mt-4 flex w-full max-w-md items-center gap-2"
          >
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Type command (e.g. Kal 11 baje meeting set kr do)…"
              className="flex-1 rounded-xl border border-violet-400/30 bg-[#161026] px-3.5 py-2.5 text-xs text-white placeholder:text-violet-300/45 focus:border-violet-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={processing || !manualText.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
              aria-label="Send command"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>

      {/* Bottom Voice Control Dock matching Screen 2 */}
      <div className="flex flex-col items-center gap-2 pb-4">
        <div className="flex items-center justify-center gap-7">
          <button
            onClick={() => setShowTextBox((v) => !v)}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-violet-400/25 bg-[#19132d] text-violet-200 hover:bg-violet-500/20 transition-colors"
            aria-label="Type command instead"
            title="Type command instead"
          >
            {showTextBox ? <Bot className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
          </button>

          <button
            onClick={toggleMicrophone}
            disabled={processing}
            className={`flex h-18 w-18 items-center justify-center rounded-full border transition-all ${
              listening
                ? 'border-fuchsia-300 bg-gradient-to-br from-fuchsia-600 to-violet-700 shadow-[0_0_0_10px_rgba(232,121,249,0.2),0_0_40px_rgba(232,121,249,0.65)] scale-105'
                : 'border-violet-300/60 bg-gradient-to-br from-violet-600 to-[#241345] shadow-[0_0_0_8px_rgba(167,139,250,0.14),0_0_32px_rgba(167,139,250,0.55)] hover:scale-105'
            } text-white`}
            aria-label={listening ? 'Stop listening' : 'Start voice input'}
          >
            <Mic className="h-7 w-7" />
          </button>

          <button
            onClick={handleCancel}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-400/25 bg-[#19132d] text-rose-300 hover:bg-rose-500/15 transition-colors"
            aria-label="Close voice assistant"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <span className="font-mono text-xs text-violet-200/80 tabular-nums">
          {processing ? 'Parsing…' : formattedTimer}
        </span>
      </div>
    </div>
  );
};
