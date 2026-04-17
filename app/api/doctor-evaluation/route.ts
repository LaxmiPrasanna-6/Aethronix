import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { Condition } from '@/types';
import { conditionToPriority } from '@/lib/priority';
import { createBooking, findAvailableIcu } from '@/lib/allocation';
import { resolveConflict } from '@/lib/conflict';
import { upsertDisplayRow } from '@/lib/displayBoard';

const VALID: Condition[] = ['normal', 'serious', 'critical'];

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { patient_id, condition } = body ?? {};
  if (typeof patient_id !== 'string' || !VALID.includes(condition)) {
    return NextResponse.json({ error: 'patient_id and valid condition required' }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data: patient, error: loadErr } = await sb
    .from('patients')
    .select('*')
    .eq('id', patient_id)
    .maybeSingle();
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'patient not found' }, { status: 404 });

  const now = new Date().toISOString();
  const priority = conditionToPriority(condition);

  if (condition !== 'critical') {
    const { error } = await sb
      .from('patients')
      .update({ condition, status: 'evaluated', updated_at: now })
      .eq('id', patient_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ patient_id, condition, status: 'evaluated' });
  }

  // Critical path — assign ICU immediately; override prefs silently.
  let icu = await findAvailableIcu();
  let conflict = null;
  if (!icu) {
    const resolution = await resolveConflict({
      incoming_patient_id: patient_id,
      incoming_priority: priority,
      resource_type: 'icu',
      reason: 'critical patient requires ICU — no available beds',
    });
    conflict = resolution;
    if (resolution.outcome === 'escalated') {
      await sb
        .from('patients')
        .update({
          condition,
          status: 'escalated',
          escalation_reason: 'critical but no ICU available',
          updated_at: now,
        })
        .eq('id', patient_id);
      await upsertDisplayRow({
        patient_id,
        task: 'ICU Required',
        location: null,
        scheduled_time: now,
        status: 'escalated',
        is_emergency: true,
      });
      return NextResponse.json({ patient_id, condition, status: 'escalated', conflict }, { status: 202 });
    }
    // resolveConflict already created booking on the freed ICU
    const { data: booking } = await sb
      .from('bookings')
      .select('*,resources(label)')
      .eq('id', resolution.new_booking_id!)
      .single();
    await sb
      .from('patients')
      .update({
        condition,
        status: 'icu_assigned',
        room_preference_status: 'overridden',
        updated_at: now,
      })
      .eq('id', patient_id);
    await upsertDisplayRow({
      patient_id,
      task: 'ICU Admission',
      location: (booking as any)?.resources?.label ?? null,
      scheduled_time: now,
      status: 'ongoing',
      is_emergency: true,
    });
    return NextResponse.json({ patient_id, condition, status: 'icu_assigned', conflict });
  }

  const booking = await createBooking({
    patient_id,
    resource_id: icu.id,
    scheduled_time: now,
    priority,
  });
  const { error: updErr } = await sb
    .from('patients')
    .update({
      condition,
      status: 'icu_assigned',
      room_preference_status: 'overridden',
      updated_at: now,
    })
    .eq('id', patient_id);
  if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

  await upsertDisplayRow({
    patient_id,
    task: 'ICU Admission',
    location: icu.label,
    scheduled_time: now,
    status: 'ongoing',
    is_emergency: true,
  });

  return NextResponse.json({
    patient_id,
    condition,
    status: 'icu_assigned',
    booking_id: booking.id,
    icu: icu.label,
  });
}
