import { describe, it, expect, vi, afterEach } from 'vitest';
import { POST as extract } from '../app/api/extract/route';
import { resolveProvider, validateProposal } from '../lib/provider';
import { amount, total, type Entry } from '../lib/engine';

const mockUser = { id: '11111111-1111-4111-8111-111111111111' };
const mockGarageId = '22222222-2222-4222-8222-222222222222';

vi.mock('../app/api/garage/server', async () => {
  const actual = await vi.importActual<typeof import('../app/api/garage/server')>(
    '../app/api/garage/server',
  );
  return {
    ...actual,
    authenticate: vi.fn(async (request: Request) => {
      const auth = request.headers.get('authorization');
      if (!auth) throw new actual.RequestFailure(401, 'Sign in to open this garage.');
      return {
        user: mockUser,
        db: {
          rpc: vi.fn(async () => ({ data: true, error: null })),
        },
      };
    }),
  };
});

function buildRequest(body: unknown, auth = 'Bearer test-token') {
  return new Request('https://example.invalid/api/extract', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: auth } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe('Groq AI extraction provider', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('selects groq when AI_PROVIDER=groq without requiring GEMINI_API_KEY', () => {
    vi.stubEnv('AI_PROVIDER', 'groq');
    vi.stubEnv('GEMINI_API_KEY', '');
    expect(resolveProvider()).toBe('groq');
  });

  it('extracts Hinglish repair items, labour, and deterministic ₹1,000 subtotal via Groq', async () => {
    vi.stubEnv('AI_PROVIDER', 'groq');
    vi.stubEnv('GROQ_API_KEY', 'gsk_test_secret_1234');
    vi.stubEnv('GROQ_MODEL', 'openai/gpt-oss-120b');

    const transcript =
      'Activa ka engine oil change kiya 350 rupees, brake pads replace kiye 450 rupees aur labour 200 rupees.';

    const groqPayload = {
      intent: 'ADD_ITEM',
      items: [
        {
          name: 'Engine oil',
          identifier: null,
          category: 'Part',
          quantity: 1,
          unit: 'unit',
          explicitPriceWords: '350 rupees',
          completed: true,
          approval: 'none',
        },
        {
          name: 'Brake pads',
          identifier: null,
          category: 'Part',
          quantity: 1,
          unit: 'unit',
          explicitPriceWords: '450 rupees',
          completed: true,
          approval: 'none',
        },
        {
          name: 'Labour',
          identifier: null,
          category: 'Labour',
          quantity: 1,
          unit: 'unit',
          explicitPriceWords: '200 rupees',
          completed: true,
          approval: 'none',
        },
      ],
      targetName: null,
      missingFields: [],
      clarification: null,
      uncertain: false,
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(groqPayload) } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await extract(buildRequest({ garageId: mockGarageId, transcript }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { provider: string; proposal: ReturnType<typeof validateProposal> };
    expect(json.provider).toBe('groq');
    expect(json.proposal.items).toHaveLength(3);

    const [oil, pads, labour] = json.proposal.items;
    expect(labour.category).toBe('Labour');

    const entries: Entry[] = json.proposal.items.map((item, idx) => ({
      id: String(idx),
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      paise: item.explicitPriceWords ? amount(item.explicitPriceWords) : null,
      source: 'Mechanic input',
      by: 'Test Mechanic',
      at: new Date().toISOString(),
      completed: item.completed,
      approval: item.approval,
      origin: 'voice',
    }));

    expect(entries[0].paise).toBe(35000);
    expect(entries[1].paise).toBe(45000);
    expect(entries[2].paise).toBe(20000);
    expect(total(entries)).toBe(100000); // ₹1,000.00 deterministic total

    const fetchArgs = fetchSpy.mock.calls[0];
    expect(fetchArgs[0]).toBe('https://api.groq.com/openai/v1/chat/completions');
    const reqBody = JSON.parse(String(fetchArgs[1]?.body));
    expect(reqBody.model).toBe('openai/gpt-oss-120b');
    expect(reqBody.response_format.type).toBe('json_schema');
  });

  it('rejects invented prices not spoken in the transcript', async () => {
    vi.stubEnv('AI_PROVIDER', 'groq');
    vi.stubEnv('GROQ_API_KEY', 'gsk_test_secret_1234');

    const transcript = 'Brake pads replace kiye aur labour 200 rupees.';
    const hallucinatedPayload = {
      intent: 'ADD_ITEM',
      items: [
        {
          name: 'Brake pads',
          identifier: null,
          category: 'Part',
          quantity: 1,
          unit: 'unit',
          explicitPriceWords: '450 rupees', // NOT in transcript!
          completed: true,
          approval: 'none',
        },
      ],
      targetName: null,
      missingFields: [],
      clarification: null,
      uncertain: false,
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(hallucinatedPayload) } }],
        }),
        { status: 200 },
      ),
    );

    const res = await extract(buildRequest({ garageId: mockGarageId, transcript }));
    expect(res.status).toBe(422);
  });

  it('handles Groq rate limits (429) gracefully without leaking keys', async () => {
    vi.stubEnv('AI_PROVIDER', 'groq');
    vi.stubEnv('GROQ_API_KEY', 'gsk_super_secret_do_not_leak');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 }));

    const res = await extract(
      buildRequest({ garageId: mockGarageId, transcript: 'Labour 200 rupees' }),
    );
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain('gsk_super_secret');
  });

  it('keeps pending customer approval items non-billable and missing prices unresolved', () => {
    const transcript = 'Customer se permission lena hai sprocket replace karne ke liye.';
    const proposal = validateProposal(
      {
        intent: 'REQUEST_APPROVAL',
        items: [
          {
            name: 'Chain sprocket',
            identifier: null,
            category: 'Part',
            quantity: 1,
            unit: 'unit',
            explicitPriceWords: null,
            completed: false,
            approval: 'pending',
          },
        ],
        targetName: null,
        missingFields: ['price'],
        clarification: 'Sprocket ka estimate kitna hai?',
        uncertain: false,
      },
      transcript,
    );
    expect(proposal.items[0].approval).toBe('pending');
    expect(proposal.items[0].completed).toBe(false);
    expect(proposal.items[0].explicitPriceWords).toBeNull();
  });
});
