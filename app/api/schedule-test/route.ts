import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { nextId } from '@/lib/ids';
import { TestType, TestPriority } from '@/types';
import { nextLabSlot, pickLab } from '@/lib/allocation';
import { upsertDisplayRow } from '@/lib/displayBoard';

const VALID_TESTS: TestType[] = ['ECG', 'Blood Test', 'MRI', 'CT Scan'];

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { patient_id, test_type, urgent } = body ?? {};
  if (typeof patient_id !== 'string' || !VALID_TESTS.includes(test_type)) {
    return NextResponse.json({ error: 'patient_id and valid test_type required' }, { status: 400 });
  }
  const priority: TestPriority = urgent ? 'urgent' : 'normal';

  const sb = supabaseAdmin();
  const { data: patient, error: loadErr } = await sb
    .from('patients')
    .select('id, status, condition')
    .eq('id', patient_id)
    .maybeSingle();
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  if (!patient) return NextResponse.json({ error: 'patient not found' }, { status: 404 });

  const lab = await pickLab();
  let scheduled_time = await nextLabSlot(lab, priority);
  let displaced: string | null = null;

  if (priority === 'urgent') {
    const { data: clash } = await sb
      .from('tests')
      .select('id, priority')
      .eq('lab', lab)
      .eq('scheduled_time', scheduled_time)
      .in('status', ['scheduled', 'ongoing'])
      .maybeSingle();
    if (clash && clash.priority === 'normal') {
      const newSlot = await nextLabSlot(lab, 'normal');
      await sb
        .from('tests')
        .update({ scheduled_time: newSlot, status: 'scheduled' })
        .eq('id', clash.id);
      displaced = clash.id;
    }
  }

  const id = await nextId('T');
  const now = new Date().toISOString();
  const { data: inserted, error } = await sb
    .from('tests')
    .insert({
      id,
      patient_id,
      test_type,
      lab,
      scheduled_time,
      priority,
      status: 'scheduled',
      created_at: now,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (patient.status === 'evaluated') {
    await sb.from('patients').update({ status: 'testing', updated_at: now }).eq('id', patient_id);
  }

  await upsertDisplayRow({
    patient_id,
    task: `${test_type} Test`,
    location: lab,
    scheduled_time,
    status: 'waiting',
    is_emergency: priority === 'urgent',
  });

  return NextResponse.json({
    test_id: id,
    lab,
    scheduled_time,
    priority,
    displaced_test_id: displaced,
    test: inserted,
  });
}
