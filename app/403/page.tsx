import Link from 'next/link';

export default function ForbiddenPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md bg-white rounded-lg border border-slate-200 p-8 text-center">
        <h1 className="text-2xl font-semibold text-red-700">Access denied</h1>
        <p className="text-slate-600 mt-2">
          Your role isn't permitted on this page.
        </p>
        <div className="mt-5 flex gap-3 justify-center">
          <Link
            href="/"
            className="text-sm rounded bg-slate-800 text-white px-4 py-2 hover:bg-slate-900"
          >
            Go home
          </Link>
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              className="text-sm rounded border border-slate-300 px-4 py-2 hover:bg-slate-100"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
