import { NextRequest, NextResponse } from 'next/server';
import { Priority, RoomTier } from '@/types';
import { resolveConflict } from '@/lib/conflict';

const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high', 'emergency'];
const VALID_TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { incoming_patient_id, incoming_priority, resource_type, tier, reason } = body ?? {};
  if (typeof incoming_patient_id !== 'string') {
    return NextResponse.json({ error: 'incoming_patient_id required' }, { status: 400 });
  }
  if (!VALID_PRIORITIES.includes(incoming_priority)) {
    return NextResponse.json({ error: 'valid incoming_priority required' }, { status: 400 });
  }
  if (!['room', 'icu'].includes(resource_type)) {
    return NextResponse.json({ error: 'resource_type must be room or icu' }, { status: 400 });
  }
  if (resource_type === 'room' && !VALID_TIERS.includes(tier)) {
    return NextResponse.json({ error: 'tier required for room conflict' }, { status: 400 });
  }

  const result = await resolveConflict({
    incoming_patient_id,
    incoming_priority,
    resource_type,
    tier: resource_type === 'room' ? tier : undefined,
    reason: typeof reason === 'string' && reason.trim() ? reason : 'manual override',
  });
  return NextResponse.json(result);
}
