import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { updateDisplayStatus } from '@/lib/displayBoard';

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { patient_id } = body ?? {};
  if (typeof patient_id !== 'string') {
    return NextResponse.json({ error: 'patient_id required' }, { status: 400 });
  }
  const sb = supabaseAdmin();
  const { data: patient, error: loadErr } = await sb
    .from('patients')
    .select('status')
    .eq('id', patient_id)
    .maybeSingle();
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'patient not found' }, { status: 404 });
  if (!['room_confirmed', 'icu_assigned'].includes(patient.status)) {
    return NextResponse.json(
      { error: `cannot admit from status ${patient.status}` },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  const { error } = await sb
    .from('patients')
    .update({ status: 'admitted', updated_at: now })
    .eq('id', patient_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await updateDisplayStatus(patient_id, 'admitted');

  return NextResponse.json({ patient_id, status: 'admitted', admitted_at: now });
}
