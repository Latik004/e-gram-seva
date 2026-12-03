const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { db } = require('../database/db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Configure Multer for safe document uploads (PDF, JPG, PNG up to 5MB)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniquePrefix = Date.now() + '-' + Math.round(Math.random() * 1e6);
    const safeExt = path.extname(file.originalname).toLowerCase();
    cb(null, `doc-${uniquePrefix}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, and PNG files are allowed (max 5 MB).'));
    }
  }
});

function handleUpload(req, res, next) {
  upload.single('document')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
}

/**
 * Generate a human-readable Application ID like EGS-2026-0003
 */
function generateApplicationUid() {
  const year = new Date().getFullYear();
  const row = db.prepare('SELECT MAX(id) AS maxId FROM applications').get();
  const nextNumber = (row && row.maxId ? row.maxId : 0) + 1;
  return `EGS-${year}-${String(nextNumber).padStart(4, '0')}`;
}

/**
 * POST /api/applications
 * Citizen: Submit a new document/service application with optional file upload.
 */
router.post('/', authenticateToken, handleUpload, (req, res) => {
  try {
    const {
      service_id,
      applicant_name,
      father_or_husband_name,
      dob,
      gender,
      mobile,
      aadhaar_last4,
      address,
      ward_no,
      purpose,
      extra_info
    } = req.body;

    if (!service_id || !applicant_name || !father_or_husband_name || !mobile || !address) {
      return res.status(400).json({
        error: 'Service, applicant name, father/husband name, mobile number, and address are required.'
      });
    }

    const cleanMobile = String(mobile).trim();
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Please provide a valid 10-digit mobile number.' });
    }

    if (aadhaar_last4 && !/^\d{4}$/.test(String(aadhaar_last4).trim())) {
      return res.status(400).json({ error: 'Aadhaar last 4 digits must be exactly 4 numbers.' });
    }

    const service = db.prepare('SELECT id, name FROM services WHERE id = ? AND is_active = 1').get(Number(service_id));
    if (!service) {
      return res.status(404).json({ error: 'Selected service is not available.' });
    }

    const applicationUid = generateApplicationUid();
    const detailsJson = JSON.stringify({
      purpose: purpose ? purpose.trim() : '',
      extra_info: extra_info ? extra_info.trim() : ''
    });

    const docPath = req.file ? req.file.filename : null;
    const docOriginalName = req.file ? req.file.originalname : null;

    db.prepare(`
      INSERT INTO applications (
        application_uid, user_id, service_id, applicant_name, father_or_husband_name,
        dob, gender, mobile, aadhaar_last4, address, ward_no, details_json,
        document_path, document_original_name, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')
    `).run(
      applicationUid,
      req.user.id,
      service.id,
      applicant_name.trim(),
      father_or_husband_name.trim(),
      dob || null,
      gender || null,
      cleanMobile,
      aadhaar_last4 ? String(aadhaar_last4).trim() : null,
      address.trim(),
      ward_no ? ward_no.trim() : null,
      detailsJson,
      docPath,
      docOriginalName
    );

    db.prepare(`
      INSERT INTO notifications (user_id, application_uid, message, is_read)
      VALUES (?, ?, ?, 0)
    `).run(
      req.user.id,
      applicationUid,
      `Your application for ${service.name} (${applicationUid}) has been submitted successfully.`
    );

    res.status(201).json({
      message: `Application submitted! Your tracking ID is ${applicationUid}.`,
      application_uid: applicationUid
    });
  } catch (err) {
    console.error('Submit application error:', err);
    res.status(500).json({ error: 'Failed to submit application. Please try again.' });
  }
});

/**
 * GET /api/applications/my
 * Citizen: Get all applications submitted by the logged-in user.
 */
router.get('/my', authenticateToken, (req, res) => {
  const applications = db.prepare(`
    SELECT
      a.*,
      s.name AS service_name,
      s.category AS service_category
    FROM applications a
    JOIN services s ON s.id = a.service_id
    WHERE a.user_id = ?
    ORDER BY a.created_at DESC
  `).all(req.user.id);

  res.json({ applications });
});

/**
 * GET /api/applications/notifications
 * Citizen: Get notifications for the logged-in user.
 */
router.get('/notifications', authenticateToken, (req, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 30
  `).all(req.user.id);

  res.json({ notifications });
});

/**
 * PUT /api/applications/notifications/read
 * Citizen: Mark all notifications as read.
 */
router.put('/notifications/read', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ message: 'Notifications marked as read.' });
});

/**
 * GET /api/applications/track/:uid
 * Public: Track application status using Application ID.
 * Only returns non-sensitive status fields to protect citizen privacy.
 */
router.get('/track/:uid', (req, res) => {
  const uid = String(req.params.uid).trim().toUpperCase();
  const app = db.prepare(`
    SELECT
      a.application_uid,
      s.name AS service_name,
      a.status,
      a.admin_remarks,
      a.certificate_number,
      a.created_at,
      a.updated_at,
      a.approved_at
    FROM applications a
    JOIN services s ON s.id = a.service_id
    WHERE UPPER(a.application_uid) = ?
    LIMIT 1
  `).get(uid);

  if (!app) {
    return res.status(404).json({ error: `No application found with ID "${uid}".` });
  }

  res.json({ application: app });
});

/**
 * GET /api/applications/:uid/certificate
 * Citizen (owner) or Admin: Retrieve official certificate data for an Approved application.
 */
router.get('/:uid/certificate', authenticateToken, (req, res) => {
  const uid = String(req.params.uid).trim().toUpperCase();
  const app = db.prepare(`
    SELECT
      a.*,
      s.name AS service_name,
      s.category AS service_category
    FROM applications a
    JOIN services s ON s.id = a.service_id
    WHERE UPPER(a.application_uid) = ?
    LIMIT 1
  `).get(uid);

  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  if (req.user.role !== 'admin' && app.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You are not authorized to view this certificate.' });
  }

  if (app.status !== 'Approved') {
    return res.status(400).json({ error: 'Certificate is only available after the application is Approved.' });
  }

  res.json({ certificate: app });
});

/**
 * GET /api/applications/:uid/document
 * Citizen (owner) or Admin: Download/view uploaded supporting document.
 */
router.get('/:uid/document', authenticateToken, (req, res) => {
  const uid = String(req.params.uid).trim().toUpperCase();
  const app = db.prepare(`
    SELECT user_id, document_path, document_original_name
    FROM applications
    WHERE UPPER(application_uid) = ?
    LIMIT 1
  `).get(uid);

  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  if (req.user.role !== 'admin' && app.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied to this document.' });
  }

  if (!app.document_path) {
    return res.status(404).json({ error: 'No supporting document was uploaded for this application.' });
  }

  const filePath = path.join(UPLOADS_DIR, path.basename(app.document_path));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Uploaded file not found on server.' });
  }

  res.download(filePath, app.document_original_name || app.document_path);
});

/**
 * GET /api/applications/admin/all
 * Admin only: List, search, and filter all applications.
 */
router.get('/admin/all', authenticateToken, requireAdmin, (req, res) => {
  const { status, serviceId, search } = req.query;

  let sql = `
    SELECT
      a.*,
      s.name AS service_name,
      u.full_name AS citizen_account_name,
      u.mobile AS citizen_account_mobile
    FROM applications a
    JOIN services s ON s.id = a.service_id
    JOIN users u ON u.id = a.user_id
    WHERE 1=1
  `;
  const params = [];

  if (status && status !== 'All') {
    sql += ' AND a.status = ?';
    params.push(status);
  }

  if (serviceId && serviceId !== 'All') {
    sql += ' AND a.service_id = ?';
    params.push(Number(serviceId));
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    sql += ' AND (a.application_uid LIKE ? OR a.applicant_name LIKE ? OR a.mobile LIKE ? OR s.name LIKE ?)';
    params.push(term, term, term, term);
  }

  sql += ' ORDER BY a.created_at DESC, a.id DESC';

  const applications = db.prepare(sql).all(...params);
  res.json({ applications });
});

/**
 * GET /api/applications/admin/:uid
 * Admin only: View full details of a single application.
 */
router.get('/admin/:uid', authenticateToken, requireAdmin, (req, res) => {
  const uid = String(req.params.uid).trim().toUpperCase();
  const app = db.prepare(`
    SELECT
      a.*,
      s.name AS service_name,
      s.required_docs
    FROM applications a
    JOIN services s ON s.id = a.service_id
    WHERE UPPER(a.application_uid) = ?
    LIMIT 1
  `).get(uid);

  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }

  res.json({ application: app });
});

/**
 * PUT /api/applications/admin/:uid/status
 * Admin only: Approve, reject, request corrections, or update status.
 */
router.put('/admin/:uid/status', authenticateToken, requireAdmin, (req, res) => {
  try {
    const uid = String(req.params.uid).trim().toUpperCase();
    const { status, admin_remarks } = req.body;

    const validStatuses = ['Submitted', 'Under Review', 'Correction Requested', 'Approved', 'Rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    const app = db.prepare(`
      SELECT a.*, s.name AS service_name
      FROM applications a
      JOIN services s ON s.id = a.service_id
      WHERE UPPER(a.application_uid) = ?
      LIMIT 1
    `).get(uid);

    if (!app) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    let certNumber = app.certificate_number;
    let approvedAt = app.approved_at;

    if (status === 'Approved') {
      if (!certNumber) {
        const year = new Date().getFullYear();
        certNumber = `GP-RMP-${year}-${String(app.id).padStart(4, '0')}`;
      }
      approvedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    }

    db.prepare(`
      UPDATE applications
      SET status = ?,
          admin_remarks = ?,
          certificate_number = ?,
          approved_at = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      status,
      admin_remarks ? admin_remarks.trim() : null,
      certNumber,
      approvedAt,
      app.id
    );

    // Notify citizen about the status update
    const remarkText = admin_remarks && admin_remarks.trim()
      ? ` Remarks: "${admin_remarks.trim()}"`
      : '';
    const message = `Application ${app.application_uid} (${app.service_name}) status updated to "${status}".${remarkText}`;

    db.prepare(`
      INSERT INTO notifications (user_id, application_uid, message, is_read)
      VALUES (?, ?, ?, 0)
    `).run(app.user_id, app.application_uid, message);

    res.json({
      message: `Application ${app.application_uid} updated to ${status}.`,
      status,
      certificate_number: certNumber
    });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ error: 'Failed to update application status.' });
  }
});

module.exports = router;
