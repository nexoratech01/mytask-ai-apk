import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileSpreadsheet, X } from 'lucide-react';
import {
  GAS_APPSSCRIPT_JSON,
  GAS_CODE_GS,
  GAS_INDEX_HTML,
} from '../gas/gasTemplates';
import { downloadAppsScriptZip } from '../gas/downloadGasZip';

interface GasSetupGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type CodeTab = 'Code.gs' | 'Index.html' | 'appsscript.json';

export const GasSetupGuideModal: React.FC<GasSetupGuideModalProps> = ({
  isOpen,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CodeTab>('Code.gs');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const codeMap: Record<CodeTab, string> = {
    'Code.gs': GAS_CODE_GS,
    'Index.html': GAS_INDEX_HTML,
    'appsscript.json': GAS_APPSSCRIPT_JSON,
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeMap[activeTab]);
      setCopied(true);
      onNotify(`${activeTab} copied to clipboard!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Copy failed — use Download ZIP instead.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-violet-400/30 bg-[#140e24] p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Google Apps Script &amp; Google Sheet Backup Guide
            </h3>
            <p className="mt-1 text-xs text-violet-200/75">
              Complete step-by-step setup to run MyTask AI on script.google.com with private Sheet storage &amp; automated Drive backups.
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-violet-200 hover:bg-white/10"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Download ZIP Action */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-400/25 bg-gradient-to-r from-violet-900/40 to-fuchsia-900/30 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/20 text-violet-200">
              <FileCode2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">MyTask-AI-AppsScript.zip</p>
              <p className="text-xs text-violet-200/75">
                Includes Code.gs, Index.html, appsscript.json &amp; SETUP_GUIDE.md
              </p>
            </div>
          </div>

          <button
            onClick={() => void downloadAppsScriptZip()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/25 hover:brightness-110 transition-all whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Download ZIP
          </button>
        </div>

        {/* Step-by-Step Instructions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-violet-400/18 bg-[#1a1330] p-4 space-y-2.5">
            <h4 className="font-display text-sm font-bold text-white">
              01. Deploy on Google Apps Script
            </h4>
            <ol className="list-decimal pl-4 space-y-2 text-xs text-violet-100/85 leading-relaxed">
              <li>
                Open <strong>script.google.com</strong> and click <strong>New project</strong>.
              </li>
              <li>
                Go to <strong>Project Settings (⚙️)</strong> and enable{' '}
                <em>&ldquo;Show appsscript.json manifest file in editor&rdquo;</em>.
              </li>
              <li>
                Paste <strong>appsscript.json</strong> and <strong>Code.gs</strong> from the ZIP.
              </li>
              <li>
                Click <strong>Files (+) → HTML</strong>, name it exactly{' '}
                <code className="font-mono text-fuchsia-300">Index</code>, and paste{' '}
                <strong>Index.html</strong>.
              </li>
              <li>
                In <strong>Project Settings → Script Properties</strong>, add property{' '}
                <code className="font-mono text-fuchsia-300">GEMINI_API_KEY</code> with your Gemini key.
              </li>
              <li>
                Click <strong>Deploy → New deployment → Web app</strong>. Set{' '}
                <strong>Execute as: User accessing the web app</strong> and{' '}
                <strong>Who has access: Anyone with Google account</strong>.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-violet-400/18 bg-[#1a1330] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
              <h4 className="font-display text-sm font-bold text-white">
                02. Google Sheet Backup &amp; Auto-Sync
              </h4>
            </div>
            <ul className="space-y-2 text-xs text-violet-100/85 leading-relaxed">
              <li>
                <strong>Automatic Database:</strong> First launch automatically creates a private spreadsheet{' '}
                <code className="font-mono text-violet-200">MyTask AI — your@gmail.com</code> in your Google Drive.
              </li>
              <li>
                <strong>Two Protected Tabs:</strong> <code className="font-mono text-emerald-300">Tasks</code> stores live tasks &amp; reminder times, while{' '}
                <code className="font-mono text-emerald-300">Backup_History</code> keeps timestamped JSON snapshots.
              </li>
              <li>
                <strong>Drive Backup Copies:</strong> Clicking <em>&ldquo;Backup to Google Sheet Now&rdquo;</em> saves a snapshot row AND copies a dated spreadsheet into a{' '}
                <code className="font-mono text-violet-200">MyTask AI Backups</code> folder in Google Drive.
              </li>
              <li>
                <strong>Daily 2:00 AM Auto-Backup:</strong> Toggle <em>Auto Daily Backup</em> inside Profile to install an automatic Apps Script time trigger.
              </li>
            </ul>
          </div>
        </div>

        {/* Code Preview & Quick Copy */}
        <div className="rounded-2xl border border-violet-400/20 bg-[#0d0918] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              {(['Code.gs', 'Index.html', 'appsscript.json'] as CodeTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs transition-colors ${
                    activeTab === tab
                      ? 'bg-violet-600 text-white font-semibold'
                      : 'text-violet-300/70 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <button
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/25 bg-white/5 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-white/10"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : `Copy ${activeTab}`}
            </button>
          </div>

          <pre className="max-h-60 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-violet-100/85">
            {codeMap[activeTab]}
          </pre>
        </div>
      </div>
    </div>
  );
};
