import { DisplayStatus } from '@/types';
import { supabaseAdmin } from './supabase';
import { nextId } from './ids';

export async function upsertDisplayRow(params: {
  patient_id: string;
  task: string;
  location: string | null;
  scheduled_time: string | null;
  status: DisplayStatus;
  is_emergency?: boolean;
}) {
  const sb = supabaseAdmin();
  const id = await nextId('DD');
  const { data, error } = await sb
    .from('display_data')
    .insert({
      id,
      patient_id: params.patient_id,
      task: params.task,
      location: params.location,
      scheduled_time: params.scheduled_time,
      status: params.status,
      is_emergency: params.is_emergency ?? false,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateDisplayStatus(patient_id: string, status: DisplayStatus) {
  const sb = supabaseAdmin();
  const { data: latest, error: findErr } = await sb
    .from('display_data')
    .select('id')
    .eq('patient_id', patient_id)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findErr) throw findErr;
  if (!latest) return null;
  const { data, error } = await sb
    .from('display_data')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', latest.id)
    .select()
    .single();
  if (error) throw error;
  return data;
}
