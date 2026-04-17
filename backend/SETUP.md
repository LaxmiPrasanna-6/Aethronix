# Smart Resource Allocation System — Backend Setup

## Tech Stack
- **Framework**: Next.js 14 (App Router) + TypeScript
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Clerk (Google OAuth + credentials)
- **Real-time**: Supabase Realtime (subscribe to notifications)

---

## Step 1: Create Supabase Project

1. Go to [supabase.com](https://supabase.com) → New Project
2. Note your **Project URL** and **API Keys** (anon + service_role)
3. In SQL Editor, run migrations in order:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_functions_triggers.sql`
   - `supabase/migrations/004_cron_jobs.sql`

---

## Step 2: Configure Clerk

1. Go to [clerk.com](https://clerk.com) → New Application
2. Enable **Google OAuth** in Social Connections
3. Go to **JWT Templates** → New Template:
   - Name: `supabase`
   - Claims:
     ```json
     {
       "sub": "{{user.id}}",
       "role": "authenticated",
       "iss": "https://YOUR_CLERK_DOMAIN"
     }
     ```
4. Go to **Webhooks** → Add Endpoint:
   - URL: `https://yourapp.com/api/auth/webhook`
   - Events: `user.created`, `user.updated`, `user.deleted`
   - Copy the **Signing Secret** → `CLERK_WEBHOOK_SECRET`

---

## Step 3: Configure Supabase JWT with Clerk

In Supabase Dashboard → Authentication → JWT Settings:
- Set **JWT Secret** to your Clerk JWT signing key (from Clerk Dashboard → API Keys → Advanced → JWT verification key)

---

## Step 4: Install & Run

```bash
# Install dependencies
npm install

# Copy env file
cp .env.example .env.local
# Fill in all values

# Run development server
npm run dev
```

---

## API Reference

### Authentication
All endpoints (except `/api/auth/webhook`) require Clerk JWT in Authorization header.
The frontend should use `@clerk/nextjs` `useAuth()` hook to get the token.

### Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| GET/POST/PATCH | `/api/users` | User profile management |
| GET/PATCH | `/api/organizations` | Organization details |
| GET/POST/DELETE | `/api/blocks` | College building blocks |
| GET/POST | `/api/rooms` | Room management |
| GET/PATCH/DELETE | `/api/rooms/[id]` | Single room operations |
| GET | `/api/rooms/available` | Available rooms with filters |
| GET/POST | `/api/bookings` | List/create bookings |
| GET/PATCH | `/api/bookings/[id]` | Booking details/cancel |
| POST | `/api/bookings/[id]/approve` | Admin approve booking |
| POST | `/api/bookings/[id]/reject` | Admin reject booking |
| POST | `/api/bookings/[id]/checkin` | User check-in |
| POST | `/api/bookings/nlp` | Natural language booking |
| GET/DELETE | `/api/waitlist` | Waitlist management |
| GET/POST/DELETE | `/api/departments` | College departments |
| GET/POST/PATCH | `/api/hostel/rooms` | Hostel room management |
| GET/POST/PATCH | `/api/hostel/allocations` | Bed allocations |
| GET/POST/PATCH | `/api/lodge/rooms` | Lodge room management |
| GET/POST/PATCH | `/api/lodge/allocations` | Lodge allocations |
| GET/POST | `/api/exam` | Exam management |
| GET/POST/DELETE | `/api/exam/[id]/students` | Upload exam students |
| GET/POST | `/api/exam/[id]/seating` | Generate/get seating |
| GET | `/api/exam/export` | Export seating (JSON/CSV) |
| GET/PATCH | `/api/notifications` | User notifications |
| GET/POST | `/api/feedback` | Post-booking feedback |
| GET | `/api/analytics` | Dashboard analytics |

---

## Role Permissions

| Role | Org Type | Permissions |
|------|----------|-------------|
| admin | College | Full control: rooms, bookings, approvals, exams, departments |
| staff | College | Auto-approved bookings, view own bookings |
| student | College | Request bookings (pending), must be authorized club head |
| warden | Hostel | Full hostel management: rooms, bed allocations |
| manager | Lodge | Full lodge management: rooms, guest allocations |

---

## Real-time Notifications (Frontend)

```typescript
// Subscribe to notifications in your Next.js frontend
import { createClient } from '@/lib/supabase/client'

const supabase = createClient()

const channel = supabase
  .channel('notifications')
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'notifications',
    filter: `user_id=eq.${userId}`,
  }, (payload) => {
    // Show toast/badge
    console.log('New notification:', payload.new)
  })
  .subscribe()
```

---

## NLP Booking Examples

```
"I need a lab for 3 people tomorrow afternoon with a projector"
→ { room_type: "lab", capacity: 3, date: "2024-XX-XX", start: "14:00", end: "16:00", facilities: ["projector"] }

"Book a seminar hall for 50 people on Friday from 10am to 12pm"
→ { room_type: "seminar_hall", capacity: 50, date: "...", start: "10:00", end: "12:00" }

"Need a classroom at 2pm today for a lecture"
→ { room_type: "classroom", date: "today", start: "14:00", end: "16:00", purpose: "lecture" }
```
