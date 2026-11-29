/**
 * Centralized, validated application origin resolver.
 * Priority:
 *  1. Explicit BILLBOL_PUBLIC_ORIGIN
 *  2. Explicit NEXT_PUBLIC_SITE_URL
 *  3. Trusted Vercel system environment variables (VERCEL_PROJECT_PRODUCTION_URL / VERCEL_URL)
 *  4. http://localhost:3000 in non-production environments only
 *
 * Never trusts arbitrary incoming Host or X-Forwarded-Host headers, and never returns localhost in production.
 */

function parseValidOrigin(raw: string | undefined, allowLocalHttp: boolean): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (isLocal && !allowLocalHttp) return null;
    if (parsed.protocol === 'https:' || (isLocal && parsed.protocol === 'http:')) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveAppOrigin(): string | null {
  const isProd = process.env.NODE_ENV === 'production';
  const allowLocalHttp = !isProd;

  const explicit = parseValidOrigin(process.env.BILLBOL_PUBLIC_ORIGIN, allowLocalHttp);
  if (explicit) return explicit;

  const publicSite = parseValidOrigin(process.env.NEXT_PUBLIC_SITE_URL, allowLocalHttp);
  if (publicSite) return publicSite;

  const vercelProd = parseValidOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL, false);
  if (vercelProd) return vercelProd;

  if (process.env.VERCEL === '1') {
    const vercelUrl = parseValidOrigin(process.env.VERCEL_URL, false);
    if (vercelUrl) return vercelUrl;
  }

  return isProd ? null : 'http://localhost:3000';
}

export function describeOriginSource(): {
  origin: string | null;
  source: 'BILLBOL_PUBLIC_ORIGIN' | 'NEXT_PUBLIC_SITE_URL' | 'VERCEL_PROJECT_PRODUCTION_URL' | 'VERCEL_URL' | 'localhost-dev' | 'unconfigured';
} {
  const isProd = process.env.NODE_ENV === 'production';
  const allowLocalHttp = !isProd;
  if (parseValidOrigin(process.env.BILLBOL_PUBLIC_ORIGIN, allowLocalHttp)) {
    return { origin: resolveAppOrigin(), source: 'BILLBOL_PUBLIC_ORIGIN' };
  }
  if (parseValidOrigin(process.env.NEXT_PUBLIC_SITE_URL, allowLocalHttp)) {
    return { origin: resolveAppOrigin(), source: 'NEXT_PUBLIC_SITE_URL' };
  }
  if (parseValidOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL, false)) {
    return { origin: resolveAppOrigin(), source: 'VERCEL_PROJECT_PRODUCTION_URL' };
  }
  if (process.env.VERCEL === '1' && parseValidOrigin(process.env.VERCEL_URL, false)) {
    return { origin: resolveAppOrigin(), source: 'VERCEL_URL' };
  }
  if (!isProd) {
    return { origin: 'http://localhost:3000', source: 'localhost-dev' };
  }
  return { origin: null, source: 'unconfigured' };
}
