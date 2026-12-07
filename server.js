const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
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

// Folder uploads otomatis menyesuaikan lingkungan lokal vs Vercel
const uploadDir = process.env.VERCEL ? '/tmp/uploads' : path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Middleware global
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(uploadDir));

// Endpoint cek status server
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'API NusaDrive berjalan dengan baik!',
  });
});

// Routes API
app.use('/api/auth', authRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Fungsi membuat akun Admin default jika belum ada di database
const initDefaultAdmin = async () => {
  try {
    const [existing] = await db.query(
      'SELECT id FROM users WHERE email = ?',
      ['admin@rental.com']
    );
    if (existing.length === 0) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await db.query(
        'INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)',
        ['Admin NusaDrive', 'admin@rental.com', hashedPassword, '081234567890', 'admin']
      );
      console.log('✅ Akun admin default berhasil dibuat (admin@rental.com / admin123)');
    }
  } catch (error) {
    console.error('Gagal membuat akun admin default:', error.message);
  }
};

initDefaultAdmin();

// Jalankan port hanya di lokal (Vercel menangani serverless otomatis via module.exports)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
  });
}

module.exports = app;