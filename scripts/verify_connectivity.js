/*
  verify_connectivity.js
  -------------------------------------------------
  This script runs locally to verify environment variables, Supabase connectivity,
  and the selected AI provider (Gemini or Groq).
*/

// Load environment variables the same way Next.js does for scripts.
// @next/env reads .env, .env.local, etc. and populates process.env.
require('@next/env').loadEnvConfig(process.cwd());

// Helper to mask sensitive values for logging.
function mask(value) {
  if (!value) return undefined;
  const start = value.slice(0, 4);
  const end = value.slice(-4);
  return `${start}...${end}`;
}

// Pull variables (trimmed) – fallback to manually parsed .env.local if needed.
const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || '').trim();
const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
const GROQ_MODEL = (process.env.GROQ_MODEL || 'gpt-oss-120b').trim();

console.log('Loaded environment variables (masked):');
console.log({
  AI_PROVIDER,
  NEXT_PUBLIC_SUPABASE_URL: mask(SUPABASE_URL),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: mask(SUPABASE_ANON_KEY),
  GEMINI_API_KEY: mask(GEMINI_API_KEY),
  GROQ_API_KEY: mask(GROQ_API_KEY),
  SELECTED_MODEL: AI_PROVIDER === 'groq' ? GROQ_MODEL : GEMINI_MODEL,
});

/** Generic fetch wrapper that returns a uniform result object. */
async function safeFetch(url, options = {}) {
  try {
    const resp = await fetch(url, options);
    const text = await resp.text();
    let json;
    try { json = JSON.parse(text); } catch (_) { json = null; }
    if (!resp.ok) {
      return { error: `HTTP ${resp.status}`, body: json ?? text };
    }
    return { status: resp.status, body: json ?? text };
  } catch (e) {
    return { error: e.message };
  }
}

// ---------- Supabase test ----------
async function checkSupabase() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { error: 'Supabase URL or anon key missing' };
  }
  const endpoint = `${SUPABASE_URL}/rest/v1/garages?limit=1`;
  const headers = {
    apiKey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    Accept: 'application/json',
  };
  return await safeFetch(endpoint, { method: 'GET', headers });
}

// ---------- Gemini helpers ----------
async function listGeminiModels() {
  if (!GEMINI_API_KEY) {
    return { error: 'Gemini API key missing' };
  }
  const url = 'https://generativelanguage.googleapis.com/v1/models';
  const headers = { 'x-goog-api-key': GEMINI_API_KEY, Accept: 'application/json' };
  return await safeFetch(url, { method: 'GET', headers });
}

async function geminiExtract() {
  if (!GEMINI_API_KEY) {
    return { error: 'Gemini API key missing' };
  }
  if (!GEMINI_MODEL) {
    return { error: 'Gemini model not configured' };
  }
  const url = `https://generativelanguage.googleapis.com/v1/models/${GEMINI_MODEL}:generateContent`;
  const headers = {
    'x-goog-api-key': GEMINI_API_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const payload = {
    contents: [{ role: 'user', parts: [{ text: 'Activa ka engine oil change kiya 350 rupees, brake pads replace kiye 450 rupees aur labour 200 rupees.' }] }],
  };
  return await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
}

// ---------- Groq helpers ----------
async function listGroqModels() {
  if (!GROQ_API_KEY) {
    return { error: 'Groq API key missing' };
  }
  const url = 'https://api.groq.com/openai/v1/models';
  const headers = { Authorization: `Bearer ${GROQ_API_KEY}`, Accept: 'application/json' };
  return await safeFetch(url, { method: 'GET', headers });
}

async function groqExtract() {
  if (!GROQ_API_KEY) {
    return { error: 'Groq API key missing' };
  }
  if (!GROQ_MODEL) {
    return { error: 'Groq model not configured' };
  }
  const url = 'https://api.groq.com/openai/v1/chat/completions';
  const headers = {
    Authorization: `Bearer ${GROQ_API_KEY}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const payload = {
    model: GROQ_MODEL,
    messages: [
{
    role: "system",
    content: "Return only valid JSON following the required repair extraction schema. Never invent prices."
},
{ role: 'user', content: 'Activa ka engine oil change kiya 350 rupees, brake pads replace kiye 450 rupees aur labour 200 rupees.' }],
    response_format: { type: 'json_object' },
  };
  return await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
}

(async () => {
  console.log('\n--- Supabase connectivity test ---');
  console.log(JSON.stringify(await checkSupabase(), null, 2));

  if (AI_PROVIDER === 'groq') {
    console.log('\n--- Groq model list test ---');
    const modelResult = await listGroqModels();
    console.log(JSON.stringify(modelResult, null, 2));
    if (modelResult && modelResult.status === 200) {
      console.log('\n--- Groq extraction test ---');
      console.log(JSON.stringify(await groqExtract(), null, 2));
    } else {
      console.log('\nSkipping Groq extraction because model list failed or auth error.');
    }
  } else {
    console.log('\n--- Gemini model list test ---');
    const modelResult = await listGeminiModels();
    console.log(JSON.stringify(modelResult, null, 2));
    if (modelResult && modelResult.status === 200) {
      console.log('\n--- Gemini extraction test ---');
      console.log(JSON.stringify(await geminiExtract(), null, 2));
    } else {
      console.log('\nSkipping Gemini extraction because model list failed or auth error.');
    }
  }
})();
