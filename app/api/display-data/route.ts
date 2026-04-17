import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('display_data')
    .select('*,patients(name)')
    .order('is_emergency', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = (data ?? []).map((r: any) => ({
    id: r.id,
    patient_id: r.patient_id,
    patient_name: r.patients?.name ?? null,
    task: r.task,
    location: r.location,
    scheduled_time: r.scheduled_time,
    status: r.status,
    is_emergency: r.is_emergency,
    updated_at: r.updated_at,
  }));
  return NextResponse.json({ rows });
}
