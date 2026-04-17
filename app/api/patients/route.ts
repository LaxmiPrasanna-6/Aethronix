import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { nextId } from '@/lib/ids';
import { mapSymptomsToDepartment } from '@/lib/symptomMapping';
import { assignDoctor } from '@/lib/allocation';
import { RoomTier } from '@/types';

export const dynamic = 'force-dynamic';

const VALID_TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

export async function GET(req: NextRequest) {
  const sb = supabaseAdmin();
  const status = req.nextUrl.searchParams.get('status');
  const doctorId = req.nextUrl.searchParams.get('doctor_id');
  let q = sb
    .from('patients')
    .select('*, doctors(name)')
    .order('updated_at', { ascending: false })
    .limit(200);
  if (status) {
    const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
    if (statuses.length) q = q.in('status', statuses);
  }
  if (doctorId) q = q.eq('assigned_doctor_id', doctorId);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = (data ?? []).map((r: any) => ({
    ...r,
    doctor_name: r.doctors?.name ?? null,
    doctors: undefined,
  }));
  return NextResponse.json({ rows });
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { name, age, symptoms, room_preference } = body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }
  if (typeof age !== 'number' || age < 0 || age > 130) {
    return NextResponse.json({ error: 'valid age required' }, { status: 400 });
  }
  if (typeof symptoms !== 'string' || !symptoms.trim()) {
    return NextResponse.json({ error: 'symptoms required' }, { status: 400 });
  }
  if (!VALID_TIERS.includes(room_preference)) {
    return NextResponse.json({ error: 'invalid room_preference' }, { status: 400 });
  }

  const department = mapSymptomsToDepartment(symptoms);
  const doctorId = await assignDoctor(department);
  if (!doctorId) {
    return NextResponse.json({ error: `no doctor available for ${department}` }, { status: 503 });
  }
  const id = await nextId('P');
  const now = new Date().toISOString();

  const sb = supabaseAdmin();
  const { error } = await sb.from('patients').insert({
    id,
    name,
    age,
    symptoms,
    department,
    room_preference,
    room_preference_status: 'pending',
    status: 'registered',
    assigned_doctor_id: doctorId,
    created_at: now,
    updated_at: now,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: doctor } = await sb.from('doctors').select('name').eq('id', doctorId).single();

  return NextResponse.json({
    patient_id: id,
    department,
    doctor_assigned: doctor?.name ?? null,
    room_preference,
    room_preference_status: 'pending',
  });
}
