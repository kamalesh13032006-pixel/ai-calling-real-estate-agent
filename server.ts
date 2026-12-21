import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { db, extractKeywords, formatIndianPrice, makeId, type StoredUser } from './server/store';
import {
  createSessionToken,
  extractBearerToken,
  getAuthenticatedUser,
  hashPassword,
  requireAuth,
  revokeSessionToken,
  toUserProfile,
  verifyPassword,
} from './server/auth';
import {
  embedTexts,
  parseCsvToPropertyChunks,
  retrieveRelevantChunks,
  splitTextIntoChunks,
} from './server/rag';
import {
  extractTextFromPdfBase64,
  generateRagAnswer,
  runAgentTurn,
  summarizeCallTranscript,
  synthesizeSpeechWavBase64,
  transcribeAudioBase64,
} from './server/gemini';
import type {
  Appointment,
  AppointmentStatus,
  AvailabilityStatus,
  CallRecord,
  CallType,
  Customer,
  FollowUpStatus,
  Lead,
  LeadCategory,
  Property,
  PropertyType,
  RagChunk,
  RagDocument,
  TranscriptMessage,
} from './src/types';

const ALLOWED_SLOTS = ['10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00'];
const ALLOWED_PROP_TYPES: PropertyType[] = ['Apartment', 'Villa', 'Penthouse', 'Plot'];
const ALLOWED_AVAILABILITY: AvailabilityStatus[] = ['Available', 'Limited', 'Sold Out'];
const ALLOWED_LEAD_CATEGORIES: LeadCategory[] = ['Hot Lead', 'Warm Lead', 'Cold Lead'];
const ALLOWED_FOLLOW_UP: FollowUpStatus[] = [
  'New',
  'Contacted',
  'Visit Scheduled',
  'Handoff Pending',
  'Opted Out',
  'Closed',
];
const ALLOWED_APT_STATUS: AppointmentStatus[] = ['Scheduled', 'Completed', 'Cancelled', 'Pending'];

function isValidDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d);
}

function nowTimeString(): string {
  const now = new Date();
  return now.toTimeString().slice(0, 8);
}

function isSlotBooked(propertyId: string, date: string, time: string, excludeId?: string): boolean {
  return db.getState().appointments.some(
    (a) =>
      a.id !== excludeId &&
      a.property_id === propertyId &&
      a.appointment_date === date &&
      a.appointment_time === time &&
      (a.appointment_status === 'Scheduled' || a.appointment_status === 'Pending')
  );
}

function safeString(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Public Authentication Routes
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const state = db.getState();
    const user = getAuthenticatedUser(req);
    res.json({
      has_accounts: state.users.length > 0,
      authenticated: Boolean(user),
      user: user ? toUserProfile(user) : null,
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const name = safeString(req.body.name, 80);
    const email = safeString(req.body.email, 160).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const state = db.getState();
    if (state.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: makeId('usr'),
      name,
      email,
      role: state.users.length === 0 ? 'admin' : 'member',
      password_hash: hash,
      password_salt: salt,
      created_at: new Date().toISOString(),
    };
    state.users.push(newUser);
    db.save();

    res.status(201).json({
      user: toUserProfile(newUser),
      message: 'Account created successfully. Please sign in to continue.',
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = safeString(req.body.email, 160).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const state = db.getState();
    const user = state.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.password_hash, user.password_salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionToken(user.id);
    res.json({
      token,
      user: toUserProfile(user),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    revokeSessionToken(extractBearerToken(req));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    res.json({ user: user ? toUserProfile(user) : null });
  });

  // Protect all workspace API endpoints below
  app.use('/api', (req: Request, res: Response, next) => {
    if (req.path.startsWith('/auth/')) {
      next();
      return;
    }
    requireAuth(req, res, next);
  });

  // Health & full snapshot
  app.get('/api/dashboard', (_req: Request, res: Response) => {
    const state = db.getState();
    const hasEmbeddings = state.chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
    res.json({
      properties: state.properties,
      customers: state.customers,
      leads: state.leads,
      calls: state.calls,
      appointments: state.appointments,
      documents: state.documents,
      chunk_count: state.chunks.length,
      settings: state.settings,
      embedding_engine: hasEmbeddings ? 'gemini-embedding-2' : 'lexical-hybrid',
    });
  });

  // Properties CRUD
  app.get('/api/properties', (_req: Request, res: Response) => {
    res.json(db.getState().properties);
  });

  app.post('/api/properties', (req: Request, res: Response) => {
    const name = safeString(req.body.property_name, 120);
    const location = safeString(req.body.location, 120);
    const city = safeString(req.body.city, 80);
    const priceLakhs = Number(req.body.price_lakhs);
    const propertyType = req.body.property_type as PropertyType;
    const bedrooms = Number(req.body.bedrooms ?? 0);
    const bathrooms = Number(req.body.bathrooms ?? 0);
    const areaSqft = Number(req.body.area_sqft ?? 0);
    const availability = (req.body.availability_status as AvailabilityStatus) || 'Available';
    const description = safeString(req.body.description, 800);
    const possession = safeString(req.body.possession, 80) || 'Ready to Move';
    const reraId = safeString(req.body.rera_id, 80) || `RERA/2026/${Math.floor(1000 + Math.random() * 9000)}`;
    const amenitiesRaw = req.body.amenities;
    const amenities = Array.isArray(amenitiesRaw)
      ? amenitiesRaw.map((x) => safeString(x, 60)).filter(Boolean)
      : safeString(amenitiesRaw, 500)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);

    if (!name || !location || !city || !Number.isFinite(priceLakhs) || priceLakhs <= 0) {
      res.status(400).json({ error: 'Property name, location, city, and valid positive price are required.' });
      return;
    }
    if (!ALLOWED_PROP_TYPES.includes(propertyType)) {
      res.status(400).json({ error: 'Invalid property type.' });
      return;
    }
    if (!ALLOWED_AVAILABILITY.includes(availability)) {
      res.status(400).json({ error: 'Invalid availability status.' });
      return;
    }

    const newProp: Property = {
      id: makeId('prop'),
      property_name: name,
      location,
      city,
      price_lakhs: priceLakhs,
      price_display: formatIndianPrice(priceLakhs),
      property_type: propertyType,
      bedrooms: Math.max(0, Math.round(bedrooms)),
      bathrooms: Math.max(0, Math.round(bathrooms)),
      area_sqft: Math.max(0, Math.round(areaSqft)),
      amenities: amenities.length ? amenities : ['24/7 security', 'Power backup'],
      description: description || `${propertyType} located in ${location}, ${city}.`,
      availability_status: availability,
      image_url: '',
      possession,
      rera_id: reraId,
      created_at: new Date().toISOString(),
    };

    const state = db.getState();
    state.properties.unshift(newProp);
    db.syncPropertyChunks();
    res.status(201).json(newProp);
  });

  app.patch('/api/properties/:id', (req: Request, res: Response) => {
    const state = db.getState();
    const prop = state.properties.find((p) => p.id === req.params.id);
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    if (req.body.availability_status && ALLOWED_AVAILABILITY.includes(req.body.availability_status)) {
      prop.availability_status = req.body.availability_status;
    }
    if (typeof req.body.price_lakhs === 'number' && req.body.price_lakhs > 0) {
      prop.price_lakhs = req.body.price_lakhs;
      prop.price_display = formatIndianPrice(req.body.price_lakhs);
    }
    if (typeof req.body.property_name === 'string' && req.body.property_name.trim()) {
      prop.property_name = safeString(req.body.property_name, 120);
    }
    if (typeof req.body.location === 'string' && req.body.location.trim()) {
      prop.location = safeString(req.body.location, 120);
    }
    if (typeof req.body.description === 'string') {
      prop.description = safeString(req.body.description, 800);
    }
    db.syncPropertyChunks();
    res.json(prop);
  });

  app.delete('/api/properties/:id', (req: Request, res: Response) => {
    const state = db.getState();
    const idx = state.properties.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    state.properties.splice(idx, 1);
    db.syncPropertyChunks();
    res.json({ ok: true });
  });

  // Leads & Customers CRUD
  app.get('/api/leads', (_req: Request, res: Response) => {
    const state = db.getState();
    res.json({ leads: state.leads, customers: state.customers });
  });

  app.post('/api/leads', (req: Request, res: Response) => {
    const name = safeString(req.body.name, 100);
    const phone = safeString(req.body.phone_number, 32);
    const location = safeString(req.body.preferred_location, 120);
    const budgetLakhs = req.body.budget_lakhs ? Number(req.body.budget_lakhs) : null;
    const propertyType = (req.body.property_type as PropertyType | 'Any') || 'Any';
    const bedrooms = req.body.bedrooms ? Number(req.body.bedrooms) : null;
    const intent = (['Buy', 'Rent', 'Investment'].includes(req.body.intent)
      ? req.body.intent
      : 'Buy') as Customer['intent'];
    const consent = Boolean(req.body.outbound_consent);
    const category = ALLOWED_LEAD_CATEGORIES.includes(req.body.lead_category)
      ? (req.body.lead_category as LeadCategory)
      : 'Warm Lead';

    if (!name || !phone) {
      res.status(400).json({ error: 'Customer name and phone number are required.' });
      return;
    }

    const now = new Date().toISOString();
    const customer: Customer = {
      id: makeId('cust'),
      name,
      phone_number: phone,
      preferred_location: location || 'Not specified',
      budget_lakhs: budgetLakhs && Number.isFinite(budgetLakhs) ? budgetLakhs : null,
      budget_display: budgetLakhs && Number.isFinite(budgetLakhs) ? formatIndianPrice(budgetLakhs) : 'Flexible',
      property_type: propertyType,
      bedrooms: bedrooms && Number.isFinite(bedrooms) ? bedrooms : null,
      intent,
      preferred_visit_date: safeString(req.body.preferred_visit_date, 20),
      outbound_consent: consent,
      dnd_opted_out: !consent && Boolean(req.body.dnd_opted_out),
      created_at: now,
    };

    const lead: Lead = {
      id: makeId('lead'),
      customer_id: customer.id,
      lead_category: category,
      interest_level: category === 'Hot Lead' ? 'High' : category === 'Warm Lead' ? 'Medium' : 'Low',
      follow_up_status: customer.dnd_opted_out ? 'Opted Out' : 'New',
      summary: safeString(req.body.summary, 400) || `Manual lead entry for ${location || 'general property inquiry'}.`,
      assigned_agent: 'Maya (AI Assistant)',
      created_at: now,
      updated_at: now,
    };

    const state = db.getState();
    state.customers.unshift(customer);
    state.leads.unshift(lead);
    db.save();
    res.status(201).json({ customer, lead });
  });

  app.patch('/api/leads/:id', (req: Request, res: Response) => {
    const state = db.getState();
    const lead = state.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (req.body.lead_category && ALLOWED_LEAD_CATEGORIES.includes(req.body.lead_category)) {
      lead.lead_category = req.body.lead_category;
    }
    if (req.body.follow_up_status && ALLOWED_FOLLOW_UP.includes(req.body.follow_up_status)) {
      lead.follow_up_status = req.body.follow_up_status;
      if (req.body.follow_up_status === 'Opted Out') {
        const cust = state.customers.find((c) => c.id === lead.customer_id);
        if (cust) {
          cust.dnd_opted_out = true;
          cust.outbound_consent = false;
        }
      }
    }
    if (typeof req.body.assigned_agent === 'string') {
      lead.assigned_agent = safeString(req.body.assigned_agent, 80);
    }
    if (typeof req.body.summary === 'string') {
      lead.summary = safeString(req.body.summary, 600);
    }
    lead.updated_at = new Date().toISOString();
    db.save();
    res.json(lead);
  });

  // Appointments & real availability verification
  app.get('/api/appointments', (_req: Request, res: Response) => {
    res.json(db.getState().appointments);
  });

  app.get('/api/appointments/availability', (req: Request, res: Response) => {
    const propertyId = safeString(req.query.property_id, 80);
    const date = safeString(req.query.date, 20);
    if (!propertyId || !isValidDate(date)) {
      res.status(400).json({ error: 'Valid property_id and date (YYYY-MM-DD) are required.' });
      return;
    }
    const slots = ALLOWED_SLOTS.map((time) => ({
      time,
      available: !isSlotBooked(propertyId, date, time),
    }));
    res.json({ property_id: propertyId, date, slots });
  });

  app.post('/api/appointments', (req: Request, res: Response) => {
    const state = db.getState();
    const propertyId = safeString(req.body.property_id, 80);
    const date = safeString(req.body.appointment_date, 20);
    const time = safeString(req.body.appointment_time, 10);
    const customerName = safeString(req.body.customer_name, 100);
    const phone = safeString(req.body.phone_number, 32);
    const notes = safeString(req.body.notes, 300);

    const prop = state.properties.find((p) => p.id === propertyId);
    if (!prop) {
      res.status(404).json({ error: 'Selected property was not found.' });
      return;
    }
    if (!isValidDate(date) || !ALLOWED_SLOTS.includes(time)) {
      res.status(400).json({ error: 'Please select a valid date and supported hourly slot.' });
      return;
    }
    if (!customerName || !phone) {
      res.status(400).json({ error: 'Customer name and phone number are required to confirm a booking.' });
      return;
    }
    if (prop.availability_status === 'Sold Out') {
      res.status(409).json({ error: `${prop.property_name} is currently Sold Out and unavailable for site visits.` });
      return;
    }
    if (isSlotBooked(propertyId, date, time)) {
      res.status(409).json({ error: `The ${time} slot on ${date} for ${prop.property_name} is already booked. Please choose another time.` });
      return;
    }

    let customer = state.customers.find(
      (c) => c.id === req.body.customer_id || c.phone_number === phone
    );
    if (!customer) {
      customer = {
        id: makeId('cust'),
        name: customerName,
        phone_number: phone,
        preferred_location: `${prop.location}, ${prop.city}`,
        budget_lakhs: prop.price_lakhs,
        budget_display: prop.price_display,
        property_type: prop.property_type,
        bedrooms: prop.bedrooms || null,
        intent: 'Buy',
        preferred_visit_date: date,
        outbound_consent: true,
        dnd_opted_out: false,
        created_at: new Date().toISOString(),
      };
      state.customers.unshift(customer);
    }

    const apt: Appointment = {
      id: makeId('apt'),
      customer_id: customer.id,
      customer_name: customerName,
      phone_number: phone,
      property_id: prop.id,
      property_name: prop.property_name,
      location: `${prop.location}, ${prop.city}`,
      appointment_date: date,
      appointment_time: time,
      appointment_status: 'Scheduled',
      notes: notes || 'Booked through ACMA Real Estate Company scheduling desk.',
      created_at: new Date().toISOString(),
    };
    state.appointments.unshift(apt);

    const existingLead = state.leads.find((l) => l.customer_id === customer!.id);
    if (existingLead) {
      existingLead.lead_category = 'Hot Lead';
      existingLead.interest_level = 'High';
      existingLead.follow_up_status = 'Visit Scheduled';
      existingLead.updated_at = new Date().toISOString();
    } else {
      state.leads.unshift({
        id: makeId('lead'),
        customer_id: customer.id,
        lead_category: 'Hot Lead',
        interest_level: 'High',
        follow_up_status: 'Visit Scheduled',
        summary: `Scheduled site visit for ${prop.property_name} on ${date} at ${time}.`,
        assigned_agent: 'Maya (AI Assistant)',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    db.save();
    res.status(201).json(apt);
  });

  app.patch('/api/appointments/:id', (req: Request, res: Response) => {
    const state = db.getState();
    const apt = state.appointments.find((a) => a.id === req.params.id);
    if (!apt) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    if (req.body.appointment_date && req.body.appointment_time) {
      const nextDate = safeString(req.body.appointment_date, 20);
      const nextTime = safeString(req.body.appointment_time, 10);
      if (!isValidDate(nextDate) || !ALLOWED_SLOTS.includes(nextTime)) {
        res.status(400).json({ error: 'Invalid date or time slot.' });
        return;
      }
      if (isSlotBooked(apt.property_id, nextDate, nextTime, apt.id)) {
        res.status(409).json({ error: 'Selected reschedule slot is already booked.' });
        return;
      }
      apt.appointment_date = nextDate;
      apt.appointment_time = nextTime;
    }
    if (req.body.appointment_status && ALLOWED_APT_STATUS.includes(req.body.appointment_status)) {
      apt.appointment_status = req.body.appointment_status;
    }
    db.save();
    res.json(apt);
  });

  // RAG Knowledge Base routes
  app.get('/api/rag/documents', (_req: Request, res: Response) => {
    const state = db.getState();
    res.json({
      documents: state.documents,
      chunks: state.chunks.map(({ embedding: _e, ...rest }) => rest),
      has_embeddings: state.chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0),
    });
  });

  app.post('/api/rag/upload', async (req: Request, res: Response) => {
    try {
      const filename = safeString(req.body.filename, 120);
      const fileType = req.body.file_type as 'csv' | 'txt' | 'pdf';
      const content = typeof req.body.content === 'string' ? req.body.content : '';
      const base64Data = typeof req.body.base64_data === 'string' ? req.body.base64_data : '';

      if (!filename || !['csv', 'txt', 'pdf'].includes(fileType)) {
        res.status(400).json({ error: 'Filename and file type (csv, txt, or pdf) are required.' });
        return;
      }

      let extractedText = content;
      if (fileType === 'pdf') {
        if (!base64Data) {
          res.status(400).json({ error: 'PDF base64 data is required.' });
          return;
        }
        extractedText = await extractTextFromPdfBase64(base64Data);
        if (!extractedText) {
          res.status(400).json({ error: 'Could not extract readable text from the uploaded PDF.' });
          return;
        }
      }

      if (!extractedText.trim()) {
        res.status(400).json({ error: 'Document content is empty.' });
        return;
      }

      const rawChunks =
        fileType === 'csv'
          ? parseCsvToPropertyChunks(extractedText)
          : splitTextIntoChunks(extractedText);

      if (rawChunks.length === 0) {
        res.status(400).json({ error: 'No indexable text chunks could be created from this document.' });
        return;
      }

      const docId = makeId('doc');
      const embeddings = await embedTexts(rawChunks.slice(0, 40));

      const newChunks: RagChunk[] = rawChunks.map((text, idx) => ({
        id: `${docId}_c${idx}`,
        document_id: docId,
        document_name: filename,
        content: text,
        keywords: extractKeywords(text),
        embedding: embeddings && embeddings[idx] ? embeddings[idx] : undefined,
      }));

      const newDoc: RagDocument = {
        id: docId,
        filename,
        file_type: fileType,
        chunk_count: newChunks.length,
        size_bytes: Buffer.byteLength(extractedText, 'utf-8'),
        uploaded_at: new Date().toISOString(),
        preview: rawChunks[0].slice(0, 180) + (rawChunks[0].length > 180 ? '...' : ''),
      };

      const state = db.getState();
      state.documents.unshift(newDoc);
      state.chunks.push(...newChunks);
      db.save();

      res.status(201).json({
        document: newDoc,
        chunks_created: newChunks.length,
        embedded_with_gemini: Boolean(embeddings),
      });
    } catch (err) {
      console.error('RAG upload error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process and index document.',
      });
    }
  });

  app.delete('/api/rag/documents/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    if (id === 'doc_inventory') {
      res.status(400).json({ error: 'Live property inventory index cannot be deleted.' });
      return;
    }
    const state = db.getState();
    const idx = state.documents.findIndex((d) => d.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    state.documents.splice(idx, 1);
    state.chunks = state.chunks.filter((c) => c.document_id !== id);
    db.save();
    res.json({ ok: true });
  });

  app.post('/api/rag/query', async (req: Request, res: Response) => {
    try {
      const query = safeString(req.body.query, 500);
      const generateAnswer = Boolean(req.body.generate_answer);
      if (!query) {
        res.status(400).json({ error: 'Query text is required.' });
        return;
      }
      const state = db.getState();
      const { results, engine } = await retrieveRelevantChunks(query, state.chunks, state.properties, 5);
      let answer: string | undefined;
      if (generateAnswer) {
        answer = await generateRagAnswer(query, results);
      }
      res.json({ results, engine, answer });
    } catch (err) {
      console.error('RAG query error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'RAG search failed.' });
    }
  });

  app.post('/api/rag/reindex', async (_req: Request, res: Response) => {
    try {
      const state = db.getState();
      db.syncPropertyChunks();
      const texts = state.chunks.map((c) => c.content);
      const embeddings = await embedTexts(texts);
      if (embeddings) {
        state.chunks.forEach((c, idx) => {
          c.embedding = embeddings[idx];
        });
        db.save();
      }
      res.json({
        ok: true,
        chunk_count: state.chunks.length,
        engine: embeddings ? 'gemini-embedding-2' : 'lexical-hybrid',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Re-index failed.' });
    }
  });

  // Live AI Voice Agent Turn
  app.post('/api/agent/turn', async (req: Request, res: Response) => {
    try {
      const message = safeString(req.body.message, 1000);
      const callType = req.body.call_type === 'Outbound' ? 'Outbound' : 'Inbound';
      const history = Array.isArray(req.body.history) ? (req.body.history as TranscriptMessage[]) : [];
      const currentCustomer = (req.body.customer ?? {}) as Partial<Customer>;

      if (!message) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }

      const state = db.getState();
      // Enrich retrieval query with known location/budget so multi-turn follow-ups keep context
      const enrichedQuery = [
        message,
        currentCustomer.preferred_location,
        currentCustomer.property_type !== 'Any' ? currentCustomer.property_type : '',
        currentCustomer.bedrooms ? `${currentCustomer.bedrooms}BHK` : '',
        currentCustomer.budget_lakhs ? `${currentCustomer.budget_lakhs} lakhs` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const { results: retrieved } = await retrieveRelevantChunks(
        enrichedQuery,
        state.chunks,
        state.properties,
        5
      );

      const agentResult = await runAgentTurn({
        message,
        history,
        retrievedChunks: retrieved,
        currentCustomer,
        properties: state.properties,
        appointments: state.appointments,
        settings: state.settings,
        callType,
      });

      let reply = agentResult.reply;
      const extracted = agentResult.extracted;
      let appointmentAction: {
        status: 'booked' | 'unavailable' | 'needs_details' | 'none';
        message?: string;
        appointment?: Appointment;
      } = { status: 'none' };

      // Enforce authoritative database check before claiming any site visit is booked
      if (extracted.wants_appointment_booking) {
        const propId =
          extracted.requested_property_id ||
          retrieved.find((c) => c.property_id)?.property_id ||
          '';
        const visitDate = extracted.preferred_visit_date || currentCustomer.preferred_visit_date || '';
        const visitTime = extracted.preferred_visit_time || '';
        const custName = extracted.name || currentCustomer.name || '';
        const custPhone = extracted.phone_number || currentCustomer.phone_number || '';

        const prop = state.properties.find((p) => p.id === propId);

        if (!prop || !visitDate || !isValidDate(visitDate) || !ALLOWED_SLOTS.includes(visitTime) || !custName || !custPhone) {
          appointmentAction = {
            status: 'needs_details',
            message: 'Need property, valid date, hourly slot (10:00–17:00), customer name, and phone number to confirm booking.',
          };
        } else if (prop.availability_status === 'Sold Out') {
          appointmentAction = {
            status: 'unavailable',
            message: `${prop.property_name} is currently Sold Out.`,
          };
          reply = `${reply} I checked our live database and ${prop.property_name} is currently marked Sold Out, so I cannot confirm a visit for that unit.`;
        } else if (isSlotBooked(prop.id, visitDate, visitTime)) {
          const openSlots = ALLOWED_SLOTS.filter((s) => !isSlotBooked(prop.id, visitDate, s));
          appointmentAction = {
            status: 'unavailable',
            message: `Slot ${visitTime} on ${visitDate} is already reserved. Open slots: ${openSlots.join(', ')}.`,
          };
          reply = `${reply} I checked our schedule and ${visitTime} on ${visitDate} for ${prop.property_name} is already booked. Available slots that day are ${openSlots.slice(0, 3).join(', ')}. Which one works best?`;
        } else {
          // Real DB insert!
          let customer = state.customers.find((c) => c.phone_number === custPhone);
          if (!customer) {
            customer = {
              id: makeId('cust'),
              name: custName,
              phone_number: custPhone,
              preferred_location: extracted.preferred_location || `${prop.location}, ${prop.city}`,
              budget_lakhs: extracted.budget_lakhs ?? prop.price_lakhs,
              budget_display: formatIndianPrice(extracted.budget_lakhs ?? prop.price_lakhs),
              property_type: extracted.property_type || prop.property_type,
              bedrooms: extracted.bedrooms ?? prop.bedrooms,
              intent: extracted.intent || 'Buy',
              preferred_visit_date: visitDate,
              outbound_consent: true,
              dnd_opted_out: false,
              created_at: new Date().toISOString(),
            };
            state.customers.unshift(customer);
          }

          const newApt: Appointment = {
            id: makeId('apt'),
            customer_id: customer.id,
            customer_name: custName,
            phone_number: custPhone,
            property_id: prop.id,
            property_name: prop.property_name,
            location: `${prop.location}, ${prop.city}`,
            appointment_date: visitDate,
            appointment_time: visitTime,
            appointment_status: 'Scheduled',
            notes: 'Booked automatically by AI Calling Agent after live availability check.',
            created_at: new Date().toISOString(),
          };
          state.appointments.unshift(newApt);
          db.save();

          appointmentAction = {
            status: 'booked',
            message: `Confirmed in database: ${prop.property_name} on ${visitDate} at ${visitTime} (Ref: ${newApt.id}).`,
            appointment: newApt,
          };
          reply = `${reply} Good news—our scheduling database just confirmed your site visit for ${prop.property_name} on ${visitDate} at ${visitTime} under ${custName}.`;
        }
      }

      // Immediate DND opt-out suppression if requested
      if (extracted.wants_opt_out && (extracted.phone_number || currentCustomer.phone_number)) {
        const phoneToSuppress = extracted.phone_number || currentCustomer.phone_number;
        const cust = state.customers.find((c) => c.phone_number === phoneToSuppress);
        if (cust) {
          cust.dnd_opted_out = true;
          cust.outbound_consent = false;
          const lead = state.leads.find((l) => l.customer_id === cust.id);
          if (lead) {
            lead.follow_up_status = 'Opted Out';
            lead.lead_category = 'Cold Lead';
            lead.updated_at = new Date().toISOString();
          }
          db.save();
        }
      }

      res.json({
        reply,
        retrieved_chunks: retrieved,
        extracted,
        appointment_action: appointmentAction,
        escalated: Boolean(extracted.wants_human_handoff),
        opted_out: Boolean(extracted.wants_opt_out),
        model_used: agentResult.modelUsed,
      });
    } catch (err) {
      console.error('Agent turn error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to process AI agent response.',
      });
    }
  });

  // Save completed call transcript + customer + lead
  app.post('/api/calls/complete', async (req: Request, res: Response) => {
    try {
      const transcript = Array.isArray(req.body.transcript) ? (req.body.transcript as TranscriptMessage[]) : [];
      const callType: CallType = req.body.call_type === 'Outbound' ? 'Outbound' : 'Inbound';
      const durationSec = Math.max(1, Math.round(Number(req.body.call_duration_sec ?? 60)));
      const escalated = Boolean(req.body.escalated);
      const optedOut = Boolean(req.body.opted_out);
      const recordingNotice = Boolean(req.body.recording_notice_given);
      const consentVerified = Boolean(req.body.consent_verified);
      const escalatedReason = safeString(req.body.escalated_reason, 240);
      const custInput = (req.body.customer ?? {}) as Partial<Customer>;

      const name = safeString(custInput.name, 100) || 'Caller';
      const phone = safeString(custInput.phone_number, 32) || '+91 90000 00000';
      const state = db.getState();

      let summaryText = escalated
        ? `Call escalated to human advisor. ${escalatedReason}`
        : optedOut
          ? 'Customer requested DND opt-out from future calls.'
          : 'Completed real estate inquiry call.';
      let leadCategory: LeadCategory = optedOut ? 'Cold Lead' : escalated ? 'Warm Lead' : 'Warm Lead';

      if (transcript.length >= 2 && process.env.GEMINI_API_KEY) {
        try {
          const sum = await summarizeCallTranscript(transcript);
          summaryText = sum.summary;
          leadCategory = optedOut ? 'Cold Lead' : sum.lead_category;
        } catch (err) {
          console.warn('Summary generation skipped:', (err as Error).message);
        }
      }

      let customer = state.customers.find((c) => c.phone_number === phone && phone !== '+91 90000 00000');
      const now = new Date().toISOString();
      if (!customer) {
        customer = {
          id: makeId('cust'),
          name,
          phone_number: phone,
          preferred_location: safeString(custInput.preferred_location, 120) || 'Not specified',
          budget_lakhs: typeof custInput.budget_lakhs === 'number' ? custInput.budget_lakhs : null,
          budget_display:
            typeof custInput.budget_lakhs === 'number'
              ? formatIndianPrice(custInput.budget_lakhs)
              : 'Flexible',
          property_type: (custInput.property_type as PropertyType | 'Any') || 'Any',
          bedrooms: typeof custInput.bedrooms === 'number' ? custInput.bedrooms : null,
          intent: custInput.intent || 'Buy',
          preferred_visit_date: safeString(custInput.preferred_visit_date, 20),
          outbound_consent: optedOut ? false : consentVerified || callType === 'Inbound',
          dnd_opted_out: optedOut,
          created_at: now,
        };
        state.customers.unshift(customer);
      } else {
        if (name !== 'Caller') customer.name = name;
        if (custInput.preferred_location) customer.preferred_location = safeString(custInput.preferred_location, 120);
        if (typeof custInput.budget_lakhs === 'number') {
          customer.budget_lakhs = custInput.budget_lakhs;
          customer.budget_display = formatIndianPrice(custInput.budget_lakhs);
        }
        if (custInput.property_type) customer.property_type = custInput.property_type;
        if (typeof custInput.bedrooms === 'number') customer.bedrooms = custInput.bedrooms;
        if (custInput.preferred_visit_date) customer.preferred_visit_date = safeString(custInput.preferred_visit_date, 20);
        if (optedOut) {
          customer.dnd_opted_out = true;
          customer.outbound_consent = false;
        }
      }

      const callRecord: CallRecord = {
        id: makeId('call'),
        customer_id: customer.id,
        customer_name: customer.name,
        phone_number: customer.phone_number,
        call_type: callType,
        call_status: optedOut ? 'Opted Out' : escalated ? 'Escalated' : 'Completed',
        transcript: transcript.length
          ? transcript
          : [
              {
                id: makeId('m'),
                role: 'system',
                text: 'Call logged with no spoken turns.',
                timestamp: nowTimeString(),
              },
            ],
        summary: summaryText,
        call_duration_sec: durationSec,
        recording_notice_given: recordingNotice,
        consent_verified: consentVerified,
        lead_category: leadCategory,
        escalated_reason: escalated ? escalatedReason || 'Requested human sales advisor' : undefined,
        created_at: now,
      };
      state.calls.unshift(callRecord);

      const followUp: FollowUpStatus = optedOut
        ? 'Opted Out'
        : escalated
          ? 'Handoff Pending'
          : state.appointments.some((a) => a.customer_id === customer!.id && a.appointment_status === 'Scheduled')
            ? 'Visit Scheduled'
            : 'Contacted';

      const existingLead = state.leads.find((l) => l.customer_id === customer!.id);
      if (existingLead) {
        existingLead.lead_category = leadCategory;
        existingLead.interest_level =
          leadCategory === 'Hot Lead' ? 'High' : leadCategory === 'Warm Lead' ? 'Medium' : 'Low';
        existingLead.follow_up_status = followUp;
        existingLead.summary = summaryText;
        existingLead.updated_at = now;
      } else {
        state.leads.unshift({
          id: makeId('lead'),
          customer_id: customer.id,
          lead_category: leadCategory,
          interest_level:
            leadCategory === 'Hot Lead' ? 'High' : leadCategory === 'Warm Lead' ? 'Medium' : 'Low',
          follow_up_status: followUp,
          summary: summaryText,
          assigned_agent: escalated ? 'Senior Human Desk' : 'Maya (AI Assistant)',
          created_at: now,
          updated_at: now,
        });
      }

      db.save();
      res.status(201).json({ call: callRecord, customer });
    } catch (err) {
      console.error('Complete call error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save call record.' });
    }
  });

  // Voice TTS & Transcription
  app.post('/api/voice/tts', async (req: Request, res: Response) => {
    try {
      const text = safeString(req.body.text, 900);
      const voice = safeString(req.body.voice, 32) || 'Kore';
      if (!text) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      const result = await synthesizeSpeechWavBase64(text, voice);
      res.json(result);
    } catch (err) {
      console.error('TTS error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Speech synthesis failed.' });
    }
  });

  app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
    try {
      const audioBase64 = typeof req.body.audio_base64 === 'string' ? req.body.audio_base64 : '';
      const mimeType = safeString(req.body.mime_type, 64) || 'audio/webm';
      if (!audioBase64) {
        res.status(400).json({ error: 'Audio data is required.' });
        return;
      }
      const transcript = await transcribeAudioBase64(audioBase64, mimeType);
      res.json({ text: transcript });
    } catch (err) {
      console.error('Transcribe error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Audio transcription failed.' });
    }
  });

  // Compliance & Agent Settings
  app.patch('/api/settings', (req: Request, res: Response) => {
    const state = db.getState();
    const s = state.settings;
    if (typeof req.body.company_name === 'string' && req.body.company_name.trim()) {
      s.company_name = safeString(req.body.company_name, 80);
    }
    if (typeof req.body.agent_name === 'string' && req.body.agent_name.trim()) {
      s.agent_name = safeString(req.body.agent_name, 40);
    }
    if (typeof req.body.calling_window_start === 'string') {
      s.calling_window_start = safeString(req.body.calling_window_start, 8);
    }
    if (typeof req.body.calling_window_end === 'string') {
      s.calling_window_end = safeString(req.body.calling_window_end, 8);
    }
    if (typeof req.body.recording_notice_enabled === 'boolean') {
      s.recording_notice_enabled = req.body.recording_notice_enabled;
    }
    if (typeof req.body.recording_notice_script === 'string') {
      s.recording_notice_script = safeString(req.body.recording_notice_script, 280);
    }
    if (typeof req.body.require_outbound_consent === 'boolean') {
      s.require_outbound_consent = req.body.require_outbound_consent;
    }
    if (typeof req.body.strict_rag_grounding === 'boolean') {
      s.strict_rag_grounding = req.body.strict_rag_grounding;
    }
    if (typeof req.body.escalation_phone === 'string') {
      s.escalation_phone = safeString(req.body.escalation_phone, 32);
    }
    db.save();
    res.json(s);
  });

  app.post('/api/reset-demo', (_req: Request, res: Response) => {
    const state = db.resetToSeed();
    res.json({ ok: true, properties: state.properties.length, calls: state.calls.length });
  });

  // Frontend mounting (Vite middleware in dev, dist static in prod)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ACMA Real Estate Company Voice Agent server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
