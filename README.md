# ClinIQ — Real-Time Multispeciality Clinic Operating System

**ClinIQ** is a full-stack, real-time clinical operations and patient flow management platform built for multispeciality clinics (**MediCare Multispeciality Clinic**). It replaces static paper tokens and disconnected front-desk logs with a WebSocket-synchronized clinical workspace featuring an intelligent 5-tier priority queue engine, role-based EMR consoles, diagnostic lab referrals, appointment scheduling, and automated financial ledger exports.

---

## Key Features

* **5-Tier Intelligent Queue & Anti-Starvation Engine:**
  * Dynamically prioritizes patients in real time: `Emergency (Rank 0) > Recalled Skipped Patients (Rank 1) > Anti-Starvation Promoted Routine (skippedTurns >= 3, Rank 2) > Senior Citizens >= 60 (Rank 3) > Normal Routine (Rank 4)`.
  * Includes shortest-queue `AUTO` doctor routing across departments while automatically excluding `ON_BREAK` or `OFF_DUTY` doctors outside shift hours.
* **Role-Based Access Control (RBAC) & Staff Portal:**
  * Full-screen authentication & staff registration portal (`ADMIN`, `RECEPTION`, `DOCTOR`, `TECHNICIAN`) backed by `bcryptjs` password hashing and JWT session verification, alongside a public **Patient Token & Rx Tracker**.
* **Reception Desk & Pre-Booked Appointment Scheduler:**
  * Returning patient phone lookup with allergy/chronic condition alerts, triage vitals capture, missed-patient token recall, and 1-click appointment check-in that converts scheduled slots into prioritized tokens and invoices.
* **Dedicated Doctor EMR & Diagnostic/X-Ray Lab Consoles:**
  * **Consultation Doctors (`D1`–`D6`):** View triage vitals, allergy alerts, and past X-ray/lab reports; build digital prescriptions; issue printable Rx sheets; and refer patients internally to specialists or X-Ray (`T1`).
  * **Diagnostic / X-Ray Lab (`T1`):** Dedicated radiology console to view incoming scan orders, attach scan findings and imaging links, and route patients back to their ordering physician.
* **Live Waiting Room Door Displays & Patient Tracker:**
  * Real-time `Socket.io` kiosk board displaying `NOW SERVING` and `NEXT UP` room queues, paired with a self-service patient portal for live wait-time estimates and digital prescription downloads.
* **Admin Analytics, Shift Roster & Audit Ledger Export:**
  * Live KPIs, doctor wait-time metrics, Doctor/Staff CRUD management, shift handover reassignment, printable GST-compliant receipts, and one-click `.CSV` end-of-day accounting ledger exports.

---

## Tech Stack

* **Frontend:** React.js (Vite), Tailwind CSS v4, Axios, Lucide React Icons, Socket.io Client
* **Backend:** Node.js, Express.js, Socket.io (WebSockets)
* **Database:** MongoDB, Mongoose ODM
* **Authentication:** JSON Web Tokens (JWT), Bcrypt.js

---

## Project Structure

```text
cliniq/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Printable Rx & Invoice templates
│   │   ├── pages/           # Auth, Reception, Doctor/Lab EMR, Door Display, Tracker, Directory, Admin
│   │   ├── api.js           # Axios instance with JWT interceptor & Socket.io client
│   │   └── App.jsx          # Role-based routing & layout shell
│   └── package.json
├── server/                  # Node.js + Express + Socket.io backend
│   ├── models/              # Mongoose schemas (User, Doctor, Patient, Visit, Invoice, Appointment)
│   ├── seed.js              # Database seeder for doctors, staff accounts & sample patients
│   ├── server.js            # REST APIs, priority scheduling engine & WebSocket broadcaster
│   └── package.json
└── .gitignore
