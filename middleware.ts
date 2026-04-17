import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';

type Role = 'admin' | 'reception' | 'doctor';

const ACCESS: Record<string, Role[]> = {
  '/register':  ['admin', 'reception'],
  '/doctor':    ['admin', 'doctor'],
  '/scheduler': ['admin', 'doctor'],
  '/admin':     ['admin'],
  '/resources': ['admin', 'doctor'],
  '/patients':  ['admin', 'doctor'],
  '/display':   ['admin', 'reception', 'doctor'],
};

function matchRule(pathname: string): Role[] | null {
  for (const prefix of Object.keys(ACCESS)) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return ACCESS[prefix];
    }
  }
  return null;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/login' ||
    pathname === '/403' ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
          response = NextResponse.next({ request: req });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  // Home is reachable by anyone signed in.
  if (pathname === '/') return response;

  const allowed = matchRule(pathname);
  if (!allowed) return response;

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  const role = profile?.role as Role | undefined;
  if (!role || !allowed.includes(role)) {
    const url = req.nextUrl.clone();
    url.pathname = '/403';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
