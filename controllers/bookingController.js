const db = require('../config/db');

// POST Customer membuat booking baru (upload KTP/SIM dan opsional langsung bukti transfer)
const createBooking = async (req, res) => {
  try {
    const { vehicle_id, usage_type, start_date, end_date, payment_method } = req.body;
    const user_id = req.user.id;

    if (!vehicle_id || !usage_type || !start_date || !end_date) {
      return res.status(400).json({ success: false, message: 'Semua data booking wajib diisi.' });
    }

    if (!['dalam_kota', 'luar_kota'].includes(usage_type)) {
      return res.status(400).json({ success: false, message: 'Tujuan pemakaian tidak valid.' });
    }

    const ktpFile = req.files && req.files['ktp_sim'] ? req.files['ktp_sim'][0] : null;
    const paymentFile = req.files && req.files['payment_proof'] ? req.files['payment_proof'][0] : null;

    if (!ktpFile) {
      return res.status(400).json({ success: false, message: 'Foto KTP/SIM wajib diunggah.' });
    }

    // Cek ketersediaan kendaraan
    const [vehicles] = await db.query('SELECT * FROM vehicles WHERE id = ?', [vehicle_id]);
    if (vehicles.length === 0) {
      return res.status(404).json({ success: false, message: 'Kendaraan tidak ditemukan.' });
    }

    const vehicle = vehicles[0];
    if (vehicle.status !== 'available') {
      return res.status(400).json({ success: false, message: 'Maaf, kendaraan sedang tidak tersedia.' });
    }

    // Hitung jumlah hari
    const start = new Date(start_date);
    const end = new Date(end_date);
    const diffTime = end - start;
    const total_days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;

    if (total_days < 1) {
      return res.status(400).json({ success: false, message: 'Tanggal selesai harus setelah tanggal mulai.' });
    }

    // Hitung total harga berdasarkan Dalam Kota / Luar Kota
    const dailyRate = usage_type === 'dalam_kota' ? parseFloat(vehicle.price_in_city) : parseFloat(vehicle.price_out_city);
    const total_price = dailyRate * total_days;

    const ktp_sim_url = `/uploads/${ktpFile.filename}`;
    const payment_proof_url = paymentFile ? `/uploads/${paymentFile.filename}` : null;
    const method = payment_method === 'midtrans' ? 'midtrans' : 'transfer_manual';
    const midtrans_order_id = method === 'midtrans' ? `RENT-${Date.now()}-${user_id}` : null;

    const [result] = await db.query(
      `INSERT INTO bookings 
       (user_id, vehicle_id, usage_type, start_date, end_date, total_days, total_price, ktp_sim_url, payment_proof_url, payment_method, midtrans_order_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_verifikasi')`,
      [user_id, vehicle_id, usage_type, start_date, end_date, total_days, total_price, ktp_sim_url, payment_proof_url, method, midtrans_order_id]
    );

    res.status(201).json({
      success: true,
      message: 'Booking berhasil dibuat! Menunggu verifikasi Admin.',
      data: {
        id: result.insertId,
        total_days,
        total_price,
        midtrans_order_id,
      },
    });
  } catch (error) {
    console.error('Create Booking Error:', error);
    res.status(500).json({ success: false, message: 'Gagal membuat booking.' });
  }
};

// PUT Customer upload bukti transfer susulan
const uploadPaymentProof = async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'File bukti transfer wajib diunggah.' });
    }

    const payment_proof_url = `/uploads/${req.file.filename}`;
    const [result] = await db.query(
      'UPDATE bookings SET payment_proof_url = ? WHERE id = ? AND user_id = ?',
      [payment_proof_url, id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    res.json({ success: true, message: 'Bukti transfer berhasil diunggah!', payment_proof_url });
  } catch (error) {
    console.error('Upload Payment Proof Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengunggah bukti transfer.' });
  }
};

// GET Riwayat booking milik Customer yang login
const getMyBookings = async (req, res) => {
  try {
    const [bookings] = await db.query(
      `SELECT b.*, v.name AS vehicle_name, v.brand, v.plate_number, v.category, v.image_url AS vehicle_image
       FROM bookings b
       JOIN vehicles v ON b.vehicle_id = v.id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: bookings });
  } catch (error) {
    console.error('Get My Bookings Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil riwayat sewa.' });
  }
};

// GET Semua booking (Khusus Admin)
const getAllBookings = async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT b.*, 
             u.name AS customer_name, u.phone AS customer_phone,
             v.name AS vehicle_name, v.plate_number, v.category, v.current_km, v.mitra_id,
             m.name AS mitra_name
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN vehicles v ON b.vehicle_id = v.id
      LEFT JOIN users m ON v.mitra_id = m.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ' AND b.status = ?';
      params.push(status);
    }

    query += ' ORDER BY b.created_at DESC';
    const [bookings] = await db.query(query, params);
    res.json({ success: true, data: bookings });
  } catch (error) {
    console.error('Get All Bookings Error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil semua data booking.' });
  }
};

// PUT Admin Verifikasi Booking (Approve / Reject)
const verifyBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, rejection_reason } = req.body; // action: 'approve' | 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action harus "approve" atau "reject".' });
    }

    const newStatus = action === 'approve' ? 'disetujui' : 'ditolak';
    await db.query(
      'UPDATE bookings SET status = ?, rejection_reason = ? WHERE id = ?',
      [newStatus, action === 'reject' ? (rejection_reason || 'Ditolak oleh Admin') : null, id]
    );

    res.json({
      success: true,
      message: action === 'approve' ? 'Booking disetujui!' : 'Booking ditolak.',
    });
  } catch (error) {
    console.error('Verify Booking Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memverifikasi booking.' });
  }
};

// PUT Admin Serah Terima Kendaraan ke Customer (Wajib Input KM Awal)
const handoverVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const { start_km } = req.body;

    if (start_km === undefined || start_km === '' || isNaN(parseInt(start_km))) {
      return res.status(400).json({ success: false, message: 'KM Awal wajib diisi dengan angka.' });
    }

    const [bookings] = await db.query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (bookings.length === 0) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    const booking = bookings[0];
    const parsedStartKm = parseInt(start_km);

    // Update status booking jadi sedang_disewa & simpan KM Awal
    await db.query(
      "UPDATE bookings SET status = 'sedang_disewa', start_km = ? WHERE id = ?",
      [parsedStartKm, id]
    );

    // Update status kendaraan jadi rented & sinkronkan current_km
    await db.query(
      "UPDATE vehicles SET status = 'rented', current_km = ? WHERE id = ?",
      [parsedStartKm, booking.vehicle_id]
    );

    res.json({
      success: true,
      message: 'Serah terima berhasil! Status sekarang Sedang Disewa.',
    });
  } catch (error) {
    console.error('Handover Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memproses serah terima.' });
  }
};

// PUT Admin Pengembalian Kendaraan (Wajib Input KM Akhir -> Hitung Jarak, Cek Servis, Bagi Hasil 70/30)
const returnVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const { end_km } = req.body;

    if (end_km === undefined || end_km === '' || isNaN(parseInt(end_km))) {
      return res.status(400).json({ success: false, message: 'KM Akhir wajib diisi dengan angka.' });
    }

    const [bookings] = await db.query(
      `SELECT b.*, v.mitra_id, v.last_service_km, v.service_interval_km
       FROM bookings b
       JOIN vehicles v ON b.vehicle_id = v.id
       WHERE b.id = ?`,
      [id]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    const booking = bookings[0];
    const parsedEndKm = parseInt(end_km);
    const startKm = booking.start_km || 0;

    if (parsedEndKm < startKm) {
      return res.status(400).json({
        success: false,
        message: `KM Akhir (${parsedEndKm}) tidak boleh lebih kecil dari KM Awal (${startKm}).`,
      });
    }

    // 1. Hitung jarak tempuh
    const distance_km = parsedEndKm - startKm;

    // 2. Hitung Bagi Hasil Otomatis (70% Admin / 30% Mitra jika milik Mitra, 100% Admin jika milik sendiri)
    const totalPrice = parseFloat(booking.total_price);
    let admin_share = totalPrice;
    let mitra_share = 0;

    if (booking.mitra_id !== null) {
      admin_share = totalPrice * 0.7;
      mitra_share = totalPrice * 0.3;
    }

    // 3. Cek apakah sudah mencapai/melewati batas KM servis
    const kmSinceLastService = parsedEndKm - booking.last_service_km;
    const needs_service = kmSinceLastService >= booking.service_interval_km ? 1 : 0;

    // Update tabel bookings
    await db.query(
      `UPDATE bookings 
       SET status = 'selesai', end_km = ?, distance_km = ?, admin_share = ?, mitra_share = ?
       WHERE id = ?`,
      [parsedEndKm, distance_km, admin_share, mitra_share, id]
    );

    // Update tabel vehicles
    await db.query(
      `UPDATE vehicles 
       SET status = 'available', current_km = ?, needs_service = ?
       WHERE id = ?`,
      [parsedEndKm, needs_service, booking.vehicle_id]
    );

    res.json({
      success: true,
      message: needs_service
        ? 'Pengembalian selesai! PERINGATAN: Kendaraan telah mencapai batas KM wajib servis.'
        : 'Pengembalian selesai! Bagi hasil telah dicatat otomatis.',
      data: {
        distance_km,
        admin_share,
        mitra_share,
        needs_service: Boolean(needs_service),
      },
    });
  } catch (error) {
    console.error('Return Vehicle Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memproses pengembalian kendaraan.' });
  }
};

module.exports = {
  createBooking,
  uploadPaymentProof,
  getMyBookings,
  getAllBookings,
  verifyBooking,
  handoverVehicle,
  returnVehicle,
};