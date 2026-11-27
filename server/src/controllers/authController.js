import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import prisma from '../db.js';
import { LANGS } from '../i18n.js';

export const register = async (req, res) => {
  try {
    const { fullName, email, phone, password, confirmPassword } = req.body;

    // 1. Validation
    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'A valid email address is required.' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
    }
    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 2. Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    // 3. Hash password
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = randomUUID();
    const patientId = randomUUID();
    const now = new Date();

    // 4. Create User and linked Patient in a database transaction
    const [newUser] = await prisma.$transaction([
      prisma.user.create({
        data: {
          id: userId,
          email: normalizedEmail,
          passwordHash,
          fullName: fullName.trim(),
          role: 'PATIENT',
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      }),
      prisma.patient.create({
        data: {
          id: patientId,
          userId: userId,
          fullName: fullName.trim(),
          phone: phone ? phone.trim() : null,
          createdAt: now,
          updatedAt: now,
        },
      }),
    ]);

    // 5. Generate JWT token
    const token = jwt.sign(
      {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        role: newUser.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        role: newUser.role,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while registering account. Please try again.',
    });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 1. Find user by email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    // 2. Compare password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    // 3. Generate JWT token
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        lang: user.lang,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while logging in. Please try again.',
    });
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        lang: true,
        createdAt: true,
        Patient: {
          select: {
            id: true,
            phone: true,
          },
        },
        Doctor: {
          select: {
            id: true,
            departmentId: true,
            isActive: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error('GetProfile error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving profile.',
    });
  }
};

// PATCH /api/auth/lang { lang } — remember the signed-in user's language (also used for their push notifications)
export const setLang = async (req, res) => {
  try {
    const { lang } = req.body;
    if (!LANGS.includes(lang)) return res.status(400).json({ success: false, message: 'Invalid language.' });
    await prisma.user.update({ where: { id: req.user.id }, data: { lang, updatedAt: new Date() } });
    await prisma.patient.updateMany({ where: { userId: req.user.id }, data: { lang, updatedAt: new Date() } });
    res.json({ success: true });
  } catch (error) {
    console.error('setLang error:', error);
    res.status(500).json({ success: false, message: 'Failed to save language.' });
  }
};
