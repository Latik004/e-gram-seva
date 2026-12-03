const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { db } = require('../database/db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniquePrefix = Date.now() + '-' + Math.round(Math.random() * 1e6);
    const safeExt = path.extname(file.originalname).toLowerCase();
    cb(null, `notice-${uniquePrefix}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, and PNG attachments are allowed (max 5 MB).'));
    }
  }
});

function handleNoticeUpload(req, res, next) {
  upload.single('attachment')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Attachment upload failed.' });
    }
    next();
  });
}

/**
 * GET /api/notices
 * Public: Fetch official notices, announcements, and upcoming events.
 */
router.get('/', (req, res) => {
  const { category } = req.query;
  let sql = 'SELECT * FROM notices';
  const params = [];

  if (category && category !== 'All') {
    sql += ' WHERE category = ?';
    params.push(category);
  }

  sql += ' ORDER BY created_at DESC, id DESC';
  const notices = db.prepare(sql).all(...params);
  res.json({ notices });
});

/**
 * GET /api/notices/:id/attachment
 * Public: Download an official notice attachment if present.
 */
router.get('/:id/attachment', (req, res) => {
  const notice = db.prepare('SELECT attachment_path, attachment_original_name FROM notices WHERE id = ?').get(Number(req.params.id));
  if (!notice || !notice.attachment_path) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }

  const filePath = path.join(UPLOADS_DIR, path.basename(notice.attachment_path));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Attachment file missing on server.' });
  }

  res.download(filePath, notice.attachment_original_name || notice.attachment_path);
});

/**
 * POST /api/notices
 * Admin only: Publish a new official notice, announcement, or event.
 */
router.post('/', authenticateToken, requireAdmin, handleNoticeUpload, (req, res) => {
  try {
    const { title, category, description, event_date } = req.body;

    if (!title || !category || !description) {
      return res.status(400).json({ error: 'Title, category, and description are required.' });
    }

    const attachmentPath = req.file ? req.file.filename : null;
    const attachmentName = req.file ? req.file.originalname : null;

    const result = db.prepare(`
      INSERT INTO notices (title, category, description, event_date, attachment_path, attachment_original_name, published_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      title.trim(),
      category.trim(),
      description.trim(),
      event_date || null,
      attachmentPath,
      attachmentName,
      req.user.id
    );

    const notice = db.prepare('SELECT * FROM notices WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Notice published successfully.', notice });
  } catch (err) {
    console.error('Publish notice error:', err);
    res.status(500).json({ error: 'Failed to publish notice.' });
  }
});

/**
 * DELETE /api/notices/:id
 * Admin only: Delete a notice.
 */
router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  const noticeId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM notices WHERE id = ?').get(noticeId);
  if (!existing) {
    return res.status(404).json({ error: 'Notice not found.' });
  }

  db.prepare('DELETE FROM notices WHERE id = ?').run(noticeId);
  res.json({ message: 'Notice deleted successfully.' });
});

module.exports = router;
