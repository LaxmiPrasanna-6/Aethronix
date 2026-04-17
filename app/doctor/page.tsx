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
  room_preference: string | null;
  doctor_name: string | null;
  created_at: string;
  updated_at: string;
};

const CONDITIONS: { value: 'normal' | 'serious' | 'critical'; label: string; color: string }[] = [
  { value: 'normal',   label: 'Normal',   color: 'bg-green-600 hover:bg-green-700' },
  { value: 'serious',  label: 'Serious',  color: 'bg-amber-600 hover:bg-amber-700' },
  { value: 'critical', label: 'Critical', color: 'bg-red-600 hover:bg-red-700' },
];

export default function DoctorPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [me, setMe] = useState<{ role?: string; doctor_id?: string | null; doctor_name?: string | null } | null>(null);

  const load = useCallback(async (doctorId: string | null | undefined, role: string | undefined) => {
    try {
      const qs = new URLSearchParams({ status: 'registered' });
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

  async function evaluate(id: string, condition: 'normal' | 'serious' | 'critical') {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch('/api/doctor-evaluation', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ patient_id: id, condition }),
      });
      const json = await res.json();
      if (!res.ok && res.status !== 202) {
        setMessage(`Error: ${json.error ?? `HTTP ${res.status}`}`);
      } else if (condition === 'critical') {
        if (json.status === 'icu_assigned') {
          setMessage(`${id} → ICU assigned${json.icu ? ` (${json.icu})` : ''}. Preferences overridden.`);
        } else if (json.status === 'escalated') {
          setMessage(`${id} → Escalated: no ICU available.`);
        } else {
          setMessage(`${id} → ${json.status}`);
        }
      } else {
        setMessage(`${id} marked ${condition}. Ready for scheduling.`);
      }
      await load();
    } catch (e: any) {
      setMessage(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl p-8">
      <nav className="mb-6 text-sm flex gap-4">
        <Link href="/" className="text-slate-500 hover:text-slate-900">&larr; Home</Link>
        <Link href="/register" className="text-slate-500 hover:text-slate-900">Register</Link>
        <Link href="/scheduler" className="text-slate-500 hover:text-slate-900">Scheduler</Link>
        <Link href="/display" className="text-slate-500 hover:text-slate-900">Display</Link>
      </nav>

      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">
            {me?.role === 'doctor' ? `${me.doctor_name ?? 'Doctor'} · Queue` : 'Doctor Queue'}
          </h1>
          <p className="text-slate-600">
            {me?.role === 'doctor'
              ? `Patients assigned to you awaiting evaluation · ${patients.length} pending`
              : `All patients awaiting evaluation · ${patients.length} pending`}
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
          No patients in queue. All caught up.
        </div>
      ) : (
        <div className="space-y-3">
          {patients.map((p) => (
            <div key={p.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-[250px]">
                  <div className="flex items-center gap-2">
                    <Link href={`/patients/${p.id}`} className="font-semibold text-lg text-blue-700 hover:underline">
                      {p.name}
                    </Link>
                    <span className="text-xs font-mono text-slate-500">{p.id}</span>
                    <span className="text-xs text-slate-600">· {p.age} y/o</span>
                  </div>
                  <div className="text-sm text-slate-700 mt-1">
                    <span className="text-slate-500">Symptoms:</span> {p.symptoms}
                  </div>
                  <div className="text-sm mt-1 flex gap-4 flex-wrap">
                    <span>
                      <span className="text-slate-500">Dept:</span> {p.department ?? '—'}
                    </span>
                    <span>
                      <span className="text-slate-500">Doctor:</span> {p.doctor_name ?? '—'}
                    </span>
                    <span>
                      <span className="text-slate-500">Room pref:</span> {p.room_preference ?? '—'}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {CONDITIONS.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => evaluate(p.id, c.value)}
                      disabled={busyId === p.id}
                      className={`text-white text-sm font-medium px-4 py-2 rounded disabled:opacity-50 transition ${c.color}`}
                    >
                      {busyId === p.id ? '…' : c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt-6 text-xs text-slate-500">
        Critical patients are sent straight to an ICU bed (or escalated if none available).
        Normal / serious patients become ready for test scheduling.
      </p>
    </main>
  );
}
