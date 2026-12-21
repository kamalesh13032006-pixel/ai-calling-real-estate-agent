import { useState } from 'react';
import { Download, PhoneCall, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Customer, FollowUpStatus, Lead, LeadCategory, PropertyType } from '../types';

interface LeadsViewProps {
  leads: Lead[];
  customers: Customer[];
  onRefresh: () => Promise<void>;
  onCallCustomer: (customerId: string) => void;
}

const FOLLOW_UP_OPTIONS: FollowUpStatus[] = [
  'New',
  'Contacted',
  'Visit Scheduled',
  'Handoff Pending',
  'Opted Out',
  'Closed',
];

export function LeadsView({ leads, customers, onRefresh, onCallCustomer }: LeadsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | LeadCategory>('All');
  const [search, setSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [propType, setPropType] = useState<PropertyType | 'Any'>('Apartment');
  const [bedrooms, setBedrooms] = useState('2');
  const [consent, setConsent] = useState(true);
  const [category, setCategory] = useState<LeadCategory>('Warm Lead');

  const custMap = new Map(customers.map((c) => [c.id, c]));

  const rows = leads
    .map((lead) => ({ lead, customer: custMap.get(lead.customer_id) }))
    .filter((r): r is { lead: Lead; customer: Customer } => Boolean(r.customer))
    .filter(({ lead, customer }) => {
      const catOk = categoryFilter === 'All' || lead.lead_category === categoryFilter;
      const q = search.toLowerCase();
      const searchOk =
        !q ||
        customer.name.toLowerCase().includes(q) ||
        customer.phone_number.toLowerCase().includes(q) ||
        customer.preferred_location.toLowerCase().includes(q) ||
        lead.summary.toLowerCase().includes(q);
      return catOk && searchOk;
    });

  const selected = rows.find((r) => r.lead.id === selectedLeadId) || null;

  async function updateLead(id: string, patch: Partial<Lead>) {
    await apiFetch(`/api/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await onRefresh();
  }

  async function handleAddLead(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await apiFetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone_number: phone,
          preferred_location: location,
          budget_lakhs: budget ? Number(budget) : null,
          property_type: propType,
          bedrooms: bedrooms ? Number(bedrooms) : null,
          outbound_consent: consent,
          lead_category: category,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add lead.');
      setShowAdd(false);
      setName('');
      setPhone('+91 ');
      setLocation('');
      setBudget('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lead.');
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    const header = [
      'Name',
      'Phone',
      'Location',
      'Budget',
      'Type',
      'Category',
      'Follow-Up Status',
      'DND Opted Out',
      'Summary',
    ];
    const lines = rows.map(({ lead, customer }) =>
      [
        customer.name,
        customer.phone_number,
        customer.preferred_location,
        customer.budget_display,
        customer.property_type,
        lead.lead_category,
        lead.follow_up_status,
        customer.dnd_opted_out ? 'Yes' : 'No',
        lead.summary.replace(/"/g, '""'),
      ]
        .map((v) => `"${v}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'acma_real_estate_leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const hotCount = leads.filter((l) => l.lead_category === 'Hot Lead').length;
  const warmCount = leads.filter((l) => l.lead_category === 'Warm Lead').length;
  const coldCount = leads.filter((l) => l.lead_category === 'Cold Lead').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
            Leads & Customers
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Qualified buyer requirements, automated Hot/Warm/Cold scoring, follow-up statuses, and outbound consent records.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DAD6CC] bg-white px-3.5 py-2 text-sm font-medium text-[#0D1F23] hover:bg-[#FAF9F6] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D645D] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-y border-[#E4E1D9] py-3.5">
        <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5 self-start">
          {(
            [
              { key: 'All', label: `All (${leads.length})` },
              { key: 'Hot Lead', label: `Hot (${hotCount})` },
              { key: 'Warm Lead', label: `Warm (${warmCount})` },
              { key: 'Cold Lead', label: `Cold (${coldCount})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setCategoryFilter(t.key)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                categoryFilter === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, location..."
            className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto acma-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#EAE7E0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
              <th className="px-5 py-3">Customer</th>
              <th className="px-4 py-3">Requirements</th>
              <th className="px-4 py-3">Budget</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Follow-Up Status</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ lead, customer }) => (
              <tr
                key={lead.id}
                onClick={() => setSelectedLeadId(lead.id)}
                className="cursor-pointer hover:bg-slate-50 transition-colors"
              >
                <td className="px-5 py-3.5">
                  <p className="font-medium text-slate-900">{customer.name}</p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">{customer.phone_number}</p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-slate-800">{customer.preferred_location}</p>
                  <p className="text-xs text-slate-500">
                    {customer.bedrooms ? `${customer.bedrooms}BHK ` : ''}
                    {customer.property_type} · {customer.intent}
                  </p>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-800 tabular-nums">
                  {customer.budget_display}
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`text-xs font-semibold ${
                      lead.lead_category === 'Hot Lead'
                        ? 'text-teal-700'
                        : lead.lead_category === 'Warm Lead'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {lead.lead_category}
                  </span>
                </td>
                <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                  <select
                    aria-label={`Follow-up status for ${customer.name}`}
                    value={lead.follow_up_status}
                    onChange={(e) =>
                      void updateLead(lead.id, { follow_up_status: e.target.value as FollowUpStatus })
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                  >
                    {FOLLOW_UP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                  {customer.dnd_opted_out ? (
                    <span className="text-xs font-medium text-rose-700">DND Opt-Out</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCallCustomer(customer.id)}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <PhoneCall className="h-3 w-3 text-teal-700" />
                      Call
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                  No matching leads found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Slide-over Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <div className="h-full w-full max-w-md bg-white border-l border-slate-200 p-6 overflow-y-auto flex flex-col">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selected.customer.name}</h2>
                <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                  {selected.customer.phone_number}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setSelectedLeadId(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="py-5 space-y-5 flex-1">
              <dl className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-slate-500">Lead Category</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{selected.lead.lead_category}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Interest Level</dt>
                  <dd className="mt-1 font-medium text-slate-900">{selected.lead.interest_level}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Preferred Location</dt>
                  <dd className="mt-1 font-medium text-slate-900">{selected.customer.preferred_location}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Budget</dt>
                  <dd className="mt-1 font-mono text-slate-900 tabular-nums">{selected.customer.budget_display}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Assigned Advisor</dt>
                  <dd className="mt-1 font-medium text-slate-900">{selected.lead.assigned_agent}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Outbound Consent</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {selected.customer.dnd_opted_out
                      ? 'Opted Out (DND)'
                      : selected.customer.outbound_consent
                        ? 'Consented'
                        : 'Pending'}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs font-medium text-slate-500 mb-1.5">Conversation Summary</p>
                <p className="text-sm leading-relaxed text-slate-700">{selected.lead.summary}</p>
              </div>
            </div>

            {!selected.customer.dnd_opted_out && (
              <button
                type="button"
                onClick={() => {
                  setSelectedLeadId(null);
                  onCallCustomer(selected.customer.id);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
              >
                <PhoneCall className="h-4 w-4" />
                Start Outbound AI Call
              </button>
            )}
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Add New Lead</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAdd(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddLead} className="space-y-4 p-6">
              {error && (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Location</label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Velachery, Chennai"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Budget (INR Lakhs)</label>
                  <input
                    type="number"
                    min="5"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="e.g., 60"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Property Type</label>
                  <select
                    value={propType}
                    onChange={(e) => setPropType(e.target.value as PropertyType | 'Any')}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="Villa">Villa</option>
                    <option value="Penthouse">Penthouse</option>
                    <option value="Plot">Plot</option>
                    <option value="Any">Any</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bedrooms</label>
                  <input
                    type="number"
                    min="0"
                    max="6"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Initial Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as LeadCategory)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="Hot Lead">Hot Lead</option>
                  <option value="Warm Lead">Warm Lead</option>
                  <option value="Cold Lead">Cold Lead</option>
                </select>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-teal-700"
                />
                Customer has consented to receive outbound follow-up calls.
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
