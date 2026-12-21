import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { ComplianceSettings } from '../types';

interface ComplianceViewProps {
  settings: ComplianceSettings;
  onRefresh: () => Promise<void>;
}

export function ComplianceView({ settings, onRefresh }: ComplianceViewProps) {
  const [form, setForm] = useState<ComplianceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Could not save settings.');
      await onRefresh();
      setMessage('Agent and compliance settings saved.');
    } catch {
      setMessage('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setMessage('');
    try {
      const res = await apiFetch('/api/reset-demo', { method: 'POST' });
      if (!res.ok) throw new Error('Reset failed.');
      await onRefresh();
      setMessage('Sample dataset restored.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
          Agent & Compliance Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Configure company identity, human escalation desk, TRAI calling hours, outbound consent checks, and call recording disclosures.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {message}
        </div>
      )}

      <form onSubmit={handleSave} className="acma-card divide-y divide-[#EAE7E0] overflow-hidden">
        <div className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Persona & Escalation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
              <input
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">AI Agent Name</label>
              <input
                value={form.agent_name}
                onChange={(e) => setForm({ ...form, agent_name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Human Sales Escalation Number
              </label>
              <input
                value={form.escalation_phone}
                onChange={(e) => setForm({ ...form, escalation_phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Telecom & TRAI Safeguards</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Calling Window Start (IST)</label>
              <input
                type="time"
                value={form.calling_window_start}
                onChange={(e) => setForm({ ...form, calling_window_start: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Calling Window End (IST)</label>
              <input
                type="time"
                value={form.calling_window_end}
                onChange={(e) => setForm({ ...form, calling_window_end: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.require_outbound_consent}
              onChange={(e) => setForm({ ...form, require_outbound_consent: e.target.checked })}
              className="mt-1 accent-teal-700"
            />
            <span>Require explicit customer consent confirmation before initiating outbound calls</span>
          </label>

          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.recording_notice_enabled}
              onChange={(e) => setForm({ ...form, recording_notice_enabled: e.target.checked })}
              className="mt-1 accent-teal-700"
            />
            <span>Announce recording disclosure at the beginning of every inbound and outbound call</span>
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Recording Notice Script</label>
            <textarea
              rows={2}
              value={form.recording_notice_script}
              onChange={(e) => setForm({ ...form, recording_notice_script: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.strict_rag_grounding}
              onChange={(e) => setForm({ ...form, strict_rag_grounding: e.target.checked })}
              className="mt-1 accent-teal-700"
            />
            <span>Enforce strict RAG grounding (prevent unverified pricing, availability, or amenity claims)</span>
          </label>
        </div>

        <div className="px-6 py-4 flex items-center justify-between bg-slate-50/70 rounded-b-lg">
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetting ? 'Restoring...' : 'Restore Sample Dataset'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
