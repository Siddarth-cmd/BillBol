import fs from 'node:fs';
import path from 'node:path';
import nextEnv from '@next/env';

const { loadEnvConfig } = nextEnv;
const root = process.cwd();
loadEnvConfig(root);

function isSet(name) {
  return Boolean((process.env[name] || '').trim());
}

function checkOriginFormat(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { valid: false, reason: 'empty' };
  try {
    const u = new URL(trimmed);
    const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (isLocal && u.protocol === 'http:')) {
      return { valid: true, origin: u.origin, isLocal };
    }
    return { valid: false, reason: 'invalid protocol (use https:// for production or http://localhost for local)' };
  } catch {
    return { valid: false, reason: 'malformed URL' };
  }
}

console.log('=== BillBol Configuration Health Check ===\n');

// 1. Check .env.local for duplicate keys (values never printed)
const envLocalPath = path.join(root, '.env.local');
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
  const seen = new Map();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const hasVal = Boolean(trimmed.slice(eq + 1).trim());
    const list = seen.get(key) || [];
    list.push(hasVal);
    seen.set(key, list);
  }
  const duplicates = [...seen.entries()].filter(([, vals]) => vals.length > 1);
  if (duplicates.length > 0) {
    console.log('[WARN] Duplicate keys detected in .env.local (later lines override earlier ones):');
    for (const [k, vals] of duplicates) {
      console.log(`  - ${k}: defined ${vals.length} times (last value ${vals[vals.length - 1] ? 'non-empty' : 'EMPTY!'})`);
    }
    console.log('');
  }
} else {
  console.log('[WARN] .env.local not found (relying on process environment).\n');
}

// 2. Required Core Configuration
console.log('Required Configuration:');
console.log(`  NEXT_PUBLIC_SUPABASE_URL      : ${isSet('NEXT_PUBLIC_SUPABASE_URL') ? 'PRESENT' : 'MISSING'}`);
console.log(`  NEXT_PUBLIC_SUPABASE_ANON_KEY : ${isSet('NEXT_PUBLIC_SUPABASE_ANON_KEY') ? 'PRESENT' : 'MISSING'}`);

const provider = (process.env.AI_PROVIDER || 'groq').trim().toLowerCase();
console.log(`  AI_PROVIDER                   : ${provider}`);
if (provider === 'groq') {
  console.log(`  GROQ_API_KEY                  : ${isSet('GROQ_API_KEY') ? 'PRESENT' : 'MISSING'}`);
  console.log(`  GROQ_MODEL                    : ${(process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim()}`);
} else {
  console.log(`  GEMINI_API_KEY                : ${isSet('GEMINI_API_KEY') ? 'PRESENT' : 'MISSING'}`);
  console.log(`  GEMINI_MODEL                  : ${(process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim()}`);
}

const originCheck = checkOriginFormat(process.env.BILLBOL_PUBLIC_ORIGIN);
const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
console.log(
  `  BILLBOL_PUBLIC_ORIGIN         : ${
    originCheck.valid
      ? `VALID (${originCheck.origin})`
      : vercelProd
        ? `UNSET (Vercel fallback: https://${vercelProd})`
        : `MISSING/EMPTY (${originCheck.reason}; dev falls back to http://localhost:3000)`
  }`,
);

// 3. Optional Integrations
console.log('\nOptional Integrations:');
console.log(`  GROQ_WHISPER_MODEL            : ${(process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo').trim()}`);
const emailProvider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase() || (
  isSet('GMAIL_SMTP_USER') && isSet('GMAIL_SMTP_APP_PASSWORD') ? 'gmail (auto)' :
  isSet('RESEND_API_KEY') && isSet('EMAIL_FROM') ? 'resend (auto)' : 'none'
);
console.log(`  EMAIL_PROVIDER                : ${emailProvider}`);
console.log(`  GMAIL_SMTP_USER               : ${isSet('GMAIL_SMTP_USER') ? 'PRESENT' : 'NOT SET'}`);
console.log(`  GMAIL_SMTP_APP_PASSWORD       : ${isSet('GMAIL_SMTP_APP_PASSWORD') ? 'PRESENT' : 'NOT SET'}`);
console.log(`  GMAIL_FROM_NAME               : ${(process.env.GMAIL_FROM_NAME || 'BillBol').trim()}`);
console.log(`  RESEND_API_KEY                : ${isSet('RESEND_API_KEY') ? 'PRESENT' : 'NOT SET'}`);
console.log(`  EMAIL_FROM                    : ${isSet('EMAIL_FROM') ? 'PRESENT' : 'NOT SET'}`);
console.log(`  NEXT_PUBLIC_SITE_URL          : ${isSet('NEXT_PUBLIC_SITE_URL') ? 'PRESENT' : 'NOT SET (uses browser origin)'}`);
console.log(`  GEMINI_API_KEY (fallback)     : ${isSet('GEMINI_API_KEY') ? 'PRESENT' : 'NOT SET'}`);
console.log(
  `  WhatsApp Business             : ${
    isSet('WHATSAPP_ACCESS_TOKEN') && isSet('WHATSAPP_PHONE_NUMBER_ID')
      ? 'CONFIGURED'
      : 'NOT SET (click-to-chat wa.me active)'
  }`,
);

// 4. Migrations & Build Readiness
const migrationsDir = path.join(root, 'supabase', 'migrations');
const migrations = fs.existsSync(migrationsDir)
  ? fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
  : [];
console.log('\nDatabase & Build Readiness:');
console.log(`  SQL Migrations                : ${migrations.length} found (${migrations[0] || 'none'} .. ${migrations[migrations.length - 1] || 'none'})`);
console.log(`  TypeScript Config             : ${fs.existsSync(path.join(root, 'tsconfig.json')) ? 'PRESENT' : 'MISSING'}`);
console.log(`  Next.js Package               : ${fs.existsSync(path.join(root, 'node_modules', 'next')) ? 'INSTALLED' : 'MISSING'}`);
