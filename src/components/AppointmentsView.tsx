import { useEffect, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Appointment, AppointmentStatus, Property } from '../types';

interface AppointmentsViewProps {
  appointments: Appointment[];
  properties: Property[];
  preselectedPropertyId?: string | null;
  onRefresh: () => Promise<void>;
}

interface SlotInfo {
  time: string;
  available: boolean;
}

function defaultTomorrow(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function AppointmentsView({
  appointments,
  properties,
  preselectedPropertyId,
  onRefresh,
}: AppointmentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | AppointmentStatus>('All');
  const [showBook, setShowBook] = useState(Boolean(preselectedPropertyId));

  const bookableProperties = properties.filter((p) => p.availability_status !== 'Sold Out');
  const [propertyId, setPropertyId] = useState(
    preselectedPropertyId || bookableProperties[0]?.id || ''
  );
  const [date, setDate] = useState(defaultTomorrow());
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [selectedTime, setSelectedTime] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [notes, setNotes] = useState('');
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (preselectedPropertyId) {
      setPropertyId(preselectedPropertyId);
      setShowBook(true);
    }
  }, [preselectedPropertyId]);

  useEffect(() => {
    if (!showBook || !propertyId || !date) return;
    let cancelled = false;
    apiFetch(`/api/appointments/availability?property_id=${encodeURIComponent(propertyId)}&date=${encodeURIComponent(date)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list = (d.slots || []) as SlotInfo[];
        setSlots(list);
        const firstOpen = list.find((s) => s.available);
        setSelectedTime((prev) =>
          list.some((s) => s.time === prev && s.available) ? prev : firstOpen?.time || ''
        );
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      });
    return () => {
      cancelled = true;
    };
  }, [showBook, propertyId, date, appointments]);

  const filtered = appointments
    .filter((a) => statusFilter === 'All' || a.appointment_status === statusFilter)
    .sort((a, b) =>
      `${a.appointment_date} ${a.appointment_time}`.localeCompare(
        `${b.appointment_date} ${b.appointment_time}`
      )
    );

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!selectedTime) {
      setError('No open time slot selected. Please pick another date.');
      return;
    }
    setBooking(true);
    try {
      const res = await apiFetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property_id: propertyId,
          appointment_date: date,
          appointment_time: selectedTime,
          customer_name: customerName,
          phone_number: phone,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not confirm appointment.');
      setSuccessMsg(
        `Confirmed site visit for ${data.property_name} on ${data.appointment_date} at ${data.appointment_time}.`
      );
      setShowBook(false);
      setCustomerName('');
      setPhone('+91 ');
      setNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    } finally {
      setBooking(false);
    }
  }

  async function handleStatusChange(id: string, appointment_status: AppointmentStatus) {
    await apiFetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointment_status }),
    });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
            Site Visit Appointments
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Live slot availability checking prevents double-booking across properties before any visit confirmation is issued.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setShowBook(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D645D] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Schedule Site Visit
        </button>
      </div>

      {successMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {successMsg}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5 w-fit">
        {(['All', 'Scheduled', 'Pending', 'Completed', 'Cancelled'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              statusFilter === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Appointments Table */}
      <div className="overflow-x-auto acma-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#EAE7E0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
              <th className="px-5 py-3">Property</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Date & Slot</th>
              <th className="px-4 py-3">Notes</th>
              <th className="px-5 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((apt) => (
              <tr key={apt.id} className="hover:bg-slate-50">
                <td className="px-5 py-3.5">
                  <p className="font-medium text-slate-900">{apt.property_name}</p>
                  <p className="text-xs text-slate-500">{apt.location}</p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-slate-800">{apt.customer_name}</p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">{apt.phone_number}</p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-900 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {apt.appointment_date} · {apt.appointment_time}
                  </p>
                </td>
                <td className="px-4 py-3.5 max-w-xs text-xs text-slate-600">{apt.notes}</td>
                <td className="px-5 py-3.5 text-right">
                  <select
                    aria-label={`Status for ${apt.customer_name} visit`}
                    value={apt.appointment_status}
                    onChange={(e) =>
                      void handleStatusChange(apt.id, e.target.value as AppointmentStatus)
                    }
                    className={`rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium focus:outline-none ${
                      apt.appointment_status === 'Scheduled'
                        ? 'text-teal-700'
                        : apt.appointment_status === 'Completed'
                          ? 'text-emerald-700'
                          : apt.appointment_status === 'Pending'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                    }`}
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Pending">Pending</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-500">
                  No site visits in this status.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Book Visit Modal */}
      {showBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Schedule Verified Site Visit</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowBook(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleBook} className="space-y-4 p-6">
              {error && (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Property</label>
                <select
                  required
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {bookableProperties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.property_name} — {p.location} ({p.price_display})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Date</label>
                <input
                  required
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Live Slot Availability (IST)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {slots.map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedTime(slot.time)}
                      className={`rounded-md border px-2 py-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                        !slot.available
                          ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                          : selectedTime === slot.time
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {slot.time}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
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
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Unit preference, cab pickup request..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBook(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={booking || !selectedTime}
                  className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {booking ? 'Verifying & Booking...' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
