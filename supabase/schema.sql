-- Smart Hospital Resource Allocation — schema
-- Run once in the Supabase SQL editor on a fresh project.

CREATE TABLE IF NOT EXISTS doctors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  age INTEGER NOT NULL,
  symptoms TEXT NOT NULL,
  department TEXT,
  condition TEXT CHECK (condition IN ('normal','serious','critical')),
  status TEXT NOT NULL DEFAULT 'registered'
    CHECK (status IN ('registered','evaluated','testing','room_confirmed','icu_assigned','admitted','escalated')),
  room_preference TEXT CHECK (room_preference IN ('general','semi_private','private','deluxe')),
  room_preference_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (room_preference_status IN ('pending','confirmed','waitlisted','overridden')),
  escalation_reason TEXT,
  assigned_doctor_id TEXT REFERENCES doctors(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('room','icu','lab','equipment')),
  room_type TEXT CHECK (room_type IN ('general','semi_private','private','deluxe')),
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','occupied','reserved')),
  current_priority TEXT CHECK (current_priority IN ('low','medium','high','emergency')),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tests (
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES patients(id),
  test_type TEXT NOT NULL CHECK (test_type IN ('ECG','Blood Test','MRI','CT Scan')),
  lab TEXT,
  scheduled_time TIMESTAMPTZ,
  priority TEXT NOT NULL CHECK (priority IN ('urgent','normal')),
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','ongoing','completed','overridden')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES patients(id),
  resource_id TEXT REFERENCES resources(id),
  scheduled_time TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','overridden','completed','cancelled')),
  priority TEXT CHECK (priority IN ('low','medium','high','emergency')),
  override_reason TEXT,
  reassigned_from TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS display_data (
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES patients(id),
  task TEXT NOT NULL,
  location TEXT,
  scheduled_time TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting','ongoing','completed','admitted','confirmed','escalated')),
  is_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);
CREATE INDEX IF NOT EXISTS idx_patients_doctor ON patients(assigned_doctor_id);
CREATE INDEX IF NOT EXISTS idx_tests_patient_time ON tests(patient_id, scheduled_time);
CREATE INDEX IF NOT EXISTS idx_tests_lab_time ON tests(lab, scheduled_time);
CREATE INDEX IF NOT EXISTS idx_bookings_resource_status ON bookings(resource_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_patient ON bookings(patient_id);
CREATE INDEX IF NOT EXISTS idx_display_updated ON display_data(updated_at DESC);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE display_data;
ALTER PUBLICATION supabase_realtime ADD TABLE bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE patients;
