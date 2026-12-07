const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const bcrypt = require('bcryptjs');
require('dotenv').config();

const db = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware Global
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Akses folder uploads secara publik agar foto bisa tampil di HP
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'API Rental Motor & Mobil Multi-Mitra berjalan lancar!',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Error Handler untuk Multer & error lainnya
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(400).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server.',
  });
});

// Fungsi otomatis membuat akun Admin default jika belum ada
const seedDefaultAdmin = async () => {
  try {
    const [admins] = await db.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (admins.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('admin123', salt);
      await db.query(
        "INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, 'admin')",
        ['Admin Utama', 'admin@rental.com', hashedPassword, '081234567890']
      );
      console.log('👤 Akun Admin default dibuat -> Email: admin@rental.com | Pass: admin123');
    }
  } catch (error) {
    console.error('Gagal membuat akun admin default:', error.message);
  }
};

// Jalankan Server
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
  await seedDefaultAdmin();
});