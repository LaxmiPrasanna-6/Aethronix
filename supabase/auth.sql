-- Auth & roles — run ONCE after creating the 8 auth users in the Supabase dashboard.

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'reception', 'doctor')),
  doctor_id TEXT REFERENCES doctors(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON user_profiles(role);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users can read own profile" ON user_profiles;
CREATE POLICY "users can read own profile"
  ON user_profiles FOR SELECT
  USING (auth.uid() = user_id);

-- Populate profiles by joining auth.users on email.
-- Safe to re-run — ON CONFLICT skips existing rows.
INSERT INTO user_profiles (user_id, email, role, doctor_id)
SELECT
  u.id,
  u.email,
  CASE u.email
    WHEN 'admin@aethronix.com'     THEN 'admin'
    WHEN 'reception@aethronix.com' THEN 'reception'
    ELSE 'doctor'
  END,
  CASE u.email
    WHEN 'sharma@aethronix.com' THEN 'D001'
    WHEN 'iyer@aethronix.com'   THEN 'D002'
    WHEN 'patel@aethronix.com'  THEN 'D003'
    WHEN 'khan@aethronix.com'   THEN 'D004'
    WHEN 'mehta@aethronix.com'  THEN 'D005'
    WHEN 'rao@aethronix.com'    THEN 'D006'
    ELSE NULL
  END
FROM auth.users u
WHERE u.email IN (
  'admin@aethronix.com',
  'reception@aethronix.com',
  'sharma@aethronix.com',
  'iyer@aethronix.com',
  'patel@aethronix.com',
  'khan@aethronix.com',
  'mehta@aethronix.com',
  'rao@aethronix.com'
)
ON CONFLICT (user_id) DO NOTHING;
