import { useState } from 'react';
import { LayoutGrid, List, Plus, Search, Trash2, X } from 'lucide-react';
import type { AvailabilityStatus, Property, PropertyType } from '../types';
import { apiFetch } from '../lib/api';
import { PropertyMedia } from './PropertyMedia';

interface PropertiesViewProps {
  properties: Property[];
  onRefresh: () => Promise<void>;
  onScheduleVisit: (propertyId: string) => void;
}

export function PropertiesView({ properties, onRefresh, onScheduleVisit }: PropertiesViewProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | PropertyType>('All');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [propertyName, setPropertyName] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('Chennai');
  const [priceLakhs, setPriceLakhs] = useState('65');
  const [propertyType, setPropertyType] = useState<PropertyType>('Apartment');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [areaSqft, setAreaSqft] = useState('1200');
  const [amenities, setAmenities] = useState('Covered parking, Gym, Security, Power backup');
  const [possession, setPossession] = useState('Ready to Move');
  const [description, setDescription] = useState('');

  const cities = ['All', ...Array.from(new Set(properties.map((p) => p.city)))];

  const filtered = properties.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      p.property_name.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.amenities.some((a) => a.toLowerCase().includes(q));
    const matchesCity = cityFilter === 'All' || p.city === cityFilter;
    const matchesType = typeFilter === 'All' || p.property_type === typeFilter;
    return matchesSearch && matchesCity && matchesType;
  });

  async function handleAddProperty(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await apiFetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property_name: propertyName,
          location,
          city,
          price_lakhs: Number(priceLakhs),
          property_type: propertyType,
          bedrooms: Number(bedrooms),
          bathrooms: Number(bathrooms),
          area_sqft: Number(areaSqft),
          amenities,
          possession,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add property.');
      setShowAdd(false);
      setPropertyName('');
      setLocation('');
      setDescription('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save property.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, availability_status: AvailabilityStatus) {
    try {
      await apiFetch(`/api/properties/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ availability_status }),
      });
      await onRefresh();
    } catch (err) {
      console.error(err);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/properties/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
            Property Portfolio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Every property change automatically updates the RAG knowledge base used during live voice calls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0D645D] shadow-xs whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" strokeWidth={1.8} />
          Add Property
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-y border-[#E4E1D9] py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search locality, project, amenity..."
              className="w-64 rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
            {cities.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCityFilter(c)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  cityFilter === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by property type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | PropertyType)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="All">All Types</option>
            <option value="Apartment">Apartment</option>
            <option value="Villa">Villa</option>
            <option value="Penthouse">Penthouse</option>
            <option value="Plot">Plot</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`rounded p-1.5 transition-colors ${viewMode === 'grid' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Table view"
            className={`rounded p-1.5 transition-colors ${viewMode === 'table' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No properties match your filters</p>
          <p className="mt-1 text-xs text-slate-500">Adjust your search criteria or add a new listing to the catalog.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCityFilter('All');
              setTypeFilter('All');
            }}
            className="mt-4 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((p) => (
            <article
              key={p.id}
              className="acma-card acma-card-hover group flex flex-col overflow-hidden"
            >
              <PropertyMedia property={p} />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      {p.property_type} · {p.location}, {p.city}
                    </p>
                    <h3 className="mt-1 truncate font-display text-lg font-medium text-[#0D1F23]">
                      {p.property_name}
                    </h3>
                  </div>
                  <p className="font-mono text-sm font-semibold text-[#0D1F23] tabular-nums whitespace-nowrap shrink-0">
                    {p.price_display}
                  </p>
                </div>

                <p className="mt-2 font-mono text-xs text-slate-600 tabular-nums">
                  {p.bedrooms > 0 ? `${p.bedrooms} BHK · ${p.bathrooms} Bath · ` : ''}
                  {p.area_sqft.toLocaleString('en-IN')} sq ft · {p.possession}
                </p>

                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {p.description}
                </p>

                <p className="mt-3 text-xs text-slate-500 truncate">
                  {p.amenities.slice(0, 4).join(' · ')}
                  {p.amenities.length > 4 ? ` +${p.amenities.length - 4} more` : ''}
                </p>

                <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-slate-100">
                  <select
                    aria-label={`Availability for ${p.property_name}`}
                    value={p.availability_status}
                    onChange={(e) => handleStatusChange(p.id, e.target.value as AvailabilityStatus)}
                    className={`rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium focus:outline-none ${
                      p.availability_status === 'Available'
                        ? 'text-emerald-700'
                        : p.availability_status === 'Limited'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    <option value="Available">Available</option>
                    <option value="Limited">Limited</option>
                    <option value="Sold Out">Sold Out</option>
                  </select>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={p.availability_status === 'Sold Out'}
                      onClick={() => onScheduleVisit(p.id)}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800 disabled:text-slate-400 whitespace-nowrap"
                    >
                      Book Visit
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${p.property_name}`}
                      onClick={() => handleDelete(p.id)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto acma-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7E0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Property</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Config</th>
                <th className="px-4 py-3 text-right">Area (sq ft)</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{p.property_name}</p>
                    <p className="text-xs text-slate-500 font-mono">{p.rera_id}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.location}, {p.city}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {p.bedrooms > 0 ? `${p.bedrooms}BHK ${p.property_type}` : p.property_type}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {p.area_sqft.toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-medium text-slate-900 tabular-nums">
                    {p.price_display}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs font-medium ${
                        p.availability_status === 'Available'
                          ? 'text-emerald-700'
                          : p.availability_status === 'Limited'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {p.availability_status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      disabled={p.availability_status === 'Sold Out'}
                      onClick={() => onScheduleVisit(p.id)}
                      className="text-xs font-medium text-teal-700 hover:underline disabled:text-slate-400 mr-3"
                    >
                      Book Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="text-xs text-slate-400 hover:text-rose-600"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Property Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Add New Property</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAdd(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddProperty} className="space-y-4 p-6">
              {error && (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Property Name</label>
                  <input
                    required
                    value={propertyName}
                    onChange={(e) => setPropertyName(e.target.value)}
                    placeholder="e.g., Marina Crest Residency"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Locality</label>
                  <input
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Thiruvanmiyur"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Price (INR Lakhs)</label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.5"
                    value={priceLakhs}
                    onChange={(e) => setPriceLakhs(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="Villa">Villa</option>
                    <option value="Penthouse">Penthouse</option>
                    <option value="Plot">Plot</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Area (sq ft)</label>
                  <input
                    required
                    type="number"
                    min="100"
                    value={areaSqft}
                    onChange={(e) => setAreaSqft(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bedrooms</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bathrooms</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Possession</label>
                  <input
                    value={possession}
                    onChange={(e) => setPossession(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amenities (comma-separated)</label>
                  <input
                    value={amenities}
                    onChange={(e) => setAmenities(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key highlights, nearby transit, schools, facing..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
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
                  {saving ? 'Saving & Indexing...' : 'Save Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
