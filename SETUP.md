# Aethronix — Auth Setup

Follow these steps **in order**. You can copy-paste each block.

---

## 0. Install the new dependency

In your terminal, from inside the `Aethronix/` folder:

```
npm install
```

(This installs the newly added `@supabase/ssr` package.)

---

## 1. Enable Email / Password auth in Supabase

1. Open your Supabase dashboard → **Authentication** → **Providers**.
2. Click **Email**.
3. Make sure **Enable Email provider** is ON.
4. For the demo, turn **OFF** "Confirm email" (so new accounts work immediately without an email link).
5. Click **Save**.

---

## 2. Create the 8 demo accounts

Dashboard → **Authentication** → **Users** → click **Add user** → **Create new user**.

For every account, use:

- **Password:** `Hackathon2026!`
- **Auto Confirm User:** ✅ ON (very important — otherwise login fails until they click a link)

Create these 8 accounts, one at a time:

| # | Email                       | Password           | Role      | Links to doctor |
|---|-----------------------------|--------------------|-----------|-----------------|
| 1 | admin@aethronix.com         | Hackathon2026!     | admin     | —               |
| 2 | reception@aethronix.com     | Hackathon2026!     | reception | —               |
| 3 | sharma@aethronix.com        | Hackathon2026!     | doctor    | D001 (Cardiology)     |
| 4 | iyer@aethronix.com          | Hackathon2026!     | doctor    | D002 (Gynecology)     |
| 5 | patel@aethronix.com         | Hackathon2026!     | doctor    | D003 (Orthopedics)    |
| 6 | khan@aethronix.com          | Hackathon2026!     | doctor    | D004 (General Med)    |
| 7 | mehta@aethronix.com         | Hackathon2026!     | doctor    | D005 (Neurology)      |
| 8 | rao@aethronix.com           | Hackathon2026!     | doctor    | D006 (Pediatrics)     |

---

## 3. Run the auth SQL

Dashboard → **SQL Editor** → **+ New query** → paste the entire contents of `supabase/auth.sql` → **Run**.

This creates the `user_profiles` table and links each of the 8 accounts above to its correct role + doctor.

Verify by running:

```sql
select email, role, doctor_id from user_profiles order by role, email;
```

You should see 8 rows.

---

## 4. Restart the dev server

```
# Stop the running dev server (Ctrl+C), then:
npm run dev
```

(Restart is required so Next.js picks up the new middleware and package.)

---

## 5. Test it

Open http://localhost:3000 — you should be redirected to `/login`.

Try each account:

| Sign in as…                    | What you should see                                                  |
|--------------------------------|----------------------------------------------------------------------|
| `admin@aethronix.com`          | All 6 workstation cards + Backend API list                           |
| `reception@aethronix.com`      | Only **Register** and **Display Board**                              |
| `sharma@aethronix.com`         | **Doctor Queue** (shows only Cardiology patients assigned to Dr. Sharma), Scheduler (same), Resources, Display Board. Header says "Dr. Sharma · Queue" |
| `patel@aethronix.com`          | Same as Sharma, but only Orthopedics patients                        |

Typing a forbidden URL directly (e.g. reception tries `/admin`) → redirects to `/403`.

Clicking **Sign out** (top-right) → returns to `/login`.

---

## Role access matrix

| Page           | admin | reception | doctor |
|----------------|:-----:|:---------:|:------:|
| `/register`    | ✅    | ✅         | ❌      |
| `/doctor`      | ✅    | ❌         | ✅ (own patients) |
| `/scheduler`   | ✅    | ❌         | ✅ (own patients) |
| `/admin`       | ✅    | ❌         | ❌      |
| `/resources`   | ✅    | ❌         | ✅      |
| `/patients/[id]` | ✅  | ❌         | ✅      |
| `/display`     | ✅    | ✅         | ✅      |
| `/` (home)     | ✅    | ✅         | ✅ (shows only their cards) |

---

## Demo script (suggested)

1. **Open two browser windows side-by-side.** Incognito on the right.
2. Left: log in as `reception@aethronix.com`. Go to **Register**. Submit a new patient ("chest pain, dizziness" → Cardiology → Dr. Sharma).
3. Right: log in as `sharma@aethronix.com`. Notice the new patient appears in **Doctor Queue** (assigned to you). Click **Serious**.
4. Open `/scheduler` on the right. Schedule a blood test, assign a room.
5. Right side: sign out. Sign back in as `admin@aethronix.com`. Open `/admin`. Click **Admit** on the patient.
6. Open `/display` in a third tab to show the live board throughout.

---

## Security note

- API routes still use the service-role key internally. Role enforcement is at the page/middleware layer.
- This is fine for a demo. For production you'd add RLS policies on `patients`, `bookings`, `tests`, etc. so doctors physically cannot query other doctors' data even if they hit the API directly.
