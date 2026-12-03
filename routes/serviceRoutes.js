const express = require('express');
const { db } = require('../database/db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/services
 * Public: List active Gram Panchayat services.
 * Admin can pass ?includeInactive=1 to see all services.
 */
router.get('/', (req, res) => {
  const includeInactive = req.query.includeInactive === '1';
  const query = includeInactive
    ? 'SELECT * FROM services ORDER BY id ASC'
    : 'SELECT * FROM services WHERE is_active = 1 ORDER BY id ASC';

  const services = db.prepare(query).all();
  res.json({ services });
});

/**
 * POST /api/services
 * Admin only: Add a new Gram Panchayat service.
 */
router.post('/', authenticateToken, requireAdmin, (req, res) => {
  try {
    const { name, category, description, required_docs, processing_days, fee } = req.body;

    if (!name || !category || !description || !required_docs) {
      return res.status(400).json({ error: 'Name, category, description, and required documents are mandatory.' });
    }

    const result = db.prepare(`
      INSERT INTO services (name, category, description, required_docs, processing_days, fee, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(
      name.trim(),
      category.trim(),
      description.trim(),
      required_docs.trim(),
      Number(processing_days) || 7,
      Number(fee) || 0
    );

    const service = db.prepare('SELECT * FROM services WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Service added successfully.', service });
  } catch (err) {
    console.error('Add service error:', err);
    res.status(500).json({ error: 'Failed to add service.' });
  }
});

/**
 * PUT /api/services/:id
 * Admin only: Update service details or toggle active/inactive status.
 */
router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  try {
    const serviceId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(serviceId);
    if (!existing) {
      return res.status(404).json({ error: 'Service not found.' });
    }

    const {
      name = existing.name,
      category = existing.category,
      description = existing.description,
      required_docs = existing.required_docs,
      processing_days = existing.processing_days,
      fee = existing.fee,
      is_active = existing.is_active
    } = req.body;

    db.prepare(`
      UPDATE services
      SET name = ?, category = ?, description = ?, required_docs = ?, processing_days = ?, fee = ?, is_active = ?
      WHERE id = ?
    `).run(
      String(name).trim(),
      String(category).trim(),
      String(description).trim(),
      String(required_docs).trim(),
      Number(processing_days) || 7,
      Number(fee) || 0,
      is_active ? 1 : 0,
      serviceId
    );

    const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(serviceId);
    res.json({ message: 'Service updated successfully.', service: updated });
  } catch (err) {
    console.error('Update service error:', err);
    res.status(500).json({ error: 'Failed to update service.' });
  }
});

module.exports = router;
