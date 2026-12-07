const db = require('../config/db');

// GET semua riwayat servis / pengeluaran (Khusus Admin)
const getAllServiceRecords = async (req, res) => {
  try {
    const [records] = await db.query(
      `SELECT sr.*, v.name AS vehicle_name, v.plate_number, v.category, u.name AS admin_name
       FROM service_records sr
       JOIN vehicles v ON sr.vehicle_id = v.id
       JOIN users u ON sr.created_by = u.id
       ORDER BY sr.service_date DESC, sr.created_at DESC`
    );
    res.json({ success: true, data: records });
  } catch (error) {
    console.error('Get Service Records Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil data servis.' });
  }
};

// POST catat servis baru & reset hitungan KM servis kendaraan (Khusus Admin)
const createServiceRecord = async (req, res) => {
  try {
    const { vehicle_id, service_date, km_at_service, items_serviced, condition_notes, cost } = req.body;

    if (!vehicle_id || !service_date || !km_at_service || !items_serviced || !cost) {
      return res.status(400).json({ success: false, message: 'Semua field wajib servis harus diisi.' });
    }

    const parsedKm = parseInt(km_at_service);
    const parsedCost = parseFloat(cost);

    // 1. Simpan catatan servis sebagai pengeluaran usaha Admin
    const [result] = await db.query(
      `INSERT INTO service_records (vehicle_id, service_date, km_at_service, items_serviced, condition_notes, cost, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [vehicle_id, service_date, parsedKm, items_serviced, condition_notes || '', parsedCost, req.user.id]
    );

    // 2. Reset hitungan KM servis & ubah status kendaraan jadi available
    await db.query(
      `UPDATE vehicles 
       SET last_service_km = ?, current_km = GREATEST(current_km, ?), needs_service = 0, status = 'available'
       WHERE id = ?`,
      [parsedKm, parsedKm, vehicle_id]
    );

    res.status(201).json({
      success: true,
      message: 'Data servis berhasil dicatat! Biaya masuk ke pengeluaran usaha dan peringatan servis di-reset.',
      data: { id: result.insertId },
    });
  } catch (error) {
    console.error('Create Service Record Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mencatat data servis.' });
  }
};

module.exports = { getAllServiceRecords, createServiceRecord };