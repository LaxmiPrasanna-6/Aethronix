'use client';

import { useState } from 'react';
import Link from 'next/link';

type RoomTier = 'general' | 'semi_private' | 'private' | 'deluxe';

type RegisterResult = {
  patient_id: string;
  department: string;
  doctor_assigned: string | null;
  room_preference: RoomTier;
  room_preference_status: string;
};

const TIERS: { value: RoomTier; label: string; desc: string }[] = [
  { value: 'general', label: 'General Ward', desc: 'Shared ward, most economical' },
  { value: 'semi_private', label: 'Semi-Private', desc: '2-bed room' },
  { value: 'private', label: 'Private', desc: 'Single occupancy' },
  { value: 'deluxe', label: 'Deluxe', desc: 'Premium single with amenities' },
];

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [roomPreference, setRoomPreference] = useState<RoomTier>('general');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RegisterResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          symptoms: symptoms.trim(),
          room_preference: roomPreference,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? `HTTP ${res.status}`);
      } else {
        setResult(json);
        setName('');
        setAge('');
        setSymptoms('');
        setRoomPreference('general');
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-8">
      <nav className="mb-6 text-sm">
        <Link href="/" className="text-slate-500 hover:text-slate-900">&larr; Home</Link>
      </nav>
      <h1 className="text-2xl font-semibold mb-2">Register Patient</h1>
      <p className="text-slate-600 mb-6">
        Intake form. Department and doctor are assigned automatically from symptoms.
      </p>

      <form onSubmit={onSubmit} className="space-y-5 bg-white rounded-lg border border-slate-200 p-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. Ananya Gupta"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Age</label>
          <input
            type="number"
            required
            min={0}
            max={130}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. 34"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Symptoms</label>
          <textarea
            required
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            rows={3}
            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. Chest pain, shortness of breath"
          />
          <p className="text-xs text-slate-500 mt-1">
            Keywords like "chest", "headache", "fracture" route to the right department.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Room preference</label>
          <div className="grid grid-cols-2 gap-2">
            {TIERS.map((t) => (
              <label
                key={t.value}
                className={`rounded border px-3 py-2 cursor-pointer transition ${
                  roomPreference === t.value
                    ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                    : 'border-slate-300 hover:border-slate-400'
                }`}
              >
                <input
                  type="radio"
                  name="tier"
                  value={t.value}
                  checked={roomPreference === t.value}
                  onChange={() => setRoomPreference(t.value)}
                  className="sr-only"
                />
                <div className="font-medium text-sm">{t.label}</div>
                <div className="text-xs text-slate-500">{t.desc}</div>
              </label>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded bg-blue-600 text-white font-medium py-2.5 hover:bg-blue-700 disabled:bg-slate-400 transition"
        >
          {submitting ? 'Registering…' : 'Register Patient'}
        </button>
      </form>

      {error && (
        <div className="mt-4 bg-red-50 border border-red-200 text-red-800 rounded p-3">
          <div className="font-medium">Registration failed</div>
          <div className="text-sm mt-1">{error}</div>
        </div>
      )}

      {result && (
        <div className="mt-4 bg-green-50 border border-green-200 rounded p-4">
          <div className="font-medium text-green-900">Patient registered</div>
          <dl className="mt-3 text-sm grid grid-cols-2 gap-y-1">
            <dt className="text-slate-600">Patient ID</dt>
            <dd className="font-mono">{result.patient_id}</dd>
            <dt className="text-slate-600">Department</dt>
            <dd>{result.department}</dd>
            <dt className="text-slate-600">Doctor assigned</dt>
            <dd>{result.doctor_assigned ?? '—'}</dd>
            <dt className="text-slate-600">Room preference</dt>
            <dd>
              {result.room_preference}{' '}
              <span className="text-xs text-slate-500">({result.room_preference_status})</span>
            </dd>
          </dl>
          <div className="mt-3 text-sm">
            Next step:{' '}
            <Link href="/doctor" className="text-blue-600 hover:underline">
              send to doctor queue
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
