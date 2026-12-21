import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ArrowUpRight, CalendarDays, PhoneCall, Upload } from 'lucide-react';
import type { DashboardSnapshot } from '../types';
import { PropertyMedia } from './PropertyMedia';

const HERO_RESIDENCE_URL = '/src/assets/images/acma_hero_residence_1797845264470.jpg';

export type NavTab =
  | 'overview'
  | 'voice'
  | 'properties'
  | 'knowledge'
  | 'leads'
  | 'calls'
  | 'appointments'
  | 'settings';

interface OverviewViewProps {
  data: DashboardSnapshot;
  onNavigate: (tab: NavTab) => void;
  onInspectCall: (callId: string) => void;
  onBookProperty: (propertyId: string) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function OverviewView({
  data,
  onNavigate,
  onInspectCall,
  onBookProperty,
}: OverviewViewProps) {
  const totalCalls = data.calls.length;
  const successfulCalls = data.calls.filter((c) => c.call_status === 'Completed').length;
  const successRate = totalCalls > 0 ? Math.round((successfulCalls / totalCalls) * 100) : 0;
  const hotLeads = data.leads.filter((l) => l.lead_category === 'Hot Lead').length;
  const warmLeads = data.leads.filter((l) => l.lead_category === 'Warm Lead').length;
  const coldLeads = data.leads.filter((l) => l.lead_category === 'Cold Lead').length;
  const scheduledVisits = data.appointments.filter(
    (a) => a.appointment_status === 'Scheduled' || a.appointment_status === 'Pending'
  ).length;
  const activeListings = data.properties.filter((p) => p.availability_status !== 'Sold Out').length;

  const leadChartData = [
    { name: 'Hot Leads', count: hotLeads, color: '#0F766E' },
    { name: 'Warm Leads', count: warmLeads, color: '#B89253' },
    { name: 'Cold Leads', count: coldLeads, color: '#64748B' },
  ];

  const callChartData = [
    { name: 'Inbound', count: data.calls.filter((c) => c.call_type === 'Inbound').length, color: '#0F766E' },
    { name: 'Outbound', count: data.calls.filter((c) => c.call_type === 'Outbound').length, color: '#0D1F23' },
    { name: 'Escalated', count: data.calls.filter((c) => c.call_status === 'Escalated').length, color: '#B89253' },
    { name: 'Opted Out', count: data.calls.filter((c) => c.call_status === 'Opted Out').length, color: '#B91C1C' },
  ];

  const featuredProperties = data.properties.filter((p) => p.image_url).slice(0, 3);
  const upcomingAppointments = data.appointments
    .filter((a) => a.appointment_status === 'Scheduled' || a.appointment_status === 'Pending')
    .sort((a, b) =>
      `${a.appointment_date} ${a.appointment_time}`.localeCompare(
        `${b.appointment_date} ${b.appointment_time}`
      )
    )
    .slice(0, 4);
  const recentCalls = data.calls.slice(0, 5);

  return (
    <div className="space-y-9">
      {/* Signature Twilight Architectural Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0D1F23] min-h-[270px] flex flex-col justify-between p-7 sm:p-10 shadow-[0_18px_45px_rgba(13,31,35,0.12)]">
        <img
          src={HERO_RESIDENCE_URL}
          alt="ACMA Real Estate Company luxury twilight residence"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0A181B]/95 via-[#0A181B]/78 to-[#0A181B]/30"
          aria-hidden="true"
        />

        <div className="relative max-w-2xl space-y-4">
          <p className="text-xs font-medium tracking-wider text-[#DFBE82] uppercase">
            {data.settings.company_name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#FAF8F4] leading-[1.14] [text-wrap:balance]">
            Voice concierge operations and property intelligence.
          </h1>
          <p className="text-sm sm:text-[15px] leading-relaxed text-[#D2DCDF] max-w-xl">
            Manage inbound and outbound buyer calls, verify live RAG property knowledge, qualify leads automatically, and schedule confirmed site visits from one workspace.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-medium text-white transition-all hover:bg-[#11837A] shadow-sm whitespace-nowrap"
            >
              <PhoneCall className="h-4 w-4" strokeWidth={1.8} />
              Launch Voice Agent
            </button>
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 backdrop-blur-sm px-4 py-2.5 text-sm font-medium text-[#FAF8F4] transition-all hover:bg-white/20 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              Upload Property Docs
            </button>
          </div>
        </div>
      </section>

      {/* Architectural Hairline KPI Strip */}
      <div className="acma-card grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE7E0] overflow-hidden">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Total Calls</p>
          <p className="mt-2.5 font-mono text-3xl font-medium text-[#0D1F23] tabular-nums tracking-tight">
            {totalCalls}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            <span className="font-medium text-teal-800">{successRate}%</span> completion rate
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Qualified Leads</p>
          <p className="mt-2.5 font-mono text-3xl font-medium text-[#0D1F23] tabular-nums tracking-tight">
            {data.leads.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {hotLeads} Hot · {warmLeads} Warm · {coldLeads} Cold
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Active Listings</p>
          <p className="mt-2.5 font-mono text-3xl font-medium text-[#0D1F23] tabular-nums tracking-tight">
            {activeListings}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            of {data.properties.length} portfolio units
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Scheduled Visits</p>
          <p className="mt-2.5 font-mono text-3xl font-medium text-[#0D1F23] tabular-nums tracking-tight">
            {scheduledVisits}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Confirmed & pending tours</p>
        </div>
        <div className="p-6 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500">RAG Knowledge</p>
          <p className="mt-2.5 font-mono text-3xl font-medium text-[#0D1F23] tabular-nums tracking-tight">
            {data.chunk_count}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {data.documents.length} documents indexed
          </p>
        </div>
      </div>

      {/* Featured Portfolio Editorial Preview */}
      {featuredProperties.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-tight text-[#0D1F23]">
                Featured Residences
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                High-demand listings synced directly with the AI calling assistant.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('properties')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-900 whitespace-nowrap"
            >
              Full Portfolio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredProperties.map((p) => (
              <article key={p.id} className="acma-card acma-card-hover group overflow-hidden flex flex-col">
                <div className="relative">
                  <PropertyMedia property={p} className="aspect-[16/10] w-full" />
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0A181B]/75 via-[#0A181B]/25 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-4 bottom-3 flex items-end justify-between text-white">
                    <span className="text-xs font-medium text-white/90">
                      {p.location}, {p.city}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums">
                      {p.price_display}
                    </span>
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="font-display text-lg font-medium text-[#0D1F23]">
                    {p.property_name}
                  </h3>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {p.bedrooms > 0 ? `${p.bedrooms} BHK · ${p.bathrooms} Bath · ` : ''}
                    {p.area_sqft.toLocaleString('en-IN')} sq ft
                  </p>
                  <div className="mt-auto pt-4 flex items-center justify-between border-t border-[#EFECE5] text-xs">
                    <span
                      className={`font-medium ${
                        p.availability_status === 'Available'
                          ? 'text-teal-800'
                          : p.availability_status === 'Limited'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {p.availability_status} · {p.possession}
                    </span>
                    <button
                      type="button"
                      disabled={p.availability_status === 'Sold Out'}
                      onClick={() => onBookProperty(p.id)}
                      className="font-semibold text-[#0D1F23] hover:text-teal-800 disabled:text-slate-400"
                    >
                      Book Visit
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Analytics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="acma-card p-6 sm:p-7">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-lg font-medium text-[#0D1F23]">Lead Qualification</h2>
              <p className="text-xs text-slate-500 mt-0.5">Automatic buyer scoring across recorded conversations</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 whitespace-nowrap"
            >
              View Leads <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leadChartData} barSize={46} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECE9E1" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F8F7F4' }}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E1D9',
                    boxShadow: '0 8px 20px rgba(13,31,35,0.06)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {leadChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="acma-card p-6 sm:p-7">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-lg font-medium text-[#0D1F23]">Call Outcomes</h2>
              <p className="text-xs text-slate-500 mt-0.5">Inbound, outbound, human handoffs, and opt-outs</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calls')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 whitespace-nowrap"
            >
              View Calls <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={callChartData} barSize={42} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECE9E1" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F8F7F4' }}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E4E1D9',
                    boxShadow: '0 8px 20px rgba(13,31,35,0.06)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {callChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 acma-card overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE7E0]">
            <h2 className="font-display text-lg font-medium text-[#0D1F23]">Recent Call Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('calls')}
              className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap"
            >
              All Transcripts
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAE7E0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Caller</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-6 py-3 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {recentCalls.map((call) => (
                  <tr
                    key={call.id}
                    onClick={() => onInspectCall(call.id)}
                    className="cursor-pointer transition-colors hover:bg-[#FAF9F6]"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-[#0D1F23]">{call.customer_name}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">{call.phone_number}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{call.call_type}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-medium ${
                          call.call_status === 'Completed'
                            ? 'text-teal-800'
                            : call.call_status === 'Escalated'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {call.call_status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                      {call.lead_category}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {formatDuration(call.call_duration_sec)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="acma-card flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE7E0]">
            <h2 className="font-display text-lg font-medium text-[#0D1F23]">Upcoming Visits</h2>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap"
            >
              Manage
            </button>
          </div>
          {upcomingAppointments.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 flex-1 flex flex-col items-start justify-center">
              <p>No upcoming site visits scheduled.</p>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="mt-3 text-xs font-semibold text-teal-800 hover:underline"
              >
                Schedule a visit
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#F0EDE6] flex-1">
              {upcomingAppointments.map((apt) => (
                <li key={apt.id} className="px-6 py-4 hover:bg-[#FAF9F6] transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0D1F23]">{apt.property_name}</p>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        apt.appointment_status === 'Scheduled' ? 'text-teal-800' : 'text-amber-700'
                      }`}
                    >
                      {apt.appointment_status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {apt.customer_name} · {apt.location}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-xs text-slate-500 tabular-nums">
                    <CalendarDays className="h-3.5 w-3.5 text-[#B89253]" />
                    {apt.appointment_date} at {apt.appointment_time}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
