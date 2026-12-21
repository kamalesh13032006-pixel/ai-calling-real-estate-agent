export type PropertyType = 'Apartment' | 'Villa' | 'Penthouse' | 'Plot';
export type AvailabilityStatus = 'Available' | 'Limited' | 'Sold Out';
export type LeadCategory = 'Hot Lead' | 'Warm Lead' | 'Cold Lead';
export type FollowUpStatus =
  | 'New'
  | 'Contacted'
  | 'Visit Scheduled'
  | 'Handoff Pending'
  | 'Opted Out'
  | 'Closed';
export type CallType = 'Inbound' | 'Outbound';
export type CallStatus = 'Completed' | 'Escalated' | 'Opted Out' | 'Missed';
export type AppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Pending';

export interface Property {
  id: string;
  property_name: string;
  location: string;
  city: string;
  price_lakhs: number;
  price_display: string;
  property_type: PropertyType;
  bedrooms: number;
  bathrooms: number;
  area_sqft: number;
  amenities: string[];
  description: string;
  availability_status: AvailabilityStatus;
  image_url: string;
  possession: string;
  rera_id: string;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone_number: string;
  preferred_location: string;
  budget_lakhs: number | null;
  budget_display: string;
  property_type: PropertyType | 'Any';
  bedrooms: number | null;
  intent: 'Buy' | 'Rent' | 'Investment';
  preferred_visit_date: string;
  outbound_consent: boolean;
  dnd_opted_out: boolean;
  created_at: string;
}

export interface Lead {
  id: string;
  customer_id: string;
  lead_category: LeadCategory;
  interest_level: 'High' | 'Medium' | 'Low';
  follow_up_status: FollowUpStatus;
  summary: string;
  assigned_agent: string;
  created_at: string;
  updated_at: string;
}

export interface TranscriptMessage {
  id: string;
  role: 'agent' | 'customer' | 'system' | 'handoff';
  text: string;
  timestamp: string;
  sources?: RetrievedChunk[];
}

export interface CallRecord {
  id: string;
  customer_id: string;
  customer_name: string;
  phone_number: string;
  call_type: CallType;
  call_status: CallStatus;
  transcript: TranscriptMessage[];
  summary: string;
  call_duration_sec: number;
  recording_notice_given: boolean;
  consent_verified: boolean;
  lead_category: LeadCategory;
  escalated_reason?: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  customer_id: string;
  customer_name: string;
  phone_number: string;
  property_id: string;
  property_name: string;
  location: string;
  appointment_date: string; // YYYY-MM-DD
  appointment_time: string; // HH:mm e.g. "10:30"
  appointment_status: AppointmentStatus;
  notes: string;
  created_at: string;
}

export interface RagDocument {
  id: string;
  filename: string;
  file_type: 'csv' | 'txt' | 'pdf' | 'inventory';
  chunk_count: number;
  size_bytes: number;
  uploaded_at: string;
  preview: string;
}

export interface RagChunk {
  id: string;
  document_id: string;
  document_name: string;
  property_id?: string;
  content: string;
  keywords: string[];
  embedding?: number[];
}

export interface RetrievedChunk {
  id: string;
  document_name: string;
  content: string;
  score: number;
  property_id?: string;
  match_mode: 'semantic' | 'hybrid' | 'lexical';
}

export interface ComplianceSettings {
  company_name: string;
  agent_name: string;
  calling_window_start: string;
  calling_window_end: string;
  recording_notice_enabled: boolean;
  recording_notice_script: string;
  require_outbound_consent: boolean;
  strict_rag_grounding: boolean;
  escalation_phone: string;
}

export interface ExtractedRequirements {
  name?: string | null;
  phone_number?: string | null;
  preferred_location?: string | null;
  budget_lakhs?: number | null;
  property_type?: PropertyType | null;
  bedrooms?: number | null;
  intent?: 'Buy' | 'Rent' | 'Investment' | null;
  preferred_visit_date?: string | null;
  preferred_visit_time?: string | null;
  requested_property_id?: string | null;
  lead_category?: LeadCategory;
  interest_level?: 'High' | 'Medium' | 'Low';
  wants_human_handoff?: boolean;
  handoff_reason?: string | null;
  wants_opt_out?: boolean;
  wants_appointment_booking?: boolean;
}

export interface AgentTurnResponse {
  reply: string;
  retrieved_chunks: RetrievedChunk[];
  extracted: ExtractedRequirements;
  appointment_action?: {
    status: 'booked' | 'unavailable' | 'needs_details' | 'none';
    message?: string;
    appointment?: Appointment;
  };
  escalated: boolean;
  opted_out: boolean;
  model_used: string;
}

export interface DashboardSnapshot {
  properties: Property[];
  customers: Customer[];
  leads: Lead[];
  calls: CallRecord[];
  appointments: Appointment[];
  documents: RagDocument[];
  chunk_count: number;
  settings: ComplianceSettings;
  embedding_engine: 'gemini-embedding-2' | 'lexical-hybrid';
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  created_at: string;
}

export interface AuthStatus {
  has_accounts: boolean;
  authenticated: boolean;
  user: UserProfile | null;
}

