import { GoogleGenAI } from '@google/genai';
import type {
  Appointment,
  ComplianceSettings,
  Customer,
  ExtractedRequirements,
  Property,
  RetrievedChunk,
  TranscriptMessage,
} from '../src/types';

let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAi;
}

function getAudioAi(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!sharedAudioAi) {
    // Dedicated v1beta client for gemini-3.5-transcribe and gemini-3.8-flash-lite-tts
    sharedAudioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioAi;
}

const AGENT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description:
        'Natural, warm, concise spoken response as a real estate calling agent (2-4 sentences max, suitable for phone audio). Never fabricate property details, prices, amenities, or availability. Never claim an appointment is booked yet—if the customer wants to book a visit, confirm you are checking database availability for that slot.',
    },
    extracted: {
      type: 'object',
      properties: {
        name: { type: ['string', 'null'] },
        phone_number: { type: ['string', 'null'] },
        preferred_location: { type: ['string', 'null'] },
        budget_lakhs: { type: ['number', 'null'] },
        property_type: {
          type: ['string', 'null'],
          enum: ['Apartment', 'Villa', 'Penthouse', 'Plot', null],
        },
        bedrooms: { type: ['integer', 'null'] },
        intent: {
          type: ['string', 'null'],
          enum: ['Buy', 'Rent', 'Investment', null],
        },
        preferred_visit_date: {
          type: ['string', 'null'],
          description: 'YYYY-MM-DD format if the user mentioned a specific or relative date',
        },
        preferred_visit_time: {
          type: ['string', 'null'],
          description: '24h HH:mm format matching 10:00, 11:00, 12:00, 14:00, 15:00, 16:00, or 17:00',
        },
        requested_property_id: {
          type: ['string', 'null'],
          description: 'Exact property id from retrieved context if a specific property is selected for a visit',
        },
        lead_category: {
          type: 'string',
          enum: ['Hot Lead', 'Warm Lead', 'Cold Lead'],
        },
        interest_level: {
          type: 'string',
          enum: ['High', 'Medium', 'Low'],
        },
        wants_human_handoff: { type: 'boolean' },
        handoff_reason: { type: ['string', 'null'] },
        wants_opt_out: { type: 'boolean' },
        wants_appointment_booking: { type: 'boolean' },
      },
      required: [
        'lead_category',
        'interest_level',
        'wants_human_handoff',
        'wants_opt_out',
        'wants_appointment_booking',
      ],
    },
  },
  required: ['reply', 'extracted'],
};

export async function runAgentTurn(params: {
  message: string;
  history: TranscriptMessage[];
  retrievedChunks: RetrievedChunk[];
  currentCustomer: Partial<Customer>;
  properties: Property[];
  appointments: Appointment[];
  settings: ComplianceSettings;
  callType: 'Inbound' | 'Outbound';
}): Promise<{ reply: string; extracted: ExtractedRequirements; modelUsed: string }> {
  const ai = getAi();
  const today = new Date().toISOString().slice(0, 10);

  const ragContext =
    params.retrievedChunks.length > 0
      ? params.retrievedChunks
          .map(
            (c, i) =>
              `[Source ${i + 1}: ${c.document_name} | Relevance: ${(c.score * 100).toFixed(0)}%${
                c.property_id ? ` | Property ID: ${c.property_id}` : ''
              }]\n${c.content}`
          )
          .join('\n\n')
      : 'No matching property documents were retrieved for this query.';

  const availablePropertyIds = params.properties
    .map((p) => `${p.id}: ${p.property_name} (${p.location}, ${p.city}, ${p.price_display}, ${p.availability_status})`)
    .join('\n');

  const historyText = params.history
    .slice(-10)
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join('\n');

  const systemInstruction = `You are ${params.settings.agent_name}, a warm, professional AI real estate calling assistant for ${params.settings.company_name}.
Today's date is ${today}. Call direction: ${params.callType}.

STRICT GROUNDING RULES:
1. Answer property questions, prices, bedroom counts, bathrooms, square footage, RERA IDs, amenities, and availability STRICTLY from the Retrieved Company Knowledge below. Never invent or guess facts not present in the context.
2. If a detail (e.g., exact interest rate, custom discount, floor rise charge, or unlisted city) is not in the retrieved knowledge, state clearly that you don't have that exact detail and offer to connect a human advisor.
3. Keep replies conversational, polite, and concise (2 to 4 sentences) so they sound natural over a voice phone call. Avoid markdown bullets, bold asterisks, or raw IDs inside the spoken reply.
4. Collect missing customer requirements naturally over turns: preferred location, budget, property type, bedrooms, buy/rent intent, name/phone (if missing), and preferred site visit date/time.
5. APPOINTMENT RULE: Never tell the user an appointment is "booked" or "confirmed" in your reply text directly—set wants_appointment_booking=true along with requested_property_id, preferred_visit_date (YYYY-MM-DD), and preferred_visit_time (one of 10:00, 11:00, 12:00, 14:00, 15:00, 16:00, 17:00), and our backend database will verify slot availability and append the authoritative confirmation.
6. HUMAN HANDOFF: Set wants_human_handoff=true if the user asks for a human/manager/salesperson, raises a complaint, asks about NRI/FEMA/legal agreements, or has a complex custom negotiation request.
7. TRAI / DND OPT-OUT: Set wants_opt_out=true immediately if the user asks to stop calling, remove their number, or opt out.
8. Lead Qualification:
   - Hot Lead: clear requirements + budget matched + wants site visit or urgent purchase.
   - Warm Lead: engaged, sharing requirements or comparing properties, not yet booking.
   - Cold Lead: vague browsing, out of budget/city, or opting out.`;

  const userPrompt = `KNOWN CUSTOMER PROFILE:
${JSON.stringify(params.currentCustomer, null, 2)}

PROPERTY CATALOG REFERENCE (for exact ID matching only):
${availablePropertyIds}

RETRIEVED COMPANY KNOWLEDGE (RAG CONTEXT):
${ragContext}

RECENT CALL TRANSCRIPT:
${historyText || '(start of call)'}

LATEST CUSTOMER MESSAGE:
${params.message}

Respond in the required JSON schema.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: AGENT_RESPONSE_SCHEMA,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('The AI agent returned an empty response. Please try again.');
  }
  const parsed = JSON.parse(raw) as {
    reply: string;
    extracted: ExtractedRequirements;
  };
  return {
    reply: parsed.reply,
    extracted: parsed.extracted,
    modelUsed: 'gemini-helium',
  };
}

export async function summarizeCallTranscript(transcript: TranscriptMessage[]): Promise<{
  summary: string;
  lead_category: 'Hot Lead' | 'Warm Lead' | 'Cold Lead';
}> {
  const ai = getAi();
  const formatted = transcript
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'Summarize real estate sales call transcripts accurately in 1–2 concise sentences covering requirements, properties discussed, and next steps.',
    input: formatted,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          lead_category: {
            type: 'string',
            enum: ['Hot Lead', 'Warm Lead', 'Cold Lead'],
          },
        },
        required: ['summary', 'lead_category'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    return { summary: 'Call completed.', lead_category: 'Warm Lead' };
  }
  return JSON.parse(raw);
}

export async function generateRagAnswer(
  question: string,
  chunks: RetrievedChunk[]
): Promise<string> {
  const ai = getAi();
  const context =
    chunks.length > 0
      ? chunks
          .map((c, i) => `[Source ${i + 1}: ${c.document_name}]\n${c.content}`)
          .join('\n\n')
      : 'No relevant documents found.';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'Answer strictly using ONLY the provided property documents. Do not fabricate numbers, prices, amenities, or availability. Cite the source document names naturally.',
    input: `DOCUMENTS:\n${context}\n\nQUESTION: ${question}`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return interaction.output_text?.trim() || 'No grounded answer available in the indexed documents.';
}

export async function extractTextFromPdfBase64(base64Data: string): Promise<string> {
  const ai = getAi();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: base64Data,
      },
      {
        type: 'text',
        text: 'Extract all readable property details, pricing, locations, configurations, amenities, policies, and descriptions cleanly as plain text separated by blank lines. Do not summarize or invent facts.',
      },
    ],
    store: false,
  });
  return interaction.output_text?.trim() || '';
}

export async function synthesizeSpeechWavBase64(
  text: string,
  voice = 'Kore'
): Promise<{ audioBase64: string; mimeType: string }> {
  const audioAi = getAudioAi();
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, clear, courteous real estate advisor on a phone call',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-IN',
          voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis returned no audio data.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function transcribeAudioBase64(
  base64Data: string,
  mimeType: string
): Promise<string> {
  const audioAi = getAudioAi();
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Data,
        mime_type: mimeType,
      },
      {
        type: 'text',
        text: 'Transcribe this customer phone message accurately.',
      },
    ],
    store: false,
  });
  return interaction.output_text?.trim() || '';
}
