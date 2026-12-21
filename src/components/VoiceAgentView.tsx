import { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Headphones,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AgentTurnResponse,
  Appointment,
  ComplianceSettings,
  Customer,
  Lead,
  Property,
  RetrievedChunk,
  TranscriptMessage,
} from '../types';

const AGENT_AVATAR_URL = '/src/assets/images/agent_avatar_maya_1797844325664.jpg';

interface VoiceAgentViewProps {
  customers: Customer[];
  leads: Lead[];
  properties: Property[];
  settings: ComplianceSettings;
  preselectedCustomerId?: string | null;
  onCallSaved: (callId: string) => void;
  onRefresh: () => Promise<void>;
}

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function nowStamp(): string {
  return new Date().toTimeString().slice(0, 8);
}

function makeMsgId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function VoiceAgentView({
  customers,
  leads,
  settings,
  preselectedCustomerId,
  onCallSaved,
  onRefresh,
}: VoiceAgentViewProps) {
  const [callType, setCallType] = useState<'Inbound' | 'Outbound'>('Inbound');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(preselectedCustomerId || '');
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('+91 98400 12345');
  const [consentChecked, setConsentChecked] = useState(false);

  const [inCall, setInCall] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [ttsEngine, setTtsEngine] = useState<'gemini' | 'browser'>('gemini');
  const [error, setError] = useState('');

  const [liveCustomer, setLiveCustomer] = useState<Partial<Customer>>({
    intent: 'Buy',
    property_type: 'Any',
  });
  const [leadCategory, setLeadCategory] = useState<'Hot Lead' | 'Warm Lead' | 'Cold Lead'>('Warm Lead');
  const [retrievedChunks, setRetrievedChunks] = useState<RetrievedChunk[]>([]);
  const [lastBooking, setLastBooking] = useState<{
    status: 'booked' | 'unavailable' | 'needs_details' | 'none';
    message?: string;
    appointment?: Appointment;
  } | null>(null);
  const [escalated, setEscalated] = useState(false);
  const [escalatedReason, setEscalatedReason] = useState('');
  const [optedOut, setOptedOut] = useState(false);

  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (preselectedCustomerId) {
      const cust = customers.find((c) => c.id === preselectedCustomerId);
      if (cust && !cust.dnd_opted_out) {
        setCallType('Outbound');
        setSelectedCustomerId(cust.id);
        setCallerName(cust.name);
        setCallerPhone(cust.phone_number);
        setConsentChecked(cust.outbound_consent);
      }
    }
  }, [preselectedCustomerId, customers]);

  useEffect(() => {
    if (!inCall) return;
    const t = window.setInterval(() => setDurationSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [inCall]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, busy]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      recognitionRef.current?.stop();
    };
  }, []);

  async function speakReply(text: string) {
    if (!voiceEnabled) return;
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();

    if (ttsEngine === 'gemini') {
      try {
        setSpeaking(true);
        const res = await apiFetch('/api/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: 'Kore' }),
        });
        if (!res.ok) throw new Error('TTS unavailable');
        const data = (await res.json()) as { audioBase64: string; mimeType: string };
        const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
        audioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        return;
      } catch {
        setSpeaking(false);
      }
    }

    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      utter.lang = 'en-IN';
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    }
  }

  function handleSelectCustomer(id: string) {
    setSelectedCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCallerName(c.name);
      setCallerPhone(c.phone_number);
      setConsentChecked(c.outbound_consent && !c.dnd_opted_out);
    } else {
      setCallerName('');
      setCallerPhone('+91 98400 12345');
      setConsentChecked(false);
    }
  }

  function startCall() {
    setError('');
    if (callType === 'Outbound' && settings.require_outbound_consent && !consentChecked) {
      setError('TRAI Compliance: Please confirm customer consent for outbound calling before dialing.');
      return;
    }

    const existing = selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) : undefined;
    if (callType === 'Outbound' && existing?.dnd_opted_out) {
      setError('This number is marked DND opted out and cannot receive outbound calls.');
      return;
    }

    const initialCust: Partial<Customer> = existing
      ? { ...existing }
      : {
          name: callerName.trim() || undefined,
          phone_number: callerPhone.trim() || undefined,
          intent: 'Buy',
          property_type: 'Any',
          outbound_consent: callType === 'Outbound' ? consentChecked : true,
        };

    setLiveCustomer(initialCust);
    setLeadCategory('Warm Lead');
    setRetrievedChunks([]);
    setLastBooking(null);
    setEscalated(false);
    setEscalatedReason('');
    setOptedOut(false);
    setDurationSec(0);
    setInCall(true);

    const notice = settings.recording_notice_enabled ? ` ${settings.recording_notice_script}` : '';
    const greeting =
      callType === 'Outbound'
        ? `Hello${initialCust.name ? ` ${initialCust.name}` : ''}! This is ${settings.agent_name} calling from ${settings.company_name} regarding your property inquiry.${notice} Is this a good time to talk about your home requirements?`
        : `Hello! Welcome to ${settings.company_name}. I am ${settings.agent_name}, your AI property assistant.${notice} How can I help you today?`;

    setTranscript([
      {
        id: makeMsgId(),
        role: 'agent',
        text: greeting,
        timestamp: nowStamp(),
      },
    ]);
    void speakReply(greeting);
  }

  async function sendUtterance(rawText: string) {
    const text = rawText.trim();
    if (!text || busy || !inCall) return;
    setError('');
    setInputText('');

    const userMsg: TranscriptMessage = {
      id: makeMsgId(),
      role: 'customer',
      text,
      timestamp: nowStamp(),
    };
    const nextHistory = [...transcript, userMsg];
    setTranscript(nextHistory);
    setBusy(true);

    try {
      const res = await apiFetch('/api/agent/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          call_type: callType,
          history: nextHistory,
          customer: liveCustomer,
        }),
      });
      const data = (await res.json()) as AgentTurnResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Agent could not respond.');
      }

      setRetrievedChunks(data.retrieved_chunks || []);

      const ex = data.extracted || {};
      setLiveCustomer((prev) => ({
        ...prev,
        ...(ex.name ? { name: ex.name } : {}),
        ...(ex.phone_number ? { phone_number: ex.phone_number } : {}),
        ...(ex.preferred_location ? { preferred_location: ex.preferred_location } : {}),
        ...(typeof ex.budget_lakhs === 'number'
          ? {
              budget_lakhs: ex.budget_lakhs,
              budget_display:
                ex.budget_lakhs >= 100
                  ? `₹${(ex.budget_lakhs / 100).toFixed(2).replace(/\.?0+$/, '')} Cr`
                  : `₹${ex.budget_lakhs} Lakhs`,
            }
          : {}),
        ...(ex.property_type ? { property_type: ex.property_type } : {}),
        ...(typeof ex.bedrooms === 'number' ? { bedrooms: ex.bedrooms } : {}),
        ...(ex.intent ? { intent: ex.intent } : {}),
        ...(ex.preferred_visit_date ? { preferred_visit_date: ex.preferred_visit_date } : {}),
      }));

      if (ex.lead_category) setLeadCategory(ex.lead_category);
      if (data.appointment_action && data.appointment_action.status !== 'none') {
        setLastBooking(data.appointment_action);
        if (data.appointment_action.status === 'booked') {
          void onRefresh();
        }
      }

      const additions: TranscriptMessage[] = [
        {
          id: makeMsgId(),
          role: 'agent',
          text: data.reply,
          timestamp: nowStamp(),
          sources: data.retrieved_chunks,
        },
      ];

      if (data.escalated) {
        setEscalated(true);
        const reason = ex.handoff_reason || 'Complex query or customer requested human sales advisor.';
        setEscalatedReason(reason);
        additions.push({
          id: makeMsgId(),
          role: 'handoff',
          text: `Transferring call to human sales advisor (${settings.escalation_phone}). Reason: ${reason}`,
          timestamp: nowStamp(),
        });
      }

      if (data.opted_out) {
        setOptedOut(true);
        additions.push({
          id: makeMsgId(),
          role: 'system',
          text: 'DND Opt-Out recorded. This phone number has been suppressed from future outbound calls.',
          timestamp: nowStamp(),
        });
      }

      setTranscript((prev) => [...prev, ...additions]);
      void speakReply(data.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach voice agent.');
    } finally {
      setBusy(false);
    }
  }

  function triggerManualHandoff() {
    if (!inCall || escalated) return;
    setEscalated(true);
    setEscalatedReason('Initiated manually by operator/customer during live call.');
    setTranscript((prev) => [
      ...prev,
      {
        id: makeMsgId(),
        role: 'handoff',
        text: `Escalated to human sales representative at ${settings.escalation_phone}. Full transcript and extracted requirements attached.`,
        timestamp: nowStamp(),
      },
    ]);
  }

  async function endAndSaveCall() {
    if (!inCall) return;
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    recognitionRef.current?.stop();
    setListening(false);
    setSpeaking(false);
    setBusy(true);
    setError('');

    try {
      const res = await apiFetch('/api/calls/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          call_type: callType,
          call_duration_sec: Math.max(durationSec, 15),
          transcript,
          customer: liveCustomer,
          escalated,
          escalated_reason: escalatedReason,
          opted_out: optedOut,
          recording_notice_given: settings.recording_notice_enabled,
          consent_verified: callType === 'Inbound' ? true : consentChecked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save call record.');
      setInCall(false);
      await onRefresh();
      onCallSaved(data.call.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save call.');
    } finally {
      setBusy(false);
    }
  }

  function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setError('Live microphone recognition is unavailable in this browser. Type below or upload an audio clip.');
      return;
    }

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-IN';
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const spoken = last?.[0]?.transcript;
      if (spoken) {
        void sendUtterance(spoken);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setError('Microphone capture stopped. Please verify mic permission or type your message.');
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !inCall) return;
    setError('');
    setBusy(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const resultStr = String(reader.result || '');
          const base64 = resultStr.split(',')[1] || '';
          const res = await apiFetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audio_base64: base64,
              mime_type: file.type || 'audio/mp3',
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Audio transcription failed.');
          if (data.text) {
            setBusy(false);
            await sendUtterance(data.text);
          } else {
            throw new Error('No speech detected in uploaded clip.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Transcription error.');
          setBusy(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setBusy(false);
    } finally {
      e.target.value = '';
    }
  }

  const eligibleOutbound = customers.filter((c) => !c.dnd_opted_out);
  const samplePrompts = [
    'I am looking for a 2BHK apartment in Chennai around 60 lakhs.',
    'Can you tell me the amenities and RERA details for Emerald Bay Residences?',
    'Please schedule a site visit for Emerald Bay tomorrow at 11:00 AM. My name is Arjun, +91 98401 77889.',
    'I want to speak with a human advisor regarding NRI payment milestones.',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
            AI Voice Calling Studio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Natural inbound and outbound buyer conversations for {settings.company_name}, grounded strictly in live property records.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setVoiceEnabled((v) => !v);
              if (voiceEnabled) {
                audioRef.current?.pause();
                window.speechSynthesis?.cancel();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DAD6CC] bg-white px-3.5 py-2 text-xs font-medium text-[#0D1F23] hover:bg-[#FAF9F6] whitespace-nowrap"
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5 text-teal-700" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
            {voiceEnabled ? 'Audio On' : 'Muted'}
          </button>
          <select
            aria-label="Text-to-speech engine"
            value={ttsEngine}
            onChange={(e) => setTtsEngine(e.target.value as 'gemini' | 'browser')}
            className="rounded-lg border border-[#DAD6CC] bg-white px-3 py-2 text-xs font-medium text-[#0D1F23] focus:border-teal-700 focus:outline-none"
          >
            <option value="gemini">Studio Voice</option>
            <option value="browser">Browser Voice</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Split Calling Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 acma-card overflow-hidden flex flex-col min-h-[620px]">
          {/* Deep Twilight Concierge Header Stage */}
          <div className="bg-[#0D1F23] text-white px-6 py-5 flex items-center justify-between gap-4 border-b border-white/10">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={AGENT_AVATAR_URL}
                  alt={`${settings.agent_name}, AI real estate advisor`}
                  referrerPolicy="no-referrer"
                  className="h-13 w-13 rounded-full object-cover object-top ring-2 ring-[#DFBE82]/60"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-lg font-medium text-[#FAF8F4] leading-tight truncate">
                  {settings.agent_name}
                </p>
                <p className="mt-0.5 text-xs text-[#A9BABC] flex items-center gap-2">
                  {inCall ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-pulse" />
                      <span className="text-[#DFBE82] font-medium">{callType} Call</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-white tabular-nums">{formatTimer(durationSec)}</span>
                    </>
                  ) : (
                    <span>{settings.company_name} · Concierge Line</span>
                  )}
                </p>
              </div>
            </div>

            {inCall && (speaking || listening) ? (
              <div className="flex items-center gap-1 h-7 px-2" aria-label={speaking ? 'Agent speaking' : 'Listening'}>
                {[0, 120, 240, 80, 180].map((delay, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: `${delay}ms` }}
                    className={`voice-bar w-1 rounded-full ${
                      listening ? 'bg-rose-400 h-5' : 'bg-[#5EEAD4] h-6'
                    }`}
                  />
                ))}
              </div>
            ) : null}

            {inCall && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={escalated}
                  onClick={triggerManualHandoff}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-50 whitespace-nowrap"
                >
                  <Headphones className="h-3.5 w-3.5 text-[#DFBE82]" />
                  {escalated ? 'Escalated' : 'Handoff'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={endAndSaveCall}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End Call
                </button>
              </div>
            )}
          </div>

          {!inCall ? (
            <div className="flex-1 p-7 sm:p-9 flex flex-col justify-center max-w-lg mx-auto w-full space-y-5">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-2">Select Call Direction</p>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE5] p-1">
                  {(['Inbound', 'Outbound'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCallType(mode)}
                      className={`rounded-md py-2.5 text-sm font-medium transition-all ${
                        callType === mode
                          ? 'bg-white text-[#0D1F23] shadow-xs'
                          : 'text-slate-600 hover:text-[#0D1F23]'
                      }`}
                    >
                      {mode} Call
                    </button>
                  ))}
                </div>
              </div>

              {callType === 'Outbound' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Consented Lead (optional)
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D4CA] bg-white px-3.5 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
                  >
                    <option value="">Dial new number</option>
                    {eligibleOutbound.map((c) => {
                      const ld = leads.find((l) => l.customer_id === c.id);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone_number}) — {ld?.lead_category || 'Lead'}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Customer Name</label>
                  <input
                    value={callerName}
                    onChange={(e) => setCallerName(e.target.value)}
                    placeholder="Optional for inbound"
                    className="w-full rounded-lg border border-[#D8D4CA] px-3.5 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <input
                    value={callerPhone}
                    onChange={(e) => setCallerPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D4CA] px-3.5 py-2.5 text-sm font-mono focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              {callType === 'Outbound' && (
                <label className="flex items-start gap-3 rounded-lg border border-[#E4E1D9] bg-[#FAF9F6] p-3.5 text-xs text-slate-700 cursor-pointer leading-relaxed">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 accent-teal-700"
                  />
                  <span>
                    I confirm this customer provided explicit consent for outbound real estate calls within TRAI hours ({settings.calling_window_start}–{settings.calling_window_end} IST) and is not under DND opt-out.
                  </span>
                </label>
              )}

              <div className="flex items-center gap-2.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0" />
                <span>
                  {settings.recording_notice_enabled
                    ? 'Recording disclosure is announced automatically at call start.'
                    : 'Recording notice is disabled in Compliance Settings.'}
                </span>
              </div>

              <button
                type="button"
                onClick={startCall}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[#0D645D] shadow-sm"
              >
                <PhoneCall className="h-4 w-4" />
                Start {callType} Call
              </button>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4 bg-[#FAF9F6] max-h-[430px]">
                {transcript.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.role === 'customer'
                        ? 'items-end'
                        : m.role === 'system' || m.role === 'handoff'
                          ? 'items-center'
                          : 'items-start'
                    }`}
                  >
                    {m.role === 'system' || m.role === 'handoff' ? (
                      <div
                        className={`w-full rounded-lg border px-4 py-2.5 text-xs ${
                          m.role === 'handoff'
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-[#E4E1D9] bg-white text-slate-700'
                        }`}
                      >
                        <span className="font-semibold mr-1.5">
                          {m.role === 'handoff' ? 'Human Handoff:' : 'Compliance Notice:'}
                        </span>
                        {m.text}
                      </div>
                    ) : (
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          m.role === 'customer'
                            ? 'bg-[#0D1F23] text-[#FAF8F4] rounded-br-sm'
                            : 'bg-white border border-[#E4E1D9] text-[#0D1F23] rounded-bl-sm shadow-[0_1px_2px_rgba(13,31,35,0.03)]'
                        }`}
                      >
                        <p>{m.text}</p>
                        <p
                          className={`mt-1.5 font-mono text-[10px] tabular-nums ${
                            m.role === 'customer' ? 'text-[#A9BABC]' : 'text-slate-400'
                          }`}
                        >
                          {m.role === 'customer' ? 'Customer' : settings.agent_name} · {m.timestamp}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
                {busy && (
                  <div className="flex items-start">
                    <div className="rounded-2xl rounded-bl-sm bg-white border border-[#E4E1D9] px-4 py-2.5 text-xs text-slate-500">
                      Checking property knowledge base...
                    </div>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>

              <div className="border-t border-[#EAE7E0] bg-white px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
                <span className="text-[11px] font-medium text-slate-400 shrink-0">Try asking:</span>
                {samplePrompts.map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={busy}
                    onClick={() => void sendUtterance(prompt)}
                    className="rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-2.5 py-1 text-[11px] text-slate-600 hover:bg-[#EFECE5] hover:text-[#0D1F23] whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {i === 0
                      ? '2BHK Chennai ~₹60L'
                      : i === 1
                        ? 'Emerald Bay amenities'
                        : i === 2
                          ? 'Book visit tomorrow 11:00'
                          : 'Request human advisor'}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendUtterance(inputText);
                }}
                className="border-t border-[#EAE7E0] bg-white p-4 flex items-center gap-2.5"
              >
                <button
                  type="button"
                  onClick={toggleMic}
                  title={listening ? 'Stop listening' : 'Speak into microphone'}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                    listening
                      ? 'border-rose-500 bg-rose-50 text-rose-700 animate-pulse'
                      : 'border-[#D8D4CA] bg-white text-[#0D1F23] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => void handleAudioUpload(e)}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload voice clip to transcribe"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8D4CA] bg-white text-[#0D1F23] hover:bg-[#FAF9F6] shrink-0 disabled:opacity-50"
                >
                  <FileAudio className="h-4 w-4" />
                </button>
                <input
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={busy}
                  placeholder="Speak with mic or type what the customer says..."
                  className="flex-1 rounded-lg border border-[#D8D4CA] px-3.5 py-2.5 text-sm focus:border-teal-700 focus:outline-none disabled:bg-slate-50"
                />
                <button
                  type="submit"
                  disabled={busy || !inputText.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 text-sm font-medium text-white hover:bg-[#0D645D] disabled:opacity-50 shrink-0"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>

        {/* Right Side Intelligence Panels */}
        <div className="lg:col-span-5 space-y-5">
          {lastBooking && lastBooking.status !== 'none' && (
            <div
              className={`rounded-xl border px-5 py-4 text-sm ${
                lastBooking.status === 'booked'
                  ? 'border-teal-200 bg-teal-50 text-teal-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <p className="font-semibold text-xs mb-1">
                {lastBooking.status === 'booked'
                  ? 'Database Appointment Confirmed'
                  : 'Appointment Slot Verification'}
              </p>
              <p className="text-xs leading-relaxed">{lastBooking.message}</p>
            </div>
          )}

          <div className="acma-card p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-medium text-[#0D1F23]">Captured Requirements</h2>
              <span
                className={`text-xs font-semibold ${
                  leadCategory === 'Hot Lead'
                    ? 'text-teal-800'
                    : leadCategory === 'Warm Lead'
                      ? 'text-amber-700'
                      : 'text-slate-500'
                }`}
              >
                {leadCategory}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-xs">
              <div>
                <dt className="text-slate-500">Customer Name</dt>
                <dd className="mt-1 font-semibold text-[#0D1F23]">{liveCustomer.name || 'Not captured'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-1 font-mono text-[#0D1F23] tabular-nums">
                  {liveCustomer.phone_number || 'Not captured'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Preferred Location</dt>
                <dd className="mt-1 font-semibold text-[#0D1F23]">
                  {liveCustomer.preferred_location || 'Not captured'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Budget Range</dt>
                <dd className="mt-1 font-mono font-medium text-[#0D1F23] tabular-nums">
                  {liveCustomer.budget_display || 'Not captured'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Property Type</dt>
                <dd className="mt-1 font-semibold text-[#0D1F23]">
                  {liveCustomer.property_type && liveCustomer.property_type !== 'Any'
                    ? liveCustomer.property_type
                    : 'Any'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Bedrooms</dt>
                <dd className="mt-1 font-mono text-[#0D1F23] tabular-nums">
                  {liveCustomer.bedrooms ? `${liveCustomer.bedrooms} BHK` : 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Intent</dt>
                <dd className="mt-1 font-semibold text-[#0D1F23]">{liveCustomer.intent || 'Buy'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Preferred Visit</dt>
                <dd className="mt-1 font-mono text-[#0D1F23] tabular-nums">
                  {liveCustomer.preferred_visit_date || 'Not scheduled'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="acma-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-medium text-[#0D1F23]">Retrieved Knowledge</h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {retrievedChunks.length} sources
              </span>
            </div>
            {retrievedChunks.length === 0 ? (
              <p className="text-xs leading-relaxed text-slate-500">
                As the caller asks about neighborhoods, pricing, amenities, RERA IDs, or site visit timings, matched excerpts from {settings.company_name}&apos;s documents appear here.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE5] max-h-[300px] overflow-y-auto">
                {retrievedChunks.map((chunk) => (
                  <li key={chunk.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0D1F23] truncate">{chunk.document_name}</span>
                      <span className="font-mono text-[11px] text-teal-800 tabular-nums shrink-0">
                        {Math.round(chunk.score * 100)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full rounded-full bg-[#EFECE5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-700"
                        style={{ width: `${Math.max(8, Math.round(chunk.score * 100))}%` }}
                      />
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-600 line-clamp-4">
                      {chunk.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
