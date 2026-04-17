'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';

type Me = {
  authenticated: boolean;
  email?: string;
  role?: 'admin' | 'reception' | 'doctor' | null;
  doctor_id?: string | null;
  doctor_name?: string | null;
};

const ROLE_COLOR: Record<string, string> = {
  admin:     'bg-emerald-100 text-emerald-800',
  reception: 'bg-blue-100 text-blue-800',
  doctor:    'bg-amber-100 text-amber-800',
};

export default function TopBar() {
  const [me, setMe] = useState<Me | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === '/login' || pathname === '/403') return;
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setMe)
      .catch(() => setMe(null));
  }, [pathname]);

  if (pathname === '/login' || pathname === '/403') return null;
  if (!me?.authenticated) return null;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-6 h-12 flex items-center justify-between text-sm">
        <Link href="/" className="font-semibold hover:text-blue-700">
          Aethronix
        </Link>
        <div className="flex items-center gap-3">
          {me.role && (
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded uppercase tracking-wide ${
                ROLE_COLOR[me.role] ?? 'bg-slate-100 text-slate-700'
              }`}
            >
              {me.role}
            </span>
          )}
          <span className="text-slate-600 hidden sm:inline">
            {me.doctor_name ?? me.email}
          </span>
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              className="text-xs rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
