'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Resource = {
  id: string;
  type: 'room' | 'icu' | 'lab' | 'equipment';
  room_type: 'general' | 'semi_private' | 'private' | 'deluxe' | null;
  label: string;
  status: 'available' | 'occupied' | 'reserved';
  current_priority: 'low' | 'medium' | 'high' | 'emergency' | null;
  updated_at: string;
  current_booking: {
    booking_id: string;
    patient_id: string;
    patient_name: string | null;
    scheduled_time: string | null;
    priority: string | null;
  } | null;
};

const SECTIONS: { type: Resource['type']; title: string }[] = [
  { type: 'icu', title: 'ICU Beds' },
  { type: 'room', title: 'Rooms' },
  { type: 'lab', title: 'Labs' },
  { type: 'equipment', title: 'Equipment' },
];

function statusColor(s: string) {
  switch (s) {
    case 'available': return 'bg-green-100 border-green-300 text-green-900';
    case 'occupied':  return 'bg-red-100 border-red-300 text-red-900';
    case 'reserved':  return 'bg-amber-100 border-amber-300 text-amber-900';
    default:          return 'bg-slate-100 border-slate-300 text-slate-700';
  }
}
function priorityDot(p: string | null) {
  switch (p) {
    case 'emergency': return 'bg-red-600';
    case 'high':      return 'bg-amber-500';
    case 'medium':    return 'bg-blue-500';
    case 'low':       return 'bg-slate-400';
    default:          return null;
  }
}

export default function ResourcesPage() {
  const [rows, setRows] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/resources', { cache: 'no-store' });
      const json = await res.json();
      if (json.error) setError(json.error);
      else {
        setRows(json.rows ?? []);
        setError(null);
        setLastUpdated(new Date());
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 6000);
    return () => clearInterval(i);
  }, [load]);

  const byType = SECTIONS.map((s) => ({
    ...s,
    items: rows.filter((r) => r.type === s.type),
  }));
  const totals = rows.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <main className="mx-auto max-w-6xl p-8">
      <nav className="mb-6 text-sm flex gap-4">
        <Link href="/" className="text-slate-500 hover:text-slate-900">&larr; Home</Link>
        <Link href="/scheduler" className="text-slate-500 hover:text-slate-900">Scheduler</Link>
        <Link href="/admin" className="text-slate-500 hover:text-slate-900">Admin</Link>
        <Link href="/display" className="text-slate-500 hover:text-slate-900">Display</Link>
      </nav>

      <div className="flex items-end justify-between mb-6 flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Resources</h1>
          <p className="text-slate-600 text-sm">
            Live inventory · available {totals.available ?? 0} · occupied {totals.occupied ?? 0} · reserved {totals.reserved ?? 0}
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          {lastUpdated && <div>Updated {lastUpdated.toLocaleTimeString()}</div>}
          <div>Auto-refresh 6s</div>
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <div className="space-y-8">
          {byType.map((section) => (
            <section key={section.type}>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
                {section.title} · {section.items.length}
              </h2>
              {section.items.length === 0 ? (
                <p className="text-sm text-slate-500">None.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {section.items.map((r) => {
                    const dot = priorityDot(r.current_priority);
                    return (
                      <div
                        key={r.id}
                        className={`rounded-lg border p-4 ${statusColor(r.status)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold">{r.label}</div>
                            <div className="text-xs font-mono opacity-70">{r.id}</div>
                            {r.room_type && (
                              <div className="text-xs mt-0.5">tier: {r.room_type}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {dot && (
                              <span
                                className={`h-2 w-2 rounded-full ${dot}`}
                                title={`priority ${r.current_priority}`}
                              />
                            )}
                            <span className="text-xs font-medium uppercase">{r.status}</span>
                          </div>
                        </div>
                        {r.current_booking ? (
                          <div className="mt-3 text-sm border-t border-current/10 pt-2">
                            <Link
                              href={`/patients/${r.current_booking.patient_id}`}
                              className="font-medium hover:underline"
                            >
                              {r.current_booking.patient_name ?? r.current_booking.patient_id}
                            </Link>
                            <div className="text-xs opacity-80 mt-0.5">
                              {r.current_booking.priority ?? '—'} priority ·{' '}
                              {r.current_booking.scheduled_time
                                ? new Date(r.current_booking.scheduled_time).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </div>
                          </div>
                        ) : r.status === 'available' ? (
                          <div className="mt-3 text-sm opacity-70">Open</div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
