import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  Appointment,
  CallRecord,
  ComplianceSettings,
  Customer,
  Lead,
  Property,
  RagChunk,
  RagDocument,
} from '../src/types';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  password_hash: string;
  password_salt: string;
  created_at: string;
}

export interface DatabaseState {
  properties: Property[];
  customers: Customer[];
  leads: Lead[];
  calls: CallRecord[];
  appointments: Appointment[];
  documents: RagDocument[];
  chunks: RagChunk[];
  settings: ComplianceSettings;
  users: StoredUser[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

export function resolveSafeDataPath(filename: string): string {
  const safeBase = path.basename(filename);
  const resolved = path.resolve(DATA_DIR, safeBase);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

export function formatIndianPrice(lakhs: number): string {
  if (lakhs >= 100) {
    const crores = lakhs / 100;
    const rounded = Number.isInteger(crores) ? crores.toFixed(0) : crores.toFixed(2).replace(/\.?0+$/, '');
    return `₹${rounded} Cr`;
  }
  const rounded = Number.isInteger(lakhs) ? lakhs.toFixed(0) : lakhs.toFixed(1).replace(/\.0$/, '');
  return `₹${rounded} Lakhs`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

export function getUpcomingDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function buildPropertyChunkText(p: Property): string {
  return [
    `Property: ${p.property_name} (ID: ${p.id})`,
    `Location: ${p.location}, ${p.city}`,
    `Type: ${p.bedrooms > 0 ? `${p.bedrooms}BHK ` : ''}${p.property_type}`,
    `Price: ${p.price_display} (${p.price_lakhs} lakhs INR)`,
    `Configuration: ${p.bedrooms} bedrooms, ${p.bathrooms} bathrooms, ${p.area_sqft} sq ft`,
    `Possession: ${p.possession}`,
    `RERA ID: ${p.rera_id}`,
    `Availability Status: ${p.availability_status}`,
    `Amenities: ${p.amenities.join(', ')}`,
    `Description: ${p.description}`,
  ].join('\n');
}

export function createSeedState(): DatabaseState {
  const now = new Date().toISOString();

  const properties: Property[] = [
    {
      id: 'prop_omr_heights',
      property_name: 'Emerald Bay Residences',
      location: 'OMR Sholinganallur',
      city: 'Chennai',
      price_lakhs: 58,
      price_display: '₹58 Lakhs',
      property_type: 'Apartment',
      bedrooms: 2,
      bathrooms: 2,
      area_sqft: 1180,
      amenities: [
        'Covered car parking',
        'Swimming pool',
        'Fitness center',
        '24/7 security',
        'Power backup',
        'Children play area',
        'EV charging bay',
      ],
      description:
        'Ready-to-move 2BHK apartment located 800 metres from Sholinganallur IT Corridor on OMR, Chennai. East-facing balconies with cross ventilation, modular kitchen provision, and landscaped central courtyard.',
      availability_status: 'Available',
      image_url: '/src/assets/images/prop_chennai_omr_1797844323785.jpg',
      possession: 'Ready to Move',
      rera_id: 'TN/29/Building/0214/2025',
      created_at: now,
    },
    {
      id: 'prop_velachery_crest',
      property_name: 'Velachery Crest Enclave',
      location: 'Velachery',
      city: 'Chennai',
      price_lakhs: 62,
      price_display: '₹62 Lakhs',
      property_type: 'Apartment',
      bedrooms: 2,
      bathrooms: 2,
      area_sqft: 1245,
      amenities: [
        'Covered parking',
        'Rooftop gym',
        'Clubhouse',
        'Rainwater harvesting',
        'CCTV surveillance',
        'Intercom',
        'Lift with ARD',
      ],
      description:
        'Sunlit 2BHK corner apartment in Velachery near Vijayanagar Bus Terminus and Phoenix Marketcity. Marble flooring, wide living balcony, ideal for working professionals and young families.',
      availability_status: 'Available',
      image_url: '/src/assets/images/prop_velachery_apt_1797844325187.jpg',
      possession: 'Ready to Move',
      rera_id: 'TN/29/Building/0391/2025',
      created_at: now,
    },
    {
      id: 'prop_adyar_courtyard',
      property_name: 'The Banyan Courtyard',
      location: 'Adyar',
      city: 'Chennai',
      price_lakhs: 285,
      price_display: '₹2.85 Cr',
      property_type: 'Villa',
      bedrooms: 4,
      bathrooms: 4,
      area_sqft: 3250,
      amenities: [
        'Private plunge pool',
        'Teak wood louvers',
        'Two covered car bays',
        'Solar rooftop ready',
        'Private landscaped garden',
        'Home automation',
        'Staff quarters',
      ],
      description:
        'Boutique 4BHK contemporary villa in a quiet tree-lined lane in Adyar, Chennai. Designed with exposed concrete, natural teak screens, double-height living area, and private courtyard pool.',
      availability_status: 'Limited',
      image_url: '/src/assets/images/prop_adyar_villa_1797844321315.jpg',
      possession: 'December 2026',
      rera_id: 'TN/29/Building/0502/2025',
      created_at: now,
    },
    {
      id: 'prop_ecr_palms',
      property_name: 'Shoreline Palm Villas',
      location: 'East Coast Road (ECR)',
      city: 'Chennai',
      price_lakhs: 340,
      price_display: '₹3.4 Cr',
      property_type: 'Villa',
      bedrooms: 4,
      bathrooms: 5,
      area_sqft: 3900,
      amenities: [
        'Private beach access',
        'Open coastal verandah',
        'Private pool',
        'Gated security',
        'Jogging track',
        'Outdoor dining deck',
      ],
      description:
        'Minimalist coastal 4BHK villa situated 400 metres from the shoreline on ECR near Injambakkam. White stucco walls, shaded timber verandah, coconut palm garden, and serene sea breeze.',
      availability_status: 'Available',
      image_url: '/src/assets/images/prop_ecr_beachfront_1797844323200.jpg',
      possession: 'March 2027',
      rera_id: 'TN/29/Building/0618/2025',
      created_at: now,
    },
    {
      id: 'prop_whitefield_sky',
      property_name: 'Skyline Terrace Suites',
      location: 'Whitefield',
      city: 'Bengaluru',
      price_lakhs: 145,
      price_display: '₹1.45 Cr',
      property_type: 'Penthouse',
      bedrooms: 3,
      bathrooms: 3,
      area_sqft: 2380,
      amenities: [
        'Private rooftop terrace',
        'Sky lounge',
        'Co-working deck',
        'Infinity pool',
        'Indoor badminton court',
        'EV fast chargers',
      ],
      description:
        'Upscale 3BHK sky-terrace penthouse overlooking green canopy near ITPL Whitefield, Bengaluru. Direct metro connectivity within 1.2 km, engineered hardwood bedrooms, and entertaining deck.',
      availability_status: 'Available',
      image_url: '/src/assets/images/prop_whitefield_penthouse_1797844325479.jpg',
      possession: 'Ready to Move',
      rera_id: 'PRM/KA/RERA/1251/446/2025',
      created_at: now,
    },
    {
      id: 'prop_porur_greens',
      property_name: 'Porur Park Apartments',
      location: 'Porur',
      city: 'Chennai',
      price_lakhs: 78,
      price_display: '₹78 Lakhs',
      property_type: 'Apartment',
      bedrooms: 3,
      bathrooms: 2,
      area_sqft: 1460,
      amenities: [
        'Covered car parking',
        'Senior citizen park',
        'Multipurpose hall',
        'Power backup',
        '24/7 security',
        'Walking track',
      ],
      description:
        'Spacious 3BHK family apartment close to DLF IT Park and Mount-Poonamallee Road in Porur, Chennai. Low-density community with only 4 units per floor and peaceful landscaped setbacks.',
      availability_status: 'Available',
      image_url: '',
      possession: 'Ready to Move',
      rera_id: 'TN/29/Building/0744/2025',
      created_at: now,
    },
    {
      id: 'prop_anna_nagar_prime',
      property_name: 'Anna Nagar Heritage Towers',
      location: 'Anna Nagar West',
      city: 'Chennai',
      price_lakhs: 128,
      price_display: '₹1.28 Cr',
      property_type: 'Apartment',
      bedrooms: 3,
      bathrooms: 3,
      area_sqft: 1890,
      amenities: [
        'Two covered car parks',
        'Terrace garden',
        'Gymnasium',
        'Concierge lobby',
        'Video door phone',
        'Water softener plant',
      ],
      description:
        'Premium 3BHK residence in Anna Nagar West, 600 metres from Tirumangalam Metro station. Generous foyer, utility balcony, and close proximity to reputed schools and hospitals.',
      availability_status: 'Limited',
      image_url: '',
      possession: 'August 2027',
      rera_id: 'TN/29/Building/0819/2025',
      created_at: now,
    },
    {
      id: 'prop_indiranagar_plot',
      property_name: 'Sarjapur Meridian Plots',
      location: 'Sarjapur Road',
      city: 'Bengaluru',
      price_lakhs: 92,
      price_display: '₹92 Lakhs',
      property_type: 'Plot',
      bedrooms: 0,
      bathrooms: 0,
      area_sqft: 1500,
      amenities: [
        'Gated boundary wall',
        'Underground cabling',
        'Concrete internal roads',
        'Clubhouse plot',
        'Stormwater drainage',
      ],
      description:
        'BMRDA-approved 30x50 sq ft residential villa plot in a gated enclave off Sarjapur Road, Bengaluru. Clear title deed, bank loan approved by SBI and HDFC, immediate registration.',
      availability_status: 'Available',
      image_url: '',
      possession: 'Immediate Registration',
      rera_id: 'PRM/KA/RERA/1251/308/2025',
      created_at: now,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust_karthik',
      name: 'Karthik Subramanian',
      phone_number: '+91 98401 44218',
      preferred_location: 'Chennai (OMR / Velachery)',
      budget_lakhs: 60,
      budget_display: '₹60 Lakhs',
      property_type: 'Apartment',
      bedrooms: 2,
      intent: 'Buy',
      preferred_visit_date: getUpcomingDate(2),
      outbound_consent: true,
      dnd_opted_out: false,
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: 'cust_ananya',
      name: 'Ananya Rao',
      phone_number: '+91 98805 71204',
      preferred_location: 'Whitefield, Bengaluru',
      budget_lakhs: 150,
      budget_display: '₹1.5 Cr',
      property_type: 'Penthouse',
      bedrooms: 3,
      intent: 'Buy',
      preferred_visit_date: getUpcomingDate(3),
      outbound_consent: true,
      dnd_opted_out: false,
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'cust_prakash',
      name: 'Prakash Menon',
      phone_number: '+91 99402 18390',
      preferred_location: 'Adyar / ECR, Chennai',
      budget_lakhs: 320,
      budget_display: '₹3.2 Cr',
      property_type: 'Villa',
      bedrooms: 4,
      intent: 'Buy',
      preferred_visit_date: getUpcomingDate(4),
      outbound_consent: true,
      dnd_opted_out: false,
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'cust_meera',
      name: 'Meera Krishnan',
      phone_number: '+91 94440 62155',
      preferred_location: 'Porur, Chennai',
      budget_lakhs: 80,
      budget_display: '₹80 Lakhs',
      property_type: 'Apartment',
      bedrooms: 3,
      intent: 'Buy',
      preferred_visit_date: '',
      outbound_consent: true,
      dnd_opted_out: false,
      created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: 'cust_rohan',
      name: 'Rohan Deshmukh',
      phone_number: '+91 97410 39822',
      preferred_location: 'Sarjapur Road, Bengaluru',
      budget_lakhs: 95,
      budget_display: '₹95 Lakhs',
      property_type: 'Plot',
      bedrooms: null,
      intent: 'Investment',
      preferred_visit_date: '',
      outbound_consent: true,
      dnd_opted_out: false,
      created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
    {
      id: 'cust_divya',
      name: 'Divya Venkatesh',
      phone_number: '+91 98409 80511',
      preferred_location: 'Anna Nagar, Chennai',
      budget_lakhs: 120,
      budget_display: '₹1.2 Cr',
      property_type: 'Apartment',
      bedrooms: 3,
      intent: 'Buy',
      preferred_visit_date: '',
      outbound_consent: false,
      dnd_opted_out: true,
      created_at: new Date(Date.now() - 86400000 * 6).toISOString(),
    },
  ];

  const leads: Lead[] = [
    {
      id: 'lead_1',
      customer_id: 'cust_karthik',
      lead_category: 'Hot Lead',
      interest_level: 'High',
      follow_up_status: 'Visit Scheduled',
      summary: 'Strong buyer looking for a ready-to-move 2BHK in Chennai around ₹60 Lakhs. Matched Emerald Bay Residences (₹58L) and scheduled site visit.',
      assigned_agent: 'Priya Nair (Senior Advisor)',
      created_at: customers[0].created_at,
      updated_at: now,
    },
    {
      id: 'lead_2',
      customer_id: 'cust_ananya',
      lead_category: 'Hot Lead',
      interest_level: 'High',
      follow_up_status: 'Visit Scheduled',
      summary: 'Interested in Skyline Terrace Suites 3BHK penthouse in Whitefield within ₹1.5 Cr budget. Requested metro distance and EV charger confirmation.',
      assigned_agent: 'Vikram Shetty (Bengaluru Desk)',
      created_at: customers[1].created_at,
      updated_at: now,
    },
    {
      id: 'lead_3',
      customer_id: 'cust_prakash',
      lead_category: 'Warm Lead',
      interest_level: 'High',
      follow_up_status: 'Handoff Pending',
      summary: 'Comparing The Banyan Courtyard (Adyar) and Shoreline Palm Villas (ECR). Requested human advisor to discuss custom payment milestones and NRI documentation.',
      assigned_agent: 'Arjun Sundaram (Luxury Team)',
      created_at: customers[2].created_at,
      updated_at: now,
    },
    {
      id: 'lead_4',
      customer_id: 'cust_meera',
      lead_category: 'Warm Lead',
      interest_level: 'Medium',
      follow_up_status: 'Contacted',
      summary: 'Exploring 3BHK apartments in Porur under ₹80 Lakhs. Asked about bank loan pre-approval with HDFC before deciding on a weekend visit.',
      assigned_agent: 'Maya (AI Assistant)',
      created_at: customers[3].created_at,
      updated_at: now,
    },
    {
      id: 'lead_5',
      customer_id: 'cust_rohan',
      lead_category: 'Cold Lead',
      interest_level: 'Low',
      follow_up_status: 'New',
      summary: 'Early-stage inquiry regarding Sarjapur Meridian Plots for long-term investment. Asked for brochure summary and callback next quarter.',
      assigned_agent: 'Maya (AI Assistant)',
      created_at: customers[4].created_at,
      updated_at: now,
    },
    {
      id: 'lead_6',
      customer_id: 'cust_divya',
      lead_category: 'Cold Lead',
      interest_level: 'Low',
      follow_up_status: 'Opted Out',
      summary: 'Customer requested removal from outbound call list during follow-up. Marked DND opted out immediately in compliance with TRAI guidelines.',
      assigned_agent: 'Compliance Desk',
      created_at: customers[5].created_at,
      updated_at: now,
    },
  ];

  const calls: CallRecord[] = [
    {
      id: 'call_101',
      customer_id: 'cust_karthik',
      customer_name: 'Karthik Subramanian',
      phone_number: '+91 98401 44218',
      call_type: 'Inbound',
      call_status: 'Completed',
      call_duration_sec: 194,
      recording_notice_given: true,
      consent_verified: true,
      lead_category: 'Hot Lead',
      summary: 'Customer inquired about a 2BHK apartment in Chennai around ₹60 Lakhs. AI retrieved Emerald Bay Residences (OMR, ₹58L) and Velachery Crest Enclave (₹62L) and confirmed a site visit.',
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
      transcript: [
        {
          id: 'm1',
          role: 'agent',
          text: 'Hello! Welcome to ACMA Real Estate Company. I am Maya, your AI property assistant. Please note this call may be recorded for quality assurance. How can I help you today?',
          timestamp: '10:12:04',
        },
        {
          id: 'm2',
          role: 'customer',
          text: 'Hi, I am looking for a 2BHK apartment in Chennai.',
          timestamp: '10:12:14',
        },
        {
          id: 'm3',
          role: 'agent',
          text: 'Sure! May I know your approximate budget and preferred locality in Chennai?',
          timestamp: '10:12:19',
        },
        {
          id: 'm4',
          role: 'customer',
          text: 'Around 60 lakhs, preferably near OMR or Velachery.',
          timestamp: '10:12:31',
        },
        {
          id: 'm5',
          role: 'agent',
          text: 'I found two matching options in our database: Emerald Bay Residences in OMR Sholinganallur priced at ₹58 Lakhs (2BHK, 1,180 sq ft, ready to move) and Velachery Crest Enclave priced at ₹62 Lakhs (2BHK, 1,245 sq ft). Would you like to schedule a site visit?',
          timestamp: '10:12:38',
        },
        {
          id: 'm6',
          role: 'customer',
          text: 'Yes, Emerald Bay sounds great. Can I visit this coming slot at 11:00 AM?',
          timestamp: '10:12:55',
        },
        {
          id: 'm7',
          role: 'agent',
          text: `Your site visit for Emerald Bay Residences on ${getUpcomingDate(2)} at 11:00 AM is confirmed in our database. Thank you for calling ACMA Real Estate Company!`,
          timestamp: '10:13:06',
        },
      ],
    },
    {
      id: 'call_102',
      customer_id: 'cust_ananya',
      customer_name: 'Ananya Rao',
      phone_number: '+91 98805 71204',
      call_type: 'Outbound',
      call_status: 'Completed',
      call_duration_sec: 162,
      recording_notice_given: true,
      consent_verified: true,
      lead_category: 'Hot Lead',
      summary: 'Follow-up outbound call with verified consent. Confirmed Skyline Terrace Suites availability in Whitefield (₹1.45 Cr) and booked an afternoon tour.',
      created_at: new Date(Date.now() - 3600000 * 14).toISOString(),
      transcript: [
        {
          id: 'm21',
          role: 'agent',
          text: 'Hello Ananya, this is Maya calling from ACMA Real Estate Company regarding your consented inquiry for Bengaluru properties. This call may be recorded for quality purposes. Is this a good time?',
          timestamp: '14:20:01',
        },
        {
          id: 'm22',
          role: 'customer',
          text: 'Yes, tell me more about the Whitefield penthouse.',
          timestamp: '14:20:10',
        },
        {
          id: 'm23',
          role: 'agent',
          text: 'Skyline Terrace Suites in Whitefield is a 3BHK penthouse spanning 2,380 sq ft priced at ₹1.45 Cr. It is ready to move, located 1.2 km from metro connectivity, and includes EV fast chargers and a private rooftop terrace.',
          timestamp: '14:20:17',
        },
        {
          id: 'm24',
          role: 'customer',
          text: 'That fits our budget. Let us book a visit at 3:00 PM.',
          timestamp: '14:20:32',
        },
      ],
    },
    {
      id: 'call_103',
      customer_id: 'cust_prakash',
      customer_name: 'Prakash Menon',
      phone_number: '+91 99402 18390',
      call_type: 'Inbound',
      call_status: 'Escalated',
      call_duration_sec: 228,
      recording_notice_given: true,
      consent_verified: true,
      lead_category: 'Warm Lead',
      escalated_reason: 'Customer requested a senior human advisor for NRI FEMA compliance & custom payment schedule.',
      summary: 'Buyer compared Adyar and ECR 4BHK villas. Escalated smoothly to human luxury desk for NRI payment structuring.',
      created_at: new Date(Date.now() - 3600000 * 26).toISOString(),
      transcript: [
        {
          id: 'm31',
          role: 'agent',
          text: 'Hello! Welcome to ACMA Real Estate Company. How can I assist you with your property search today?',
          timestamp: '16:05:11',
        },
        {
          id: 'm32',
          role: 'customer',
          text: 'I want to compare your 4BHK villas in Adyar and ECR, and I also need to speak to a human about NRI payment terms.',
          timestamp: '16:05:24',
        },
        {
          id: 'm33',
          role: 'handoff',
          text: 'Escalated to Arjun Sundaram (Luxury Team) — Reason: Customer requested human advisor for NRI documentation and custom payment milestones.',
          timestamp: '16:05:31',
        },
      ],
    },
    {
      id: 'call_104',
      customer_id: 'cust_meera',
      customer_name: 'Meera Krishnan',
      phone_number: '+91 94440 62155',
      call_type: 'Outbound',
      call_status: 'Completed',
      call_duration_sec: 118,
      recording_notice_given: true,
      consent_verified: true,
      lead_category: 'Warm Lead',
      summary: 'Introduced Porur Park Apartments (3BHK, ₹78 Lakhs). Customer reviewing bank loan options before committing to a site visit.',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      transcript: [
        {
          id: 'm41',
          role: 'agent',
          text: 'Good afternoon Meera, calling from ACMA Real Estate Company. We have a ready-to-move 3BHK in Porur listed at ₹78 Lakhs.',
          timestamp: '11:40:00',
        },
        {
          id: 'm42',
          role: 'customer',
          text: 'Sounds interesting, let me check my HDFC loan eligibility first and call back.',
          timestamp: '11:40:15',
        },
      ],
    },
    {
      id: 'call_105',
      customer_id: 'cust_divya',
      customer_name: 'Divya Venkatesh',
      phone_number: '+91 98409 80511',
      call_type: 'Outbound',
      call_status: 'Opted Out',
      call_duration_sec: 34,
      recording_notice_given: true,
      consent_verified: false,
      lead_category: 'Cold Lead',
      summary: 'Customer opted out of future outbound calls. Suppressed immediately per TRAI/DND policy.',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      transcript: [
        {
          id: 'm51',
          role: 'agent',
          text: 'Hello Divya, this is Maya from ACMA Real Estate Company following up on Chennai 3BHK options.',
          timestamp: '15:10:02',
        },
        {
          id: 'm52',
          role: 'customer',
          text: 'Please remove my number from your calling list, I already purchased a home.',
          timestamp: '15:10:12',
        },
        {
          id: 'm53',
          role: 'system',
          text: 'DND opt-out recorded automatically. Outbound calls disabled for +91 98409 80511.',
          timestamp: '15:10:16',
        },
      ],
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'apt_201',
      customer_id: 'cust_karthik',
      customer_name: 'Karthik Subramanian',
      phone_number: '+91 98401 44218',
      property_id: 'prop_omr_heights',
      property_name: 'Emerald Bay Residences',
      location: 'OMR Sholinganallur, Chennai',
      appointment_date: getUpcomingDate(2),
      appointment_time: '11:00',
      appointment_status: 'Scheduled',
      notes: 'Requested to view east-facing 2BHK model unit on 6th floor.',
      created_at: now,
    },
    {
      id: 'apt_202',
      customer_id: 'cust_ananya',
      customer_name: 'Ananya Rao',
      phone_number: '+91 98805 71204',
      property_id: 'prop_whitefield_sky',
      property_name: 'Skyline Terrace Suites',
      location: 'Whitefield, Bengaluru',
      appointment_date: getUpcomingDate(3),
      appointment_time: '15:00',
      appointment_status: 'Scheduled',
      notes: 'Family visit with architect; interested in EV charger bay.',
      created_at: now,
    },
    {
      id: 'apt_203',
      customer_id: 'cust_prakash',
      customer_name: 'Prakash Menon',
      phone_number: '+91 99402 18390',
      property_id: 'prop_adyar_courtyard',
      property_name: 'The Banyan Courtyard',
      location: 'Adyar, Chennai',
      appointment_date: getUpcomingDate(4),
      appointment_time: '10:00',
      appointment_status: 'Pending',
      notes: 'Pending confirmation from senior advisor Arjun Sundaram.',
      created_at: now,
    },
    {
      id: 'apt_204',
      customer_id: 'cust_meera',
      customer_name: 'Meera Krishnan',
      phone_number: '+91 94440 62155',
      property_id: 'prop_porur_greens',
      property_name: 'Porur Park Apartments',
      location: 'Porur, Chennai',
      appointment_date: getUpcomingDate(-1),
      appointment_time: '16:30',
      appointment_status: 'Completed',
      notes: 'Completed first walkthrough; awaiting loan eligibility letter.',
      created_at: now,
    },
  ];

  const faqContent = `ACMA Real Estate Company — Financing, Policies & Site Visit Guide

Home Loan Partners:
All RERA-registered ACMA Real Estate Company projects are pre-approved for home loans through HDFC Bank, State Bank of India (SBI), ICICI Bank, and Axis Bank. Loan tenure goes up to 30 years subject to borrower eligibility. For exact interest rates and personalized EMI schedules, customers should speak with a human sales advisor.

Site Visit Hours & Process:
Guided property site visits operate Monday through Sunday from 09:30 AM to 06:00 PM IST. Available hourly slots are 10:00, 11:00, 12:00, 14:00, 15:00, 16:00, and 17:00. One complimentary cab pick-up is available within 10 km for pre-confirmed family site visits.

Booking & Payment Terms:
Standard booking amount is ₹1 Lakh for apartments under ₹1 Crore and ₹2.5 Lakhs for luxury villas or penthouses. All transactions follow RERA escrow regulations. Custom payment milestones or NRI FEMA documentation require escalation to a senior human advisor.

Privacy, Recording & TRAI Compliance:
ACMA Real Estate Company respects Indian telecom regulations (TRAI) and DND preferences. Outbound calls are only placed to customers who have provided explicit consent within the calling window of 09:00 to 21:00 IST. Every call announces recording notice upfront, and customers may opt out of future calls at any moment by saying "stop calling" or "opt out".`;

  const omrBrochure = `Chennai Corridor Brochure Notes — OMR & Velachery

Emerald Bay Residences (OMR Sholinganallur):
Located 800 metres from Sholinganallur junction, 12 minutes to SIPCOT IT Park, and 20 minutes to East Coast Road. Schools within 3 km include PSBB Millennium School and Sishya OMR. Two-bedroom units are 1,180 sq ft priced at ₹58 Lakhs with covered car parking, swimming pool, fitness center, EV charging bay, and 100% power backup for common areas and essential apartment loads.

Velachery Crest Enclave (Velachery):
Positioned 1.4 km from Velachery MRTS station and 1.8 km from Phoenix Marketcity mall. The 2BHK corner floorplan offers 1,245 sq ft priced at ₹62 Lakhs with marble flooring, modular kitchen plumbing, rooftop gym, clubhouse, rainwater harvesting, and CCTV security.`;

  const documents: RagDocument[] = [
    {
      id: 'doc_inventory',
      filename: 'properties_inventory.csv',
      file_type: 'inventory',
      chunk_count: properties.length,
      size_bytes: properties.reduce((acc, p) => acc + buildPropertyChunkText(p).length, 0),
      uploaded_at: now,
      preview: 'Structured live inventory synced automatically whenever properties are added, edited, or marked sold.',
    },
    {
      id: 'doc_faq',
      filename: 'acma_real_estate_faq.txt',
      file_type: 'txt',
      chunk_count: 4,
      size_bytes: faqContent.length,
      uploaded_at: now,
      preview: 'Home loan partners (HDFC, SBI, ICICI, Axis), site visit hours, booking terms, and TRAI/DND policies.',
    },
    {
      id: 'doc_omr',
      filename: 'chennai_omr_brochure.txt',
      file_type: 'txt',
      chunk_count: 2,
      size_bytes: omrBrochure.length,
      uploaded_at: now,
      preview: 'Connectivity distances, nearby schools, and unit highlights for Emerald Bay Residences & Velachery Crest Enclave.',
    },
  ];

  const propertyChunks: RagChunk[] = properties.map((p) => ({
    id: `chunk_${p.id}`,
    document_id: 'doc_inventory',
    document_name: 'properties_inventory.csv',
    property_id: p.id,
    content: buildPropertyChunkText(p),
    keywords: extractKeywords(buildPropertyChunkText(p)),
  }));

  const faqChunks: RagChunk[] = faqContent
    .split(/\n\n+/)
    .filter((s) => s.trim().length > 20)
    .map((text, idx) => ({
      id: `chunk_faq_${idx}`,
      document_id: 'doc_faq',
      document_name: 'acma_real_estate_faq.txt',
      content: text.trim(),
      keywords: extractKeywords(text),
    }));

  const brochureChunks: RagChunk[] = omrBrochure
    .split(/\n\n+/)
    .filter((s) => s.trim().length > 20)
    .map((text, idx) => ({
      id: `chunk_omr_${idx}`,
      document_id: 'doc_omr',
      document_name: 'chennai_omr_brochure.txt',
      content: text.trim(),
      keywords: extractKeywords(text),
    }));

  const settings: ComplianceSettings = {
    company_name: 'ACMA Real Estate Company',
    agent_name: 'Maya',
    calling_window_start: '09:00',
    calling_window_end: '21:00',
    recording_notice_enabled: true,
    recording_notice_script:
      'Please note this call may be recorded for quality assurance and follow-up scheduling.',
    require_outbound_consent: true,
    strict_rag_grounding: true,
    escalation_phone: '+91 44 2815 4400',
  };

  return {
    properties,
    customers,
    leads,
    calls,
    appointments,
    documents,
    chunks: [...propertyChunks, ...faqChunks, ...brochureChunks],
    settings,
    users: [],
  };
}

export function extractKeywords(text: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'have',
    'has', 'will', 'your', 'our', 'their', 'about', 'into', 'near', 'only',
    'per', 'all', 'can', 'not', 'but', 'you', 'they', 'been', 'more', 'also',
    'any', 'may', 'such', 'when', 'who', 'what', 'where', 'which', 'how',
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s₹]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));
  return Array.from(new Set(tokens));
}

export class JsonStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.load();
  }

  private ensureDir(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private load(): DatabaseState {
    try {
      this.ensureDir();
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.properties) && Array.isArray(parsed.chunks)) {
          if (!Array.isArray(parsed.users)) {
            parsed.users = [];
          }
          const migrated = this.migrateBranding(parsed);
          if (migrated) this.save(parsed);
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Could not load store.json, recreating seed data:', err);
    }
    const seed = createSeedState();
    this.save(seed);
    return seed;
  }

  private migrateBranding(state: DatabaseState): boolean {
    let changed = false;
    const swap = (val: string) =>
      val
        .replace(/ABC Real Estate/g, 'ACMA Real Estate Company')
        .replace(/abc_real_estate_faq\.txt/g, 'acma_real_estate_faq.txt');

    if (state.settings?.company_name && /ABC Real Estate/i.test(state.settings.company_name)) {
      state.settings.company_name = swap(state.settings.company_name);
      changed = true;
    }
    for (const doc of state.documents) {
      const nextName = swap(doc.filename);
      if (nextName !== doc.filename) {
        doc.filename = nextName;
        changed = true;
      }
    }
    for (const chunk of state.chunks) {
      const nextName = swap(chunk.document_name);
      const nextContent = swap(chunk.content);
      if (nextName !== chunk.document_name || nextContent !== chunk.content) {
        chunk.document_name = nextName;
        chunk.content = nextContent;
        changed = true;
      }
    }
    for (const call of state.calls) {
      for (const msg of call.transcript) {
        const nextText = swap(msg.text);
        if (nextText !== msg.text) {
          msg.text = nextText;
          changed = true;
        }
      }
    }
    return changed;
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public save(nextState?: DatabaseState): void {
    if (nextState) {
      this.state = nextState;
    }
    this.ensureDir();
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  public syncPropertyChunks(): void {
    const nonInventory = this.state.chunks.filter((c) => c.document_id !== 'doc_inventory');
    const propertyChunks: RagChunk[] = this.state.properties.map((p) => {
      const content = buildPropertyChunkText(p);
      return {
        id: `chunk_${p.id}`,
        document_id: 'doc_inventory',
        document_name: 'properties_inventory.csv',
        property_id: p.id,
        content,
        keywords: extractKeywords(content),
      };
    });
    this.state.chunks = [...propertyChunks, ...nonInventory];
    const invDoc = this.state.documents.find((d) => d.id === 'doc_inventory');
    if (invDoc) {
      invDoc.chunk_count = propertyChunks.length;
      invDoc.size_bytes = propertyChunks.reduce((sum, c) => sum + c.content.length, 0);
      invDoc.uploaded_at = new Date().toISOString();
    }
    this.save();
  }

  public resetToSeed(): DatabaseState {
    const existingUsers = this.state.users ?? [];
    this.state = createSeedState();
    this.state.users = existingUsers;
    this.save();
    return this.state;
  }
}

export const db = new JsonStore();
