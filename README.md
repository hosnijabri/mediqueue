# MediQueue

A queue management system for clinics and hospitals. Patients can book appointments online or join the queue in person, while staff manage waiting patients and doctors access consultation notes. It includes a web dashboard and an Android application.

![MediQueue](docs/cover.jpg)

Portfolio with screenshots of all my projects: https://portfolio.hosnijabri9.workers.dev/

## Features

- Online booking and walk-in registration, with a live queue number per doctor and day
- Real-time queue updates over Socket.IO, on the web and in the Android app
- Staff can mark a patient urgent or give them priority
- Doctor consultations with private notes that admins cannot read, and prescriptions that check the patient's allergies
- Admin dashboards, statistics and an activity log
- Interactive 3D anatomy atlas (see the license note below)
- English, French and Arabic interface

![Patient app](docs/patient-app.jpg)

## Stack

- Client (`client/`): React 19, Vite, Tailwind CSS 4, React Router, Recharts, Three.js with React Three Fiber, i18next, Capacitor (Android)
- Server (`server/`): Node.js, Express, Prisma, PostgreSQL, Socket.IO, JSON Web Tokens, optional Firebase push notifications
- Database: PostgreSQL. The schema and demo data are in `client/database/` (see `client/database/README.md`)

## Run it locally

Requirements: Node.js, PostgreSQL.

1. Create the database and load the demo data. The commands are in `client/database/README.md`
   (`npm run db:setup` from `client/` runs the setup script).
2. Server:
   ```bash
   cd server
   cp .env.example .env     # then edit DATABASE_URL and JWT_SECRET
   npm install
   npx prisma generate
   node prisma/apply-prescriptions.mjs   # creates the two prescription tables if they do not exist
   npm run dev                            # http://localhost:5000
   ```
3. Client:
   ```bash
   cd client
   npm install
   npm run dev
   ```

Android build: `npm run mobile:build` then `npm run mobile:open` from `client/`. Push notifications are optional and
need your own Firebase project (see `server/.env.example`).

These steps come from the project's scripts. I have not re-run them on a clean machine for this repository.

## Demo data

All patients, doctors, phone numbers and e-mail addresses in the demo data and in the screenshots are invented.

## License

MIT for the code, see `LICENSE`. The 3D anatomy files in `client/public/models/` are modified derivatives of
[Z-Anatomy](https://www.z-anatomy.com) and stay under CC BY-SA 4.0, see `NOTICE.md`.
