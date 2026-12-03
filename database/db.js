const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

// Store the SQLite database inside the database folder
const DB_PATH = path.join(__dirname, 'egramseva.db');
const db = new DatabaseSync(DB_PATH);

/**
 * Initialize all database tables and insert sample data if empty.
 */
function initializeDatabase() {
  // Enable foreign keys
  db.exec('PRAGMA foreign_keys = ON;');

  // 1. Users table (Citizens and Gram Panchayat Admins)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      email TEXT,
      ward_no TEXT,
      address TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Government Services table
  db.exec(`
    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      required_docs TEXT NOT NULL,
      processing_days INTEGER DEFAULT 7,
      fee INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1
    );
  `);

  // 3. Citizen Applications table
  db.exec(`
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_uid TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      service_id INTEGER NOT NULL,
      applicant_name TEXT NOT NULL,
      father_or_husband_name TEXT NOT NULL,
      dob TEXT,
      gender TEXT,
      mobile TEXT NOT NULL,
      aadhaar_last4 TEXT,
      address TEXT NOT NULL,
      ward_no TEXT,
      details_json TEXT,
      document_path TEXT,
      document_original_name TEXT,
      status TEXT NOT NULL DEFAULT 'Submitted',
      admin_remarks TEXT,
      certificate_number TEXT,
      approved_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (service_id) REFERENCES services(id)
    );
  `);

  // 4. Official Notices & Events table
  db.exec(`
    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      event_date TEXT,
      attachment_path TEXT,
      attachment_original_name TEXT,
      published_by INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (published_by) REFERENCES users(id)
    );
  `);

  // 5. Citizen Notifications table
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      application_uid TEXT,
      message TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  seedSampleData();
}

/**
 * Populate initial sample data so the portal works immediately for testing.
 */
function seedSampleData() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const adminHash = bcrypt.hashSync('admin123', 10);
    const citizenHash = bcrypt.hashSync('citizen123', 10);

    db.prepare(`
      INSERT INTO users (full_name, mobile, email, ward_no, address, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Rameshwar Patil (Panchayat Secretary)',
      '9800000001',
      'admin@grampanchayat.gov.in',
      'Office',
      'Gram Panchayat Bhavan, Main Road, Rampur',
      adminHash,
      'admin'
    );

    db.prepare(`
      INSERT INTO users (full_name, mobile, email, ward_no, address, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Suresh Kumar Verma',
      '9876543210',
      'suresh.verma@example.com',
      'Ward 3',
      'House No. 42, Near Hanuman Mandir, Village Rampur',
      citizenHash,
      'citizen'
    );
  }

  const serviceCount = db.prepare('SELECT COUNT(*) AS count FROM services').get().count;
  if (serviceCount === 0) {
    const insertService = db.prepare(`
      INSERT INTO services (name, category, description, required_docs, processing_days, fee, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);

    const defaultServices = [
      [
        'Birth Certificate',
        'Civil Registration',
        'Official certificate of birth registration for newborns and children born within the Gram Panchayat jurisdiction.',
        'Hospital Discharge Slip / ASHA Report, Parents Aadhaar Card',
        5,
        0
      ],
      [
        'Death Certificate',
        'Civil Registration',
        'Official death registration certificate issued for legal, pension, and family record purposes.',
        'Hospital/Doctor Certificate or Panchayat Verification, Deceased Aadhaar Card',
        5,
        0
      ],
      [
        'Residence Certificate',
        'Identity & Domicile',
        'Proof of permanent or current residence in the village for school admission, employment, or government schemes.',
        'Ration Card / Voter ID / Electricity Bill',
        7,
        20
      ],
      [
        'Income Certificate',
        'Revenue & Welfare',
        'Annual family income certificate required for scholarships, subsidies, and welfare schemes.',
        'Self-Declaration Form, Ration Card, Land/Salary Proof',
        7,
        20
      ],
      [
        'Caste Certificate',
        'Social Welfare',
        'Official caste verification certificate for educational reservations and government benefits.',
        'Family Caste Proof / Father Caste Certificate, Ration Card',
        10,
        20
      ],
      [
        'New Water Connection',
        'Gram Panchayat Utility',
        'Apply for a household drinking water tap connection under the Gram Panchayat Jal Jeevan scheme.',
        'House Tax Receipt, Aadhaar Card',
        10,
        100
      ]
    ];

    for (const s of defaultServices) {
      insertService.run(...s);
    }
  }

  const appCount = db.prepare('SELECT COUNT(*) AS count FROM applications').get().count;
  if (appCount === 0) {
    const citizen = db.prepare("SELECT id FROM users WHERE role = 'citizen' LIMIT 1").get();
    if (citizen) {
      const insertApp = db.prepare(`
        INSERT INTO applications (
          application_uid, user_id, service_id, applicant_name, father_or_husband_name,
          dob, gender, mobile, aadhaar_last4, address, ward_no, details_json,
          status, admin_remarks, certificate_number, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertApp.run(
        'EGS-2026-0001',
        citizen.id,
        3,
        'Suresh Kumar Verma',
        'Mohan Lal Verma',
        '1988-05-14',
        'Male',
        '9876543210',
        '4512',
        'House No. 42, Near Hanuman Mandir, Village Rampur',
        'Ward 3',
        JSON.stringify({ purpose: 'Bank Account & Ration Card Update', years_residing: '18' }),
        'Approved',
        'Verified by Ward Member and Gram Sachiv.',
        'GP-RMP-RES-2026-001',
        '2026-11-28 11:30:00'
      );

      insertApp.run(
        'EGS-2026-0002',
        citizen.id,
        4,
        'Suresh Kumar Verma',
        'Mohan Lal Verma',
        '1988-05-14',
        'Male',
        '9876543210',
        '4512',
        'House No. 42, Near Hanuman Mandir, Village Rampur',
        'Ward 3',
        JSON.stringify({ purpose: 'Daughter School Scholarship', extra_info: 'Annual Income: Rs. 72,000' }),
        'Under Review',
        'Forwarded to Revenue Clerk for income verification.',
        null,
        null
      );

      db.prepare(`
        INSERT INTO notifications (user_id, application_uid, message, is_read)
        VALUES (?, ?, ?, 0)
      `).run(
        citizen.id,
        'EGS-2026-0001',
        'Your Residence Certificate application (EGS-2026-0001) has been Approved. You can now download your certificate.'
      );
    }
  }

  const noticeCount = db.prepare('SELECT COUNT(*) AS count FROM notices').get().count;
  if (noticeCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const adminId = admin ? admin.id : null;

    const insertNotice = db.prepare(`
      INSERT INTO notices (title, category, description, event_date, published_by)
      VALUES (?, ?, ?, ?, ?)
    `);

    insertNotice.run(
      'Gram Sabha General Meeting - December 2026',
      'Event',
      'All villagers are invited to attend the quarterly Gram Sabha meeting at Panchayat Bhavan to discuss road repair, drinking water supply, and PM Awas Yojana beneficiary list.',
      '2026-12-15',
      adminId
    );

    insertNotice.run(
      'Free Health & Vaccination Camp at Primary School',
      'Announcement',
      'A free health check-up and child immunization camp will be organized by the District Health Department at Government Primary School, Rampur from 9:00 AM to 3:00 PM.',
      '2026-12-10',
      adminId
    );

    insertNotice.run(
      'Property & Water Tax Payment Deadline Extended',
      'Notice',
      'Villagers are informed that the last date for paying annual Gram Panchayat house and water tax without late fee has been extended to 31st December 2026.',
      '2026-12-31',
      adminId
    );
  }
}

module.exports = {
  db,
  initializeDatabase
};
