-- ============================================================
-- ROW LEVEL SECURITY POLICIES
-- Clerk JWT → Supabase: use auth.jwt() ->> 'sub' = clerk_id
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE organizations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE clubs               ENABLE ROW LEVEL SECURITY;
ALTER TABLE users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks              ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms               ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_facilities     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_resources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist            ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback            ENABLE ROW LEVEL SECURITY;
ALTER TABLE reputation_events   ENABLE ROW LEVEL SECURITY;
ALTER TABLE fairness_scores     ENABLE ROW LEVEL SECURITY;
ALTER TABLE demand_predictions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE hostel_rooms        ENABLE ROW LEVEL SECURITY;
ALTER TABLE beds                ENABLE ROW LEVEL SECURITY;
ALTER TABLE hostel_allocations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE lodge_rooms         ENABLE ROW LEVEL SECURITY;
ALTER TABLE lodge_allocations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams               ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_students       ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_room_allocations ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- HELPER FUNCTIONS for RLS
-- ============================================================

-- Get current user's DB record using Clerk JWT sub
CREATE OR REPLACE FUNCTION get_current_user()
RETURNS users AS $$
  SELECT * FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's organization_id
CREATE OR REPLACE FUNCTION current_user_org_id()
RETURNS UUID AS $$
  SELECT organization_id FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's role
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's id
CREATE OR REPLACE FUNCTION current_user_id()
RETURNS UUID AS $$
  SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is admin of their org
CREATE OR REPLACE FUNCTION is_org_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS(
    SELECT 1 FROM users
    WHERE clerk_id = auth.jwt() ->> 'sub'
    AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================
-- ORGANIZATIONS POLICIES
-- ============================================================
CREATE POLICY "org_select_own" ON organizations
  FOR SELECT USING (
    id = current_user_org_id()
  );

CREATE POLICY "org_insert_new_user" ON organizations
  FOR INSERT WITH CHECK (true);  -- handled in API with org constraint check

CREATE POLICY "org_update_admin" ON organizations
  FOR UPDATE USING (
    id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- USERS POLICIES
-- ============================================================
CREATE POLICY "users_select_same_org" ON users
  FOR SELECT USING (
    organization_id = current_user_org_id()
    OR clerk_id = auth.jwt() ->> 'sub'
  );

CREATE POLICY "users_insert_self" ON users
  FOR INSERT WITH CHECK (
    clerk_id = auth.jwt() ->> 'sub'
  );

CREATE POLICY "users_update_self_or_admin" ON users
  FOR UPDATE USING (
    clerk_id = auth.jwt() ->> 'sub'
    OR (is_org_admin() AND organization_id = current_user_org_id())
  );

-- ============================================================
-- DEPARTMENTS POLICIES
-- ============================================================
CREATE POLICY "dept_select_same_org" ON departments
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "dept_insert_admin" ON departments
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "dept_update_admin" ON departments
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "dept_delete_admin" ON departments
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- CLUBS POLICIES
-- ============================================================
CREATE POLICY "clubs_select_same_org" ON clubs
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "clubs_insert_admin" ON clubs
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "clubs_update_admin" ON clubs
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "clubs_delete_admin" ON clubs
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- BLOCKS POLICIES
-- ============================================================
CREATE POLICY "blocks_select_same_org" ON blocks
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "blocks_insert_admin" ON blocks
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "blocks_update_admin" ON blocks
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "blocks_delete_admin" ON blocks
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- ROOMS POLICIES
-- ============================================================
CREATE POLICY "rooms_select_same_org" ON rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "rooms_insert_admin" ON rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "rooms_update_admin" ON rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "rooms_delete_admin" ON rooms
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- ROOM FACILITIES POLICIES
-- ============================================================
CREATE POLICY "facilities_select_same_org" ON room_facilities
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "facilities_insert_admin" ON room_facilities
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

CREATE POLICY "facilities_update_admin" ON room_facilities
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

CREATE POLICY "facilities_delete_admin" ON room_facilities
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

-- ============================================================
-- BOOKINGS POLICIES
-- ============================================================
CREATE POLICY "bookings_select_own_or_admin" ON bookings
  FOR SELECT USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
    OR (organization_id = current_user_org_id() AND current_user_role() = 'staff')
  );

CREATE POLICY "bookings_insert_authorized" ON bookings
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND user_id = current_user_id()
    AND (
      -- Students must be authorized club heads
      current_user_role() != 'student'
      OR EXISTS (
        SELECT 1 FROM users u
        WHERE u.id = current_user_id()
        AND u.is_authorized = true
      )
    )
  );

CREATE POLICY "bookings_update_own_or_admin" ON bookings
  FOR UPDATE USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

-- ============================================================
-- BOOKING RESOURCES POLICIES
-- ============================================================
CREATE POLICY "booking_resources_select" ON booking_resources
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id
      AND (b.user_id = current_user_id()
           OR b.organization_id = current_user_org_id())
    )
  );

CREATE POLICY "booking_resources_insert" ON booking_resources
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id AND b.user_id = current_user_id()
    )
  );

-- ============================================================
-- WAITLIST POLICIES
-- ============================================================
CREATE POLICY "waitlist_select_own_or_admin" ON waitlist
  FOR SELECT USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

CREATE POLICY "waitlist_insert_authorized" ON waitlist
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND user_id = current_user_id()
  );

CREATE POLICY "waitlist_update_own_or_admin" ON waitlist
  FOR UPDATE USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

-- ============================================================
-- NOTIFICATIONS POLICIES
-- ============================================================
CREATE POLICY "notifications_select_own" ON notifications
  FOR SELECT USING (user_id = current_user_id());

CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE USING (user_id = current_user_id());

CREATE POLICY "notifications_insert_system" ON notifications
  FOR INSERT WITH CHECK (true);  -- system/service role inserts

-- ============================================================
-- FEEDBACK POLICIES
-- ============================================================
CREATE POLICY "feedback_select_own_or_admin" ON feedback
  FOR SELECT USING (
    user_id = current_user_id()
    OR current_user_role() IN ('admin', 'warden', 'manager')
  );

CREATE POLICY "feedback_insert_own" ON feedback
  FOR INSERT WITH CHECK (user_id = current_user_id());

-- ============================================================
-- REPUTATION EVENTS POLICIES
-- ============================================================
CREATE POLICY "reputation_select_own_or_admin" ON reputation_events
  FOR SELECT USING (
    user_id = current_user_id()
    OR (is_org_admin() AND EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = user_id AND u.organization_id = current_user_org_id()
    ))
  );

CREATE POLICY "reputation_insert_system" ON reputation_events
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- FAIRNESS SCORES POLICIES
-- ============================================================
CREATE POLICY "fairness_select_admin" ON fairness_scores
  FOR SELECT USING (
    is_org_admin()
    OR EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id AND b.user_id = current_user_id()
    )
  );

CREATE POLICY "fairness_insert_system" ON fairness_scores
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- DEMAND PREDICTIONS POLICIES
-- ============================================================
CREATE POLICY "demand_select_same_org" ON demand_predictions
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "demand_insert_system" ON demand_predictions
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- HOSTEL ROOMS POLICIES
-- ============================================================
CREATE POLICY "hostel_rooms_select_same_org" ON hostel_rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "hostel_rooms_insert_warden" ON hostel_rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_rooms_update_warden" ON hostel_rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

-- ============================================================
-- BEDS POLICIES
-- ============================================================
CREATE POLICY "beds_select_same_org" ON beds
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "beds_insert_warden" ON beds
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    ) AND current_user_role() = 'warden'
  );

CREATE POLICY "beds_update_warden" ON beds
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    ) AND current_user_role() = 'warden'
  );

-- ============================================================
-- HOSTEL ALLOCATIONS POLICIES
-- ============================================================
CREATE POLICY "hostel_alloc_select_warden" ON hostel_allocations
  FOR SELECT USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_alloc_insert_warden" ON hostel_allocations
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_alloc_update_warden" ON hostel_allocations
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

-- ============================================================
-- LODGE ROOMS POLICIES
-- ============================================================
CREATE POLICY "lodge_rooms_select_same_org" ON lodge_rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "lodge_rooms_insert_manager" ON lodge_rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_rooms_update_manager" ON lodge_rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

-- ============================================================
-- LODGE ALLOCATIONS POLICIES
-- ============================================================
CREATE POLICY "lodge_alloc_select_manager" ON lodge_allocations
  FOR SELECT USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_alloc_insert_manager" ON lodge_allocations
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_alloc_update_manager" ON lodge_allocations
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

-- ============================================================
-- EXAM POLICIES
-- ============================================================
CREATE POLICY "exams_select_same_org" ON exams
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "exams_insert_admin" ON exams
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "exams_update_admin" ON exams
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "exam_students_select_same_org" ON exam_students
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "exam_students_insert_admin" ON exam_students
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
      AND is_org_admin()
    )
  );

CREATE POLICY "exam_rooms_select_same_org" ON exam_room_allocations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "exam_rooms_insert_admin" ON exam_room_allocations
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
      AND is_org_admin()
    )
  );
