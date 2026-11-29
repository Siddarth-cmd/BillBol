import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import Landing from '../components/Landing';
import { LoginForm } from '../components/Account';
import Page from '../app/[...path]/page';

describe('Keyless prototype startup & production isolation', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('renders Landing with Try prototype CTA when cloud keys are absent', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    const html = renderToStaticMarkup(createElement(Landing));
    expect(html).toContain('Try prototype');
    expect(html).toContain('href="/demo"');
  });

  it('renders LoginForm with Try prototype fallback when Supabase is unconfigured', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    const html = renderToStaticMarkup(createElement(LoginForm, { onLogin: async () => {} }));
    expect(html).toContain('Try prototype (no API keys required)');
    expect(html).toContain('href="/demo"');
  });

  it('routes /demo to Workspace in keyless production mode, and to Cloud when Supabase is configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BILLBOL_TEST_FIXTURES', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const keylessElement = await Page({ params: Promise.resolve({ path: ['demo'] }) });
    const keylessHtml = renderToStaticMarkup(keylessElement);
    expect(keylessHtml).toContain('Prototype');

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_example');
    const prodElement = await Page({ params: Promise.resolve({ path: ['dashboard'] }) });
    const prodHtml = renderToStaticMarkup(prodElement);
    expect(prodHtml).not.toContain('Prototype · No API keys required');
    expect(prodHtml).toContain('Checking session');
  });
});
