import { useState } from 'react';
import { Building2, Compass, Layers } from 'lucide-react';
import type { Property } from '../types';

interface PropertyMediaProps {
  property: Property;
  className?: string;
}

export function PropertyMedia({ property, className = 'aspect-[4/3] w-full' }: PropertyMediaProps) {
  const [failed, setFailed] = useState(false);

  if (property.image_url && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={property.image_url}
          alt={`${property.property_name} in ${property.location}, ${property.city}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Intentional architectural blueprint fallback for secondary/plot listings
  const isPlot = property.property_type === 'Plot';
  const Icon = isPlot ? Compass : property.property_type === 'Apartment' ? Building2 : Layers;

  return (
    <div
      className={`relative overflow-hidden bg-[#F1F5F4] flex flex-col justify-between p-5 border-b border-slate-200 ${className}`}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.45]"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${property.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#CBD5E1" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${property.id})`} />
        {isPlot ? (
          <g stroke="#0F766E" strokeOpacity="0.28" strokeWidth="1.2" fill="none">
            <rect x="20%" y="22%" width="60%" height="56%" />
            <line x1="20%" y1="50%" x2="80%" y2="50%" strokeDasharray="4 4" />
            <line x1="50%" y1="22%" x2="50%" y2="78%" strokeDasharray="4 4" />
          </g>
        ) : (
          <g stroke="#0F766E" strokeOpacity="0.26" strokeWidth="1.2" fill="none">
            <rect x="22%" y="20%" width="56%" height="60%" />
            <line x1="22%" y1="45%" x2="58%" y2="45%" />
            <line x1="58%" y1="20%" x2="58%" y2="80%" />
            <line x1="40%" y1="45%" x2="40%" y2="80%" />
          </g>
        )}
      </svg>

      <div className="relative flex items-center justify-between text-xs text-slate-600">
        <span className="font-mono">{isPlot ? 'Site Masterplan' : 'Architectural Layout'}</span>
        <Icon className="h-4 w-4 text-teal-800/70" strokeWidth={1.6} />
      </div>

      <div className="relative">
        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
          {property.area_sqft.toLocaleString('en-IN')} sq ft
          {property.bedrooms > 0 ? ` · ${property.bedrooms}BHK` : ' · Residential Plot'}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-slate-800">{property.location}</p>
      </div>
    </div>
  );
}
