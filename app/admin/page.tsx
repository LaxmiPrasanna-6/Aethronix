'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Patient = {
  id: string;
  name: string;
  status: string;
  condition: 'normal' | 'serious' | 'critical' | null;
  department: string | null;
  doctor_name: string | null;
  room_preference: string | null;
  room_preference_status: string;
  updated_at: string;
};

type Priority = 'low' | 'medium' | 'high' | 'emergency';
type RoomTier = 'general' | 'semi_private' | 'private' | 'deluxe';
type ResourceType = 'room' | 'icu';

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'emergency'];
const TIERS: RoomTier[] = ['general', 'semi_private', 'private', 'deluxe'];

function outcomeColor(outcome: string) {
  switch (outcome) {
    case 'overridden':  return 'bg-amber-100 border-amber-300 text-amber-900';
    case 'reassigned':  return 'bg-blue-100 border-blue-300 text-blue-900';
    case 'escalated':   return 'bg-red-100 border-red-300 text-red-900';
    case 'no_conflict': return 'bg-green-100 border-green-300 text-green-900';
    default:            return 'bg-slate-100 border-slate-300 text-slate-900';
  }
}

export default function AdminPage() {
  const [readyToAdmit, setReadyToAdmit] = useState<Patient[]>([]);
  const [allActive, setAllActive] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Conflict override form state
  const [cPatient, setCPatient] = useState('');
  const [cPriority, setCPriority] = useState<Priority>('high');
  const [cResType, setCResType] = useState<ResourceType>('room');
  const [cTier, setCTier] = useState<RoomTier>('private');
  const [cReason, setCReason] = useState('');
  const [cBusy, setCBusy] = useState(false);
  const [cResult, setCResult] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        fetch('/api/patients?status=room_confirmed,icu_assigned', { cache: 'no-store' }),
        fetch('/api/patients?status=evaluated,testing,room_confirmed,icu_assigned,escalated', { cache: 'no-store' }),
      ]);
      const [j1, j2] = await Promise.all([r1.json(), r2.json()]);
      if (j1.error || j2.error) {
        setError(j1.error ?? j2.error);
      } else {
        setReadyToAdmit(j1.rows ?? []);
        setAllActive(j2.rows ?? []);
        setError(null);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);

  async function admit(id: string) {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch('/api/admit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ patient_id: id }),
      });
      const json = await res.json();
      if (!res.ok) setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      else setMessage(`${id} admitted at ${new Date(json.admitted_at).toLocaleTimeString()}`);
      await load();
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  async function resolveConflict(e: React.FormEvent) {
    e.preventDefault();
    setCBusy(true);
    setCResult(null);
    try {
      const body: any = {
        incoming_patient_id: cPatient.trim(),
        incoming_priority: cPriority,
        resource_type: cResType,
        reason: cReason.trim() || undefined,
      };
      if (cResType === 'room') body.tier = cTier;
      const res = await fetch('/api/conflict-resolve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) setCResult({ outcome: 'error', reason: json.error ?? `HTTP ${res.status}` });
      else setCResult(json);
      await load();
    } catch (err: any) {
      setCResult({ outcome: 'error', reason: err.message });
    } finally {
      setCBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl p-8">
      <nav className="mb-6 text-sm flex gap-4">
        <Link href="/" className="text-slate-500 hover:text-slate-900">&larr; Home</Link>
        <Link href="/register" className="text-slate-500 hover:text-slate-900">Register</Link>
        <Link href="/doctor" className="text-slate-500 hover:text-slate-900">Doctor</Link>
        <Link href="/scheduler" className="text-slate-500 hover:text-slate-900">Scheduler</Link>
        <Link href="/display" className="text-slate-500 hover:text-slate-900">Display</Link>
      </nav>

      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Admin</h1>
          <p className="text-slate-600">Final admission and manual conflict overrides.</p>
        </div>
        <button
          onClick={load}
          className="text-sm rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Admission queue */}
        <section>
          <h2 className="text-lg font-semibold mb-3">
            Ready to admit · {readyToAdmit.length}
          </h2>
          {message && (
            <div className="mb-3 bg-green-50 border border-green-200 text-green-900 rounded p-3 text-sm">
              {message}
            </div>
          )}
          {loading ? (
            <p className="text-slate-500">Loading…</p>
          ) : readyToAdmit.length === 0 ? (
            <div className="rounded border border-dashed border-slate-300 p-6 text-center text-slate-500 text-sm">
              No patients currently awaiting admission.
            </div>
          ) : (
            <div className="space-y-2">
              {readyToAdmit.map((p) => (
                <div
                  key={p.id}
                  className="rounded border border-slate-200 bg-white p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link href={`/patients/${p.id}`} className="font-medium text-blue-700 hover:underline">
                        {p.name}
                      </Link>
                      <span className="text-xs font-mono text-slate-500">{p.id}</span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          p.status === 'icu_assigned'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {p.department ?? '—'} · {p.doctor_name ?? '—'} · pref {p.room_preference ?? '—'}
                    </div>
                  </div>
                  <button
                    onClick={() => admit(p.id)}
                    disabled={busyId === p.id}
                    className="text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded px-3 py-1.5 disabled:opacity-50"
                  >
                    {busyId === p.id ? '…' : 'Admit'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Conflict override */}
        <section>
          <h2 className="text-lg font-semibold mb-3">Manual conflict override</h2>
          <form
            onSubmit={resolveConflict}
            className="space-y-3 bg-white rounded-lg border border-slate-200 p-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient</label>
              <select
                required
                value={cPatient}
                onChange={(e) => setCPatient(e.target.value)}
                className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
              >
                <option value="">Select patient…</option>
                {allActive.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.name} ({p.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={cPriority}
                  onChange={(e) => setCPriority(e.target.value as Priority)}
                  className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Resource</label>
                <select
                  value={cResType}
                  onChange={(e) => setCResType(e.target.value as ResourceType)}
                  className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
                >
                  <option value="room">room</option>
                  <option value="icu">icu</option>
                </select>
              </div>
            </div>

            {cResType === 'room' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tier</label>
                <select
                  value={cTier}
                  onChange={(e) => setCTier(e.target.value as RoomTier)}
                  className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
                >
                  {TIERS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
              <input
                type="text"
                value={cReason}
                onChange={(e) => setCReason(e.target.value)}
                placeholder="e.g. VIP patient, family request, escalation"
                className="w-full text-sm border border-slate-300 rounded px-2 py-1.5"
              />
            </div>

            <button
              type="submit"
              disabled={cBusy || !cPatient}
              className="w-full text-sm bg-amber-600 hover:bg-amber-700 text-white font-medium rounded py-2 disabled:opacity-50"
            >
              {cBusy ? 'Resolving…' : 'Override'}
            </button>
          </form>

          {cResult && (
            <div className={`mt-3 rounded border p-3 text-sm ${outcomeColor(cResult.outcome)}`}>
              <div className="font-medium capitalize">Outcome: {cResult.outcome}</div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                {cResult.displaced_patient_id && (
                  <>
                    <dt className="opacity-70">Displaced patient</dt>
                    <dd className="font-mono">{cResult.displaced_patient_id}</dd>
                  </>
                )}
                {cResult.displaced_booking_id && (
                  <>
                    <dt className="opacity-70">Displaced booking</dt>
                    <dd className="font-mono">{cResult.displaced_booking_id}</dd>
                  </>
                )}
                {cResult.new_booking_id && (
                  <>
                    <dt className="opacity-70">New booking</dt>
                    <dd className="font-mono">{cResult.new_booking_id}</dd>
                  </>
                )}
                {cResult.reassigned_to_resource && (
                  <>
                    <dt className="opacity-70">Reassigned to</dt>
                    <dd className="font-mono">{cResult.reassigned_to_resource}</dd>
                  </>
                )}
                {cResult.reason && (
                  <>
                    <dt className="opacity-70">Reason</dt>
                    <dd>{cResult.reason}</dd>
                  </>
                )}
              </dl>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
