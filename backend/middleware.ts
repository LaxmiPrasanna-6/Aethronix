import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isPublicRoute = createRouteMatcher([
  '/api/auth/webhook(.*)',
  '/api/health',
  '/sign-in(.*)',
  '/sign-up(.*)',
])

export default clerkMiddleware((auth, req) => {
  if (isPublicRoute(req)) {
    return NextResponse.next()
  }

  // For API routes: return 401 JSON without redirecting
  if (req.nextUrl.pathname.startsWith('/api/')) {
    const { userId } = auth()
    if (!userId) {
      return NextResponse.json(
        { data: null, error: 'Unauthorized — valid Clerk session required' },
        { status: 401 }
      )
    }
  } else {
    // Page routes: protect normally
    auth().protect()
  }
})

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
