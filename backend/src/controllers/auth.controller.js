'use strict';
/**
 * Authentication for the simplified portal.
 *
 * Students and teachers create their own account and are signed in immediately.
 * There is no approval queue: a student who registers for "Class 5 - A" sees that
 * class's homework straight away.
 */
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/token');
const { serializeUser } = require('../utils/serialize');
const { ROLES, USER_STATUS, APPROVAL } = require('../config/constants');
const { normalizeClass, normalizeSection, activeSession } = require('../services/classroom');
const { normalizeClassLevel, normalizeSectionLetter } = require('../config/academics');
const { normalizeClass } = require('../services/classroom');

const PROFILE_INCLUDE = { teacherProfile: true, studentProfile: true };

const digitsOnly = (value) => String(value || '').replace(/[^\d]/g, '');

const assertMobile = (value, label) => {
  const digits = digitsOnly(value);
  if (digits.length < 7 || digits.length > 15) {
    throw ApiError.badRequest(`${label} must be a phone number with 7 to 15 digits`);
  }
  return digits;
};

const assertPassword = (value) => {
  const password = String(value || '');
  if (password.length < 6) throw ApiError.badRequest('Password must be at least 6 characters');
  if (password.length > 72) throw ApiError.badRequest('Password is too long');
  return password;
};

const uniqueSuffix = () => `${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;

/** Easy-to-read password handed to a student who registers with five fields. */
const temporaryPasswordFor = () => `School${Math.floor(1000 + Math.random() * 9000)}`;

const register = asyncHandler(async (req, res) => {
  const role = String(req.body.role || ROLES.STUDENT).toUpperCase();
  if (![ROLES.STUDENT, ROLES.TEACHER].includes(role)) {
    throw ApiError.badRequest('You can register as a student or a teacher');
  }

  const fullName = String(req.body.fullName || '').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 120) {
    throw ApiError.badRequest('Please write your full name');
  }
  const suppliedPassword = String(req.body.password || '');
  const temporaryPassword = suppliedPassword ? null : temporaryPasswordFor();
  const passwordHash = await hashPassword(assertPassword(suppliedPassword || temporaryPassword));

  if (role === ROLES.STUDENT) {
    const mobile = assertMobile(req.body.mobile, 'Mobile number');
    const parentName = String(req.body.parentName || req.body.guardianName || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (parentName.length < 2 || parentName.length > 120) {
      throw ApiError.badRequest("Please write your parent's name");
    }
    const classLevel = normalizeClassLevel(req.body.classLevel);
    const section = normalizeSectionLetter(req.body.section);
    if (!classLevel) throw ApiError.badRequest('Please choose your class (4 to 12)');
    if (!section) throw ApiError.badRequest('Please choose your section (A or B)');

    const clash = await prisma.studentProfile.findFirst({ where: { mobile }, select: { id: true } });
    if (clash) throw ApiError.conflict('This mobile number is already registered. Please sign in instead.');

    const session = await activeSession();
    const user = await prisma.user.create({
      data: {
        fullName,
        phone: mobile,
        passwordHash,
        issuedPassword: temporaryPassword,
        role: ROLES.STUDENT,
        status: USER_STATUS.ACTIVE,
        lastLoginAt: new Date(),
        studentProfile: {
          create: {
            admissionNo: `ADM-${uniqueSuffix()}`,
            mobile,
            guardianName: parentName,
            guardianPhone: null,
            academicSessionId: session.id,
            requestedClass: normalizeClass(classLevel),
            requestedSection: section,
            // The administrator approves every new account before homework
            // becomes visible to the student.
            approvalStatus: APPROVAL.PENDING,
          },
        },
      },
      include: PROFILE_INCLUDE,
    });

    return res.status(201).json({
      success: true,
      message: `Thanks ${fullName.split(' ')[0]}! Your account is waiting for the admin to approve it. You will see your homework after approval.`,
      data: {
        token: signToken(user),
        user: serializeUser(user),
        loginId: mobile,
        temporaryPassword,
        approvalStatus: APPROVAL.PENDING,
      },
    });
  }

  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw ApiError.badRequest('Please write a valid email address');
  }
  const clash = await prisma.user.findFirst({ where: { email }, select: { id: true } });
  if (clash) throw ApiError.conflict('This email is already registered. Please sign in instead.');

  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      passwordHash,
      role: ROLES.TEACHER,
      status: USER_STATUS.ACTIVE,
      lastLoginAt: new Date(),
      teacherProfile: {
        create: {
          employeeId: `TCH-${uniqueSuffix()}`,
          department: String(req.body.subject || '').trim() || null,
          joiningDate: new Date(),
        },
      },
    },
    include: PROFILE_INCLUDE,
  });

  return res.status(201).json({
    success: true,
    message: `Welcome ${fullName.split(' ')[0]}! You can give homework right away.`,
    data: { token: signToken(user), user: serializeUser(user) },
  });
});

const findUser = async (identifier) => {
  const value = String(identifier || '').trim();
  if (!value) return null;
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: value.toLowerCase() }, { phone: value }] },
    include: PROFILE_INCLUDE,
  });
  if (user) return user;
  const profile = await prisma.studentProfile.findFirst({ where: { mobile: value }, select: { userId: true } });
  if (!profile) return null;
  return prisma.user.findUnique({ where: { id: profile.userId }, include: PROFILE_INCLUDE });
};

const login = asyncHandler(async (req, res) => {
  const user = await findUser(req.body.identifier);
  const requestedRole = String(req.body.role || '').toUpperCase();

  if (!user) throw ApiError.unauthorized('No account found with that email or mobile number');
  if (requestedRole && [ROLES.ADMIN, ROLES.TEACHER, ROLES.STUDENT].includes(requestedRole) && user.role !== requestedRole) {
    throw ApiError.unauthorized(`This is not a ${requestedRole.toLowerCase()} account. Please choose the correct button.`);
  }

  const ok = await verifyPassword(String(req.body.password || ''), user.passwordHash);
  if (!ok) throw ApiError.unauthorized('Wrong password, please try again');
  if (user.status !== USER_STATUS.ACTIVE) {
    throw ApiError.forbidden('This account was removed by the school. Please contact the office.');
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  user.lastLoginAt = new Date();

  return res.json({
    success: true,
    message: `Welcome back, ${user.fullName.split(' ')[0]}!`,
    data: { token: signToken(user), user: serializeUser(user) },
  });
});

const me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: PROFILE_INCLUDE });
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  res.json({ success: true, data: { user: serializeUser(user) } });
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.unauthorized();
  const ok = await verifyPassword(String(req.body.currentPassword || ''), user.passwordHash);
  if (!ok) throw ApiError.badRequest('Your current password is wrong');
  const passwordHash = await hashPassword(assertPassword(req.body.newPassword));
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  res.json({ success: true, message: 'Password changed' });
});

module.exports = { register, login, me, changePassword };
