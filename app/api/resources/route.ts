import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sb = supabaseAdmin();
  const type = req.nextUrl.searchParams.get('type');
  let q = sb
    .from('resources')
    .select('*')
    .order('type', { ascending: true })
    .order('id', { ascending: true });
  if (type) q = q.eq('type', type);
  const { data: resources, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: activeBookings } = await sb
    .from('bookings')
    .select('id, resource_id, patient_id, scheduled_time, priority, patients(name)')
    .eq('status', 'active');

  const byResource: Record<string, any> = {};
  (activeBookings ?? []).forEach((b: any) => {
    if (!byResource[b.resource_id]) {
      byResource[b.resource_id] = {
        booking_id: b.id,
        patient_id: b.patient_id,
        patient_name: b.patients?.name ?? null,
        scheduled_time: b.scheduled_time,
        priority: b.priority,
      };
    }
  });

  const rows = (resources ?? []).map((r: any) => ({
    ...r,
    current_booking: byResource[r.id] ?? null,
  }));

  return NextResponse.json({ rows });
}
