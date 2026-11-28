import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

export class RequestFailure extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function respond(data: unknown, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'private, no-store', Vary: 'Authorization'}});
}

export function failure(error: unknown) {
  if (error instanceof RequestFailure) return respond({error: error.message}, error.status);
  if (error instanceof z.ZodError || error instanceof SyntaxError) return respond({error:'Invalid input.'}, 400);
  return respond({error:'Service unavailable. Please retry.'}, 503);
}

export async function readBody(request: Request, limit = 16384) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new RequestFailure(415,'Send JSON.');
  const reader = request.body?.getReader();
  if (!reader) throw new RequestFailure(400,'Request body is required.');
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) { await reader.cancel(); throw new RequestFailure(413,'Request is too large.'); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

export async function authenticate(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new RequestFailure(503,'Production storage is not configured.');
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || token.length>16000) throw new RequestFailure(401,'Sign in to open this garage.');
  const db = createClient(url, key, {
    global:{headers:{Authorization:'Bearer '+token}},
    auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false},
  });
  const {data,error} = await db.auth.getUser(token);
  if (error || !data.user) throw new RequestFailure(401,'Session expired. Sign in again.');
  return { db, user: data.user };
}
