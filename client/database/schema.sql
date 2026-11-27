-- ============================================================================
-- MEDIQUEUE - PostgreSQL Database Schema
-- Medical Queue Management System
-- ============================================================================

-- Enable UUID extension for secure IDs
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUMS
-- ============================================================================

CREATE TYPE ticket_status AS ENUM (
    'waiting', 'called', 'in_progress', 'completed', 'cancelled', 'no_show'
);

CREATE TYPE appointment_status AS ENUM (
    'scheduled', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'
);

CREATE TYPE user_role AS ENUM (
    'patient', 'doctor', 'nurse', 'admin', 'receptionist'
);

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- Departments table with multilingual support
CREATE TABLE departments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug            VARCHAR(50) UNIQUE NOT NULL,
    name_en         VARCHAR(100) NOT NULL,
    name_ar         VARCHAR(100) NOT NULL,
    description_en  TEXT,
    description_ar  TEXT,
    icon            VARCHAR(50),
    color           VARCHAR(20),
    doctor_count    INTEGER DEFAULT 0,
    is_active       BOOLEAN DEFAULT true,
    sort_order      INTEGER DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Doctors table
CREATE TABLE doctors (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    department_id   UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    name_en         VARCHAR(150) NOT NULL,
    name_ar         VARCHAR(150) NOT NULL,
    specialization_en VARCHAR(150) NOT NULL,
    specialization_ar VARCHAR(150) NOT NULL,
    experience_years INTEGER DEFAULT 0,
    avatar_url      VARCHAR(500),
    bio_en          TEXT,
    bio_ar          TEXT,
    is_available    BOOLEAN DEFAULT true,
    patients_today  INTEGER DEFAULT 0,
    rating          DECIMAL(3,2) DEFAULT 0.00,
    email           VARCHAR(255) UNIQUE,
    phone           VARCHAR(50),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Doctor schedules (weekly recurring)
CREATE TABLE doctor_schedules (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    doctor_id       UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week     INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(doctor_id, day_of_week, start_time)
);

-- Doctor time-off / exceptions
CREATE TABLE doctor_time_off (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    doctor_id       UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    reason          VARCHAR(255),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Patients table
CREATE TABLE patients (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    national_id     VARCHAR(20) UNIQUE,
    full_name_en    VARCHAR(150) NOT NULL,
    full_name_ar    VARCHAR(150),
    phone           VARCHAR(50) NOT NULL,
    email           VARCHAR(255),
    date_of_birth   DATE,
    gender          VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    address         TEXT,
    emergency_contact_name VARCHAR(150),
    emergency_contact_phone VARCHAR(50),
    blood_type      VARCHAR(5),
    allergies       TEXT,
    medical_history TEXT,
    preferred_language VARCHAR(2) DEFAULT 'en' CHECK (preferred_language IN ('en', 'ar')),
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Add authentication columns to patients table
ALTER TABLE patients ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'PATIENT' CHECK (role IN ('PATIENT', 'DOCTOR', 'ADMIN', 'RECEPTIONIST'));
ALTER TABLE patients ALTER COLUMN email SET NOT NULL;
ALTER TABLE patients ALTER COLUMN email TYPE VARCHAR(255);
CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_email_unique ON patients(email);
-- Appointments table (scheduled appointments)
CREATE TABLE appointments (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id           UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    department_id       UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    appointment_date    DATE NOT NULL,
    appointment_time    TIME NOT NULL,
    duration_minutes    INTEGER DEFAULT 30,
    status              appointment_status DEFAULT 'scheduled',
    notes               TEXT,
    cancellation_reason TEXT,
    checked_in_at       TIMESTAMPTZ,
    completed_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_doctor_slot UNIQUE (doctor_id, appointment_date, appointment_time)
);

-- Queue tickets (walk-in / same-day queue)
CREATE TABLE queue_tickets (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number   INTEGER NOT NULL,
    patient_id      UUID REFERENCES patients(id) ON DELETE SET NULL,
    doctor_id       UUID REFERENCES doctors(id) ON DELETE SET NULL,
    department_id   UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    status          ticket_status DEFAULT 'waiting',
    priority        INTEGER DEFAULT 0,
    estimated_wait  INTEGER DEFAULT 0,
    called_at       TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Sequence for ticket numbers (resets daily)
CREATE SEQUENCE daily_ticket_sequence START 1;

-- Hospital statistics / configuration
CREATE TABLE hospital_stats (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stat_key        VARCHAR(50) UNIQUE NOT NULL,
    stat_value      VARCHAR(100) NOT NULL,
    label_en        VARCHAR(100),
    label_ar        VARCHAR(100),
    description_en  TEXT,
    description_ar  TEXT,
    is_public       BOOLEAN DEFAULT true,
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- System settings
CREATE TABLE system_settings (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    setting_key     VARCHAR(100) UNIQUE NOT NULL,
    setting_value   JSONB NOT NULL,
    description     TEXT,
    is_public       BOOLEAN DEFAULT false,
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Audit log for important changes
CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    table_name      VARCHAR(100) NOT NULL,
    record_id       UUID NOT NULL,
    action          VARCHAR(20) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_values      JSONB,
    new_values      JSONB,
    changed_by      UUID,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX idx_departments_slug ON departments(slug);
CREATE INDEX idx_departments_active ON departments(is_active) WHERE is_active = true;

-- ============================================================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_departments_updated_at BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_doctors_updated_at BEFORE UPDATE ON doctors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_patients_updated_at BEFORE UPDATE ON patients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_queue_tickets_updated_at BEFORE UPDATE ON queue_tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Get next ticket number for today
CREATE OR REPLACE FUNCTION get_next_ticket_number(p_department_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_next_num INTEGER;
BEGIN
    SELECT COALESCE(MAX(ticket_number), 0) + 1
    INTO v_next_num
    FROM queue_tickets
    WHERE department_id = p_department_id
      AND created_at::date = CURRENT_DATE;
    RETURN v_next_num;
END;
$$ LANGUAGE plpgsql;

-- Get current queue position for a ticket
CREATE OR REPLACE FUNCTION get_queue_position(p_ticket_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_position INTEGER;
BEGIN
    SELECT COUNT(*) + 1
    INTO v_position
    FROM queue_tickets
    WHERE department_id = (SELECT department_id FROM queue_tickets WHERE id = p_ticket_id)
      AND status IN ('waiting', 'called')
      AND created_at < (SELECT created_at FROM queue_tickets WHERE id = p_ticket_id);
    RETURN v_position;
END;
$$ LANGUAGE plpgsql;

-- Get estimated wait time for a department
CREATE OR REPLACE FUNCTION get_estimated_wait_time(p_department_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_waiting_count INTEGER;
    v_avg_time INTEGER := 15;
BEGIN
    SELECT COUNT(*)
    INTO v_waiting_count
    FROM queue_tickets
    WHERE department_id = p_department_id
      AND status IN ('waiting', 'called');
-- ============================================================================
-- VIEWS FOR COMMON QUERIES
-- ============================================================================

-- Active departments with doctor count
CREATE VIEW v_active_departments AS
SELECT 
    d.id, d.slug, d.name_en, d.name_ar, d.description_en, d.description_ar,
    d.icon, d.color,
    COUNT(doc.id) FILTER (WHERE doc.is_available = true) AS available_doctors,
    COUNT(doc.id) AS total_doctors
FROM departments d
LEFT JOIN doctors doc ON doc.department_id = d.id
WHERE d.is_active = true
GROUP BY d.id, d.slug, d.name_en, d.name_ar, d.description_en, d.description_ar, d.icon, d.color
ORDER BY d.sort_order;

-- Doctor details with department info
CREATE VIEW v_doctor_details AS
SELECT 
    doc.id, doc.department_id,
    d.slug AS department_slug,
    d.name_en AS department_name_en,
    d.name_ar AS department_name_ar,
    d.color AS department_color,
    doc.name_en, doc.name_ar,
    doc.specialization_en, doc.specialization_ar,
    doc.experience_years, doc.avatar_url,
    doc.bio_en, doc.bio_ar,
    doc.is_available, doc.patients_today, doc.rating,
    doc.email, doc.phone
FROM doctors doc
JOIN departments d ON d.id = doc.department_id
WHERE d.is_active = true;

-- Today's appointments with patient and doctor info
CREATE VIEW v_todays_appointments AS
SELECT 
    a.id, a.appointment_date, a.appointment_time, a.duration_minutes, a.status, a.notes,
    p.id AS patient_id, p.full_name_en AS patient_name_en, p.full_name_ar AS patient_name_ar,
    p.phone AS patient_phone, p.preferred_language,
    doc.id AS doctor_id, doc.name_en AS doctor_name_en, doc.name_ar AS doctor_name_ar,
    dep.id AS department_id, dep.name_en AS department_name_en, dep.name_ar AS department_name_ar
FROM appointments a
JOIN patients p ON p.id = a.patient_id
JOIN doctors doc ON doc.id = a.doctor_id
JOIN departments dep ON dep.id = a.department_id
WHERE a.appointment_date = CURRENT_DATE
ORDER BY a.appointment_time;

-- Current queue status
CREATE VIEW v_current_queue AS
SELECT 
    qt.id, qt.ticket_number, qt.status, qt.priority, qt.estimated_wait,
    qt.called_at, qt.started_at, qt.notes, qt.created_at,
    p.id AS patient_id, p.full_name_en AS patient_name_en, p.full_name_ar AS patient_name_ar,
    p.phone AS patient_phone,
    doc.id AS doctor_id, doc.name_en AS doctor_name_en, doc.name_ar AS doctor_name_ar,
    dep.id AS department_id, dep.name_en AS department_name_en, dep.name_ar AS department_name_ar,
    dep.color AS department_color
FROM queue_tickets qt
LEFT JOIN patients p ON p.id = qt.patient_id
LEFT JOIN doctors doc ON doc.id = qt.doctor_id
JOIN departments dep ON dep.id = qt.department_id
WHERE qt.created_at::date = CURRENT_DATE
  AND qt.status IN ('waiting', 'called', 'in_progress')
ORDER BY qt.department_id, qt.priority DESC, qt.created_at;

-- Hospital stats view
CREATE VIEW v_hospital_stats AS
SELECT stat_key, stat_value, label_en, label_ar
FROM hospital_stats
WHERE is_public = true;

-- ============================================================================
-- ROW LEVEL SECURITY (Optional - enable when you have auth)
-- ============================================================================

-- ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE queue_tickets ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE departments IS 'Medical departments with multilingual support';
COMMENT ON TABLE doctors IS 'Doctors with their specializations and availability';
COMMENT ON TABLE doctor_schedules IS 'Weekly recurring schedules for doctors';
COMMENT ON TABLE doctor_time_off IS 'Doctor vacation/time-off exceptions';
COMMENT ON TABLE patients IS 'Patient records with multilingual names';
COMMENT ON TABLE appointments IS 'Scheduled appointments';
COMMENT ON TABLE queue_tickets IS 'Walk-in queue tickets for same-day service';
COMMENT ON TABLE hospital_stats IS 'Public hospital statistics for dashboard';
COMMENT ON TABLE system_settings IS 'Application configuration settings';
COMMENT ON TABLE audit_logs IS 'Audit trail for important data changes';

COMMENT ON COLUMN departments.slug IS 'URL-friendly identifier';
COMMENT ON COLUMN doctors.rating IS 'Average rating out of 5.00';
COMMENT ON COLUMN queue_tickets.ticket_number IS 'Daily sequential number per department';
COMMENT ON COLUMN queue_tickets.priority IS 'Higher number = higher priority (e.g., emergencies)';
    RETURN v_waiting_count * v_avg_time;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER update_hospital_stats_updated_at BEFORE UPDATE ON hospital_stats
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_system_settings_updated_at BEFORE UPDATE ON system_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE INDEX idx_doctors_department ON doctors(department_id);
CREATE INDEX idx_doctors_available ON doctors(is_available) WHERE is_available = true;
CREATE INDEX idx_doctors_email ON doctors(email);

CREATE INDEX idx_doctor_schedules_doctor ON doctor_schedules(doctor_id);
CREATE INDEX idx_doctor_schedules_day ON doctor_schedules(day_of_week);

CREATE INDEX idx_patients_national_id ON patients(national_id);
CREATE INDEX idx_patients_phone ON patients(phone);
CREATE INDEX idx_patients_email ON patients(email);
CREATE INDEX idx_patients_active ON patients(is_active) WHERE is_active = true;

CREATE INDEX idx_appointments_patient ON appointments(patient_id);
CREATE INDEX idx_appointments_doctor ON appointments(doctor_id);
CREATE INDEX idx_appointments_department ON appointments(department_id);
CREATE INDEX idx_appointments_date ON appointments(appointment_date);
CREATE INDEX idx_appointments_status ON appointments(status);
CREATE INDEX idx_appointments_doctor_date ON appointments(doctor_id, appointment_date);

CREATE INDEX idx_queue_tickets_department ON queue_tickets(department_id);
CREATE INDEX idx_queue_tickets_doctor ON queue_tickets(doctor_id);
CREATE INDEX idx_queue_tickets_status ON queue_tickets(status);
CREATE INDEX idx_queue_tickets_created ON queue_tickets(created_at);
CREATE INDEX idx_queue_tickets_today ON queue_tickets(created_at::date) WHERE created_at::date = CURRENT_DATE;

CREATE INDEX idx_audit_logs_table_record ON audit_logs(table_name, record_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);