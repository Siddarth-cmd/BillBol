import { z } from 'zod';
import { amount } from './engine';

export const intents = [
  'ADD_ITEM',
  'CORRECT_ITEM',
  'REMOVE_ITEM',
  'REQUEST_APPROVAL',
  'MARK_COMPLETED',
  'RECOMMEND_ITEM',
  'CONFIRM',
  'CANCEL',
  'UNDO',
  'REPEAT',
  'SHOW_PRICE_LIST',
  'CALCULATE_TOTAL',
  'REQUEST_OWNER_REVIEW',
  'UNKNOWN',
] as const;

const item = z.strictObject({
  name: z.string().trim().min(1).max(80),
  identifier: z.string().max(80).nullable(),
  category: z.enum(['Part', 'Service', 'Labour']),
  quantity: z.number().positive().max(1000),
  unit: z.string().trim().min(1).max(24),
  explicitPriceWords: z.string().max(80).nullable(),
  completed: z.boolean(),
  approval: z.enum(['none', 'pending', 'recommended']),
});

export const proposalSchema = z.strictObject({
  intent: z.enum(intents),
  items: z.array(item).max(20),
  targetName: z.string().max(80).nullable(),
  missingFields: z.array(z.string().max(80)).max(20),
  clarification: z.string().max(240).nullable(),
  uncertain: z.boolean(),
});

export type Proposal = z.infer<typeof proposalSchema>;
export type ExtractionProvider = 'groq' | 'gemini';

export function resolveProvider(): ExtractionProvider {
  const configured = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (configured === 'groq') return 'groq';
  if (configured === 'gemini') return 'gemini';
  if ((process.env.GROQ_API_KEY || '').trim()) return 'groq';
  return 'gemini';
}

const nullableStringSchema = { type: ['string', 'null'] } as const;

export const proposalJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    intent: { type: 'string', enum: [...intents] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          identifier: nullableStringSchema,
          category: { type: 'string', enum: ['Part', 'Service', 'Labour'] },
          quantity: { type: 'number' },
          unit: { type: 'string' },
          explicitPriceWords: nullableStringSchema,
          completed: { type: 'boolean' },
          approval: { type: 'string', enum: ['none', 'pending', 'recommended'] },
        },
        required: [
          'name',
          'identifier',
          'category',
          'quantity',
          'unit',
          'explicitPriceWords',
          'completed',
          'approval',
        ],
      },
    },
    targetName: nullableStringSchema,
    missingFields: { type: 'array', items: { type: 'string' } },
    clarification: nullableStringSchema,
    uncertain: { type: 'boolean' },
  },
  required: ['intent', 'items', 'targetName', 'missingFields', 'clarification', 'uncertain'],
};

function normalizeSpacing(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function validateProposal(output: unknown, transcript: string): Proposal {
  const proposal = proposalSchema.parse(output);
  const normalizedTranscript = normalizeSpacing(transcript);
  for (const entry of proposal.items) {
    if (entry.explicitPriceWords) {
      const normalizedQuote = normalizeSpacing(entry.explicitPriceWords);
      if (!normalizedQuote || !normalizedTranscript.includes(normalizedQuote)) {
        throw new Error('Price evidence must be quoted from the transcript.');
      }
      if (amount(entry.explicitPriceWords) === null) {
        throw new Error('Quoted price expression is not a valid monetary amount.');
      }
    }
    if (entry.completed && entry.approval !== 'none') {
      throw new Error('Unapproved work cannot be complete.');
    }
  }
  return proposal;
}
