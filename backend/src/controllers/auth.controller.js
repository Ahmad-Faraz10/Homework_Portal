'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/token');
const { serializeUser } = require('../utils/serialize');
const { recordAudit } = require('../middleware/audit');
const { notifyTeacherOfClassroom } = require('../services/notify');
const { AUDIT_ACTIONS, NOTIFICATION_TYPES, APPROVAL, ROLES } = require('../config/constants');

const register = asyncHandler(async (req, res) => {
  const body = req.body;

  const session = await prisma.academicSession.findUnique({ where: { id: body.academicSessionId } });
  if (!session) throw ApiError.badRequest('Academic session not found');

  const existingEmail = await prisma.user.findUnique({ where: { email: body.email } });
  if (existingEmail) throw ApiError.conflict('An account with this email already exists');

  const existingAdmission = await prisma.studentProfile.findUnique({ where: { admissionNo: body.admissionNo } });
  if (existingAdmission) throw ApiError.conflict('This admission number is already registered');

  const passwordHash = await hashPassword(body.password);

  const classroom = await prisma.classroom.findFirst({
    where: {
      academicSessionId: session.id,
      name: { equals: body.classLevel },
      section: { equals: body.section },
      status: 'ACTIVE',
    },
  });

  const user = await prisma.user.create({
    data: {
      email: body.email,
      passwordHash,
      role: ROLES.STUDENT,
      fullName: body.fullName,
      phone: body.mobile,
      status: 'ACTIVE',
      studentProfile: {
        create: {
          admissionNo: body.admissionNo,
          rollNo: body.rollNo || null,
          mobile: body.mobile,
          guardianName: body.guardianName,
          guardianPhone: body.guardianPhone,
          academicSessionId: session.id,
          requestedClass: body.classLevel,
          requestedSection: body.section,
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
      message: `${body.fullName} (${body.admissionNo}) registered for ${classroom.name} - ${classroom.section} and needs approval.`,
      type: NOTIFICATION_TYPES.ENROLLMENT_DECIDED,
      link: '/teacher/student-approvals',
    });
  }

  recordAudit(req, {
    action: AUDIT_ACTIONS.REGISTER,
    entity: 'User',
    entityId: user.id,
    meta: { email: user.email, admissionNo: body.admissionNo },
  });

  res.status(201).json({
    success: true,
    message: classroom
      ? 'Registration received. Your class teacher must approve your account before you can access homework.'
      : 'Registration received. The school office will assign you to a classroom and approve your account.',
    data: { user: serializeUser(user) },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({
    where: { email },
    include: { teacherProfile: true, studentProfile: true },
  });

  const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !passwordOk) {
    recordAudit(req, { action: AUDIT_ACTIONS.LOGIN_FAILED, entity: 'User', meta: { email } });
    throw ApiError.unauthorized('Invalid email or password');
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
