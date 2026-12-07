const db = require('../config/db');

// POST Customer melaporkan kendala saat status Sedang Disewa
const createIncident = async (req, res) => {
  try {
    const { booking_id, incident_type, location, description } = req.body;
    const user_id = req.user.id;

    if (!booking_id || !incident_type || !location || !description) {
      return res.status(400).json({ success: false, message: 'Jenis kendala, lokasi, dan keterangan wajib diisi.' });
    }

    // Pastikan booking milik customer ini dan sedang berstatus 'sedang_disewa'
    const [bookings] = await db.query(
      "SELECT * FROM bookings WHERE id = ? AND user_id = ? AND status = 'sedang_disewa'",
      [booking_id, user_id]
    );

    if (bookings.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Laporan kendala hanya bisa dikirim untuk transaksi yang sedang disewa.',
      });
    }

    const photo_url = req.file ? `/uploads/${req.file.filename}` : null;

    const [result] = await db.query(
      `INSERT INTO incident_reports (booking_id, user_id, vehicle_id, incident_type, location, description, photo_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'menunggu')`,
      [booking_id, user_id, bookings[0].vehicle_id, incident_type, location, description, photo_url]
    );

    res.status(201).json({
      success: true,
      message: 'Laporan kendala berhasil dikirim ke Admin! Tim kami akan segera menghubungi Anda.',
      data: { id: result.insertId },
    });
  } catch (error) {
    console.error('Create Incident Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengirim laporan kendala.' });
  }
};

// GET Semua laporan kendala (Khusus Admin)
const getAllIncidents = async (req, res) => {
  try {
    const [incidents] = await db.query(
      `SELECT ir.*, 
              u.name AS customer_name, u.phone AS customer_phone,
              v.name AS vehicle_name, v.plate_number
       FROM incident_reports ir
       JOIN users u ON ir.user_id = u.id
       JOIN vehicles v ON ir.vehicle_id = v.id
       ORDER BY FIELD(ir.status, 'menunggu', 'sedang_ditangani', 'selesai'), ir.created_at DESC`
    );
    res.json({ success: true, data: incidents });
  } catch (error) {
    console.error('Get All Incidents Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil laporan kendala.' });
  }
};

// PUT Admin ubah status penanganan kendala
const updateIncidentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, admin_notes } = req.body;

    if (!['menunggu', 'sedang_ditangani', 'selesai'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status kendala tidak valid.' });
    }

    const [result] = await db.query(
      'UPDATE incident_reports SET status = ?, admin_notes = ? WHERE id = ?',
      [status, admin_notes || null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Laporan kendala tidak ditemukan.' });
    }

    res.json({ success: true, message: 'Status penanganan kendala berhasil diperbarui!' });
  } catch (error) {
    console.error('Update Incident Status Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui status kendala.' });
  }
};

module.exports = { createIncident, getAllIncidents, updateIncidentStatus };