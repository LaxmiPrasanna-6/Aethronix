import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ authenticated: false }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: profile } = await admin
    .from('user_profiles')
    .select('role, doctor_id, email')
    .eq('user_id', user.id)
    .maybeSingle();

  let doctor_name: string | null = null;
  if (profile?.doctor_id) {
    const { data: doc } = await admin
      .from('doctors')
      .select('name')
      .eq('id', profile.doctor_id)
      .maybeSingle();
    doctor_name = doc?.name ?? null;
  }

  return NextResponse.json({
    authenticated: true,
    user_id: user.id,
    email: profile?.email ?? user.email,
    role: profile?.role ?? null,
    doctor_id: profile?.doctor_id ?? null,
    doctor_name,
  });
}
