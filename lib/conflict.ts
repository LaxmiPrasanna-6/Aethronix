import { Booking, ConflictResolution, Priority, ResourceType, RoomTier } from '@/types';
import { supabaseAdmin } from './supabase';
import { isHigherPriority } from './priority';
import { createBooking, fallbackTiers, findAvailableIcu, findAvailableRoom } from './allocation';

type ResolveArgs = {
  incoming_patient_id: string;
  incoming_priority: Priority;
  resource_type: Extract<ResourceType, 'room' | 'icu'>;
  tier?: RoomTier;
  reason: string;
};

export async function resolveConflict(args: ResolveArgs): Promise<ConflictResolution> {
  const sb = supabaseAdmin();

  let candidateQuery = sb
    .from('resources')
    .select('*')
    .eq('type', args.resource_type)
    .eq('status', 'occupied');
  if (args.resource_type === 'room' && args.tier) {
    candidateQuery = candidateQuery.eq('room_type', args.tier);
  }
  const { data: occupied, error } = await candidateQuery;
  if (error) throw error;

  const sorted = (occupied ?? [])
    .filter((r) => r.current_priority)
    .sort((a, b) => priorityRank(a.current_priority as Priority) - priorityRank(b.current_priority as Priority));

  const victimResource = sorted.find((r) =>
    isHigherPriority(args.incoming_priority, r.current_priority as Priority),
  );

  if (!victimResource) {
    return {
      outcome: 'escalated',
      reason: 'no lower-priority holder to displace',
    };
  }

  const { data: holderBooking, error: bErr } = await sb
    .from('bookings')
    .select('*')
    .eq('resource_id', victimResource.id)
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (bErr) throw bErr;
  if (!holderBooking) {
    return { outcome: 'escalated', reason: 'holder booking missing' };
  }
  const holder = holderBooking as Booking;

  const now = new Date().toISOString();
  const { error: overrideErr } = await sb
    .from('bookings')
    .update({
      status: 'overridden',
      override_reason: args.reason,
      updated_at: now,
    })
    .eq('id', holder.id);
  if (overrideErr) throw overrideErr;

  const newBooking = await createBooking({
    patient_id: args.incoming_patient_id,
    resource_id: victimResource.id,
    scheduled_time: now,
    priority: args.incoming_priority,
    override_reason: args.reason,
  });

  const reassignment = await reassignDisplaced(holder, args.resource_type, victimResource.room_type as RoomTier | null);

  return {
    outcome: reassignment.outcome === 'reassigned' ? 'reassigned' : 'overridden',
    displaced_patient_id: holder.patient_id,
    displaced_booking_id: holder.id,
    new_booking_id: newBooking.id,
    reassigned_to_resource: reassignment.reassigned_to_resource,
    reason: args.reason,
  };
}

async function reassignDisplaced(
  holder: Booking,
  resource_type: 'room' | 'icu',
  tier: RoomTier | null,
): Promise<ConflictResolution> {
  const sb = supabaseAdmin();
  let target = null as Awaited<ReturnType<typeof findAvailableRoom>>;

  if (resource_type === 'icu') {
    target = await findAvailableIcu();
  } else if (tier) {
    target = await findAvailableRoom(tier);
    if (!target) {
      for (const t of fallbackTiers(tier)) {
        target = await findAvailableRoom(t);
        if (target) break;
      }
    }
  }

  if (target && holder.patient_id && holder.priority) {
    const reassigned = await createBooking({
      patient_id: holder.patient_id,
      resource_id: target.id,
      scheduled_time: new Date().toISOString(),
      priority: holder.priority,
      reassigned_from: holder.resource_id,
    });
    return {
      outcome: 'reassigned',
      displaced_patient_id: holder.patient_id,
      new_booking_id: reassigned.id,
      reassigned_to_resource: target.id,
    };
  }

  if (holder.patient_id) {
    await sb
      .from('patients')
      .update({
        status: 'escalated',
        escalation_reason: 'displaced by higher-priority allocation; no alternative resource available',
        updated_at: new Date().toISOString(),
      })
      .eq('id', holder.patient_id);
  }
  return {
    outcome: 'escalated',
    displaced_patient_id: holder.patient_id,
    reason: 'no alternative resource available',
  };
}

function priorityRank(p: Priority): number {
  return { low: 1, medium: 2, high: 3, emergency: 4 }[p];
}
