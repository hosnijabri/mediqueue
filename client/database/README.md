# Mediqueue Database

PostgreSQL database schema and seed data for the Mediqueue Medical Queue Management System.

## 📁 Files

| File | Description |
|------|-------------|
| `schema.sql` | Complete database schema (tables, indexes, triggers, functions, views) |
| `seed.sql` | Demo data matching the frontend (departments, doctors, schedules, stats) |
| `.env.example` | Environment configuration template |
| `setup.sh` | Linux/macOS setup script |
| `setup.bat` | Windows setup script |

## 🚀 Quick Start

### Prerequisites
- PostgreSQL 14+ installed and running
- `psql` command available in PATH

### Option 1: Automated Setup (Recommended)

**Linux/macOS:**
```bash
cd database
chmod +x setup.sh
./setup.sh
```

**Windows:**
```cmd
cd database
setup.bat
```

### Option 2: Manual Setup

1. Create the database:
```sql
CREATE DATABASE mediqueue;
```

2. Run schema:
```bash
psql -h localhost -U postgres -d mediqueue -f schema.sql
```

3. Run seed data:
```bash
psql -h localhost -U postgres -d mediqueue -f seed.sql
```

### Option 3: Using Environment Variables

```bash
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=mediqueue
export DB_USER=postgres
export DB_PASSWORD=yourpassword
./setup.sh
```

## 📊 Database Structure

### Core Tables

| Table | Description |
|-------|-------------|
| `departments` | Medical departments with multilingual support (EN/AR) |
| `doctors` | Doctors with specializations, availability, ratings |
| `doctor_schedules` | Weekly recurring schedules |
| `doctor_time_off` | Vacation/time-off exceptions |
| `patients` | Patient records with multilingual names |
| `appointments` | Scheduled appointments |
| `queue_tickets` | Walk-in queue tickets |
| `hospital_stats` | Public statistics for dashboard |
| `system_settings` | Application configuration |
| `audit_logs` | Audit trail for changes |

### Key Features

- **Multilingual Support**: All user-facing content in English & Arabic
- **UUID Primary Keys**: Secure, non-sequential IDs
- **Automatic Timestamps**: `created_at` / `updated_at` with triggers
- **Performance Indexes**: Optimized for common query patterns
- **Helper Functions**: 
  - `get_next_ticket_number(dept_id)` - Daily sequential tickets
  - `get_queue_position(ticket_id)` - Current position in queue
  - `get_estimated_wait_time(dept_id)` - Estimated wait minutes
- **Useful Views**:
  - `v_active_departments` - Departments with available doctor count
  - `v_doctor_details` - Doctors with department info
  - `v_todays_appointments` - Today's appointments with full details
  - `v_current_queue` - Real-time queue status
  - `v_hospital_stats` - Public statistics

## 🔧 Configuration

Copy `.env.example` to `.env` and customize:

```bash
cp .env.example .env
# Edit .env with your values
```

Key settings:
- `DATABASE_URL` - Full connection string
- `JWT_SECRET` - For authentication (future)
- `FRONTEND_URL` - For CORS

## 📝 Seed Data Includes

- **8 Departments**: Cardiology, Dermatology, Neurology, Orthopedics, Pediatrics, Ophthalmology, General Medicine, Radiology
- **16 Doctors** across all departments with:
  - Bilingual names & specializations
  - Experience years, ratings, bios
  - Weekly schedules
- **Hospital Stats**: Patients served, doctors, departments, avg wait time
- **System Settings**: Hospital info, working hours, localization

## 🔗 Connecting from Application

### Node.js (with pg)
```javascript
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
```

### Prisma (if using ORM)
```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

### Connection String Format
```
postgresql://user:password@host:port/database
postgresql://postgres:password@localhost:5432/mediqueue
```

## 🛠 Development

### Reset Database
```bash
psql -h localhost -U postgres -d postgres -c "DROP DATABASE IF EXISTS mediqueue; CREATE DATABASE mediqueue;"
./setup.sh
```

### Run Migrations Only (schema changes)
```bash
psql -h localhost -U postgres -d mediqueue -f schema.sql
```

### View Current Queue
```sql
SELECT * FROM v_current_queue;
```

### View Today's Appointments
```sql
SELECT * FROM v_todays_appointments;
```

## 📚 Useful Queries

```sql
-- Get department with available doctors
SELECT * FROM v_active_departments;

-- Get doctor schedule for today (day 1=Sunday)
SELECT * FROM doctor_schedules WHERE doctor_id = '...' AND day_of_week = EXTRACT(DOW FROM CURRENT_DATE)::int;

-- Get next ticket number for department
SELECT get_next_ticket_number('11111111-1111-1111-1111-111111111111');

-- Get queue position
SELECT get_queue_position('ticket-uuid-here');

-- Get estimated wait time
SELECT get_estimated_wait_time('11111111-1111-1111-1111-111111111111');
```

## 🔒 Security Notes

- Row Level Security (RLS) policies are defined but commented out
- Enable when authentication is implemented
- Audit logs track all changes to sensitive tables
- Passwords should be hashed in application layer (not stored in DB)

## 📄 License

Part of the Mediqueue project.