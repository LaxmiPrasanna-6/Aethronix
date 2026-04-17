'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Patient = {
  id: string;
  name: string;
  age: number;
  symptoms: string;
  department: string | null;
  condition: 'normal' | 'serious' | 'critical' | null;
  status: string;
  room_preference: 'general' | 'semi_private' | 'private' | 'deluxe' | null;
  room_preference_status: string;
  doctor_name: string | null;
  updated_at: string;
};

type TestType = 'ECG' | 'Blood Test' | 'MRI' | 'CT Scan';
type RoomTier = 'general' | 'semi_private' | 'private' | 'deluxe';

const TEST_TYPES: TestType[] = ['ECG', 'Blood Test', 'MRI', 'CT Scan'];
const TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];
const EQUIPMENT = ['MRI Machine', 'CT Scanner', 'Ventilator'];

const ACTIVE_STATUSES = 'evaluated,testing,room_confirmed,icu_assigned,escalated';

function badgeColor(status: string) {
  switch (status) {
    case 'evaluated':      return 'bg-slate-200 text-slate-800';
    case 'testing':        return 'bg-blue-200 text-blue-900';
    case 'room_confirmed': return 'bg-indigo-200 text-indigo-900';
    case 'icu_assigned':   return 'bg-red-200 text-red-900';
    case 'escalated':      return 'bg-red-300 text-red-950';
    default:               return 'bg-slate-200 text-slate-800';
  }
}
function conditionColor(c: string | null) {
  if (c === 'critical') return 'text-red-700 font-semibold';
  if (c === 'serious')  return 'text-amber-700 font-semibold';
  if (c === 'normal')   return 'text-green-700';
  return 'text-slate-500';
}

export default function SchedulerPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [me, setMe] = useState<{ role?: string; doctor_id?: string | null; doctor_name?: string | null } | null>(null);

  const load = useCallback(async (doctorId: string | null | undefined, role: string | undefined) => {
    try {
      const qs = new URLSearchParams({ status: ACTIVE_STATUSES });
      if (role === 'doctor' && doctorId) qs.set('doctor_id', doctorId);
      const res = await fetch(`/api/patients?${qs}`, { cache: 'no-store' });
      const json = await res.json();
      if (json.error) setError(json.error);
      else {
        setPatients(json.rows ?? []);
        setError(null);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setMe);
  }, []);

  useEffect(() => {
    if (!me) return;
    load(me.doctor_id, me.role);
    const interval = setInterval(() => load(me.doctor_id, me.role), 8000);
    return () => clearInterval(interval);
  }, [me, load]);

  async function scheduleTest(id: string, test_type: TestType, urgent: boolean) {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch('/api/schedule-test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ patient_id: id, test_type, urgent }),
      });
      const json = await res.json();
      if (!res.ok) setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      else {
        const when = new Date(json.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const displaced = json.displaced_test_id ? ` (displaced ${json.displaced_test_id})` : '';
        setMessage(`${id}: ${test_type} @ ${json.lab} ${when} [${json.priority}]${displaced}`);
      }
      await load();
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  async function assignResource(
    id: string,
    body: Record<string, unknown>,
    summary: string,
  ) {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch('/api/assign-resource', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ patient_id: id, ...body }),
      });
      const json = await res.json();
      if (!res.ok && res.status !== 202) {
        setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      } else if (res.status === 202) {
        setMessage(`${id}: ${summary} → ${json.room_preference_status ?? json.outcome ?? 'pending'}`);
      } else {
        const label =
          json.room?.label ?? json.icu?.label ?? json.equipment?.label ?? 'assigned';
        setMessage(`${id}: ${summary} → ${label}`);
      }
      await load();
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl p-8">
      <nav className="mb-6 text-sm flex gap-4">
        <Link href="/" className="text-slate-500 hover:text-slate-900">&larr; Home</Link>
        <Link href="/register" className="text-slate-500 hover:text-slate-900">Register</Link>
        <Link href="/doctor" className="text-slate-500 hover:text-slate-900">Doctor</Link>
        <Link href="/admin" className="text-slate-500 hover:text-slate-900">Admin</Link>
        <Link href="/display" className="text-slate-500 hover:text-slate-900">Display</Link>
      </nav>

      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">
            {me?.role === 'doctor' ? `${me.doctor_name ?? 'Doctor'} · Scheduler` : 'Scheduler'}
          </h1>
          <p className="text-slate-600">
            {me?.role === 'doctor'
              ? `Schedule tests and allocate resources for your patients · ${patients.length} active`
              : `Schedule tests and allocate rooms / ICU / equipment · ${patients.length} active`}
          </p>
        </div>
        <button
          onClick={() => me && load(me.doctor_id, me.role)}
          className="text-sm rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100"
        >
          Refresh
        </button>
      </div>

      {message && (
        <div className="mb-4 bg-blue-50 border border-blue-200 text-blue-900 rounded p-3 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : patients.length === 0 ? (
        <div className="rounded border border-dashed border-slate-300 p-8 text-center text-slate-500">
          No active patients. Register and evaluate someone first.
        </div>
      ) : (
        <div className="space-y-4">
          {patients.map((p) => (
            <PatientRow
              key={p.id}
              patient={p}
              busy={busyId === p.id}
              onScheduleTest={scheduleTest}
              onAssignResource={assignResource}
            />
          ))}
        </div>
      )}
    </main>
  );
}

function PatientRow({
  patient: p,
  busy,
  onScheduleTest,
  onAssignResource,
}: {
  patient: Patient;
  busy: boolean;
  onScheduleTest: (id: string, test: TestType, urgent: boolean) => void;
  onAssignResource: (id: string, body: Record<string, unknown>, summary: string) => void;
}) {
  const [testType, setTestType] = useState<TestType>('Blood Test');
  const [urgent, setUrgent] = useState(false);
  const [tier, setTier] = useState<RoomTier>((p.room_preference ?? 'general') as RoomTier);
  const [equipment, setEquipment] = useState<string>(EQUIPMENT[0]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-3">
        <div className="flex-1 min-w-[250px]">
          <div className="flex items-center gap-2 flex-wrap">
            <Link href={`/patients/${p.id}`} className="font-semibold text-lg text-blue-700 hover:underline">
              {p.name}
            </Link>
            <span className="text-xs font-mono text-slate-500">{p.id}</span>
            <span className={`text-xs px-2 py-0.5 rounded ${badgeColor(p.status)}`}>{p.status}</span>
            <span className={`text-xs ${conditionColor(p.condition)}`}>
              {p.condition ?? 'unrated'}
            </span>
          </div>
          <div className="text-sm text-slate-700 mt-1">
            <span className="text-slate-500">Symptoms:</span> {p.symptoms}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex gap-4 flex-wrap">
            <span>Dept: {p.department ?? '—'}</span>
            <span>Doctor: {p.doctor_name ?? '—'}</span>
            <span>
              Room pref: {p.room_preference ?? '—'} ({p.room_preference_status})
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Schedule test */}
        <div className="rounded border border-slate-200 p-3">
          <div className="text-xs font-medium text-slate-700 mb-2">Schedule test</div>
          <div className="flex gap-2 mb-2">
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value as TestType)}
              className="flex-1 text-sm border border-slate-300 rounded px-2 py-1"
            >
              {TEST_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-xs text-slate-700">
              <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
              urgent
            </label>
          </div>
          <button
            disabled={busy}
            onClick={() => onScheduleTest(p.id, testType, urgent)}
            className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white rounded py-1.5 disabled:opacity-50"
          >
            {busy ? '…' : 'Schedule'}
          </button>
        </div>

        {/* Assign room */}
        <div className="rounded border border-slate-200 p-3">
          <div className="text-xs font-medium text-slate-700 mb-2">Assign room</div>
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as RoomTier)}
            className="w-full text-sm border border-slate-300 rounded px-2 py-1 mb-2"
          >
            {TIERS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={busy}
              onClick={() => onAssignResource(p.id, { resource_type: 'room', tier }, `room ${tier}`)}
              className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded py-1.5 disabled:opacity-50"
            >
              Room
            </button>
            <button
              disabled={busy}
              onClick={() => onAssignResource(p.id, { resource_type: 'icu' }, 'ICU')}
              className="text-sm bg-red-600 hover:bg-red-700 text-white rounded py-1.5 disabled:opacity-50"
            >
              ICU
            </button>
          </div>
        </div>

        {/* Equipment */}
        <div className="rounded border border-slate-200 p-3">
          <div className="text-xs font-medium text-slate-700 mb-2">Assign equipment</div>
          <select
            value={equipment}
            onChange={(e) => setEquipment(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded px-2 py-1 mb-2"
          >
            {EQUIPMENT.map((eq) => (
              <option key={eq} value={eq}>{eq}</option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={() =>
              onAssignResource(p.id, { resource_type: 'equipment', equipment }, equipment)
            }
            className="w-full text-sm bg-purple-600 hover:bg-purple-700 text-white rounded py-1.5 disabled:opacity-50"
          >
            {busy ? '…' : 'Book'}
          </button>
        </div>
      </div>
    </div>
  );
}
