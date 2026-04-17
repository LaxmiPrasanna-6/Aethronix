'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';

type RoomTier = 'general' | 'semi_private' | 'private' | 'deluxe';

type Patient = {
  id: string;
  name: string;
  age: number;
  symptoms: string;
  department: string | null;
  condition: 'normal' | 'serious' | 'critical' | null;
  status: string;
  room_preference: RoomTier | null;
  room_preference_status: 'pending' | 'confirmed' | 'waitlisted' | 'overridden';
  escalation_reason: string | null;
  assigned_doctor_id: string | null;
  created_at: string;
  updated_at: string;
};

type Doctor = { id: string; name: string; department: string } | null;

type TestRow = {
  id: string;
  test_type: string;
  lab: string | null;
  scheduled_time: string | null;
  priority: 'urgent' | 'normal';
  status: string;
};

type BookingRow = {
  id: string;
  resource_id: string;
  scheduled_time: string | null;
  status: string;
  priority: string | null;
  override_reason: string | null;
  reassigned_from: string | null;
  resources?: { label: string; type: string; room_type: string | null } | null;
};

type DisplayRow = {
  id: string;
  task: string;
  location: string | null;
  scheduled_time: string | null;
  status: string;
  is_emergency: boolean;
  updated_at: string;
};

type Detail = {
  patient: Patient;
  doctor: Doctor;
  tests: TestRow[];
  bookings: BookingRow[];
  current_task: DisplayRow | null;
};

const TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

function statusChip(s: string) {
  const map: Record<string, string> = {
    registered:     'bg-slate-200 text-slate-800',
    evaluated:      'bg-sky-200 text-sky-900',
    testing:        'bg-blue-200 text-blue-900',
    room_confirmed: 'bg-indigo-200 text-indigo-900',
    icu_assigned:   'bg-red-200 text-red-900',
    admitted:       'bg-emerald-200 text-emerald-900',
    escalated:      'bg-red-300 text-red-950',
    scheduled:      'bg-slate-200 text-slate-800',
    ongoing:        'bg-blue-200 text-blue-900',
    completed:      'bg-green-200 text-green-900',
    overridden:     'bg-amber-200 text-amber-900',
    active:         'bg-green-200 text-green-900',
    cancelled:      'bg-slate-300 text-slate-700',
    waiting:        'bg-slate-200 text-slate-800',
    confirmed:      'bg-indigo-200 text-indigo-900',
  };
  return map[s] ?? 'bg-slate-200 text-slate-800';
}

function fmt(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [newPref, setNewPref] = useState<RoomTier>('general');
  const [prefBusy, setPrefBusy] = useState(false);

  const [admitBusy, setAdmitBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/patients/${id}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) setError(json.error ?? `HTTP ${res.status}`);
      else {
        setDetail(json);
        setError(null);
        if (json.patient?.room_preference) setNewPref(json.patient.room_preference);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function updatePreference(e: React.FormEvent) {
    e.preventDefault();
    setPrefBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/patients/${id}/room-preference`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ room_preference: newPref }),
      });
      const json = await res.json();
      if (!res.ok) setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      else setMessage(`Preference updated to ${json.room_preference}.`);
      await load();
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setPrefBusy(false);
    }
  }

  async function admit() {
    setAdmitBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ patient_id: id }),
      });
      const json = await res.json();
      if (!res.ok) setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      else setMessage(`Admitted at ${new Date(json.admitted_at).toLocaleTimeString()}.`);
      await load();
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setAdmitBusy(false);
    }
  }

  if (loading) {
    return <main className="mx-auto max-w-5xl p-8 text-slate-500">Loading…</main>;
  }
  if (error || !detail) {
    return (
      <main className="mx-auto max-w-5xl p-8">
        <Link href="/doctor" className="text-slate-500 hover:text-slate-900 text-sm">&larr; Back</Link>
        <div className="mt-4 bg-red-50 border border-red-200 text-red-800 rounded p-4">
          {error ?? 'Patient not found.'}
        </div>
      </main>
    );
  }

  const { patient, doctor, tests, bookings, current_task } = detail;
  const canEditPref = patient.room_preference_status === 'pending';
  const canAdmit = ['room_confirmed', 'icu_assigned'].includes(patient.status);

  return (
    <main className="mx-auto max-w-5xl p-8">
      <nav className="mb-6 text-sm flex gap-4">
        <button onClick={() => router.back()} className="text-slate-500 hover:text-slate-900">
          &larr; Back
        </button>
        <Link href="/" className="text-slate-500 hover:text-slate-900">Home</Link>
        <Link href="/doctor" className="text-slate-500 hover:text-slate-900">Doctor</Link>
        <Link href="/scheduler" className="text-slate-500 hover:text-slate-900">Scheduler</Link>
        <Link href="/admin" className="text-slate-500 hover:text-slate-900">Admin</Link>
      </nav>

      <header className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-semibold">{patient.name}</h1>
            <span className="text-sm font-mono text-slate-500">{patient.id}</span>
            <span className={`text-xs px-2 py-0.5 rounded ${statusChip(patient.status)}`}>
              {patient.status}
            </span>
            {patient.condition && (
              <span
                className={`text-xs px-2 py-0.5 rounded ${
                  patient.condition === 'critical'
                    ? 'bg-red-200 text-red-900'
                    : patient.condition === 'serious'
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-green-200 text-green-900'
                }`}
              >
                {patient.condition}
              </span>
            )}
          </div>
          <p className="text-slate-600 text-sm mt-1">
            {patient.age} y/o · {patient.department ?? '—'} · {doctor?.name ?? '—'}
          </p>
        </div>
        {canAdmit && (
          <button
            onClick={admit}
            disabled={admitBusy}
            className="text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded px-4 py-2 disabled:opacity-50"
          >
            {admitBusy ? 'Admitting…' : 'Admit'}
          </button>
        )}
      </header>

      {message && (
        <div className="mb-4 bg-blue-50 border border-blue-200 text-blue-900 rounded p-3 text-sm">
          {message}
        </div>
      )}
      {patient.escalation_reason && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-900 rounded p-3 text-sm">
          <span className="font-medium">Escalation:</span> {patient.escalation_reason}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Summary card */}
        <section className="bg-white rounded-lg border border-slate-200 p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">Summary</h2>
          <dl className="grid grid-cols-[150px_1fr] gap-y-2 text-sm">
            <dt className="text-slate-500">Symptoms</dt>
            <dd>{patient.symptoms}</dd>
            <dt className="text-slate-500">Room preference</dt>
            <dd>
              {patient.room_preference ?? '—'}{' '}
              <span className={`text-xs px-2 py-0.5 rounded ${statusChip(patient.room_preference_status)}`}>
                {patient.room_preference_status}
              </span>
            </dd>
            <dt className="text-slate-500">Registered</dt>
            <dd>{fmt(patient.created_at)}</dd>
            <dt className="text-slate-500">Last updated</dt>
            <dd>{fmt(patient.updated_at)}</dd>
          </dl>
        </section>

        {/* Room preference edit */}
        <section className="bg-white rounded-lg border border-slate-200 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
            Room preference
          </h2>
          {canEditPref ? (
            <form onSubmit={updatePreference} className="space-y-3">
              <select
                value={newPref}
                onChange={(e) => setNewPref(e.target.value as RoomTier)}
                className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
              >
                {TIERS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={prefBusy}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white rounded py-1.5 disabled:opacity-50"
              >
                {prefBusy ? 'Updating…' : 'Update preference'}
              </button>
            </form>
          ) : (
            <p className="text-sm text-slate-500">
              Preference is locked — already {patient.room_preference_status}.
            </p>
          )}
        </section>

        {/* Current task */}
        <section className="bg-white rounded-lg border border-slate-200 p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
            Current task on display board
          </h2>
          {current_task ? (
            <div className="flex items-center gap-4 flex-wrap text-sm">
              <span className="font-medium">{current_task.task}</span>
              <span className="text-slate-500">@ {current_task.location ?? '—'}</span>
              <span className="text-slate-500">{fmt(current_task.scheduled_time)}</span>
              <span className={`text-xs px-2 py-0.5 rounded ${statusChip(current_task.status)}`}>
                {current_task.status}
              </span>
              {current_task.is_emergency && (
                <span className="text-xs px-2 py-0.5 rounded bg-red-200 text-red-900">emergency</span>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No active task.</p>
          )}
        </section>

        {/* Tests */}
        <section className="bg-white rounded-lg border border-slate-200 p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
            Tests · {tests.length}
          </h2>
          {tests.length === 0 ? (
            <p className="text-sm text-slate-500">None scheduled.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Lab</th>
                  <th className="py-2 pr-3">Scheduled</th>
                  <th className="py-2 pr-3">Priority</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs">{t.id}</td>
                    <td className="py-2 pr-3">{t.test_type}</td>
                    <td className="py-2 pr-3">{t.lab ?? '—'}</td>
                    <td className="py-2 pr-3">{fmt(t.scheduled_time)}</td>
                    <td className="py-2 pr-3">
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        t.priority === 'urgent' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'
                      }`}>{t.priority}</span>
                    </td>
                    <td className="py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${statusChip(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Bookings */}
        <section className="bg-white rounded-lg border border-slate-200 p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
            Bookings · {bookings.length}
          </h2>
          {bookings.length === 0 ? (
            <p className="text-sm text-slate-500">No bookings yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Resource</th>
                  <th className="py-2 pr-3">Scheduled</th>
                  <th className="py-2 pr-3">Priority</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Override / Reassign</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs">{b.id}</td>
                    <td className="py-2 pr-3">
                      {b.resources?.label ?? b.resource_id}
                      <span className="text-xs text-slate-500 ml-1">({b.resources?.type ?? '?'})</span>
                    </td>
                    <td className="py-2 pr-3">{fmt(b.scheduled_time)}</td>
                    <td className="py-2 pr-3">{b.priority ?? '—'}</td>
                    <td className="py-2 pr-3">
                      <span className={`text-xs px-2 py-0.5 rounded ${statusChip(b.status)}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-slate-600">
                      {b.override_reason ? <div>Reason: {b.override_reason}</div> : null}
                      {b.reassigned_from ? <div>From: {b.reassigned_from}</div> : null}
                      {!b.override_reason && !b.reassigned_from ? '—' : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  );
}
