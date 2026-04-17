import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { RoomTier } from '@/types';
import { conditionToPriority } from '@/lib/priority';
import {
  createBooking,
  findAvailableIcu,
  findAvailableRoom,
  findEquipment,
  findFirstAvailableFallback,
} from '@/lib/allocation';
import { resolveConflict } from '@/lib/conflict';
import { upsertDisplayRow } from '@/lib/displayBoard';

const VALID_TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { patient_id, resource_type, tier, equipment, scheduled_time } = body ?? {};
  if (typeof patient_id !== 'string') {
    return NextResponse.json({ error: 'patient_id required' }, { status: 400 });
  }
  if (!['room', 'icu', 'equipment'].includes(resource_type)) {
    return NextResponse.json({ error: 'invalid resource_type' }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data: patient, error: loadErr } = await sb
    .from('patients')
    .select('*')
    .eq('id', patient_id)
    .maybeSingle();
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'patient not found' }, { status: 404 });

  const priority = patient.condition ? conditionToPriority(patient.condition) : 'low';
  const now = new Date().toISOString();
  const when = typeof scheduled_time === 'string' ? scheduled_time : now;

  if (resource_type === 'room') {
    const preferred: RoomTier = tier ?? patient.room_preference;
    if (!VALID_TIERS.includes(preferred)) {
      return NextResponse.json({ error: 'invalid or missing tier' }, { status: 400 });
    }
    let room = await findAvailableRoom(preferred);
    let prefStatus: 'confirmed' | 'waitlisted' = 'confirmed';

    if (!room) {
      if (priority !== 'low') {
        const resolution = await resolveConflict({
          incoming_patient_id: patient_id,
          incoming_priority: priority,
          resource_type: 'room',
          tier: preferred,
          reason: `higher-priority ${patient.condition ?? 'case'} needs ${preferred} room`,
        });
        if (resolution.outcome === 'overridden' || resolution.outcome === 'reassigned') {
          const { data: booking } = await sb
            .from('bookings')
            .select('*,resources(label)')
            .eq('id', resolution.new_booking_id!)
            .single();
          await sb
            .from('patients')
            .update({ status: 'room_confirmed', room_preference_status: 'confirmed', updated_at: now })
            .eq('id', patient_id);
          await upsertDisplayRow({
            patient_id,
            task: 'Room Ready',
            location: (booking as any)?.resources?.label ?? null,
            scheduled_time: when,
            status: 'confirmed',
            is_emergency: priority === 'emergency',
          });
          return NextResponse.json({ patient_id, booking, resolution });
        }
      }
      const fallback = await findFirstAvailableFallback(preferred);
      if (!fallback) {
        await sb
          .from('patients')
          .update({ room_preference_status: 'waitlisted', updated_at: now })
          .eq('id', patient_id);
        await upsertDisplayRow({
          patient_id,
          task: 'Room Waitlisted',
          location: null,
          scheduled_time: when,
          status: 'waiting',
        });
        return NextResponse.json(
          { patient_id, room_preference_status: 'waitlisted' },
          { status: 202 },
        );
      }
      room = fallback;
      prefStatus = 'waitlisted';
    }

    const booking = await createBooking({
      patient_id,
      resource_id: room.id,
      scheduled_time: when,
      priority,
    });
    await sb
      .from('patients')
      .update({ status: 'room_confirmed', room_preference_status: prefStatus, updated_at: now })
      .eq('id', patient_id);
    await upsertDisplayRow({
      patient_id,
      task: 'Room Ready',
      location: room.label,
      scheduled_time: when,
      status: 'confirmed',
    });
    return NextResponse.json({ patient_id, booking, room });
  }

  if (resource_type === 'icu') {
    let icu = await findAvailableIcu();
    if (!icu) {
      const resolution = await resolveConflict({
        incoming_patient_id: patient_id,
        incoming_priority: priority,
        resource_type: 'icu',
        reason: 'ICU required',
      });
      if (resolution.outcome === 'escalated') {
        return NextResponse.json(resolution, { status: 202 });
      }
      return NextResponse.json({ patient_id, resolution });
    }
    const booking = await createBooking({
      patient_id,
      resource_id: icu.id,
      scheduled_time: when,
      priority,
    });
    await sb
      .from('patients')
      .update({ status: 'icu_assigned', room_preference_status: 'overridden', updated_at: now })
      .eq('id', patient_id);
    await upsertDisplayRow({
      patient_id,
      task: 'ICU Admission',
      location: icu.label,
      scheduled_time: when,
      status: 'ongoing',
      is_emergency: true,
    });
    return NextResponse.json({ patient_id, booking, icu });
  }

  // Equipment
  if (typeof equipment !== 'string') {
    return NextResponse.json({ error: 'equipment label required' }, { status: 400 });
  }
  const eq = await findEquipment(equipment);
  if (!eq) return NextResponse.json({ error: `equipment not found: ${equipment}` }, { status: 404 });
  if (eq.status !== 'available') {
    return NextResponse.json(
      { error: `${equipment} is ${eq.status}; use /api/conflict-resolve to override` },
      { status: 409 },
    );
  }
  const booking = await createBooking({
    patient_id,
    resource_id: eq.id,
    scheduled_time: when,
    priority,
  });
  await upsertDisplayRow({
    patient_id,
    task: equipment,
    location: eq.label,
    scheduled_time: when,
    status: 'waiting',
    is_emergency: priority === 'emergency',
  });
  return NextResponse.json({ patient_id, booking, equipment: eq });
}
