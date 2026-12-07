const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
require('dotenv').config();

// REGISTER (Pilih Role: customer atau mitra)
const register = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password || !phone || !role) {
      return res.status(400).json({
        success: false,
        message: 'Semua field (name, email, password, phone, role) wajib diisi.',
      });
    }

    if (!['customer', 'mitra'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Role registrasi hanya boleh "customer" atau "mitra".',
      });
    }

    const [existingUsers] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar. Silakan gunakan email lain.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await db.query(
      'INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)',
      [name, email, hashedPassword, phone, role]
    );

    res.status(201).json({
      success: true,
      message: `Registrasi sebagai ${role} berhasil! Silakan login.`,
      data: {
        id: result.insertId,
        name,
        email,
        phone,
        role,
      },
    });
  } catch (error) {
    console.error('Register Error:', error);
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat registrasi.',
    });
  }
};

// LOGIN (Semua Role: customer, mitra, admin)
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi.',
      });
    }

    const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Login berhasil!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat login.',
    });
  }
};

// GET PROFILE USER YANG SEDANG LOGIN
const getProfile = async (req, res) => {
  try {
    const [users] = await db.query(
      'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan.',
      });
    }

    res.json({
      success: true,
      user: users[0],
    });
  } catch (error) {
    console.error('Get Profile Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data profil.',
    });
  }
};

// GET DAFTAR MITRA (Khusus Admin untuk dropdown saat tambah/edit kendaraan)
const getMitraList = async (req, res) => {
  try {
    const [mitras] = await db.query(
      "SELECT id, name, email, phone FROM users WHERE role = 'mitra' ORDER BY name ASC"
    );
    res.json({
      success: true,
      data: mitras,
    });
  } catch (error) {
    console.error('Get Mitra List Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar mitra.',
    });
  }
};

// GET DATA SEMUA MITRA & CUSTOMER BESERTA RINGKASANNYA (Khusus Admin)
const getAllUsers = async (req, res) => {
  try {
    const [mitras] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
             COUNT(DISTINCT v.id) AS total_vehicles,
             COALESCE(SUM(CASE WHEN b.status = 'selesai' THEN b.mitra_share ELSE 0 END), 0) AS total_commission
      FROM users u
      LEFT JOIN vehicles v ON v.mitra_id = u.id
      LEFT JOIN bookings b ON b.vehicle_id = v.id
      WHERE u.role = 'mitra'
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);

    const [customers] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
             COUNT(b.id) AS total_bookings
      FROM users u
      LEFT JOIN bookings b ON b.user_id = u.id
      WHERE u.role = 'customer'
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);

    res.json({
      success: true,
      data: {
        mitras,
        customers,
      },
    });
  } catch (error) {
    console.error('Get All Users Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data mitra dan customer.',
    });
  }
};

module.exports = { register, login, getProfile, getMitraList, getAllUsers };