# E-Gram Seva — Gram Panchayat Digital Platform

A complete, beginner-friendly, responsive web platform for a Gram Panchayat where villagers can apply for government certificates, track application status, receive notifications, and read official notices.

## Features

- **Citizen / Villager Portal (`/citizen.html`)**
  - Simple registration and login using mobile number
  - Apply for Birth, Death, Residence, Income, Caste certificates & other Panchayat services
  - Upload supporting documents (PDF, JPG, PNG up to 5 MB)
  - Track applications by Application ID (e.g., `EGS-2026-0001`)
  - Receive status update notifications
  - View and print/download approved certificates
- **Gram Panchayat Admin Portal (`/admin.html`)**
  - Separate role-protected admin login
  - Search & filter all submitted applications
  - Review applicant details & download uploaded documents
  - Approve, reject, or request corrections with official remarks
  - Publish and manage official notices, announcements, and events
  - Add, edit, and enable/disable government services
  - View registered citizen records and application counts

## Project Structure

```text
e-gram-seva/
├── server.js                 # Express server entry point
├── database/
│   ├── db.js                 # SQLite schema & initial sample data
│   └── egramseva.db          # Auto-created SQLite database
├── middleware/
│   └── auth.js               # JWT authentication & admin role check
├── routes/
│   ├── authRoutes.js         # Register, login, profile, citizen records
│   ├── serviceRoutes.js      # Public & admin service endpoints
│   ├── applicationRoutes.js  # Apply, track, certificates, notifications, admin review
│   └── noticeRoutes.js       # Notices, announcements & events
├── uploads/                  # Uploaded supporting documents
└── public/                   # Frontend (HTML5, CSS3, Tailwind CSS, JavaScript)
    ├── index.html
    ├── citizen.html
    ├── admin.html
    ├── css/styles.css
    └── js/
        ├── api.js
        ├── home.js
        ├── citizen.js
        └── admin.js
```

## Getting Started

1. Open a terminal in `e-gram-seva/` and install dependencies (if not already installed):
   ```bash
   npm install
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open your browser at `http://localhost:3000`.

## Demo Credentials

- **Citizen Login:** Mobile `9876543210` / Password `citizen123`
- **Admin Login:** Email `admin@grampanchayat.gov.in` / Password `admin123`

## Author / Developer

- **Latik Mohariya**
