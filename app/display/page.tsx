'use client';

import { useEffect, useState } from 'react';
import { supabasePublic } from '@/lib/supabase';

type Row = {
  id: string;
  patient_id: string;
  patient_name: string | null;
  task: string;
  location: string | null;
  scheduled_time: string | null;
  status: string;
  is_emergency: boolean;
  updated_at: string;
};

const STATUS_STYLES: Record<string, string> = {
  waiting: 'bg-slate-200 text-slate-800',
  ongoing: 'bg-blue-200 text-blue-900',
  completed: 'bg-green-200 text-green-900',
  admitted: 'bg-emerald-200 text-emerald-900',
  confirmed: 'bg-indigo-200 text-indigo-900',
  escalated: 'bg-red-200 text-red-900',
};

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function DisplayBoard() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/display-data', { cache: 'no-store' });
        const json = await res.json();
        if (cancelled) return;
        if (json.error) setError(json.error);
        else {
          setRows(json.rows ?? []);
          setError(null);
          setLastUpdated(new Date());
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message);
      }
    }
    load();

    const sb = supabasePublic();
    const channel = sb
      .channel('display-board')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'display_data' },
        () => load(),
      )
      .subscribe((status) => {
        if (!cancelled) setLive(status === 'SUBSCRIBED');
      });

    const fallback = setInterval(load, 15000);

    return () => {
      cancelled = true;
      sb.removeChannel(channel);
      clearInterval(fallback);
    };
  }, []);

  const emergencies = rows.filter((r) => r.is_emergency);
  const normal = rows.filter((r) => !r.is_emergency);

  return (
    <main className="min-h-screen bg-slate-900 text-slate-100 p-8">
      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Hospital Status Board</h1>
          <p className="text-slate-400 text-sm mt-1">
            Live updates · {rows.length} active task{rows.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="text-right text-sm text-slate-400">
          {lastUpdated && <div>Updated {lastUpdated.toLocaleTimeString()}</div>}
          <div className="text-xs mt-1 flex items-center gap-1.5 justify-end">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                live ? 'bg-green-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            {live ? 'Live' : 'Connecting…'}
          </div>
        </div>
      </header>

      {error && (
        <div className="bg-red-900 border border-red-700 text-red-200 p-3 rounded mb-4">
          Error: {error}
        </div>
      )}

      {emergencies.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xl font-semibold text-red-400 mb-3 flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            Emergency · {emergencies.length}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {emergencies.map((r) => (
              <BoardCard key={r.id} row={r} emergency />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-xl font-semibold text-slate-200 mb-3">Active · {normal.length}</h2>
        {normal.length === 0 ? (
          <p className="text-slate-500">No active tasks.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {normal.map((r) => (
              <BoardCard key={r.id} row={r} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function BoardCard({ row, emergency = false }: { row: Row; emergency?: boolean }) {
  const statusClass = STATUS_STYLES[row.status] ?? 'bg-slate-200 text-slate-800';
  return (
    <div
      className={`rounded-lg p-4 border ${
        emergency ? 'bg-red-950 border-red-700' : 'bg-slate-800 border-slate-700'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-lg">{row.patient_name ?? row.patient_id}</div>
          <div className="text-xs text-slate-400">{row.patient_id}</div>
        </div>
        <span className={`text-xs font-medium px-2 py-1 rounded ${statusClass}`}>
          {row.status}
        </span>
      </div>
      <div className="mt-3 text-sm">
        <div>
          <span className="text-slate-400">Task:</span> {row.task}
        </div>
        <div>
          <span className="text-slate-400">Location:</span> {row.location ?? '—'}
        </div>
        <div>
          <span className="text-slate-400">Time:</span> {fmtTime(row.scheduled_time)}
        </div>
      </div>
    </div>
  );
}
