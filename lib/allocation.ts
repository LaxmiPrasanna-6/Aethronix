import { Department, Priority, Resource, RoomTier, TestPriority } from '@/types';
import { supabaseAdmin } from './supabase';
import { nextId } from './ids';

const tierFallback: Record<RoomTier, RoomTier[]> = {
  deluxe: ['private', 'semi_private', 'general'],
  private: ['semi_private', 'general', 'deluxe'],
  semi_private: ['general', 'private', 'deluxe'],
  general: ['semi_private', 'private', 'deluxe'],
};

export async function assignDoctor(department: Department): Promise<string | null> {
  const sb = supabaseAdmin();
  const { data: doctors, error } = await sb.from('doctors').select('id').eq('department', department);
  if (error) throw error;
  if (!doctors || doctors.length === 0) return null;

  const { data: loads, error: loadErr } = await sb
    .from('patients')
    .select('assigned_doctor_id')
    .in('status', ['registered', 'evaluated', 'testing']);
  if (loadErr) throw loadErr;

  const counts = new Map<string, number>();
  for (const d of doctors) counts.set(d.id, 0);
  for (const row of loads ?? []) {
    if (row.assigned_doctor_id && counts.has(row.assigned_doctor_id)) {
      counts.set(row.assigned_doctor_id, (counts.get(row.assigned_doctor_id) ?? 0) + 1);
    }
  }
  let pick = doctors[0].id;
  let min = Infinity;
  for (const d of doctors) {
    const c = counts.get(d.id) ?? 0;
    if (c < min) {
      min = c;
      pick = d.id;
    }
  }
  return pick;
}

export async function findAvailableRoom(tier: RoomTier): Promise<Resource | null> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('resources')
    .select('*')
    .eq('type', 'room')
    .eq('room_type', tier)
    .eq('status', 'available')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Resource | null) ?? null;
}

export async function findAvailableIcu(): Promise<Resource | null> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('resources')
    .select('*')
    .eq('type', 'icu')
    .eq('status', 'available')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Resource | null) ?? null;
}

export function fallbackTiers(tier: RoomTier): RoomTier[] {
  return tierFallback[tier];
}

export async function findFirstAvailableFallback(tier: RoomTier): Promise<Resource | null> {
  for (const t of fallbackTiers(tier)) {
    const r = await findAvailableRoom(t);
    if (r) return r;
  }
  return null;
}

export async function findEquipment(label: string): Promise<Resource | null> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('resources')
    .select('*')
    .eq('type', 'equipment')
    .eq('label', label)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Resource | null) ?? null;
}

const SLOT_MIN = 30;

export async function nextLabSlot(lab: string, priority: TestPriority): Promise<string> {
  const sb = supabaseAdmin();
  const { data: used, error } = await sb
    .from('tests')
    .select('scheduled_time, priority, status')
    .eq('lab', lab)
    .in('status', ['scheduled', 'ongoing']);
  if (error) throw error;
  const taken = new Set<number>();
  for (const t of used ?? []) {
    if (t.scheduled_time) taken.add(new Date(t.scheduled_time).getTime());
  }
  const now = new Date();
  now.setSeconds(0, 0);
  const rounded = Math.ceil(now.getMinutes() / SLOT_MIN) * SLOT_MIN;
  now.setMinutes(rounded);
  for (let i = 0; i < 48; i++) {
    const candidate = new Date(now.getTime() + i * SLOT_MIN * 60_000);
    if (!taken.has(candidate.getTime())) {
      if (priority === 'urgent' && i > 2 && used?.some((t) => t.priority === 'normal')) {
        continue;
      }
      return candidate.toISOString();
    }
  }
  return new Date(now.getTime() + 48 * SLOT_MIN * 60_000).toISOString();
}

export async function pickLab(): Promise<string> {
  const sb = supabaseAdmin();
  const { data, error } = await sb.from('resources').select('label').eq('type', 'lab');
  if (error) throw error;
  const labs = (data ?? []).map((r) => r.label as string);
  if (labs.length === 0) return 'Lab 1';
  const { data: counts, error: cErr } = await sb
    .from('tests')
    .select('lab')
    .in('status', ['scheduled', 'ongoing']);
  if (cErr) throw cErr;
  const load = new Map<string, number>(labs.map((l) => [l, 0]));
  for (const row of counts ?? []) {
    if (row.lab && load.has(row.lab)) load.set(row.lab, (load.get(row.lab) ?? 0) + 1);
  }
  let pick = labs[0];
  let min = Infinity;
  for (const l of labs) {
    const c = load.get(l) ?? 0;
    if (c < min) {
      min = c;
      pick = l;
    }
  }
  return pick;
}

export async function createBooking(params: {
  patient_id: string;
  resource_id: string;
  scheduled_time: string | null;
  priority: Priority;
  override_reason?: string | null;
  reassigned_from?: string | null;
}) {
  const sb = supabaseAdmin();
  const id = await nextId('B');
  const now = new Date().toISOString();
  const { data: booking, error } = await sb
    .from('bookings')
    .insert({
      id,
      patient_id: params.patient_id,
      resource_id: params.resource_id,
      scheduled_time: params.scheduled_time,
      priority: params.priority,
      status: 'active',
      override_reason: params.override_reason ?? null,
      reassigned_from: params.reassigned_from ?? null,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();
  if (error) throw error;

  const { error: resErr } = await sb
    .from('resources')
    .update({ status: 'occupied', current_priority: params.priority, updated_at: now })
    .eq('id', params.resource_id);
  if (resErr) throw resErr;

  return booking;
}
