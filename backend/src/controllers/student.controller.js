'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { studentIdOf } = require('../services/actors');
const { computeStudentAnalytics } = require('../services/analytics');
const { hashPassword, verifyPassword } = require('../utils/password');
const { recordAudit } = require('../middleware/audit');
const { AUDIT_ACTIONS } = require('../config/constants');

const studentInclude = {
  user: { select: { id: true, fullName: true, email: true, phone: true, status: true, lastLoginAt: true, createdAt: true } },
  academicSession: true,
  enrollments: {
    include: {
      classroom: {
        include: {
          academicSession: true,
          teacher: { include: { user: { select: { fullName: true } } } },
          classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
        },
      },
    },
  },
};

const dashboard = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const analytics = await computeStudentAnalytics(studentId);

  const [notifications, unread, enrollments] = await Promise.all([
    prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
    prisma.studentEnrollment.findMany({
      where: { studentId },
      include: { classroom: { include: { academicSession: true } } },
      orderBy: { requestedAt: 'desc' },
    }),
  ]);

  res.json({
    success: true,
    data: { ...analytics, notifications, unreadNotifications: unread, enrollments },
  });
});

const profile = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const student = await prisma.studentProfile.findUnique({ where: { id: studentId }, include: studentInclude });
  if (!student) throw ApiError.notFound('Student profile not found');
  res.json({ success: true, data: { student } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const { fullName, phone, parentName, parentContact } = req.body;

  const updated = await prisma.$transaction(async (tx) => {
    if (fullName || phone) {
      await tx.user.update({
        where: { id: req.user.id },
        data: { ...(fullName ? { fullName } : {}), ...(phone !== undefined ? { phone } : {}) },
      });
    }
    return tx.studentProfile.update({
      where: { id: studentId },
      data: {
        ...(parentName !== undefined ? { parentName } : {}),
        ...(parentContact !== undefined ? { parentContact } : {}),
      },
      include: studentInclude,
    });
  });

  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'StudentProfile', entityId: studentId });
  res.json({ success: true, message: 'Profile updated', data: { student: updated } });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) throw ApiError.badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'User', entityId: user.id, meta: { passwordChanged: true } });
  res.json({ success: true, message: 'Password updated' });
});

const classrooms = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { studentId },
    include: {
      classroom: {
        include: {
          academicSession: true,
          teacher: { include: { user: { select: { fullName: true, email: true } } } },
          classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
        },
      },
    },
    orderBy: { requestedAt: 'desc' },
  });
  res.json({ success: true, data: { enrollments } });
});

const sessions = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { studentId },
    include: { classroom: { include: { academicSession: true } } },
  });
  const map = new Map();
  for (const enrollment of enrollments) {
    const session = enrollment.classroom.academicSession;
    map.set(session.id, session);
  }
  res.json({ success: true, data: { sessions: [...map.values()] } });
});

const results = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const academicSessionId = req.validatedQuery?.academicSessionId;

  const submissions = await prisma.submission.findMany({
    where: {
      studentId,
      ...(academicSessionId ? { assignment: { classroom: { academicSessionId } } } : {}),
    },
    include: {
      assignment: { include: { subject: true, classroom: { include: { academicSession: true } } } },
      attempts: { include: { evaluation: true } },
    },
    orderBy: { submittedAt: 'desc' },
  });

  const items = [];
  for (const submission of submissions) {
    const attempt = [...submission.attempts].sort((a, b) => b.attemptNo - a.attemptNo).find(
      (entry) => entry.evaluation && entry.evaluation.status === 'PUBLISHED'
    );
    if (!attempt) continue;
    items.push({
      submissionId: submission.id,
      assignmentId: submission.assignmentId,
      assignmentTitle: submission.assignment.title,
      subject: submission.assignment.subject.name,
      classroom: `${submission.assignment.classroom.name} - ${submission.assignment.classroom.section}`,
      academicSession: submission.assignment.classroom.academicSession?.name || null,
      submittedAt: submission.submittedAt,
      isLate: submission.isLate,
      obtainedMarks: attempt.evaluation.marks,
      maxMarks: submission.assignment.maxMarks,
      comments: attempt.evaluation.comments,
      evaluatedAt: attempt.evaluation.publishedAt,
      status: submission.status,
    });
  }

  res.json({ success: true, data: { results: items } });
});

const performance = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const academicSessionId = req.validatedQuery?.academicSessionId
    ? Number(req.validatedQuery.academicSessionId)
    : undefined;
  const analytics = await computeStudentAnalytics(studentId, { academicSessionId });
  res.json({ success: true, data: analytics });
});

module.exports = { dashboard, profile, updateProfile, changePassword, classrooms, sessions, results, performance };
