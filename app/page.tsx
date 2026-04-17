'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type Role = 'admin' | 'reception' | 'doctor';

type PageDef = {
  href: string;
  title: string;
  desc: string;
  color: string;
  roles: Role[];
};

const PAGES: PageDef[] = [
  {
    href: '/register',
    title: 'Register',
    desc: 'Patient intake — auto-assigns department and doctor from symptoms.',
    color: 'bg-blue-600 hover:bg-blue-700',
    roles: ['admin', 'reception'],
  },
  {
    href: '/doctor',
    title: 'Doctor Queue',
    desc: 'Evaluate registered patients as normal, serious, or critical.',
    color: 'bg-amber-600 hover:bg-amber-700',
    roles: ['admin', 'doctor'],
  },
  {
    href: '/scheduler',
    title: 'Scheduler',
    desc: 'Schedule lab tests and allocate rooms, ICU beds, or equipment.',
    color: 'bg-indigo-600 hover:bg-indigo-700',
    roles: ['admin', 'doctor'],
  },
  {
    href: '/admin',
    title: 'Admin',
    desc: 'Final admission and manual conflict overrides.',
    color: 'bg-emerald-600 hover:bg-emerald-700',
    roles: ['admin'],
  },
  {
    href: '/resources',
    title: 'Resources',
    desc: 'Live inventory — rooms, ICU beds, labs, equipment.',
    color: 'bg-cyan-600 hover:bg-cyan-700',
    roles: ['admin', 'doctor'],
  },
  {
    href: '/display',
    title: 'Display Board',
    desc: 'Live public status board with emergency prioritization.',
    color: 'bg-slate-800 hover:bg-slate-900',
    roles: ['admin', 'reception', 'doctor'],
  },
];

export default function Home() {
  const [me, setMe] = useState<{ role?: Role; email?: string; doctor_name?: string | null } | null>(null);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setMe);
  }, []);

  const role = me?.role;
  const visible = role ? PAGES.filter((p) => p.roles.includes(role)) : [];

  return (
    <main className="mx-auto max-w-4xl p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Smart Hospital Resource Allocation</h1>
        <p className="mt-2 text-slate-600">
          {me
            ? `Signed in as ${me.doctor_name ?? me.email} · role ${role ?? '—'}`
            : 'Real-time patient routing, test scheduling, and resource conflict resolution.'}
        </p>
      </header>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
          Your workstations
        </h2>
        {!me ? (
          <p className="text-slate-500 text-sm">Loading…</p>
        ) : visible.length === 0 ? (
          <div className="rounded border border-dashed border-slate-300 p-6 text-center text-slate-500 text-sm">
            No pages available for your role. Contact an admin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visible.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                className="group block rounded-lg border border-slate-200 bg-white p-5 hover:shadow-md hover:border-slate-300 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold group-hover:text-blue-700">{p.title}</div>
                    <div className="text-sm text-slate-600 mt-1">{p.desc}</div>
                  </div>
                  <span className={`text-xs text-white px-2 py-1 rounded ${p.color}`}>Open</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {role === 'admin' && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">
            Backend API
          </h2>
          <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
            <li className="px-4 py-2"><code className="text-xs">POST /api/patients</code> — register a patient</li>
            <li className="px-4 py-2"><code className="text-xs">GET /api/patients?status=…</code> — list by status</li>
            <li className="px-4 py-2"><code className="text-xs">GET /api/patients/[id]</code> — patient + tests + bookings</li>
            <li className="px-4 py-2"><code className="text-xs">POST /api/doctor-evaluation</code> — evaluate condition</li>
            <li className="px-4 py-2"><code className="text-xs">POST /api/schedule-test</code> — schedule a test</li>
            <li className="px-4 py-2"><code className="text-xs">POST /api/assign-resource</code> — allocate room / ICU / equipment</li>
            <li className="px-4 py-2"><code className="text-xs">POST /api/conflict-resolve</code> — manual override</li>
            <li className="px-4 py-2"><code className="text-xs">POST /api/admit</code> — final admission</li>
            <li className="px-4 py-2"><code className="text-xs">GET /api/resources</code> — resource inventory + live bookings</li>
            <li className="px-4 py-2"><code className="text-xs">GET /api/display-data</code> — display board payload</li>
          </ul>
        </section>
      )}
    </main>
  );
}
