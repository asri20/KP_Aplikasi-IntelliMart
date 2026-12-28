// routes/supplierRoutes.js
// CRUD Supplier (tabel tm_supplier)
const express = require('express');
const router = express.Router();
const pool = require('../config/db');

const cleanText = (value) => String(value || '').trim() || null;

/**
 * GET /api/suppliers
 * Daftar supplier aktif
 */
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, supplier_name, contact_person, phone, address
       FROM tm_supplier
       WHERE is_active = 1
       ORDER BY supplier_name ASC`
    );

    res.json(rows);
  } catch (error) {
    console.error('Error fetching suppliers:', error);
    res.status(500).json({
      message: 'Gagal mengambil data supplier dari database',
      error: error.message
    });
  }
});

/**
 * POST /api/suppliers
 * Body: { supplier_name, contact_person?, phone?, address? }
 */
router.post('/', async (req, res) => {
  const { supplier_name, contact_person, phone, address } = req.body || {};

  const name = String(supplier_name || '').trim();

  if (!name) {
    return res.status(400).json({
      message: 'Nama supplier wajib diisi.',
      error: 'Nama supplier wajib diisi.'
    });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO tm_supplier (supplier_name, contact_person, phone, address, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [name, cleanText(contact_person), cleanText(phone), cleanText(address)]
    );

    res.status(201).json({
      id: result.insertId,
      supplier_name: name,
      contact_person: cleanText(contact_person),
      phone: cleanText(phone),
      address: cleanText(address)
    });
  } catch (error) {
    console.error('Error creating supplier:', error);
    res.status(500).json({
      message: 'Gagal menyimpan supplier.',
      error: error.message
    });
  }
});

/**
 * PUT /api/suppliers/:id
 * Body: { supplier_name, contact_person?, phone?, address? }
 */
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { supplier_name, contact_person, phone, address } = req.body || {};

  const name = String(supplier_name || '').trim();

  if (!id) {
    return res.status(400).json({ message: 'ID supplier tidak valid.' });
  }

  if (!name) {
    return res.status(400).json({
      message: 'Nama supplier wajib diisi.',
      error: 'Nama supplier wajib diisi.'
    });
  }

  try {
    const [exist] = await pool.query(
      `SELECT id FROM tm_supplier WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (exist.length === 0) {
      return res.status(404).json({ message: 'Supplier tidak ditemukan.' });
    }

    await pool.query(
      `UPDATE tm_supplier
       SET supplier_name = ?, contact_person = ?, phone = ?, address = ?
       WHERE id = ?`,
      [name, cleanText(contact_person), cleanText(phone), cleanText(address), id]
    );

    res.json({
      id,
      supplier_name: name,
      contact_person: cleanText(contact_person),
      phone: cleanText(phone),
      address: cleanText(address)
    });
  } catch (error) {
    console.error('Error updating supplier:', error);
    res.status(500).json({
      message: 'Gagal memperbarui supplier.',
      error: error.message
    });
  }
});

/**
 * DELETE /api/suppliers/:id
 * Soft delete (is_active = 0) agar riwayat Purchase Order tetap utuh.
 */
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!id) {
    return res.status(400).json({ message: 'ID supplier tidak valid.' });
  }

  try {
    const [result] = await pool.query(
      `UPDATE tm_supplier SET is_active = 0 WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Supplier tidak ditemukan.' });
    }

    res.json({ success: true, message: 'Supplier berhasil dihapus.' });
  } catch (error) {
    console.error('Error deleting supplier:', error);
    res.status(500).json({
      message: 'Gagal menghapus supplier.',
      error: error.message
    });
  }
});

module.exports = router;