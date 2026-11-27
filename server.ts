import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Parse voice or natural language command (Urdu, Roman Urdu, English) into structured task + reminder
  app.post('/api/voice-parse', async (req, res) => {
    try {
      const transcript = String(req.body?.transcript ?? '').trim();
      const localDate = String(req.body?.localDate ?? new Date().toISOString().slice(0, 10));
      const localTime = String(req.body?.localTime ?? new Date().toTimeString().slice(0, 5));
      const timezone = String(req.body?.timezone ?? 'Asia/Karachi');

      if (!transcript) {
        return res.status(400).json({ error: 'Voice transcript is empty.' });
      }
      if (transcript.length > 2000) {
        return res.status(400).json({ error: 'Please keep the voice command under 2,000 characters.' });
      }

      const ai = getAiClient();

      const prompt = [
        'You are the AI Voice Task & Reminder Scheduler for MyTask AI.',
        'Understand Urdu, Roman Urdu, English, and mixed-language commands accurately.',
        `Current local date: ${localDate}. Current local time: ${localTime}. Timezone: ${timezone}.`,
        'Resolve relative dates and times accurately:',
        '- "aaj" / "today" -> current local date',
        '- "kal" / "tomorrow" -> +1 day from current local date',
        '- "in X minutes" / "X minute baad" -> add X minutes to current local time',
        '- "subah" -> morning (e.g. 09:00 if no specific hour), "shaam" -> evening (e.g. 18:00), "raat" -> night (e.g. 21:00).',
        'If the user asks to set a reminder or task, fill reminderMinutes (0 for exact time, 5 for 5 mins before, etc.) and set autoCreate to true.',
        'Keep title concise and clean.',
        `User command: ${transcript}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Concise actionable task title.' },
              date: { type: Type.STRING, description: 'Task date in YYYY-MM-DD format.' },
              time: { type: Type.STRING, description: 'Start time in 24-hour HH:mm format or empty string.' },
              endTime: { type: Type.STRING, description: 'Optional end time in 24-hour HH:mm format or empty string.' },
              location: { type: Type.STRING, description: 'Meeting link, place, or address if mentioned.' },
              category: {
                type: Type.STRING,
                description: 'One of: Zoom Meet, Google Meet, Work, Personal, Finance, Health.',
              },
              priority: {
                type: Type.STRING,
                description: 'One of: Low, Medium, High.',
              },
              isPriorityChecklist: {
                type: Type.BOOLEAN,
                description: 'True if urgent or marked as a priority checklist item.',
              },
              reminderMinutes: {
                type: Type.INTEGER,
                description: 'Minutes before start time to show popup banner reminder (0, 5, 15, 30, or -1 if disabled).',
              },
              notes: { type: Type.STRING, description: 'Extra details or context.' },
              autoCreate: { type: Type.BOOLEAN, description: 'True when ready to save immediately.' },
              needsClarification: { type: Type.BOOLEAN, description: 'True only if completely unintelligible.' },
              clarificationQuestion: { type: Type.STRING, description: 'Short question if clarification is needed.' },
              assistantReply: {
                type: Type.STRING,
                description: 'Warm, concise 1-sentence confirmation in the user language style.',
              },
            },
            required: [
              'title',
              'date',
              'time',
              'endTime',
              'location',
              'category',
              'priority',
              'isPriorityChecklist',
              'reminderMinutes',
              'notes',
              'autoCreate',
              'needsClarification',
              'clarificationQuestion',
              'assistantReply',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const priorityVal =
        parsed.priority === 'Low' || parsed.priority === 'High' || parsed.priority === 'Medium'
          ? parsed.priority
          : 'Medium';

      return res.json({
        ok: true,
        task: {
          title: String(parsed.title || transcript.slice(0, 80)),
          date: String(parsed.date || localDate),
          time: String(parsed.time || ''),
          endTime: String(parsed.endTime || ''),
          location: String(parsed.location || ''),
          category: String(parsed.category || 'Work'),
          priority: priorityVal,
          isPriorityChecklist: Boolean(parsed.isPriorityChecklist),
          reminderMinutes:
            typeof parsed.reminderMinutes === 'number' ? parsed.reminderMinutes : 5,
          notes: String(parsed.notes || ''),
        },
        autoCreate: parsed.autoCreate !== false,
        needsClarification: Boolean(parsed.needsClarification),
        clarificationQuestion: String(parsed.clarificationQuestion || ''),
        assistantReply: String(parsed.assistantReply || 'Task scheduled with reminder!'),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to parse voice command.';
      return res.status(500).json({ error: message });
    }
  });

  // Generate AI Daily Analysis Report based on user's current tasks
  app.post('/api/ai-report', async (req, res) => {
    try {
      const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks : [];
      const pending = tasks.filter((t: { status?: string }) => t.status === 'Pending');
      const urgentCount = pending.filter((t: { priority?: string }) => t.priority === 'High').length;

      if (pending.length === 0) {
        return res.json({
          ok: true,
          report: 'All caught up! Your queue is clear — tap the AI Voice Orb to plan your next priority.',
        });
      }

      const ai = getAiClient();
      const summaryLines = pending
        .slice(0, 15)
        .map(
          (t: { priority?: string; title?: string; date?: string; time?: string }) =>
            `- [${t.priority || 'Medium'}] ${t.title || 'Task'}${t.date ? ` (${t.date} ${t.time || ''})` : ''}`,
        )
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Summarize these pending tasks into a crisp 2-sentence executive focus briefing (${urgentCount} urgent, ${pending.length} pending):\n${summaryLines}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Be concise, practical, and encouraging. Highlight the single most urgent item first. Maximum 35 words.',
        },
      });

      const report = (response.text ?? '').trim() || `You have ${urgentCount} urgent tasks and ${pending.length} pending items today.`;
      return res.json({ ok: true, report });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to generate AI report.';
      return res.status(500).json({ error: message });
    }
  });

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`MyTask AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
