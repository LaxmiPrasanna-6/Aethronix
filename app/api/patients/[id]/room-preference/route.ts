import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { RoomTier } from '@/types';

const VALID_TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { room_preference } = body ?? {};
  if (!VALID_TIERS.includes(room_preference)) {
    return NextResponse.json({ error: 'invalid room_preference' }, { status: 400 });
  }
  const sb = supabaseAdmin();
  const { data: patient, error: loadErr } = await sb
    .from('patients')
    .select('id, room_preference_status')
    .eq('id', params.id)
    .maybeSingle();
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (patient.room_preference_status !== 'pending') {
    return NextResponse.json(
      { error: `cannot change preference once status is ${patient.room_preference_status}` },
      { status: 409 },
    );
  }

  const { data, error } = await sb
    .from('patients')
    .update({ room_preference, updated_at: new Date().toISOString() })
    .eq('id', params.id)
    .select('id, room_preference, room_preference_status')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
