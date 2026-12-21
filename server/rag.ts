import { GoogleGenAI } from '@google/genai';
import type { Property, RagChunk, RetrievedChunk } from '../src/types';
import { extractKeywords } from './store';

const hasGeminiKey = () => Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);

let embeddingClient: GoogleGenAI | null = null;
function getEmbeddingClient(): GoogleGenAI | null {
  if (!hasGeminiKey()) return null;
  if (!embeddingClient) {
    embeddingClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return embeddingClient;
}

export function splitTextIntoChunks(text: string, chunkSize = 750, overlap = 120): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  // Prefer paragraph boundaries first
  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (para.length > chunkSize) {
      if (buffer) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      let start = 0;
      while (start < para.length) {
        const end = Math.min(start + chunkSize, para.length);
        chunks.push(para.slice(start, end).trim());
        if (end >= para.length) break;
        start = Math.max(start + 1, end - overlap);
      }
      continue;
    }

    if ((buffer + '\n\n' + para).length <= chunkSize) {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    } else {
      if (buffer) chunks.push(buffer.trim());
      buffer = para;
    }
  }

  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

export function parseCsvToPropertyChunks(csvText: string): string[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return splitTextIntoChunks(csvText);

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    return headers
      .map((h, idx) => `${h}: ${(cols[idx] ?? '').replace(/^"|"$/g, '')}`)
      .filter((entry) => !entry.endsWith(': '))
      .join('\n');
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const ai = getEmbeddingClient();
  if (!ai || texts.length === 0) return null;
  try {
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: texts,
    });
    const embeddings = result.embeddings?.map((e) => e.values ?? []).filter((v) => v.length > 0);
    if (!embeddings || embeddings.length !== texts.length) return null;
    return embeddings;
  } catch (err) {
    console.warn('Embedding call skipped, using lexical-hybrid scoring:', (err as Error).message);
    return null;
  }
}

function parseBudgetLakhsFromQuery(query: string): number | null {
  const lower = query.toLowerCase();
  const crMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)/);
  if (crMatch) return parseFloat(crMatch[1]) * 100;
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:l|lakh|lakhs|lac|lacs)/);
  if (lakhMatch) return parseFloat(lakhMatch[1]);
  return null;
}

function parseBedroomsFromQuery(query: string): number | null {
  const match = query.toLowerCase().match(/(\d)\s*(?:bhk|bed|bedroom|bedrooms)/);
  if (match) return parseInt(match[1], 10);
  return null;
}

export async function retrieveRelevantChunks(
  query: string,
  chunks: RagChunk[],
  properties: Property[],
  topK = 5
): Promise<{ results: RetrievedChunk[]; engine: 'gemini-embedding-2' | 'lexical-hybrid' }> {
  if (chunks.length === 0) {
    return { results: [], engine: 'lexical-hybrid' };
  }

  const queryLower = query.toLowerCase();
  const queryKeywords = extractKeywords(query);
  const targetBudget = parseBudgetLakhsFromQuery(query);
  const targetBhk = parseBedroomsFromQuery(query);
  const propertyMap = new Map(properties.map((p) => [p.id, p]));

  let queryEmbedding: number[] | null = null;
  let usedSemantic = false;

  const hasChunkEmbeddings = chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
  if (hasChunkEmbeddings) {
    const emb = await embedTexts([query]);
    if (emb && emb[0]) {
      queryEmbedding = emb[0];
      usedSemantic = true;
    }
  }

  const scored = chunks.map((chunk) => {
    const contentLower = chunk.content.toLowerCase();
    let lexicalHits = 0;

    for (const kw of queryKeywords) {
      if (contentLower.includes(kw)) {
        lexicalHits += chunk.keywords.includes(kw) ? 1.25 : 0.7;
      }
    }

    // Synonym boosts for common real estate terminology
    const synonymPairs: Array<[string[], string[]]> = [
      [['loan', 'emi', 'mortgage', 'finance', 'hdfc', 'sbi'], ['loan', 'hdfc', 'sbi', 'icici', 'emi']],
      [['visit', 'tour', 'schedule', 'slot', 'appointment', 'timing'], ['visit', 'hours', 'slots', 'appointment']],
      [['parking', 'car', 'garage'], ['parking', 'car', 'bays']],
      [['gym', 'fitness', 'workout'], ['gym', 'fitness']],
      [['pool', 'swimming'], ['pool', 'swimming']],
      [['plot', 'land', 'site'], ['plot', 'bmrda']],
      [['dnd', 'opt out', 'stop calling', 'privacy', 'recording', 'trai'], ['trai', 'dnd', 'consent', 'recording', 'opt out']],
      [['nri', 'booking', 'payment', 'milestone', 'rera'], ['booking', 'payment', 'nri', 'rera', 'escrow']],
    ];
    for (const [qTerms, cTerms] of synonymPairs) {
      if (qTerms.some((t) => queryLower.includes(t)) && cTerms.some((t) => contentLower.includes(t))) {
        lexicalHits += 1.5;
      }
    }

    const lexicalNorm = queryKeywords.length > 0
      ? Math.min(1, lexicalHits / Math.max(2.2, queryKeywords.length * 0.9))
      : 0.2;

    let structuredBoost = 0;
    if (chunk.property_id) {
      const prop = propertyMap.get(chunk.property_id);
      if (prop) {
        if (targetBhk !== null && prop.bedrooms === targetBhk) {
          structuredBoost += 0.28;
        }
        if (targetBudget !== null) {
          const ratio = Math.abs(prop.price_lakhs - targetBudget) / Math.max(targetBudget, 1);
          if (ratio <= 0.15) structuredBoost += 0.3;
          else if (ratio <= 0.35) structuredBoost += 0.12;
          else if (prop.price_lakhs > targetBudget * 1.6) structuredBoost -= 0.12;
        }
        if (queryLower.includes(prop.city.toLowerCase())) {
          structuredBoost += 0.22;
        }
        if (queryLower.includes(prop.location.toLowerCase().split(' ')[0])) {
          structuredBoost += 0.22;
        }
        if (queryLower.includes(prop.property_type.toLowerCase())) {
          structuredBoost += 0.18;
        }
      }
    }

    let finalScore = Math.max(0, Math.min(0.99, lexicalNorm * 0.65 + structuredBoost));
    let matchMode: 'semantic' | 'hybrid' | 'lexical' = 'lexical';

    if (queryEmbedding && chunk.embedding && chunk.embedding.length === queryEmbedding.length) {
      const sim = Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding));
      finalScore = Math.max(0, Math.min(0.99, sim * 0.55 + lexicalNorm * 0.25 + structuredBoost));
      matchMode = 'hybrid';
    }

    return {
      id: chunk.id,
      document_name: chunk.document_name,
      content: chunk.content,
      score: Number(finalScore.toFixed(3)),
      property_id: chunk.property_id,
      match_mode: matchMode,
    } satisfies RetrievedChunk;
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK).filter((r, i) => i < 2 || r.score >= 0.12);

  return {
    results: top,
    engine: usedSemantic ? 'gemini-embedding-2' : 'lexical-hybrid',
  };
}
