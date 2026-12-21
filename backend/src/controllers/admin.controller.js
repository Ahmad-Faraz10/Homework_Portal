'use strict';
/**
 * Admin module - deliberately small.
 *
 * The admin only looks at teacher and student profiles and can remove an
 * account. Classes, subjects and homework are handled by teachers directly,
 * so there are no classroom requests, approvals or assignment paperwork here.
 */
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { classLabel, normalizeClass } = require('../services/classroom');
const { ROLES, USER_STATUS, SUBMISSION_STATUS } = require('../config/constants');
const { hashPassword, generateTemporaryPassword } = require('../utils/password');
const { recordAudit } = require('../middleware/audit');
const { databaseStorage } = require('../services/storage');
const {
  exportBackup,
  exportSectionCsv,
  restoreBackup: restoreBackupData,
} = require('../services/backup');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const assertPassword = (value) => {
  const password = String(value || '');
  if (password.length < 6) throw ApiError.badRequest('Password must be at least 6 characters');
  if (password.length > 72) throw ApiError.badRequest('Password is too long');
  return password;
};

const employeeIdFor = () => `TCH-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;

const teacherRow = (user) => ({
  id: user.id,
  teacherProfileId: user.teacherProfile ? user.teacherProfile.id : null,
  name: user.fullName,
  email: user.email || null,
  employeeId: user.teacherProfile ? user.teacherProfile.employeeId : null,
  department: user.teacherProfile ? user.teacherProfile.department || null : null,
  qualification: user.teacherProfile ? user.teacherProfile.qualification || null : null,
  status: user.status,
  homeworkCount: user.teacherProfile && user.teacherProfile._count ? user.teacherProfile._count.assignments : 0,
  joinedAt: user.createdAt,
});

const studentRow = (user) => {
  const profile = user.studentProfile;
  return {
    id: user.id,
    studentProfileId: profile ? profile.id : null,
    name: user.fullName,
    mobile: user.phone || (profile ? profile.mobile : null),
    parentName: profile ? profile.guardianName : null,
    contact: profile ? profile.guardianPhone : null,
    className: profile ? classLabel(profile.requestedClass, profile.requestedSection) : null,
    classLevel: profile ? String(profile.requestedClass || '').replace(/[^\d]/g, '') || null : null,
    section: profile ? profile.requestedSection : null,
    pendingClass: profile ? profile.pendingClass || null : null,
    pendingClassName:
      profile && profile.pendingClass
        ? classLabel(profile.pendingClass, profile.requestedSection)
        : null,
    pendingClassRequestedAt: profile ? profile.pendingClassRequestedAt || null : null,
    approvalStatus: profile ? profile.approvalStatus : 'APPROVED',
    password: user.issuedPassword || null,
    status: user.status,
    submittedCount: profile && profile._count ? profile._count.submissions : 0,
    joinedAt: user.createdAt,
  };
};

const overview = asyncHandler(async (req, res) => {
  const [students, teachers, homework, submissions, graded, recentStudents, recentTeachers] = await Promise.all([
    prisma.user.count({ where: { role: ROLES.STUDENT, status: USER_STATUS.ACTIVE } }),
    prisma.user.count({ where: { role: ROLES.TEACHER, status: USER_STATUS.ACTIVE } }),
    prisma.assignment.count(),
    prisma.submission.count(),
    prisma.submission.count({ where: { status: SUBMISSION_STATUS.EVALUATED } }),
    prisma.user.findMany({
      where: { role: ROLES.STUDENT },
      include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.user.findMany({
      where: { role: ROLES.TEACHER },
      include: { teacherProfile: { include: { _count: { select: { assignments: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
  ]);

  res.json({
    success: true,
    data: {
      stats: { students, teachers, homework, submissions, graded },
      recentStudents: recentStudents.map(studentRow),
      recentTeachers: recentTeachers.map(teacherRow),
    },
  });
});

const listTeachers = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { role: ROLES.TEACHER },
    include: { teacherProfile: { include: { _count: { select: { assignments: true } } } } },
    orderBy: { fullName: 'asc' },
  });
  res.json({ success: true, data: { teachers: users.map(teacherRow) } });
});

/** Admin creates a teacher account; the password is generated unless supplied. */
const createTeacher = asyncHandler(async (req, res) => {
  const fullName = String(req.body.fullName || '').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 120) {
    throw ApiError.badRequest('Please write the teacher full name');
  }

  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 180) {
    throw ApiError.badRequest('Please write a valid email address');
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) throw ApiError.conflict('An account with this email already exists');

  let employeeId = String(req.body.employeeId || '').trim().toUpperCase();
  if (employeeId) {
    if (employeeId.length > 30) throw ApiError.badRequest('Employee ID is too long');
    const clash = await prisma.teacherProfile.findUnique({ where: { employeeId }, select: { id: true } });
    if (clash) throw ApiError.conflict('This employee ID is already used by another teacher');
  } else {
    employeeId = employeeIdFor();
  }

  const suppliedPassword = String(req.body.password || '');
  const password = suppliedPassword ? assertPassword(suppliedPassword) : generateTemporaryPassword();
  const passwordHash = await hashPassword(password);

  const department = String(req.body.department || '').trim() || null;
  const qualification = String(req.body.qualification || '').trim() || null;

  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      passwordHash,
      issuedPassword: password,
      role: ROLES.TEACHER,
      status: USER_STATUS.ACTIVE,
      teacherProfile: {
        create: { employeeId, department, qualification, joiningDate: new Date() },
      },
    },
    include: { teacherProfile: { include: { _count: { select: { assignments: true } } } } },
  });

  recordAudit(req, {
    action: 'TEACHER_CREATED',
    entity: 'User',
    entityId: user.id,
    meta: { email, employeeId },
  });

  res.status(201).json({
    success: true,
    message: `${fullName} can now sign in as a teacher.`,
    data: {
      teacher: teacherRow(user),
      credentials: { email, password },
    },
  });
});

const getTeacher = asyncHandler(async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.TEACHER },
    include: { teacherProfile: { include: { _count: { select: { assignments: true } } } } },
  });
  if (!user) throw ApiError.notFound('Teacher not found');

  const assignments = user.teacherProfile
    ? await prisma.assignment.findMany({
        where: { teacherId: user.teacherProfile.id },
        include: { classroom: true, subject: true, _count: { select: { submissions: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      })
    : [];

  res.json({
    success: true,
    data: {
      teacher: teacherRow(user),
      homework: assignments.map((item) => ({
        id: item.id,
        title: item.title,
        subject: item.subject.name,
        className: classLabel(item.classroom.name, item.classroom.section),
        maxMarks: item.maxMarks,
        dueDate: item.dueDate,
        status: item.status,
        submittedCount: item._count.submissions,
      })),
    },
  });
});

const listStudents = asyncHandler(async (req, res) => {
  const approval = String(req.query.approval || '').toUpperCase();
  const classLevel = String(req.query.classLevel || '').trim();
  const sort = String(req.query.sort || 'newest').toLowerCase();

  const where = { role: ROLES.STUDENT };
  if (classLevel) where.studentProfile = { requestedClass: normalizeClass(classLevel) };
  if (['PENDING', 'APPROVED', 'REJECTED'].includes(approval)) {
    where.studentProfile = { ...(where.studentProfile || {}), approvalStatus: approval };
  }

  const users = await prisma.user.findMany({
    where,
    include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
    orderBy: sort === 'name' ? { fullName: 'asc' } : { createdAt: 'desc' },
  });

  const rows = users.map(studentRow);
  res.json({
    success: true,
    data: {
      students: rows,
      pendingCount: rows.filter((item) => item.approvalStatus === 'PENDING').length,
      classes: [...new Set(rows.map((item) => item.classLevel).filter(Boolean))].sort(
        (a, b) => Number(a) - Number(b)
      ),
    },
  });
});

const getStudent = asyncHandler(async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.STUDENT },
    include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
  });
  if (!user) throw ApiError.notFound('Student not found');

  const submissions = user.studentProfile
    ? await prisma.submission.findMany({
        where: { studentId: user.studentProfile.id },
        include: {
          assignment: { include: { subject: true, classroom: true } },
          attempts: {
            orderBy: { attemptNo: 'desc' },
            include: { files: true, evaluation: true },
          },
        },
        orderBy: { submittedAt: 'desc' },
      })
    : [];

  const graded = submissions.filter((item) => item.status === SUBMISSION_STATUS.EVALUATED);
  const obtained = graded.reduce((sum, item) => sum + (item.obtainedMarks || 0), 0);
  const possible = graded.reduce((sum, item) => sum + item.assignment.maxMarks, 0);

  res.json({
    success: true,
    data: {
      student: studentRow(user),
      percentage: possible > 0 ? Math.round((obtained / possible) * 100) : null,
      results: submissions.map((item) => ({
        id: item.id,
        title: item.assignment.title,
        subject: item.assignment.subject.name,
        className: classLabel(item.assignment.classroom.name, item.assignment.classroom.section),
        maxMarks: item.assignment.maxMarks,
        marks: item.status === SUBMISSION_STATUS.EVALUATED ? item.obtainedMarks : null,
        status: item.status,
        submittedAt: item.submittedAt,
        comment: item.status === SUBMISSION_STATUS.EVALUATED ? item.feedback : null,
        answerText: item.attempts[0] ? item.attempts[0].answerText : null,
        answerFiles: item.attempts[0]
          ? item.attempts[0].files.map((file) => ({ id: file.id, name: file.fileName, mimeType: file.mimeType }))
          : [],
        attempts: item.attempts.map((attempt) => ({
          attemptNo: attempt.attemptNo,
          submittedAt: attempt.submittedAt,
          answerText: attempt.answerText,
          files: attempt.files.map((file) => ({ id: file.id, name: file.fileName, mimeType: file.mimeType })),
          marks: attempt.evaluation ? attempt.evaluation.marks : null,
          comment: attempt.evaluation ? attempt.evaluation.comments : null,
        })),
      })),
    },
  });
});

/** New registrations wait here until the admin approves or removes them. */
const listPendingStudents = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { role: ROLES.STUDENT, studentProfile: { approvalStatus: 'PENDING' } },
    include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ success: true, data: { students: users.map(studentRow) } });
});

const setStudentApproval = asyncHandler(async (req, res) => {
  const decision = String(req.body.approvalStatus || '').toUpperCase();
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    throw ApiError.badRequest('Choose approved or rejected');
  }

  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.STUDENT },
    include: { studentProfile: true },
  });
  if (!user || !user.studentProfile) throw ApiError.notFound('Student not found');

  await prisma.studentProfile.update({
    where: { id: user.studentProfile.id },
    data: { approvalStatus: decision, approvedById: req.user.id, approvedAt: new Date() },
  });

  await prisma.notification.create({
    data: {
      userId: user.id,
      title: decision === 'APPROVED' ? 'Your account is approved' : 'Your account was not approved',
      message:
        decision === 'APPROVED'
          ? 'Welcome! You can now open and send homework for your class.'
          : 'Please ask the school office about your registration.',
      type: 'ACCOUNT_APPROVED',
      link: decision === 'APPROVED' ? '/student' : null,
    },
  });

  recordAudit(req, {
    action: decision === 'APPROVED' ? 'STUDENT_APPROVED' : 'STUDENT_REJECTED',
    entity: 'User',
    entityId: user.id,
  });

  res.json({
    success: true,
    message:
      decision === 'APPROVED'
        ? `${user.fullName} is approved and can see homework now.`
        : `${user.fullName} is not approved and cannot see homework.`,
    data: { id: user.id, approvalStatus: decision },
  });
});

/** Permanently deleting a student erases the account and its homework answers. */
const deleteTeacherPermanently = asyncHandler(async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.TEACHER },
    include: { teacherProfile: { select: { id: true } } },
  });
  if (!user) throw ApiError.notFound('Teacher not found');

  const profileId = user.teacherProfile ? user.teacherProfile.id : null;

  await prisma.$transaction(async (tx) => {
    if (profileId) {
      // Homework this teacher gave, with the answers and marks attached to it.
      const assignments = await tx.assignment.findMany({ where: { teacherId: profileId }, select: { id: true } });
      const assignmentIds = assignments.map((item) => item.id);
      if (assignmentIds.length) {
        const submissions = await tx.submission.findMany({
          where: { assignmentId: { in: assignmentIds } },
          select: { id: true },
        });
        const submissionIds = submissions.map((item) => item.id);
        if (submissionIds.length) {
          const attempts = await tx.submissionAttempt.findMany({
            where: { submissionId: { in: submissionIds } },
            select: { id: true },
          });
          const attemptIds = attempts.map((item) => item.id);
          if (attemptIds.length) {
            await tx.evaluation.deleteMany({ where: { attemptId: { in: attemptIds } } });
            await tx.submissionFile.deleteMany({ where: { attemptId: { in: attemptIds } } });
          }
          await tx.submissionAttempt.deleteMany({ where: { submissionId: { in: submissionIds } } });
          await tx.submission.deleteMany({ where: { id: { in: submissionIds } } });
        }
        await tx.assignmentAttachment.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
      }

      // Marks this teacher published on other teachers' homework.
      await tx.evaluation.deleteMany({ where: { evaluatorId: profileId } });
      // Their classrooms (enrollments, subjects and requests follow the classroom).
      await tx.classroom.deleteMany({ where: { teacherId: profileId } });
      await tx.teacherClassSubject.deleteMany({ where: { teacherId: profileId } });
      await tx.classroomRequest.deleteMany({ where: { teacherId: profileId } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.teacherProfile.delete({ where: { id: profileId } });
    }
    await tx.user.delete({ where: { id: user.id } });
  });

  recordAudit(req, { action: 'TEACHER_DELETED', entity: 'User', entityId: user.id, meta: { name: user.fullName } });

  res.json({
    success: true,
    message: `${user.fullName} and their homework were deleted permanently.`,
    data: { id: user.id },
  });
});

const deleteStudentPermanently = asyncHandler(async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.STUDENT },
    include: { studentProfile: { select: { id: true } } },
  });
  if (!user) throw ApiError.notFound('Student not found');
  if (user.role === ROLES.ADMIN) throw ApiError.forbidden('The administrator account cannot be removed');

  const profileId = user.studentProfile ? user.studentProfile.id : null;

  await prisma.$transaction(async (tx) => {
    if (profileId) {
      const submissions = await tx.submission.findMany({ where: { studentId: profileId }, select: { id: true } });
      const submissionIds = submissions.map((item) => item.id);
      if (submissionIds.length) {
        const attempts = await tx.submissionAttempt.findMany({
          where: { submissionId: { in: submissionIds } },
          select: { id: true },
        });
        const attemptIds = attempts.map((item) => item.id);
        if (attemptIds.length) {
          await tx.evaluation.deleteMany({ where: { attemptId: { in: attemptIds } } });
          await tx.submissionFile.deleteMany({ where: { attemptId: { in: attemptIds } } });
        }
        await tx.submissionAttempt.deleteMany({ where: { submissionId: { in: submissionIds } } });
        await tx.submission.deleteMany({ where: { id: { in: submissionIds } } });
      }
      await tx.studentEnrollment.deleteMany({ where: { studentId: profileId } });
      await tx.studentProfile.delete({ where: { id: profileId } });
    }
    await tx.user.delete({ where: { id: user.id } });
  });

  recordAudit(req, { action: 'STUDENT_DELETED', entity: 'User', entityId: user.id, meta: { name: user.fullName } });

  res.json({
    success: true,
    message: `${user.fullName} and their homework answers were deleted permanently.`,
    data: { id: user.id },
  });
});

/** Reports whether student data survives the next deploy. */
const storageInfo = asyncHandler(async (req, res) => {
  // Measured on every request: never let a browser or proxy replay an old figure.
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.json({ success: true, data: await databaseStorage() });
});

/** `2026-12-11-1530` - keeps every downloaded file name unique. */
const stamp = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(
    now.getUTCMinutes()
  )}`;
};

const sendDownload = (res, { body, filename, contentType }) => {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(body);
};

/** Everything the portal needs to be put back exactly as it is now. */
const downloadBackup = asyncHandler(async (req, res) => {
  const dump = await exportBackup();
  recordAudit(req, {
    action: 'BACKUP_DOWNLOAD',
    entity: 'Backup',
    meta: { totalRecords: dump.totalRecords, files: dump.uploads.included },
  });
  sendDownload(res, {
    body: JSON.stringify(dump),
    filename: `school-portal-backup-${stamp()}.json`,
    contentType: 'application/json; charset=utf-8',
  });
});

/** One readable spreadsheet: student logins, teacher logins, homework or reports. */
const downloadBackupSection = asyncHandler(async (req, res) => {
  const section = await exportSectionCsv(req.params.section);
  recordAudit(req, {
    action: 'BACKUP_EXPORT',
    entity: 'Backup',
    entityId: req.params.section,
    meta: { rows: section.rowCount },
  });
  sendDownload(res, {
    body: section.csv,
    filename: `${section.filename}-${stamp()}.csv`,
    contentType: 'text/csv; charset=utf-8',
  });
});

/** Upload a downloaded backup after maintenance: it replaces the whole database. */
const uploadBackup = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer || !req.file.buffer.length) {
    throw ApiError.badRequest('Choose the backup file you downloaded before maintenance');
  }
  let dump;
  try {
    dump = JSON.parse(req.file.buffer.toString('utf8'));
  } catch {
    throw ApiError.badRequest('That file is not a valid backup file (it could not be read)');
  }

  const result = await restoreBackupData(dump);
  recordAudit(req, {
    action: 'BACKUP_RESTORE',
    entity: 'Backup',
    meta: { totalRecords: result.totalRecords, backupCreatedAt: result.backupCreatedAt },
  });

  res.json({
    success: true,
    message: `Backup restored. ${result.totalRecords} records and ${result.filesRestored} files are back in the portal.`,
    data: result,
  });
});

/** Removing an account keeps the homework history but stops all sign-in. */
const removeUser = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
  if (!user) throw ApiError.notFound('Account not found');
  if (user.role === ROLES.ADMIN) throw ApiError.forbidden('The administrator account cannot be removed');

  await prisma.user.update({ where: { id: user.id }, data: { status: USER_STATUS.INACTIVE } });
  res.json({
    success: true,
    message: `${user.fullName} removed. They can no longer sign in.`,
    data: { id: user.id, status: USER_STATUS.INACTIVE },
  });
});

const restoreUser = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
  if (!user) throw ApiError.notFound('Account not found');
  await prisma.user.update({ where: { id: user.id }, data: { status: USER_STATUS.ACTIVE } });
  res.json({ success: true, message: `${user.fullName} can sign in again.`, data: { id: user.id, status: USER_STATUS.ACTIVE } });
});

/** Class changes a student asked for wait here until the admin decides. */
const listClassRequests = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { role: ROLES.STUDENT, studentProfile: { pendingClass: { not: null } } },
    include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ success: true, data: { students: users.map(studentRow) } });
});

/** Approving moves the student to the requested class; rejecting keeps the old one. */
const setClassChangeDecision = asyncHandler(async (req, res) => {
  const decision = String(req.body.decision || req.body.approvalStatus || '').toUpperCase();
  if (!['APPROVE', 'REJECT'].includes(decision)) {
    throw ApiError.badRequest('Choose approve or reject');
  }

  const user = await prisma.user.findFirst({
    where: { id: Number(req.params.id), role: ROLES.STUDENT },
    include: { studentProfile: true },
  });
  if (!user || !user.studentProfile) throw ApiError.notFound('Student not found');
  const profile = user.studentProfile;
  if (!profile.pendingClass) {
    throw ApiError.badRequest('This student has no class change waiting for approval');
  }

  const oldClassName = classLabel(profile.requestedClass, profile.requestedSection);
  const requestedClassName = classLabel(profile.pendingClass, profile.requestedSection);

  if (decision === 'APPROVE') {
    await prisma.studentProfile.update({
      where: { id: profile.id },
      data: {
        requestedClass: profile.pendingClass,
        pendingClass: null,
        pendingClassRequestedAt: null,
        approvedById: req.user.id,
        approvedAt: new Date(),
      },
    });
  } else {
    await prisma.studentProfile.update({
      where: { id: profile.id },
      data: { pendingClass: null, pendingClassRequestedAt: null },
    });
  }

  await prisma.notification.create({
    data: {
      userId: user.id,
      title: decision === 'APPROVE' ? 'Class change approved' : 'Class change not approved',
      message:
        decision === 'APPROVE'
          ? `The admin approved your class change. You are now in ${requestedClassName}.`
          : `The admin did not approve your class change. You stay in ${oldClassName}.`,
      type: 'CLASS_CHANGE',
      link: '/student/profile',
    },
  });

  recordAudit(req, {
    action: decision === 'APPROVE' ? 'STUDENT_CLASS_CHANGE_APPROVED' : 'STUDENT_CLASS_CHANGE_REJECTED',
    entity: 'User',
    entityId: user.id,
  });

  res.json({
    success: true,
    message:
      decision === 'APPROVE'
        ? `${user.fullName} is now in ${requestedClassName}.`
        : `Class change rejected. ${user.fullName} stays in ${oldClassName}.`,
    data: {
      id: user.id,
      decision,
      className: decision === 'APPROVE' ? requestedClassName : oldClassName,
      classLevel: String((decision === 'APPROVE' ? profile.pendingClass : profile.requestedClass) || '').replace(/[^\d]/g, '') || null,
      section: profile.requestedSection,
      pendingClass: null,
    },
  });
});

module.exports = {
  overview,
  listTeachers,
  createTeacher,
  getTeacher,
  listStudents,
  getStudent,
  removeUser,
  restoreUser,
  listPendingStudents,
  setStudentApproval,
  listClassRequests,
  setClassChangeDecision,
  deleteTeacherPermanently,
  deleteStudentPermanently,
  storageInfo,
  downloadBackup,
  downloadBackupSection,
  uploadBackup,
};
