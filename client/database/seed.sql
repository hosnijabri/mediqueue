-- ============================================================================
-- MEDIQUEUE - Seed Data
-- Demo data matching the frontend demo.js
-- ============================================================================

-- ============================================================================
-- DEPARTMENTS
-- ============================================================================

INSERT INTO departments (id, slug, name_en, name_ar, description_en, description_ar, icon, color, doctor_count, sort_order) VALUES
('11111111-1111-1111-1111-111111111111', 'cardiology', 'Cardiology', 'أمراض القلب', 'Heart and cardiovascular system specialists.', 'متخصصون في القلب والجهاز الوعائي الدموي.', 'Heart', 'rose', 4, 1),
('22222222-2222-2222-2222-222222222222', 'dermatology', 'Dermatology', 'الأمراض الجلدية', 'Skin, hair, and nail conditions and treatments.', 'أمراض وعلاجات الجلد والشعر والأظافر.', 'Sparkles', 'amber', 3, 2),
('33333333-3333-3333-3333-333333333333', 'neurology', 'Neurology', 'طب الأعصاب', 'Brain, spine, and nervous system disorders.', 'اضطرابات الدماغ والعمود الفقري والجهاز العصبي.', 'Brain', 'violet', 3, 3),
('44444444-4444-4444-4444-444444444444', 'orthopedics', 'Orthopedics', 'جراحة العظام', 'Bones, joints, muscles, and related injuries.', 'العظام والمفاصل والعضلات والإصابات المرتبطة بها.', 'Bone', 'blue', 4, 4),
('55555555-5555-5555-5555-555555555555', 'pediatrics', 'Pediatrics', 'طب الأطفال', 'Medical care for infants, children, and adolescents.', 'الرعاية الطبية للرضع والأطفال والمراهقين.', 'Baby', 'green', 5, 5),
('66666666-6666-6666-6666-666666666666', 'ophthalmology', 'Ophthalmology', 'طب العيون', 'Eye health, vision correction, and eye surgery.', 'صحة العيون وتصحيح البصر وجراحات العيون.', 'Eye', 'cyan', 3, 6),
('77777777-7777-7777-7777-777777777777', 'general', 'General Medicine', 'الطب العام', 'Primary care and general health consultations.', 'الرعاية الأولية والاستشارات الصحية العامة.', 'Stethoscope', 'teal', 6, 7),
('88888888-8888-8888-8888-888888888888', 'radiology', 'Radiology', 'الأشعة', 'Medical imaging, X-rays, MRI, and CT scans.', 'التصوير الطبي والأشعة السينية والرنين المغناطيسي والتصوير المقطعي.', 'ScanLine', 'indigo', 2, 8);
-- ============================================================================
-- DOCTORS
-- ============================================================================

INSERT INTO doctors (id, department_id, name_en, name_ar, specialization_en, specialization_ar, experience_years, avatar_url, bio_en, bio_ar, is_available, patients_today, rating, email, phone) VALUES
-- Cardiology
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '11111111-1111-1111-1111-111111111111', 'Dr. Ahmed Al-Rashid', 'د. أحمد الرشيد', 'Interventional Cardiologist', 'طبيب قلب تداخلي', 14, null, 'Expert in coronary interventions, structural heart disease, and complex angioplasty.', 'خبير في التدخلات التاجية وأمراض القلب الهيكلية وتوسيع الشرايين المعقد.', true, 8, 4.9, 'ahmed.rashid@mediqueue.tn', '+216 71 123 456'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '11111111-1111-1111-1111-111111111111', 'Dr. Fatma Ben Ali', 'د. فاطمة بن علي', 'Cardiac Electrophysiologist', 'اختصاصي فيزيولوجيا القلب', 12, null, 'Specialist in arrhythmia management, pacemaker implantation, and ablation procedures.', 'متخصصة في إدارة اضطرابات النظم وزراعة أجهزة تنظيم ضربات القلب وإجراءات الاستئصال.', true, 6, 4.8, 'fatma.benali@mediqueue.tn', '+216 71 123 457'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', '11111111-1111-1111-1111-111111111111', 'Dr. Mohamed Trabelsi', 'د. محمد الطرابلسي', 'Heart Failure Specialist', 'اختصاصي فشل القلب', 10, null, 'Focus on advanced heart failure therapies, mechanical circulatory support, and transplant evaluation.', 'يركز على علاجات فشل القلب المتقدمة والدعم الميكانيكي للدورة الدموية وتقييم الزرع.', true, 7, 4.7, 'mohamed.trabelsi@mediqueue.tn', '+216 71 123 458'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', '11111111-1111-1111-1111-111111111111', 'Dr. Leila Mzoughi', 'د. ليلى مزغني', 'Preventive Cardiologist', 'طبيبة قلب وقائية', 9, null, 'Dedicated to cardiovascular risk assessment, lipid management, and lifestyle modification.', 'مكرسة لتقييم مخاطر القلب والأوعية الدموية وإدارة الدهون وتعديل نمط الحياة.', true, 5, 4.9, 'leila.mzoughi@mediqueue.tn', '+216 71 123 459'),

-- Dermatology
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '22222222-2222-2222-2222-222222222222', 'Dr. Karim Jlassi', 'د. كريم الجلاصي', 'Dermatologist & Cosmetologist', 'طبيب جلدية وتجميل', 8, null, 'Specialist in acne, eczema, psoriasis, and cosmetic dermatology procedures.', 'متخصص في حب الشباب والأكزيما والصدفية وإجراءات الجلدية التجميلية.', true, 12, 4.7, 'karim.jlassi@mediqueue.tn', '+216 71 234 567'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', '22222222-2222-2222-2222-222222222222', 'Dr. Yasmine Trabelsi', 'د. ياسمين الطرابلسي', 'Pediatric Dermatologist', 'طبيبة جلدية أطفال', 7, null, 'Focused on skin conditions affecting infants and children.', 'متخصصة في أمراض الجلد التي تصيب الرضع والأطفال.', true, 9, 4.9, 'yasmine.trabelsi@mediqueue.tn', '+216 71 234 568'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', '22222222-2222-2222-2222-222222222222', 'Dr. Sami Bouaziz', 'د. سامي بوعزيز', 'Dermatologic Surgeon', 'جراح جلدية', 11, null, 'Expert in Mohs surgery, skin cancer treatment, and reconstructive procedures.', 'خبير في جراحة موهس وعلاج سرطان الجلد والإجراءات الترميمية.', true, 8, 4.8, 'sami.bouaziz@mediqueue.tn', '+216 71 234 569'),

-- Neurology
('cccccccc-cccc-cccc-cccc-cccccccccc1', '33333333-3333-3333-3333-333333333333', 'Dr. Karim Mansour', 'د. كريم منصور', 'Neurologist', 'طبيب أعصاب', 16, null, 'Expert in epilepsy, stroke management, and neurodegenerative diseases.', 'خبير في الصرع وإدارة السكتة الدماغية والأمراض التنكسية العصبية.', true, 7, 4.9, 'karim.mansour@mediqueue.tn', '+216 71 345 678'),
('cccccccc-cccc-cccc-cccc-cccccccccc2', '33333333-3333-3333-3333-333333333333', 'Dr. Amina Khelifi', 'د. أمينة خليفي', 'Neurophysiologist', 'اختصاصي فيزيولوجيا عصبية', 13, null, 'Specialist in EMG, nerve conduction studies, and neuromuscular disorders.', 'متخصصة في تخطيط كهربية العضل ودراسات توصيل العصب واضطرابات العضلات العصبية.', true, 6, 4.8, 'amina.khelifi@mediqueue.tn', '+216 71 345 679'),
('cccccccc-cccc-cccc-cccc-cccccccccc3', '33333333-3333-3333-3333-333333333333', 'Dr. Hichem Ben Salem', 'د. هشام بن سالم', 'Stroke Neurologist', 'اختصاصي سكتة دماغية', 11, null, 'Focused on acute stroke intervention, thrombolysis, and stroke prevention.', 'يركز على التدخل في السكتة الدماغية الحادة والتخثر والوقاية من السكتة.', true, 5, 4.7, 'hichem.bensalem@mediqueue.tn', '+216 71 345 680'),

-- ============================================================================
-- DOCTOR SCHEDULES (Weekly recurring)
-- ============================================================================

-- Dr. Ahmed Al-Rashid (Cardiology) - Mon, Wed, Fri 9:00-14:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 1, '09:00', '14:00'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 3, '09:00', '14:00'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 5, '09:00', '14:00');

-- Dr. Fatma Ben Ali (Cardiology) - Tue, Thu 10:00-15:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 2, '10:00', '15:00'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 4, '10:00', '15:00');

-- Dr. Karim Jlassi (Dermatology) - Mon, Tue, Thu 9:00-13:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 1, '09:00', '13:00'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 2, '09:00', '13:00'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 4, '09:00', '13:00');

-- Dr. Yasmine Trabelsi (Dermatology) - Wed, Fri 10:00-14:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 3, '10:00', '14:00'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 5, '10:00', '14:00');

-- Dr. Karim Mansour (Neurology) - Mon, Wed 8:30-12:30
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('cccccccc-cccc-cccc-cccc-cccccccccc1', 1, '08:30', '12:30'),
('cccccccc-cccc-cccc-cccc-cccccccccc1', 3, '08:30', '12:30');

-- Dr. Sara Bouaziz (General) - Mon-Fri 8:00-14:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('dddddddd-dddd-dddd-dddd-dddddddddd1', 1, '08:00', '14:00'),
('dddddddd-dddd-dddd-dddd-dddddddddd1', 2, '08:00', '14:00'),
('dddddddd-dddd-dddd-dddd-dddddddddd1', 3, '08:00', '14:00'),
('dddddddd-dddd-dddd-dddd-dddddddddd1', 4, '08:00', '14:00'),
('dddddddd-dddd-dddd-dddd-dddddddddd1', 5, '08:00', '14:00');

-- Dr. Youssef Amara (Pediatrics) - Tue, Thu, Sat 9:00-13:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee1', 2, '09:00', '13:00'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee1', 4, '09:00', '13:00'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee1', 6, '09:00', '13:00');

-- Dr. Nour El-Din Hassan (Orthopedics) - Mon, Wed 10:00-15:00
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES
('ffffffff-ffff-ffff-ffff-ffffffffffff1', 1, '10:00', '15:00'),
('ffffffff-ffff-ffff-ffff-ffffffffffff1', 3, '10:00', '15:00');

-- ============================================================================
-- HOSPITAL STATISTICS
-- ============================================================================

INSERT INTO hospital_stats (stat_key, stat_value, label_en, label_ar, is_public) VALUES
('patients', '12,400+', 'Patients Served', 'المرضى المخدومين', true),
('doctors', '48', 'Expert Doctors', 'الأطباء الخبراء', true),
('departments', '12', 'Departments', 'الأقسام', true),
('avg_wait', '18', 'Avg Wait Time (min)', 'متوسط وقت الانتظار (دقيقة)', true),
('satisfaction', '98%', 'Patient Satisfaction', 'رضا المرضى', true),
('emergency_response', '5', 'Emergency Response (min)', 'استجابة الطوارئ (دقيقة)', true);

-- ============================================================================
-- SYSTEM SETTINGS
-- ============================================================================

INSERT INTO system_settings (setting_key, setting_value, description, is_public) VALUES
('hospital_name', '{"en": "Mediqueue Medical Center", "ar": "مركز ميديكيو الطبي"}', 'Hospital name in both languages', true),
('hospital_address', '{"en": "123 Avenue Habib Bourguiba, Tunis 1000, Tunisia", "ar": "123 نهج الحبيب بورقيبة، تونس 1000، تونس"}', 'Hospital address', true),
('hospital_phone', '"+216 71 000 000"', 'Main hospital phone number', true),
('hospital_email', '"info@mediqueue.tn"', 'Main hospital email', true),
('working_hours', '{"en": "Mon-Fri: 8:00-20:00, Sat: 8:00-14:00", "ar": "الاثنين-الجمعة: 8:00-20:00، السبت: 8:00-14:00"}', 'Working hours', true),
('timezone', '"Africa/Tunis"', 'Hospital timezone', false),
('default_appointment_duration', '30', 'Default appointment duration in minutes', false),
('max_advance_booking_days', '60', 'Maximum days in advance for booking', false),
('queue_ticket_prefix', '"Q"', 'Prefix for queue ticket numbers', false),
('languages', '["en", "ar"]', 'Supported languages', true),
('currency', '"TND"', 'Currency code', true),
('date_format', '{"en": "MM/DD/YYYY", "ar": "DD/MM/YYYY"}', 'Date format per language', false),
('time_format', '"24h"', 'Time format (12h/24h)', false);
-- General Medicine
('dddddddd-dddd-dddd-dddd-dddddddddd1', '77777777-7777-7777-7777-777777777777', 'Dr. Sara Bouaziz', 'د. سارة بوعزيز', 'General Practitioner', 'طبيبة عامة', 5, null, 'Primary care physician focusing on preventive medicine and chronic disease management.', 'طبيبة رعاية أولية تركز على الطب الوقائي وإدارة الأمراض المزمنة.', true, 15, 4.6, 'sara.bouaziz@mediqueue.tn', '+216 71 456 789'),

-- Pediatrics
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee1', '55555555-5555-5555-5555-555555555555', 'Dr. Youssef Amara', 'د. يوسف عمارة', 'Pediatrician', 'طبيب أطفال', 11, null, 'Caring for children from newborn through adolescence with a gentle approach.', 'يرعى الأطفال من الولادة حتى المراهقة بأسلوب لطيف.', true, 10, 4.8, 'youssef.amara@mediqueue.tn', '+216 71 567 890'),

-- Orthopedics
('ffffffff-ffff-ffff-ffff-ffffffffffff1', '44444444-4444-4444-4444-444444444444', 'Dr. Nour El-Din Hassan', 'د. نور الدين حسن', 'Orthopedic Surgeon', 'جراح عظام', 13, null, 'Specialist in joint replacement, sports injuries, and spinal disorders.', 'متخصص في استبدال المفاصل وإصابات الرياضة واضطرابات العمود الفقري.', false, 5, 4.7, 'nour.hassan@mediqueue.tn', '+216 71 678 901');