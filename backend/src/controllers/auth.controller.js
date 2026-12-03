'use strict';
const crypto = require('node:crypto');
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/token');
const { serializeUser } = require('../utils/serialize');
const { recordAudit } = require('../middleware/audit');
const { notifyTeacherOfClassroom } = require('../services/notify');
const { AUDIT_ACTIONS, NOTIFICATION_TYPES, APPROVAL, ROLES } = require('../config/constants');

const normalizeMobile = (value) => String(value || '').replace(/[^0-9]/g, '');

/** Short, policy-compliant temporary password handed to the student once. */
function generateTemporaryPassword() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const pick = (set, count) =>
    Array.from(crypto.randomBytes(count), (byte) => set[byte % set.length]).join('');
  return `${pick(letters, 6)}${pick(digits, 2)}`;
}

/** Admission numbers stay internal and unique; students never type one. */
async function nextAdmissionNo() {
  const year = new Date().getFullYear();
  for (let sequence = 1; sequence <= 9999; sequence += 1) {
    const candidate = `ADM-${year}-${String(sequence).padStart(4, '0')}`;
    const existing = await prisma.studentProfile.findUnique({ where: { admissionNo: candidate } });
    if (!existing) return candidate;
  }
  return `ADM-${year}-${Date.now()}`;
}

/**
 * Student self-registration: name, mobile number, class, section and a contact
 * number. The account stays PENDING until a classroom teacher approves it.
 */
const register = asyncHandler(async (req, res) => {
  const { fullName, mobile, classLevel, section, contact } = req.body;

  const session =
    (await prisma.academicSession.findFirst({ where: { isActive: true }, orderBy: { startDate: 'desc' } })) ||
    (await prisma.academicSession.findFirst({ orderBy: { startDate: 'desc' } }));
  if (!session) {
    throw ApiError.badRequest('Registration is closed: no academic session exists yet. Please contact the school office.');
  }

  const normalizedMobile = normalizeMobile(mobile);
  const duplicate = await prisma.user.findFirst({
    where: {
      OR: [{ phone: normalizedMobile }, { studentProfile: { is: { mobile: normalizedMobile } } }],
    },
  });
  if (duplicate) {
    throw ApiError.conflict('This mobile number is already registered. Sign in with it or contact the school office.');
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const admissionNo = await nextAdmissionNo();

  // Link to a classroom automatically only when that class and section already exist.
  const classroom = await prisma.classroom.findFirst({
    where: {
      academicSessionId: session.id,
      name: { equals: classLevel },
      section: { equals: section },
      status: 'ACTIVE',
    },
  });

  const user = await prisma.user.create({
    data: {
      email: null,
      phone: normalizedMobile,
      passwordHash,
      role: ROLES.STUDENT,
      fullName,
      status: 'ACTIVE',
      studentProfile: {
        create: {
          admissionNo,
          mobile: normalizedMobile,
          guardianPhone: normalizeMobile(contact),
          academicSessionId: session.id,
          requestedClass: classLevel,
          requestedSection: section,
          approvalStatus: APPROVAL.PENDING,
          enrollments: classroom
            ? {
                create: {
                  classroomId: classroom.id,
                  status: APPROVAL.PENDING,
                },
              }
            : undefined,
        },
      },
    },
    include: { studentProfile: true },
  });

  if (classroom) {
    await notifyTeacherOfClassroom(classroom.id, {
      title: 'New student registration',
      message: `${fullName} (${normalizedMobile}) registered for ${classroom.name} - ${classroom.section} and needs approval.`,
      type: NOTIFICATION_TYPES.ENROLLMENT_DECIDED,
      link: '/teacher/student-approvals',
    });
  }

  recordAudit(req, {
    action: AUDIT_ACTIONS.REGISTER,
    entity: 'User',
    entityId: user.id,
    meta: { mobile: normalizedMobile, admissionNo },
  });

  res.status(201).json({
    success: true,
    message: classroom
      ? 'Registration received. Your class teacher must approve your account before homework becomes available.'
      : 'Registration received. The school office will place you in a classroom and a teacher will approve your account.',
    data: {
      user: serializeUser(user),
      loginId: normalizedMobile,
      temporaryPassword,
    },
  });
});

/** Sign in with an email address (staff) or a mobile number (students). */
const login = asyncHandler(async (req, res) => {
  const { password } = req.body;
  const identifier = String(req.body.identifier || req.body.email || '').trim();
  const digits = normalizeMobile(identifier);

  const where = { OR: [{ email: identifier.toLowerCase() }] };
  if (digits.length >= 7) {
    where.OR.push(
      { phone: digits },
      { phone: identifier },
      { studentProfile: { is: { mobile: digits } } }
    );
  }

  const user = await prisma.user.findFirst({
    where,
    include: { teacherProfile: true, studentProfile: true },
  });

  const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !passwordOk) {
    recordAudit(req, { action: AUDIT_ACTIONS.LOGIN_FAILED, entity: 'User', meta: { identifier } });
    throw ApiError.unauthorized('Invalid login details');
  }
  if (user.status !== 'ACTIVE') {
    throw ApiError.forbidden('Your account has been deactivated. Please contact the school administrator.');
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  recordAudit(req, { action: AUDIT_ACTIONS.LOGIN, entity: 'User', entityId: user.id, meta: { role: user.role } });

  res.json({
    success: true,
    data: { token: signToken(user), user: serializeUser(user) },
  });
});

const me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: { teacherProfile: true, studentProfile: { include: { academicSession: true } } },
  });
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  let classroomCount = 0;
  if (user.teacherProfile) {
    const [owned, links] = await Promise.all([
      prisma.classroom.count({ where: { teacherId: user.teacherProfile.id } }),
      prisma.teacherClassSubject.count({ where: { teacherId: user.teacherProfile.id, isActive: true } }),
    ]);
    classroomCount = owned + links;
  }

  res.json({
    success: true,
    data: {
      user: serializeUser(user),
      academicSession: user.studentProfile?.academicSession || null,
      classroomCount,
    },
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) throw ApiError.badRequest('Current password is incorrect');
  if (await verifyPassword(newPassword, user.passwordHash)) {
    throw ApiError.badRequest('New password must be different from the current password');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword) },
  });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'User', entityId: user.id, meta: { field: 'password' } });

  res.json({ success: true, message: 'Password updated successfully' });
});

// Public: registration dropdowns only expose names, never personal data.
const publicSessions = asyncHandler(async (req, res) => {
  const sessions = await prisma.academicSession.findMany({
    orderBy: { startDate: 'desc' },
    select: { id: true, name: true, isActive: true, startDate: true, endDate: true },
  });
  res.json({ success: true, data: { sessions } });
});

const publicClassrooms = asyncHandler(async (req, res) => {
  const sessionId = Number.parseInt(req.query.academicSessionId, 10);
  const classrooms = await prisma.classroom.findMany({
    where: { status: 'ACTIVE', ...(sessionId ? { academicSessionId: sessionId } : {}) },
    orderBy: [{ name: 'asc' }, { section: 'asc' }],
    select: { id: true, name: true, section: true, academicSessionId: true },
  });
  res.json({ success: true, data: { classrooms } });
});

module.exports = { register, login, me, changePassword, publicSessions, publicClassrooms };
