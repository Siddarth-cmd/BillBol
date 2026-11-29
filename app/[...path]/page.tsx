import { notFound } from 'next/navigation';
import Cloud from '../../components/Cloud';

export const dynamic = 'force-dynamic';

const PROTOTYPE_PATHS = new Set([
  'dashboard',
  'demo',
  'jobs',
  'customers',
  'insights',
  'settings',
  'price-list',
]);

export default async function Page({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const cloudReady = Boolean(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim() &&
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim(),
  );
  const testFixtures =
    process.env.BILLBOL_TEST_FIXTURES === '1' && process.env.NODE_ENV !== 'production';

  if (
    (!cloudReady || testFixtures) &&
    path[0] !== 'login' &&
    path[0] !== 'garage' &&
    PROTOTYPE_PATHS.has(path[0])
  ) {
    const { default: Workspace } = await import('../../components/Workspace');
    return <Workspace key={path.join('/')} path={path} />;
  }

  if (
    ![
      'dashboard',
      'garage',
      'login',
      'jobs',
      'customers',
      'insights',
      'settings',
      'price-list',
      'demo',
      'invite',
      'recover',
    ].includes(path[0])
  ) {
    notFound();
  }
  return <Cloud />;
}
