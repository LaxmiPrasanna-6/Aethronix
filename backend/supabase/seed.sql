-- ============================================================
-- SEED DATA — Smart Resource Allocation System
-- ============================================================

-- Organization
INSERT INTO organizations (id, name, type, address, is_active, settings)
VALUES (
  'a1b2c3d4-0000-0000-0000-000000000001',
  'National Institute of Technology Demo',
  'college',
  '1 NIT Road, Tech Campus, Trichy, Tamil Nadu',
  true,
  '{}'
) ON CONFLICT (id) DO NOTHING;

-- Departments
INSERT INTO departments (id, organization_id, name, code) VALUES
  ('d0000001-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'Computer Science & Engineering', 'CSE'),
  ('d0000001-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'Electronics & Communication', 'ECE'),
  ('d0000001-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'Mechanical Engineering', 'MECH'),
  ('d0000001-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'Civil Engineering', 'CIVIL'),
  ('d0000001-0000-0000-0000-000000000005', 'a1b2c3d4-0000-0000-0000-000000000001', 'Mathematics', 'MATH')
ON CONFLICT (id) DO NOTHING;

-- Blocks
INSERT INTO blocks (id, organization_id, block_number, name, floor_count, latitude, longitude) VALUES
  ('b0000001-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'ABA', 'Academic Block A', 4, 10.7905000, 78.7047000),
  ('b0000001-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'ABB', 'Academic Block B', 4, 10.7910000, 78.7052000),
  ('b0000001-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'LAB', 'Lab Complex', 3, 10.7915000, 78.7060000),
  ('b0000001-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'SHB', 'Seminar Hall Block', 2, 10.7920000, 78.7065000)
ON CONFLICT (id) DO NOTHING;

-- Classrooms — Block A
INSERT INTO rooms (id, organization_id, block_id, room_id, name, type, capacity, floor, is_active) VALUES
  ('r0000001-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'A101', 'Room A101', 'classroom', 60, 1, true),
  ('r0000001-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'A102', 'Room A102', 'classroom', 60, 1, true),
  ('r0000001-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'A201', 'Room A201', 'classroom', 40, 2, true),
  ('r0000001-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'A202', 'Room A202', 'classroom', 40, 2, true)
ON CONFLICT (organization_id, room_id) DO NOTHING;

-- Classrooms — Block B
INSERT INTO rooms (id, organization_id, block_id, room_id, name, type, capacity, floor, is_active) VALUES
  ('r0000001-0000-0000-0000-000000000005', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'B101', 'Room B101', 'classroom', 80, 1, true),
  ('r0000001-0000-0000-0000-000000000006', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'B102', 'Room B102', 'classroom', 80, 1, true),
  ('r0000001-0000-0000-0000-000000000007', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'B201', 'Room B201', 'classroom', 60, 2, true)
ON CONFLICT (organization_id, room_id) DO NOTHING;

-- Labs — Lab Complex
INSERT INTO rooms (id, organization_id, block_id, room_id, name, type, capacity, floor, is_active) VALUES
  ('r0000002-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000003', 'L101', 'CS Lab 1', 'lab', 30, 1, true),
  ('r0000002-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000003', 'L102', 'CS Lab 2', 'lab', 30, 1, true),
  ('r0000002-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000003', 'L201', 'Electronics Lab', 'lab', 24, 2, true),
  ('r0000002-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000003', 'L301', 'Research Lab', 'lab', 20, 3, true)
ON CONFLICT (organization_id, room_id) DO NOTHING;

-- Seminar Halls
INSERT INTO rooms (id, organization_id, block_id, room_id, name, type, capacity, floor, is_active) VALUES
  ('r0000003-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000004', 'SH01', 'Main Seminar Hall', 'seminar_hall', 150, 1, true),
  ('r0000003-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000004', 'SH02', 'Mini Seminar Hall', 'seminar_hall', 60, 1, true),
  ('r0000003-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000004', 'CR01', 'Conference Room 1', 'seminar_hall', 20, 2, true)
ON CONFLICT (organization_id, room_id) DO NOTHING;

-- Room facilities (valid values from schema CHECK constraint)
INSERT INTO room_facilities (room_id, facility) VALUES
  -- A101
  ('r0000001-0000-0000-0000-000000000001', 'projector'),
  ('r0000001-0000-0000-0000-000000000001', 'whiteboard'),
  ('r0000001-0000-0000-0000-000000000001', 'ac'),
  -- A102
  ('r0000001-0000-0000-0000-000000000002', 'projector'),
  ('r0000001-0000-0000-0000-000000000002', 'whiteboard'),
  -- A201
  ('r0000001-0000-0000-0000-000000000003', 'projector'),
  ('r0000001-0000-0000-0000-000000000003', 'whiteboard'),
  ('r0000001-0000-0000-0000-000000000003', 'ac'),
  -- B101
  ('r0000001-0000-0000-0000-000000000005', 'projector'),
  ('r0000001-0000-0000-0000-000000000005', 'whiteboard'),
  ('r0000001-0000-0000-0000-000000000005', 'ac'),
  ('r0000001-0000-0000-0000-000000000005', 'smartboard'),
  -- B102
  ('r0000001-0000-0000-0000-000000000006', 'projector'),
  ('r0000001-0000-0000-0000-000000000006', 'whiteboard'),
  ('r0000001-0000-0000-0000-000000000006', 'ac'),
  -- CS Lab 1
  ('r0000002-0000-0000-0000-000000000001', 'computers'),
  ('r0000002-0000-0000-0000-000000000001', 'projector'),
  ('r0000002-0000-0000-0000-000000000001', 'ac'),
  ('r0000002-0000-0000-0000-000000000001', 'wifi'),
  -- CS Lab 2
  ('r0000002-0000-0000-0000-000000000002', 'computers'),
  ('r0000002-0000-0000-0000-000000000002', 'projector'),
  ('r0000002-0000-0000-0000-000000000002', 'ac'),
  ('r0000002-0000-0000-0000-000000000002', 'wifi'),
  -- Electronics Lab
  ('r0000002-0000-0000-0000-000000000003', 'computers'),
  ('r0000002-0000-0000-0000-000000000003', 'projector'),
  ('r0000002-0000-0000-0000-000000000003', 'lab_equipment'),
  ('r0000002-0000-0000-0000-000000000003', 'ac'),
  -- Main Seminar Hall
  ('r0000003-0000-0000-0000-000000000001', 'projector'),
  ('r0000003-0000-0000-0000-000000000001', 'ac'),
  ('r0000003-0000-0000-0000-000000000001', 'mic_system'),
  ('r0000003-0000-0000-0000-000000000001', 'camera'),
  ('r0000003-0000-0000-0000-000000000001', 'recording_system'),
  -- Mini Seminar Hall
  ('r0000003-0000-0000-0000-000000000002', 'projector'),
  ('r0000003-0000-0000-0000-000000000002', 'ac'),
  ('r0000003-0000-0000-0000-000000000002', 'mic_system'),
  -- Conference Room
  ('r0000003-0000-0000-0000-000000000003', 'projector'),
  ('r0000003-0000-0000-0000-000000000003', 'ac'),
  ('r0000003-0000-0000-0000-000000000003', 'camera')
ON CONFLICT DO NOTHING;

-- Hostel Rooms (type: 'ac'|'non_ac', sharing_type: 2|3)
INSERT INTO hostel_rooms (id, organization_id, room_number, floor, block, type, sharing_type, total_beds, occupied_beds, amenities, near_nurse_station, is_active) VALUES
  ('h0000001-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'A101', 1, 'Hostel Block Alpha', 'ac',     2, 2, 0, ARRAY['attached_bath','wifi'], false, true),
  ('h0000001-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'A102', 1, 'Hostel Block Alpha', 'non_ac', 2, 2, 0, ARRAY['attached_bath','wifi'],   false, true),
  ('h0000001-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'A201', 2, 'Hostel Block Alpha', 'non_ac', 3, 3, 0, ARRAY['common_bath','wifi'],     false, true),
  ('h0000001-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'A202', 2, 'Hostel Block Alpha', 'ac',     3, 3, 0, ARRAY['common_bath','wifi'],     false, true),
  ('h0000001-0000-0000-0000-000000000005', 'a1b2c3d4-0000-0000-0000-000000000001', 'B101', 1, 'Hostel Block Beta',  'ac',     2, 2, 0, ARRAY['attached_bath','wifi'], true,  true),
  ('h0000001-0000-0000-0000-000000000006', 'a1b2c3d4-0000-0000-0000-000000000001', 'B102', 1, 'Hostel Block Beta',  'non_ac', 2, 2, 0, ARRAY['attached_bath','wifi'],   false, true),
  ('h0000001-0000-0000-0000-000000000007', 'a1b2c3d4-0000-0000-0000-000000000001', 'B201', 2, 'Hostel Block Beta',  'non_ac', 3, 3, 0, ARRAY['common_bath','wifi'],     false, true),
  ('h0000001-0000-0000-0000-000000000008', 'a1b2c3d4-0000-0000-0000-000000000001', 'B202', 2, 'Hostel Block Beta',  'ac',     3, 3, 0, ARRAY['common_bath','wifi'],     true,  true)
ON CONFLICT (organization_id, room_number) DO NOTHING;

-- Beds (bed_number is TEXT, is_occupied boolean)
INSERT INTO beds (id, hostel_room_id, bed_number, is_occupied, near_nurse_station, near_window) VALUES
  -- A101 (2 beds)
  ('bed00001-0000-0000-0000-000000000001', 'h0000001-0000-0000-0000-000000000001', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000002', 'h0000001-0000-0000-0000-000000000001', '2', false, false, false),
  -- A102 (2 beds)
  ('bed00001-0000-0000-0000-000000000003', 'h0000001-0000-0000-0000-000000000002', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000004', 'h0000001-0000-0000-0000-000000000002', '2', false, false, false),
  -- A201 (3 beds)
  ('bed00001-0000-0000-0000-000000000005', 'h0000001-0000-0000-0000-000000000003', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000006', 'h0000001-0000-0000-0000-000000000003', '2', false, false, false),
  ('bed00001-0000-0000-0000-000000000007', 'h0000001-0000-0000-0000-000000000003', '3', false, false, false),
  -- A202 (3 beds)
  ('bed00001-0000-0000-0000-000000000008', 'h0000001-0000-0000-0000-000000000004', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000009', 'h0000001-0000-0000-0000-000000000004', '2', false, false, false),
  ('bed00001-0000-0000-0000-000000000010', 'h0000001-0000-0000-0000-000000000004', '3', false, false, false),
  -- B101 (2 beds, near nurse)
  ('bed00001-0000-0000-0000-000000000011', 'h0000001-0000-0000-0000-000000000005', '1', false, true,  true),
  ('bed00001-0000-0000-0000-000000000012', 'h0000001-0000-0000-0000-000000000005', '2', false, true,  false),
  -- B102 (2 beds)
  ('bed00001-0000-0000-0000-000000000013', 'h0000001-0000-0000-0000-000000000006', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000014', 'h0000001-0000-0000-0000-000000000006', '2', false, false, false),
  -- B201 (3 beds)
  ('bed00001-0000-0000-0000-000000000015', 'h0000001-0000-0000-0000-000000000007', '1', false, false, true),
  ('bed00001-0000-0000-0000-000000000016', 'h0000001-0000-0000-0000-000000000007', '2', false, false, false),
  ('bed00001-0000-0000-0000-000000000017', 'h0000001-0000-0000-0000-000000000007', '3', false, false, false),
  -- B202 (3 beds, near nurse)
  ('bed00001-0000-0000-0000-000000000018', 'h0000001-0000-0000-0000-000000000008', '1', false, true,  true),
  ('bed00001-0000-0000-0000-000000000019', 'h0000001-0000-0000-0000-000000000008', '2', false, true,  false),
  ('bed00001-0000-0000-0000-000000000020', 'h0000001-0000-0000-0000-000000000008', '3', false, false, false)
ON CONFLICT (hostel_room_id, bed_number) DO NOTHING;

-- Lodge Rooms (type: 'ac'|'non_ac', sharing_type: 2|3|4, food_option required)
INSERT INTO lodge_rooms (id, organization_id, room_number, floor, type, sharing_type, food_option, has_balcony, has_ventilation, total_beds, price_per_bed, price_with_food, amenities, is_active) VALUES
  ('lg000001-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000001', 'L101', 1, 'ac',     2, 'with_food',    false, true,  2, 1200.00, 1500.00, ARRAY['wifi','tv','attached_bath'], true),
  ('lg000001-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000001', 'L102', 1, 'ac',     2, 'without_food', false, true,  2, 1000.00, NULL,    ARRAY['wifi','tv','attached_bath'], true),
  ('lg000001-0000-0000-0000-000000000003', 'a1b2c3d4-0000-0000-0000-000000000001', 'L201', 2, 'ac',     3, 'with_food',    true,  true,  3, 1400.00, 1700.00, ARRAY['wifi','tv','attached_bath','balcony'], true),
  ('lg000001-0000-0000-0000-000000000004', 'a1b2c3d4-0000-0000-0000-000000000001', 'L202', 2, 'non_ac', 3, 'without_food', false, true,  3, 700.00,  NULL,    ARRAY['wifi','attached_bath'], true),
  ('lg000001-0000-0000-0000-000000000005', 'a1b2c3d4-0000-0000-0000-000000000001', 'L301', 3, 'ac',     4, 'with_food',    true,  true,  4, 1800.00, 2100.00, ARRAY['wifi','tv','attached_bath','balcony','living_area'], true)
ON CONFLICT (organization_id, room_number) DO NOTHING;
