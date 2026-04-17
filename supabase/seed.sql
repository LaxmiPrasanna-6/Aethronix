-- Seed doctors — one per department
INSERT INTO doctors (id, name, department) VALUES
  ('D001', 'Dr. Sharma',  'Cardiology'),
  ('D002', 'Dr. Iyer',    'Gynecology'),
  ('D003', 'Dr. Patel',   'Orthopedics'),
  ('D004', 'Dr. Khan',    'General Medicine'),
  ('D005', 'Dr. Mehta',   'Neurology'),
  ('D006', 'Dr. Rao',     'Pediatrics')
ON CONFLICT (id) DO NOTHING;

-- Rooms: 3 of each tier
INSERT INTO resources (id, type, room_type, label) VALUES
  ('R-GEN-1','room','general','General Ward 1'),
  ('R-GEN-2','room','general','General Ward 2'),
  ('R-GEN-3','room','general','General Ward 3'),
  ('R-SEM-1','room','semi_private','Semi-Private 1'),
  ('R-SEM-2','room','semi_private','Semi-Private 2'),
  ('R-SEM-3','room','semi_private','Semi-Private 3'),
  ('R-PRI-1','room','private','Private 1'),
  ('R-PRI-2','room','private','Private 2'),
  ('R-PRI-3','room','private','Private 3'),
  ('R-DEL-1','room','deluxe','Deluxe 1'),
  ('R-DEL-2','room','deluxe','Deluxe 2'),
  ('R-DEL-3','room','deluxe','Deluxe 3')
ON CONFLICT (id) DO NOTHING;

-- ICU beds
INSERT INTO resources (id, type, label) VALUES
  ('ICU-1','icu','ICU 1'),
  ('ICU-2','icu','ICU 2'),
  ('ICU-3','icu','ICU 3')
ON CONFLICT (id) DO NOTHING;

-- Labs
INSERT INTO resources (id, type, label) VALUES
  ('LAB-1','lab','Lab 1'),
  ('LAB-2','lab','Lab 2')
ON CONFLICT (id) DO NOTHING;

-- Equipment
INSERT INTO resources (id, type, label) VALUES
  ('EQ-MRI','equipment','MRI Machine'),
  ('EQ-CT','equipment','CT Scanner'),
  ('EQ-VENT','equipment','Ventilator')
ON CONFLICT (id) DO NOTHING;

-- Patients — mix of conditions, statuses, and room preferences
INSERT INTO patients (id, name, age, symptoms, department, condition, status, room_preference, room_preference_status, assigned_doctor_id) VALUES
  ('P001','Ananya Gupta',     34,'Chest pain, shortness of breath','Cardiology',      'serious', 'testing',        'private',      'confirmed',  'D001'),
  ('P002','Rahul Verma',      52,'Severe headache, blurred vision','Neurology',       'critical','icu_assigned',   'deluxe',       'overridden', 'D005'),
  ('P003','Priya Nair',       28,'Abdominal pain, nausea',         'Gynecology',      'normal',  'evaluated',      'semi_private', 'confirmed',  'D002'),
  ('P004','Aditya Singh',     7, 'High fever, cough',              'Pediatrics',      'normal',  'room_confirmed', 'general',      'confirmed',  'D006'),
  ('P005','Meera Pillai',     61,'Fractured hip after fall',       'Orthopedics',     'serious', 'admitted',       'private',      'confirmed',  'D003'),
  ('P006','Vikram Desai',     45,'Fatigue, dizziness',             'General Medicine','normal',  'registered',     'general',      'pending',    NULL),
  ('P007','Neha Joshi',       39,'Irregular heartbeat',            'Cardiology',      'serious', 'escalated',      'private',      'waitlisted', 'D001'),
  ('P008','Arjun Kapoor',     23,'Road accident, multiple injuries','Orthopedics',    'critical','icu_assigned',   'deluxe',       'overridden', 'D003'),
  ('P009','Sneha Reddy',      30,'Routine prenatal check',         'Gynecology',      'normal',  'evaluated',      'semi_private', 'confirmed',  'D002'),
  ('P010','Karthik Menon',    58,'Stroke symptoms',                'Neurology',       'critical','testing',        'deluxe',       'pending',    'D005')
ON CONFLICT (id) DO NOTHING;

-- Tests — scheduled, ongoing, and completed across patients
INSERT INTO tests (id, patient_id, test_type, lab, scheduled_time, priority, status) VALUES
  ('T001','P001','ECG',       'LAB-1', NOW() - INTERVAL '30 minutes', 'urgent', 'completed'),
  ('T002','P001','Blood Test','LAB-2', NOW() + INTERVAL '15 minutes', 'urgent', 'ongoing'),
  ('T003','P002','CT Scan',   'LAB-1', NOW() - INTERVAL '1 hour',     'urgent', 'completed'),
  ('T004','P002','MRI',       'LAB-1', NOW() + INTERVAL '45 minutes', 'urgent', 'scheduled'),
  ('T005','P003','Blood Test','LAB-2', NOW() + INTERVAL '2 hours',    'normal', 'scheduled'),
  ('T006','P007','ECG',       'LAB-1', NOW() + INTERVAL '20 minutes', 'urgent', 'scheduled'),
  ('T007','P010','CT Scan',   'LAB-1', NOW() + INTERVAL '10 minutes', 'urgent', 'ongoing'),
  ('T008','P005','Blood Test','LAB-2', NOW() - INTERVAL '2 hours',    'normal', 'completed'),
  ('T009','P004','Blood Test','LAB-2', NOW() + INTERVAL '90 minutes', 'normal', 'scheduled')
ON CONFLICT (id) DO NOTHING;

-- Bookings — link patients to resources (rooms/ICU/equipment)
INSERT INTO bookings (id, patient_id, resource_id, scheduled_time, status, priority, override_reason, reassigned_from) VALUES
  ('B001','P001','R-PRI-1', NOW() + INTERVAL '1 hour',    'active',    'high',      NULL,                                   NULL),
  ('B002','P002','ICU-1',   NOW() - INTERVAL '30 minutes','active',    'emergency', 'Critical neuro case — ICU required',   NULL),
  ('B003','P003','R-SEM-1', NOW() + INTERVAL '2 hours',   'active',    'medium',    NULL,                                   NULL),
  ('B004','P004','R-GEN-1', NOW() + INTERVAL '30 minutes','active',    'low',       NULL,                                   NULL),
  ('B005','P005','R-PRI-2', NOW() - INTERVAL '4 hours',   'active',    'high',      NULL,                                   NULL),
  ('B006','P008','ICU-2',   NOW() - INTERVAL '15 minutes','active',    'emergency', 'Trauma — deluxe overridden to ICU',    'R-DEL-1'),
  ('B007','P009','R-SEM-2', NOW() + INTERVAL '3 hours',   'active',    'low',       NULL,                                   NULL),
  ('B008','P010','EQ-CT',   NOW() + INTERVAL '10 minutes','active',    'emergency', NULL,                                   NULL),
  ('B009','P007','R-PRI-3', NOW() + INTERVAL '1 hour',    'overridden','high',      'Escalated — awaiting ICU transfer',    NULL)
ON CONFLICT (id) DO NOTHING;

-- Mark booked resources as occupied/reserved to match bookings
UPDATE resources SET status = 'occupied', current_priority = 'emergency' WHERE id IN ('ICU-1','ICU-2');
UPDATE resources SET status = 'occupied', current_priority = 'high'      WHERE id IN ('R-PRI-1','R-PRI-2');
UPDATE resources SET status = 'occupied', current_priority = 'medium'    WHERE id IN ('R-SEM-1');
UPDATE resources SET status = 'occupied', current_priority = 'low'       WHERE id IN ('R-GEN-1','R-SEM-2');
UPDATE resources SET status = 'reserved', current_priority = 'emergency' WHERE id = 'EQ-CT';

-- Display board feed — what's shown on the public status screens
INSERT INTO display_data (id, patient_id, task, location, scheduled_time, status, is_emergency) VALUES
  ('DD001','P001','ECG',                'LAB-1',  NOW() - INTERVAL '30 minutes', 'completed', FALSE),
  ('DD002','P001','Blood Test',         'LAB-2',  NOW() + INTERVAL '15 minutes', 'ongoing',   FALSE),
  ('DD003','P002','CT Scan',            'LAB-1',  NOW() - INTERVAL '1 hour',     'completed', TRUE),
  ('DD004','P002','ICU Admission',      'ICU-1',  NOW() - INTERVAL '30 minutes', 'admitted',  TRUE),
  ('DD005','P003','Consultation',       'R-SEM-1',NOW() + INTERVAL '2 hours',    'waiting',   FALSE),
  ('DD006','P004','Room Assignment',    'R-GEN-1',NOW() + INTERVAL '30 minutes', 'confirmed', FALSE),
  ('DD007','P005','Post-op Recovery',   'R-PRI-2',NOW() - INTERVAL '4 hours',    'admitted',  FALSE),
  ('DD008','P007','Awaiting ICU',       'R-PRI-3',NOW() + INTERVAL '1 hour',     'escalated', TRUE),
  ('DD009','P008','Emergency ICU',      'ICU-2',  NOW() - INTERVAL '15 minutes', 'admitted',  TRUE),
  ('DD010','P010','CT Scan (Priority)', 'EQ-CT',  NOW() + INTERVAL '10 minutes', 'ongoing',   TRUE)
ON CONFLICT (id) DO NOTHING;

-- Patients — mix of conditions, statuses, and room preferences
INSERT INTO patients (id, name, age, symptoms, department, condition, status, room_preference, room_preference_status, assigned_doctor_id) VALUES
  ('P001','Ananya Gupta',     34,'Chest pain, shortness of breath','Cardiology',      'serious', 'testing',        'private',      'confirmed',  'D001'),
  ('P002','Rahul Verma',      52,'Severe headache, blurred vision','Neurology',       'critical','icu_assigned',   'deluxe',       'overridden', 'D005'),
  ('P003','Priya Nair',       28,'Abdominal pain, nausea',         'Gynecology',      'normal',  'evaluated',      'semi_private', 'confirmed',  'D002'),
  ('P004','Aditya Singh',     7, 'High fever, cough',              'Pediatrics',      'normal',  'room_confirmed', 'general',      'confirmed',  'D006'),
  ('P005','Meera Pillai',     61,'Fractured hip after fall',       'Orthopedics',     'serious', 'admitted',       'private',      'confirmed',  'D003'),
  ('P006','Vikram Desai',     45,'Fatigue, dizziness',             'General Medicine','normal',  'registered',     'general',      'pending',    NULL),
  ('P007','Neha Joshi',       39,'Irregular heartbeat',            'Cardiology',      'serious', 'escalated',      'private',      'waitlisted', 'D001'),
  ('P008','Arjun Kapoor',     23,'Road accident, multiple injuries','Orthopedics',    'critical','icu_assigned',   'deluxe',       'overridden', 'D003'),
  ('P009','Sneha Reddy',      30,'Routine prenatal check',         'Gynecology',      'normal',  'evaluated',      'semi_private', 'confirmed',  'D002'),
  ('P010','Karthik Menon',    58,'Stroke symptoms',                'Neurology',       'critical','testing',        'deluxe',       'pending',    'D005')
ON CONFLICT (id) DO NOTHING;

-- Tests — scheduled, ongoing, and completed across patients
INSERT INTO tests (id, patient_id, test_type, lab, scheduled_time, priority, status) VALUES
  ('T001','P001','ECG',       'LAB-1', NOW() - INTERVAL '30 minutes', 'urgent', 'completed'),
  ('T002','P001','Blood Test','LAB-2', NOW() + INTERVAL '15 minutes', 'urgent', 'ongoing'),
  ('T003','P002','CT Scan',   'LAB-1', NOW() - INTERVAL '1 hour',     'urgent', 'completed'),
  ('T004','P002','MRI',       'LAB-1', NOW() + INTERVAL '45 minutes', 'urgent', 'scheduled'),
  ('T005','P003','Blood Test','LAB-2', NOW() + INTERVAL '2 hours',    'normal', 'scheduled'),
  ('T006','P007','ECG',       'LAB-1', NOW() + INTERVAL '20 minutes', 'urgent', 'scheduled'),
  ('T007','P010','CT Scan',   'LAB-1', NOW() + INTERVAL '10 minutes', 'urgent', 'ongoing'),
  ('T008','P005','Blood Test','LAB-2', NOW() - INTERVAL '2 hours',    'normal', 'completed'),
  ('T009','P004','Blood Test','LAB-2', NOW() + INTERVAL '90 minutes', 'normal', 'scheduled')
ON CONFLICT (id) DO NOTHING;

-- Bookings — link patients to resources (rooms/ICU/equipment)
INSERT INTO bookings (id, patient_id, resource_id, scheduled_time, status, priority, override_reason, reassigned_from) VALUES
  ('B001','P001','R-PRI-1', NOW() + INTERVAL '1 hour',    'active',    'high',      NULL,                                   NULL),
  ('B002','P002','ICU-1',   NOW() - INTERVAL '30 minutes','active',    'emergency', 'Critical neuro case — ICU required',   NULL),
  ('B003','P003','R-SEM-1', NOW() + INTERVAL '2 hours',   'active',    'medium',    NULL,                                   NULL),
  ('B004','P004','R-GEN-1', NOW() + INTERVAL '30 minutes','active',    'low',       NULL,                                   NULL),
  ('B005','P005','R-PRI-2', NOW() - INTERVAL '4 hours',   'active',    'high',      NULL,                                   NULL),
  ('B006','P008','ICU-2',   NOW() - INTERVAL '15 minutes','active',    'emergency', 'Trauma — deluxe overridden to ICU',    'R-DEL-1'),
  ('B007','P009','R-SEM-2', NOW() + INTERVAL '3 hours',   'active',    'low',       NULL,                                   NULL),
  ('B008','P010','EQ-CT',   NOW() + INTERVAL '10 minutes','active',    'emergency', NULL,                                   NULL),
  ('B009','P007','R-PRI-3', NOW() + INTERVAL '1 hour',    'overridden','high',      'Escalated — awaiting ICU transfer',    NULL)
ON CONFLICT (id) DO NOTHING;

-- Mark booked resources as occupied/reserved to match bookings
UPDATE resources SET status = 'occupied', current_priority = 'emergency' WHERE id IN ('ICU-1','ICU-2');
UPDATE resources SET status = 'occupied', current_priority = 'high'      WHERE id IN ('R-PRI-1','R-PRI-2');
UPDATE resources SET status = 'occupied', current_priority = 'medium'    WHERE id IN ('R-SEM-1');
UPDATE resources SET status = 'occupied', current_priority = 'low'       WHERE id IN ('R-GEN-1','R-SEM-2');
UPDATE resources SET status = 'reserved', current_priority = 'emergency' WHERE id = 'EQ-CT';

-- Display board feed — what's shown on the public status screens
INSERT INTO display_data (id, patient_id, task, location, scheduled_time, status, is_emergency) VALUES
  ('DD001','P001','ECG',                'LAB-1',  NOW() - INTERVAL '30 minutes', 'completed', FALSE),
  ('DD002','P001','Blood Test',         'LAB-2',  NOW() + INTERVAL '15 minutes', 'ongoing',   FALSE),
  ('DD003','P002','CT Scan',            'LAB-1',  NOW() - INTERVAL '1 hour',     'completed', TRUE),
  ('DD004','P002','ICU Admission',      'ICU-1',  NOW() - INTERVAL '30 minutes', 'admitted',  TRUE),
  ('DD005','P003','Consultation',       'R-SEM-1',NOW() + INTERVAL '2 hours',    'waiting',   FALSE),
  ('DD006','P004','Room Assignment',    'R-GEN-1',NOW() + INTERVAL '30 minutes', 'confirmed', FALSE),
  ('DD007','P005','Post-op Recovery',   'R-PRI-2',NOW() - INTERVAL '4 hours',    'admitted',  FALSE),
  ('DD008','P007','Awaiting ICU',       'R-PRI-3',NOW() + INTERVAL '1 hour',     'escalated', TRUE),
  ('DD009','P008','Emergency ICU',      'ICU-2',  NOW() - INTERVAL '15 minutes', 'admitted',  TRUE),
  ('DD010','P010','CT Scan (Priority)', 'EQ-CT',  NOW() + INTERVAL '10 minutes', 'ongoing',   TRUE)
ON CONFLICT (id) DO NOTHING;