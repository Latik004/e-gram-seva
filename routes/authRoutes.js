const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../database/db');
const { JWT_SECRET, authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register
 * Register a new Citizen / Villager account.
 */
router.post('/register', (req, res) => {
  try {
    const { full_name, mobile, email, ward_no, address, password } = req.body;

    if (!full_name || !mobile || !password) {
      return res.status(400).json({ error: 'Full name, mobile number, and password are required.' });
    }

    const cleanMobile = String(mobile).trim();
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE mobile = ?').get(cleanMobile);
    if (existing) {
      return res.status(409).json({ error: 'An account with this mobile number already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db.prepare(`
      INSERT INTO users (full_name, mobile, email, ward_no, address, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, 'citizen')
    `).run(
      full_name.trim(),
      cleanMobile,
      email ? email.trim() : null,
      ward_no ? ward_no.trim() : null,
      address ? address.trim() : null,
      passwordHash
    );

    const user = {
      id: result.lastInsertRowid,
      full_name: full_name.trim(),
      mobile: cleanMobile,
      email: email ? email.trim() : null,
      ward_no: ward_no ? ward_no.trim() : null,
      address: address ? address.trim() : null,
      role: 'citizen'
    };

    const token = jwt.sign(
      { id: user.id, role: user.role, full_name: user.full_name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Registration successful! Welcome to E-Gram Seva.',
      token,
      user
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to register right now. Please try again.' });
  }
});

/**
 * POST /api/auth/login
 * Login for both Citizens and Gram Panchayat Admins using mobile number or email.
 */
router.post('/login', (req, res) => {
  try {
    const { identifier, password, expectedRole } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Mobile number/email and password are required.' });
    }

    const cleanIdentifier = String(identifier).trim();
    const userRow = db.prepare(`
      SELECT id, full_name, mobile, email, ward_no, address, password_hash, role
      FROM users
      WHERE mobile = ? OR email = ?
      LIMIT 1
    `).get(cleanIdentifier, cleanIdentifier);

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    const passwordValid = bcrypt.compareSync(password, userRow.password_hash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    if (expectedRole && userRow.role !== expectedRole) {
      return res.status(403).json({
        error: expectedRole === 'admin'
          ? 'This login is only for Gram Panchayat Admins.'
          : 'Please use the Admin Portal to log in with an Admin account.'
      });
    }

    const user = {
      id: userRow.id,
      full_name: userRow.full_name,
      mobile: userRow.mobile,
      email: userRow.email,
      ward_no: userRow.ward_no,
      address: userRow.address,
      role: userRow.role
    };

    const token = jwt.sign(
      { id: user.id, role: user.role, full_name: user.full_name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      message: 'Login successful.',
      token,
      user
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed due to a server error.' });
  }
});

/**
 * GET /api/auth/me
 * Get current logged-in user's profile.
 */
router.get('/me', authenticateToken, (req, res) => {
  const user = db.prepare(`
    SELECT id, full_name, mobile, email, ward_no, address, role, created_at
    FROM users
    WHERE id = ?
  `).get(req.user.id);

  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  res.json({ user });
});

/**
 * GET /api/auth/citizens
 * Admin only: View registered citizen records and their application counts.
 */
router.get('/citizens', authenticateToken, requireAdmin, (req, res) => {
  const citizens = db.prepare(`
    SELECT
      u.id,
      u.full_name,
      u.mobile,
      u.email,
      u.ward_no,
      u.address,
      u.created_at,
      COUNT(a.id) AS total_applications,
      SUM(CASE WHEN a.status = 'Approved' THEN 1 ELSE 0 END) AS approved_applications
    FROM users u
    LEFT JOIN applications a ON a.user_id = u.id
    WHERE u.role = 'citizen'
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all();

  res.json({ citizens });
});

module.exports = router;
