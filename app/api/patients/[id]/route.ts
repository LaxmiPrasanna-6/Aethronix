import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const sb = supabaseAdmin();
  const { data: patient, error } = await sb
    .from('patients')
    .select('*')
    .eq('id', params.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const [{ data: doctor }, { data: tests }, { data: bookings }, { data: display }] = await Promise.all([
    patient.assigned_doctor_id
      ? sb.from('doctors').select('id,name,department').eq('id', patient.assigned_doctor_id).maybeSingle()
      : Promise.resolve({ data: null }),
    sb.from('tests').select('*').eq('patient_id', patient.id).order('created_at', { ascending: false }),
    sb.from('bookings').select('*,resources(label,type,room_type)').eq('patient_id', patient.id).order('created_at', { ascending: false }),
    sb.from('display_data').select('*').eq('patient_id', patient.id).order('updated_at', { ascending: false }).limit(1),
  ]);

  return NextResponse.json({
    patient,
    doctor,
    tests: tests ?? [],
    bookings: bookings ?? [],
    current_task: display?.[0] ?? null,
  });
}
