import { supabaseAdmin } from './supabase';

type Prefix = 'P' | 'T' | 'B' | 'DD';

const tableForPrefix: Record<Prefix, string> = {
  P: 'patients',
  T: 'tests',
  B: 'bookings',
  DD: 'display_data',
};

export async function nextId(prefix: Prefix): Promise<string> {
  const sb = supabaseAdmin();
  const table = tableForPrefix[prefix];
  const { count, error } = await sb.from(table).select('id', { count: 'exact', head: true });
  if (error) throw error;
  const n = (count ?? 0) + 1;
  return `${prefix}${String(n).padStart(3, '0')}`;
}
