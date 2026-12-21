import { useState } from 'react';
import { PhoneIncoming, PhoneOutgoing, Search } from 'lucide-react';
import type { CallRecord } from '../types';

interface CallsViewProps {
  calls: CallRecord[];
  initialSelectedCallId?: string | null;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CallsView({ calls, initialSelectedCallId }: CallsViewProps) {
  const [filter, setFilter] = useState<'All' | 'Inbound' | 'Outbound' | 'Escalated' | 'Opted Out'>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialSelectedCallId || calls[0]?.id || '');

  const filtered = calls.filter((c) => {
    const filterOk =
      filter === 'All' ||
      c.call_type === filter ||
      c.call_status === filter;
    const q = search.toLowerCase();
    const searchOk =
      !q ||
      c.customer_name.toLowerCase().includes(q) ||
      c.phone_number.toLowerCase().includes(q) ||
      c.summary.toLowerCase().includes(q);
    return filterOk && searchOk;
  });

  const activeCall = filtered.find((c) => c.id === selectedId) || filtered[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
          Call History & Transcripts
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Review every recorded AI conversation, captured summary, escalation note, and consent audit trail.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-y border-[#E4E1D9] py-3.5">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-0.5 self-start">
          {(['All', 'Inbound', 'Outbound', 'Escalated', 'Opted Out'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search caller or transcript summary..."
            className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[540px]">
        {/* Left List */}
        <div className="lg:col-span-5 acma-card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No calls match your filter.</div>
          ) : (
            <ul className="divide-y divide-[#F0EDE6] max-h-[600px] overflow-y-auto">
              {filtered.map((call) => {
                const isSelected = activeCall?.id === call.id;
                return (
                  <li key={call.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(call.id)}
                      className={`w-full text-left px-5 py-4 transition-colors ${
                        isSelected ? 'bg-[#F0F7F6]' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {call.call_type === 'Inbound' ? (
                            <PhoneIncoming className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                          ) : (
                            <PhoneOutgoing className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                          )}
                          <span className="font-semibold text-sm text-[#0D1F23] truncate">
                            {call.customer_name}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                          {formatDuration(call.call_duration_sec)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        <span
                          className={`font-medium ${
                            call.call_status === 'Completed'
                              ? 'text-teal-800'
                              : call.call_status === 'Escalated'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {call.call_status}
                        </span>{' '}
                        · {call.call_type} · {call.lead_category}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 leading-relaxed">
                        {call.summary}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Transcript Pane */}
        <div className="lg:col-span-7 acma-card flex flex-col overflow-hidden">
          {!activeCall ? (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500">
              Select a call record to inspect its full transcript.
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 px-6 py-4 space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{activeCall.customer_name}</h2>
                    <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                      {activeCall.phone_number} · {new Date(activeCall.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold text-slate-900">{activeCall.lead_category}</p>
                    <p className="font-mono text-slate-500 tabular-nums">
                      {formatDuration(activeCall.call_duration_sec)}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{activeCall.summary}</p>
                <p className="text-[11px] text-slate-500">
                  Recording Notice: {activeCall.recording_notice_given ? 'Announced' : 'Not recorded'} · Outbound/Call Consent:{' '}
                  {activeCall.consent_verified ? 'Verified' : 'Opted Out / Unverified'}
                  {activeCall.escalated_reason ? ` · Handoff Reason: ${activeCall.escalated_reason}` : ''}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3.5 max-h-[460px]">
                {activeCall.transcript.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.role === 'customer'
                        ? 'items-end'
                        : m.role === 'handoff' || m.role === 'system'
                          ? 'items-center'
                          : 'items-start'
                    }`}
                  >
                    {m.role === 'handoff' || m.role === 'system' ? (
                      <div
                        className={`w-full rounded-md border px-3.5 py-2 text-xs ${
                          m.role === 'handoff'
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {m.text}
                      </div>
                    ) : (
                      <div
                        className={`max-w-[85%] rounded-lg px-4 py-2.5 text-sm leading-relaxed ${
                          m.role === 'customer'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        <p>{m.text}</p>
                        <p
                          className={`mt-1 font-mono text-[10px] tabular-nums ${
                            m.role === 'customer' ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {m.role === 'customer' ? activeCall.customer_name : 'AI Agent'} · {m.timestamp}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
