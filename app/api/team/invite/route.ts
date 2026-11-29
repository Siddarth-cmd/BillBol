import { z } from 'zod';
import { authenticate, failure, readBody, RequestFailure, respond } from '../../garage/server';
import { resolvePublicOrigin, sendInvitationEmail } from '../../../../lib/invite-email';

export const runtime = 'nodejs';

const inviteSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('invite'),
    garageId: z.uuid(),
    email: z.string().trim().email().max(254),
    mechanicName: z.string().trim().min(1).max(80),
  }),
  z.strictObject({
    action: z.literal('resend_invite'),
    garageId: z.uuid(),
    id: z.uuid(),
  }),
]);

type AccountInviteRpcResult = {
  garageId: string;
  garageName?: string;
  inviteId: string;
  mechanicName?: string;
  email: string;
  role: 'mechanic';
  token: string;
  code: string;
  expires: string;
};

export async function POST(request: Request) {
  try {
    const { db } = await authenticate(request);
    const body = inviteSchema.parse(await readBody(request));

    const rpcPayload: Record<string, string> =
      body.action === 'invite'
        ? { garageId: body.garageId, email: body.email, mechanicName: body.mechanicName }
        : { garageId: body.garageId, id: body.id };

    const { data, error } = await db.rpc('billbol_account', {
      p_action: body.action,
      p_data: rpcPayload,
    });

    if (error) {
      if (error.code === '42501') throw new RequestFailure(403, 'Garage owner permission is required.');
      if (error.code === 'P0001') throw new RequestFailure(400, error.message);
      throw new RequestFailure(400, 'Could not create mechanic invitation.');
    }

    const result = data as AccountInviteRpcResult;
    const origin = resolvePublicOrigin();
    if (!origin) {
      throw new RequestFailure(
        503,
        'BILLBOL_PUBLIC_ORIGIN is not configured on the server. Set it to your trusted HTTPS website URL.',
      );
    }

    const inviteLink = `${origin}/invite#invite=${result.token}`;
    const delivery = await sendInvitationEmail({
      to: result.email,
      mechanicName: result.mechanicName || result.email.split('@')[0],
      garageName: result.garageName || 'Your BillBol Garage',
      role: 'mechanic',
      inviteLink,
      code: result.code,
      expiresAt: result.expires,
    });

    return respond({
      inviteId: result.inviteId,
      garageId: result.garageId,
      garageName: result.garageName,
      mechanicName: result.mechanicName,
      email: result.email,
      role: result.role,
      expiresAt: result.expires,
      inviteLink,
      code: result.code,
      delivered: delivery.delivered,
      emailProvider: delivery.provider,
      emailReason: delivery.reason,
    });
  } catch (error) {
    return failure(error);
  }
}
