import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { parseEmlContent, parsePastedEmails } from '../lib/emlParser';
import type { EphemeralEmailThread } from '../lib/types';

interface ImportEmailsModalProps {
  isOpen: boolean;
  isBusy: boolean;
  onClose: () => void;
  onDigestThreads: (threads: EphemeralEmailThread[]) => Promise<void>;
}

const PASTE_PLACEHOLDER = `From: CFO Office <cfo@acme.com>
Subject: Q4 Budget Approval Needed by Friday
Date: Tue, 08 Dec 2026 09:15:00 +0530

Please review and approve the revised $42,000 Q4 cloud budget before Friday 5 PM IST.
---
From: Cloud Deals <deals@promo.example>
Subject: 50% off cloud storage this week only

Upgrade now to save on annual plans.`;

export function ImportEmailsModal({
  isOpen,
  isBusy,
  onClose,
  onDigestThreads,
}: ImportEmailsModalProps) {
  const [pastedText, setPastedText] = useState('');
  const [uploadedThreads, setUploadedThreads] = useState<EphemeralEmailThread[]>([]);
  const [uploadedNames, setUploadedNames] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const parsed: EphemeralEmailThread[] = [];
    const names: string[] = [];

    for (let i = 0; i < Math.min(files.length, 15); i++) {
      const file = files[i];
      try {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.eml')) {
          parsed.push(parseEmlContent(text, file.name, i));
        } else {
          parsed.push(...parsePastedEmails(text));
        }
        names.push(file.name);
      } catch {
        setError(`Could not read "${file.name}".`);
      }
    }

    setUploadedThreads((prev) => [...prev, ...parsed].slice(0, 20));
    setUploadedNames((prev) => [...prev, ...names].slice(0, 20));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const fromPaste = pastedText.trim() ? parsePastedEmails(pastedText) : [];
    const combined = [...uploadedThreads, ...fromPaste].slice(0, 20);

    if (combined.length === 0) {
      setError('Upload at least one .eml/.txt file or paste an email below to generate a digest.');
      return;
    }

    await onDigestThreads(combined);
    setPastedText('');
    setUploadedThreads([]);
    setUploadedNames([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-emails-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="import-emails-title" className="text-base font-semibold text-slate-900">
              Digest Any Email (.eml Upload or Paste)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Works with any Gmail, Outlook, Apple Mail, or corporate inbox — no OAuth permissions required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {/* File upload */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".eml,.txt"
              multiple
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              id="eml-file-upload"
            />
            <label
              htmlFor="eml-file-upload"
              className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/30"
            >
              <Upload className="h-5 w-5 text-slate-500" />
              <span className="mt-2 text-xs font-medium text-slate-800">
                Upload .eml or .txt email files (up to 15)
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                In Gmail, open any email → ⋮ menu → Download message (.eml)
              </span>
            </label>

            {uploadedNames.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {uploadedNames.map((name, idx) => (
                  <span
                    key={`${name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700"
                  >
                    <FileText className="h-3 w-3 text-slate-500" />
                    {name}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setUploadedNames([]);
                    setUploadedThreads([]);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 underline underline-offset-2"
                >
                  Clear files
                </button>
              </div>
            )}
          </div>

          {/* Paste text */}
          <div>
            <label htmlFor="paste-emails-textarea" className="block text-xs font-medium text-slate-700 mb-1.5">
              Or paste one or more emails (separate multiple emails with <span className="font-mono">---</span>)
            </label>
            <textarea
              id="paste-emails-textarea"
              rows={8}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={PASTE_PLACEHOLDER}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Links are stripped and OTPs, passwords, and payment numbers are masked in your browser before classification. Full bodies are never saved.
            </p>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {isBusy ? 'Analyzing Emails…' : 'Digest Imported Emails'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
