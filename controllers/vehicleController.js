const db = require('../config/db');

// GET semua kendaraan (bisa filter ?category=motor/mobil atau ?status=available)
const getAllVehicles = async (req, res) => {
  try {
    const { category, status } = req.query;
    let query = `
      SELECT v.*, u.name AS mitra_name
      FROM vehicles v
      LEFT JOIN users u ON v.mitra_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (category) {
      query += ' AND v.category = ?';
      params.push(category);
    }
    if (status) {
      query += ' AND v.status = ?';
      params.push(status);
    }

    query += ' ORDER BY v.created_at DESC';

    const [vehicles] = await db.query(query, params);
    res.json({ success: true, data: vehicles });
  } catch (error) {
    console.error('Get Vehicles Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil data kendaraan.' });
  }
};

// GET detail 1 kendaraan
const getVehicleById = async (req, res) => {
  try {
    const { id } = req.params;
    const [vehicles] = await db.query(
      `SELECT v.*, u.name AS mitra_name
       FROM vehicles v
       LEFT JOIN users u ON v.mitra_id = u.id
       WHERE v.id = ?`,
      [id]
    );

    if (vehicles.length === 0) {
      return res.status(404).json({ success: false, message: 'Kendaraan tidak ditemukan.' });
    }

    res.json({ success: true, data: vehicles[0] });
  } catch (error) {
    console.error('Get Vehicle By ID Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil detail kendaraan.' });
  }
};

// POST tambah kendaraan (Khusus Admin)
const createVehicle = async (req, res) => {
  try {
    const {
      mitra_id,
      name,
      brand,
      category,
      plate_number,
      year,
      transmission,
      description,
      price_in_city,
      price_out_city,
      current_km,
      service_interval_km,
    } = req.body;

    if (!name || !brand || !category || !plate_number || !year || !transmission || !price_in_city || !price_out_city) {
      return res.status(400).json({ success: false, message: 'Data wajib kendaraan belum lengkap.' });
    }

    const image_url = req.file ? `/uploads/${req.file.filename}` : null;
    const parsedMitraId = mitra_id && mitra_id !== '' && mitra_id !== 'null' ? parseInt(mitra_id) : null;
    const parsedCurrentKm = parseInt(current_km) || 0;
    const parsedIntervalKm = parseInt(service_interval_km) || (category === 'mobil' ? 5000 : 2000);

    const [result] = await db.query(
      `INSERT INTO vehicles 
       (mitra_id, name, brand, category, plate_number, year, transmission, description, price_in_city, price_out_city, current_km, last_service_km, service_interval_km, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        parsedMitraId,
        name,
        brand,
        category,
        plate_number,
        parseInt(year),
        transmission,
        description || '',
        parseFloat(price_in_city),
        parseFloat(price_out_city),
        parsedCurrentKm,
        parsedCurrentKm, // last_service_km disamakan dengan current_km awal
        parsedIntervalKm,
        image_url,
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Kendaraan berhasil ditambahkan!',
      data: { id: result.insertId },
    });
  } catch (error) {
    console.error('Create Vehicle Error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Nomor plat sudah terdaftar.' });
    }
    res.status(500).json({ success: false, message: 'Gagal menambahkan kendaraan.' });
  }
};

// PUT edit kendaraan (Khusus Admin)
const updateVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      mitra_id,
      name,
      brand,
      category,
      plate_number,
      year,
      transmission,
      description,
      price_in_city,
      price_out_city,
      current_km,
      service_interval_km,
      status,
    } = req.body;

    const [existing] = await db.query('SELECT * FROM vehicles WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Kendaraan tidak ditemukan.' });
    }

    const oldData = existing[0];
    const image_url = req.file ? `/uploads/${req.file.filename}` : oldData.image_url;
    const parsedMitraId =
      mitra_id !== undefined
        ? mitra_id && mitra_id !== '' && mitra_id !== 'null'
          ? parseInt(mitra_id)
          : null
        : oldData.mitra_id;

    const newCurrentKm = current_km !== undefined ? parseInt(current_km) : oldData.current_km;
    const newIntervalKm = service_interval_km !== undefined ? parseInt(service_interval_km) : oldData.service_interval_km;
    const needsService = newCurrentKm - oldData.last_service_km >= newIntervalKm ? 1 : oldData.needs_service;

    await db.query(
      `UPDATE vehicles SET
        mitra_id = ?, name = ?, brand = ?, category = ?, plate_number = ?,
        year = ?, transmission = ?, description = ?, price_in_city = ?,
        price_out_city = ?, current_km = ?, service_interval_km = ?,
        needs_service = ?, status = ?, image_url = ?
       WHERE id = ?`,
      [
        parsedMitraId,
        name || oldData.name,
        brand || oldData.brand,
        category || oldData.category,
        plate_number || oldData.plate_number,
        year ? parseInt(year) : oldData.year,
        transmission || oldData.transmission,
        description !== undefined ? description : oldData.description,
        price_in_city ? parseFloat(price_in_city) : oldData.price_in_city,
        price_out_city ? parseFloat(price_out_city) : oldData.price_out_city,
        newCurrentKm,
        newIntervalKm,
        needsService,
        status || oldData.status,
        image_url,
        id,
      ]
    );

    res.json({ success: true, message: 'Data kendaraan berhasil diperbarui!' });
  } catch (error) {
    console.error('Update Vehicle Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memperbarui kendaraan.' });
  }
};

// DELETE hapus kendaraan (Khusus Admin)
const deleteVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query('DELETE FROM vehicles WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Kendaraan tidak ditemukan.' });
    }

    res.json({ success: true, message: 'Kendaraan berhasil dihapus.' });
  } catch (error) {
    console.error('Delete Vehicle Error:', error);
    res.status(500).json({ success: false, message: 'Gagal menghapus kendaraan.' });
  }
};

module.exports = {
  getAllVehicles,
  getVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
};