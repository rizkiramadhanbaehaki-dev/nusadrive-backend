const db = require('../config/db');

// GET Ringkasan Dashboard Admin (Keuangan, Laba Bersih, Notif Servis, & Notif Kendala Aktif)
const getAdminDashboard = async (req, res) => {
  try {
    // 1. Total Pemasukan Admin (70% mitra + 100% milik sendiri) & Total Komisi Mitra (30%)
    const [financeRows] = await db.query(`
      SELECT 
        COALESCE(SUM(admin_share), 0) AS total_admin_income,
        COALESCE(SUM(mitra_share), 0) AS total_mitra_commission,
        COUNT(*) AS total_completed_bookings
      FROM bookings
      WHERE status = 'selesai'
    `);

    // 2. Total Pengeluaran Servis (ditanggung penuh oleh Admin)
    const [expenseRows] = await db.query(`
      SELECT COALESCE(SUM(cost), 0) AS total_service_expense
      FROM service_records
    `);

    const totalAdminIncome = parseFloat(financeRows[0].total_admin_income);
    const totalMitraCommission = parseFloat(financeRows[0].total_mitra_commission);
    const totalServiceExpense = parseFloat(expenseRows[0].total_service_expense);
    const netProfit = totalAdminIncome - totalServiceExpense;

    // 3. Daftar Kendaraan yang Wajib Servis (needs_service = 1)
    const [serviceAlerts] = await db.query(`
      SELECT id, name, plate_number, category, current_km, last_service_km, service_interval_km
      FROM vehicles
      WHERE needs_service = 1
      ORDER BY current_km DESC
    `);

    // 4. Daftar Laporan Kendala Aktif (menunggu / sedang_ditangani)
    const [activeIncidents] = await db.query(`
      SELECT ir.id, ir.incident_type, ir.location, ir.status, ir.created_at,
             u.name AS customer_name, u.phone AS customer_phone,
             v.name AS vehicle_name, v.plate_number
      FROM incident_reports ir
      JOIN users u ON ir.user_id = u.id
      JOIN vehicles v ON ir.vehicle_id = v.id
      WHERE ir.status IN ('menunggu', 'sedang_ditangani')
      ORDER BY ir.created_at DESC
    `);

    // 5. Jumlah Booking Menunggu Verifikasi
    const [pendingRows] = await db.query(`
      SELECT COUNT(*) AS pending_bookings FROM bookings WHERE status = 'menunggu_verifikasi'
    `);

    res.json({
      success: true,
      data: {
        summary: {
          total_admin_income: totalAdminIncome,
          total_mitra_commission: totalMitraCommission,
          total_service_expense: totalServiceExpense,
          net_profit: netProfit,
          total_completed_bookings: financeRows[0].total_completed_bookings,
          pending_bookings: pendingRows[0].pending_bookings,
        },
        service_alerts: serviceAlerts,
        active_incidents: activeIncidents,
      },
    });
  } catch (error) {
    console.error('Admin Dashboard Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat dashboard admin.' });
  }
};

// GET Dashboard Mitra (Daftar Kendaraan Miliknya, Riwayat Sewa, & Laporan Komisi 30%)
const getMitraDashboard = async (req, res) => {
  try {
    const mitraId = req.user.id;

    // 1. Daftar kendaraan milik mitra beserta status real-time & KM terakhir
    const [vehicles] = await db.query(
      `SELECT id, name, brand, category, plate_number, status, current_km, price_in_city, price_out_city, image_url
       FROM vehicles
       WHERE mitra_id = ?
       ORDER BY created_at DESC`,
      [mitraId]
    );

    // 2. Riwayat penyewaan khusus kendaraan milik mitra ini
    const [bookings] = await db.query(
      `SELECT b.id, b.usage_type, b.start_date, b.end_date, b.total_days, b.total_price,
              b.status, b.mitra_share, b.created_at,
              v.name AS vehicle_name, v.plate_number,
              u.name AS customer_name
       FROM bookings b
       JOIN vehicles v ON b.vehicle_id = v.id
       JOIN users u ON b.user_id = u.id
       WHERE v.mitra_id = ?
       ORDER BY b.created_at DESC`,
      [mitraId]
    );

    // 3. Total komisi 30% dari transaksi yang sudah selesai
    const [commissionRows] = await db.query(
      `SELECT COALESCE(SUM(b.mitra_share), 0) AS total_commission,
              COUNT(b.id) AS completed_trips
       FROM bookings b
       JOIN vehicles v ON b.vehicle_id = v.id
       WHERE v.mitra_id = ? AND b.status = 'selesai'`,
      [mitraId]
    );

    res.json({
      success: true,
      data: {
        summary: {
          total_vehicles: vehicles.length,
          total_commission: parseFloat(commissionRows[0].total_commission),
          completed_trips: commissionRows[0].completed_trips,
        },
        vehicles,
        bookings,
      },
    });
  } catch (error) {
    console.error('Mitra Dashboard Error:', error);
    res.status(500).json({ success: false, message: 'Gagal memuat dashboard mitra.' });
  }
};

module.exports = { getAdminDashboard, getMitraDashboard };