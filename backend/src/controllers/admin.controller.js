'use strict';
const crypto = require('crypto');
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { hashPassword, generateTemporaryPassword } = require('../utils/password');
const { serializeUser } = require('../utils/serialize');
const { recordAudit } = require('../middleware/audit');
const { getPagination, paginated } = require('../utils/pagination');
const { notify } = require('../services/notify');
const { computeStudentAnalytics, computeClassroomAnalytics, computeSubjectAnalytics } = require('../services/analytics');
const { ROLES, AUDIT_ACTIONS, NOTIFICATION_TYPES, APPROVAL } = require('../config/constants');

const joinCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();

/**
 * The admin teacher list is built from user rows, so screens send the user id
 * while teacher records are keyed by TeacherProfile id. Accept either one so a
 * teacher that exists in the list can never answer "Teacher not found".
 */
async function resolveTeacherProfileId(id) {
  const numeric = Number(id);
  if (!Number.isInteger(numeric) || numeric <= 0) return null;

  const byProfile = await prisma.teacherProfile.findUnique({ where: { id: numeric }, select: { id: true } });
  if (byProfile) return byProfile.id;

  const byUser = await prisma.teacherProfile.findUnique({ where: { userId: numeric }, select: { id: true } });
  return byUser ? byUser.id : null;
}

/* ---------------------------------- stats --------------------------------- */

const getStats = asyncHandler(async (req, res) => {
  const [
    students,
    teachers,
    classrooms,
    subjects,
    assignments,
    submissions,
    pendingStudents,
    pendingRequests,
    pendingEvaluations,
    publishedAssignments,
  ] = await Promise.all([
    prisma.studentProfile.count(),
    prisma.teacherProfile.count(),
    prisma.classroom.count(),
    prisma.subject.count(),
    prisma.assignment.count(),
    prisma.submission.count({ where: { status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW', 'EVALUATED', 'RESUBMISSION_REQUESTED'] } } }),
    prisma.studentProfile.count({ where: { approvalStatus: APPROVAL.PENDING } }),
    prisma.classroomRequest.count({ where: { status: 'PENDING' } }),
    prisma.submission.count({ where: { status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW'] } } }),
    prisma.assignment.count({ where: { status: 'PUBLISHED' } }),
  ]);

  const recentAudit = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: { user: { select: { fullName: true, role: true } } },
  });

  res.json({
    success: true,
    data: {
      totals: {
        students,
        teachers,
        classrooms,
        subjects,
        assignments,
        submissions,
        publishedAssignments,
        pendingStudents,
        pendingRequests,
        pendingEvaluations,
        pendingTeacherApprovals: pendingRequests,
      },
      recentActivity: recentAudit,
    },
  });
});

/* -------------------------------- teachers -------------------------------- */

const listTeachers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 10 });
  const { search, status } = req.validatedQuery || {};
  const where = {
    ...(status ? { user: { status } } : {}),
    ...(search
      ? {
          OR: [
            { user: { fullName: { contains: search } } },
            { user: { email: { contains: search } } },
            { employeeId: { contains: search } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.teacherProfile.findMany({
      where,
      include: {
        user: true,
        classSubjects: { include: { classroom: true, subject: true } },
        _count: { select: { assignments: true, classrooms: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.teacherProfile.count({ where }),
  ]);

  const items = rows.map((teacher) => ({
    ...serializeUser(teacher.user),
    teacherProfile: {
      // Built from the profile row itself: the user query above does not include
      // user.teacherProfile, which previously produced a profile object without an id.
      id: teacher.id,
      employeeId: teacher.employeeId,
      qualification: teacher.qualification || null,
      department: teacher.department || null,
      joiningDate: teacher.joiningDate || null,
      bio: teacher.bio || null,
      assignmentCount: teacher._count.assignments,
      classroomCount: teacher._count.classrooms,
      classSubjects: teacher.classSubjects.map((link) => ({
        id: link.id,
        classroomId: link.classroomId,
        classroom: `${link.classroom.name} - ${link.classroom.section}`,
        subjectId: link.subjectId,
        subject: link.subject.name,
        isActive: link.isActive,
      })),
    },
  }));

  res.json({ success: true, data: paginated(items, total, { page, limit }) });
});

const createTeacher = asyncHandler(async (req, res) => {
  const { fullName, email, employeeId, phone, qualification, department, password } = req.body;

  const [emailTaken, employeeTaken] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.teacherProfile.findUnique({ where: { employeeId } }),
  ]);
  if (emailTaken) throw ApiError.conflict('An account with this email already exists');
  if (employeeTaken) throw ApiError.conflict('This employee ID is already in use');

  const temporaryPassword = password || generateTemporaryPassword();
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(temporaryPassword),
      role: ROLES.TEACHER,
      fullName,
      phone: phone || null,
      status: 'ACTIVE',
      teacherProfile: {
        create: { employeeId, qualification: qualification || null, department: department || null },
      },
    },
    include: { teacherProfile: true },
  });

  await notify({
    userId: user.id,
    title: 'Welcome to the homework portal',
    message: 'Your teacher account is ready. Please change the temporary password from your profile page.',
    type: NOTIFICATION_TYPES.ACCOUNT_CREATED,
    link: '/teacher/profile',
  });

  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'Teacher', entityId: user.id, meta: { email, employeeId } });

  res.status(201).json({
    success: true,
    message: 'Teacher account created',
    data: { user: serializeUser(user), temporaryPassword: password ? undefined : temporaryPassword },
  });
});

const getTeacher = asyncHandler(async (req, res) => {
  const teacherId = await resolveTeacherProfileId(req.params.id);
  if (!teacherId) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    include: {
      user: true,
      classrooms: { include: { academicSession: true } },
      classSubjects: { include: { classroom: true, subject: true } },
      _count: { select: { assignments: true, evaluations: true } },
    },
  });
  if (!teacher) throw ApiError.notFound('Teacher not found');

  res.json({
    success: true,
    data: {
      user: serializeUser(teacher.user),
      classrooms: teacher.classrooms,
      classSubjects: teacher.classSubjects,
      counts: { assignments: teacher._count.assignments, evaluations: teacher._count.evaluations },
    },
  });
});

const updateTeacher = asyncHandler(async (req, res) => {
  const id = await resolveTeacherProfileId(req.params.id);
  if (!id) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const teacher = await prisma.teacherProfile.findUnique({ where: { id } });
  if (!teacher) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const { fullName, phone, qualification, department, email, employeeId, bio } = req.body;

  const user = await prisma.user.update({
    where: { id: teacher.userId },
    data: {
      ...(fullName ? { fullName } : {}),
      ...(phone !== undefined ? { phone: phone || null } : {}),
      ...(email ? { email } : {}),
    },
    include: { teacherProfile: true },
  });

  await prisma.teacherProfile.update({
    where: { id },
    data: {
      ...(qualification !== undefined ? { qualification: qualification || null } : {}),
      ...(department !== undefined ? { department: department || null } : {}),
      ...(bio !== undefined ? { bio: bio || null } : {}),
      ...(employeeId ? { employeeId } : {}),
    },
  });

  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Teacher', entityId: id, meta: { fields: Object.keys(req.body) } });
  res.json({ success: true, message: 'Teacher profile updated', data: { user: serializeUser(user) } });
});

const setTeacherStatus = asyncHandler(async (req, res) => {
  const id = await resolveTeacherProfileId(req.params.id);
  if (!id) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const teacher = await prisma.teacherProfile.findUnique({ where: { id } });
  if (!teacher) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');

  const user = await prisma.user.update({
    where: { id: teacher.userId },
    data: { status: req.body.status },
    include: { teacherProfile: true },
  });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Teacher', entityId: id, meta: { status: req.body.status } });
  res.json({ success: true, message: `Teacher account ${req.body.status === 'ACTIVE' ? 'activated' : 'deactivated'}`, data: { user: serializeUser(user) } });
});

const resetTeacherPassword = asyncHandler(async (req, res) => {
  const id = await resolveTeacherProfileId(req.params.id);
  if (!id) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const teacher = await prisma.teacherProfile.findUnique({ where: { id } });
  if (!teacher) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');

  const temporaryPassword = generateTemporaryPassword();
  await prisma.user.update({ where: { id: teacher.userId }, data: { passwordHash: await hashPassword(temporaryPassword) } });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Teacher', entityId: id, meta: { field: 'password-reset' } });

  res.json({ success: true, message: 'Password reset', data: { temporaryPassword } });
});

const teacherActivity = asyncHandler(async (req, res) => {
  const id = await resolveTeacherProfileId(req.params.id);
  if (!id) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');
  const teacher = await prisma.teacherProfile.findUnique({ where: { id } });
  if (!teacher) throw ApiError.notFound('Teacher not found. Refresh the list and try again.');

  const [logs, assignments] = await Promise.all([
    prisma.auditLog.findMany({ where: { userId: teacher.userId }, orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.assignment.findMany({
      where: { teacherId: id },
      include: { subject: true, classroom: true, _count: { select: { submissions: true } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  res.json({ success: true, data: { logs, assignments } });
});

/* -------------------------------- students -------------------------------- */

const listStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 10 });
  const { search, approvalStatus, classroomId } = req.validatedQuery || {};
  const where = {
    ...(approvalStatus ? { approvalStatus } : {}),
    ...(classroomId ? { enrollments: { some: { classroomId, status: APPROVAL.APPROVED } } } : {}),
    ...(search
      ? {
          OR: [
            { user: { fullName: { contains: search } } },
            { user: { email: { contains: search } } },
            { admissionNo: { contains: search } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.studentProfile.findMany({
      where,
      include: {
        user: true,
        academicSession: true,
        enrollments: { include: { classroom: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.studentProfile.count({ where }),
  ]);

  const items = rows.map((student) => ({
    ...serializeUser(student.user),
    studentProfile: {
      ...serializeUser(student.user).studentProfile,
      academicSession: student.academicSession.name,
      classrooms: student.enrollments.map((enrollment) => ({
        enrollmentId: enrollment.id,
        classroomId: enrollment.classroomId,
        label: `${enrollment.classroom.name} - ${enrollment.classroom.section}`,
        status: enrollment.status,
      })),
    },
  }));

  res.json({ success: true, data: paginated(items, total, { page, limit }) });
});

const getStudent = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const student = await prisma.studentProfile.findUnique({
    where: { id },
    include: {
      user: true,
      academicSession: true,
      enrollments: { include: { classroom: { include: { teacher: { include: { user: true } } } } } },
    },
  });
  if (!student) throw ApiError.notFound('Student not found');

  const [performance, submissions] = await Promise.all([
    computeStudentAnalytics(id),
    prisma.submission.findMany({
      where: { studentId: id },
      include: {
        assignment: { include: { subject: true, classroom: true } },
        attempts: { include: { evaluation: true }, orderBy: { attemptNo: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 25,
    }),
  ]);

  res.json({
    success: true,
    data: { user: serializeUser(student.user), academicSession: student.academicSession, enrollments: student.enrollments, performance, submissions },
  });
});

const setStudentStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const student = await prisma.studentProfile.findUnique({ where: { id } });
  if (!student) throw ApiError.notFound('Student not found');

  const user = await prisma.user.update({
    where: { id: student.userId },
    data: { status: req.body.status },
    include: { studentProfile: true },
  });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Student', entityId: id, meta: { status: req.body.status } });
  res.json({ success: true, message: `Student account ${req.body.status === 'ACTIVE' ? 'activated' : 'deactivated'}`, data: { user: serializeUser(user) } });
});

/* -------------------------------- subjects -------------------------------- */

const listSubjects = asyncHandler(async (req, res) => {
  const subjects = await prisma.subject.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { assignments: true, classSubjects: true } } },
  });
  res.json({ success: true, data: { subjects } });
});

const createSubject = asyncHandler(async (req, res) => {
  const subject = await prisma.subject.create({ data: req.body });
  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'Subject', entityId: subject.id, meta: { code: subject.code } });
  res.status(201).json({ success: true, message: 'Subject created', data: { subject } });
});

const updateSubject = asyncHandler(async (req, res) => {
  const subject = await prisma.subject.update({ where: { id: Number(req.params.id) }, data: req.body });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Subject', entityId: subject.id, meta: req.body });
  res.json({ success: true, message: 'Subject updated', data: { subject } });
});

/* -------------------------------- classrooms ------------------------------- */

const listClassrooms = asyncHandler(async (req, res) => {
  const { academicSessionId, teacherId } = req.validatedQuery || {};
  const classrooms = await prisma.classroom.findMany({
    where: {
      ...(academicSessionId ? { academicSessionId } : {}),
      ...(teacherId ? { teacherId } : {}),
    },
    include: {
      teacher: { include: { user: { select: { fullName: true, email: true } } } },
      academicSession: true,
      classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
      _count: { select: { enrollments: true, assignments: true } },
    },
    orderBy: [{ name: 'asc' }, { section: 'asc' }],
  });
  res.json({ success: true, data: { classrooms } });
});

const createClassroom = asyncHandler(async (req, res) => {
  const { name, section, academicSessionId, teacherId, roomNumber, capacity, subjectIds } = req.body;

  const [session, teacherProfileId] = await Promise.all([
    prisma.academicSession.findUnique({ where: { id: academicSessionId } }),
    resolveTeacherProfileId(teacherId),
  ]);
  if (!session) throw ApiError.badRequest('Academic session not found');
  if (!teacherProfileId) throw ApiError.badRequest('Teacher not found. Refresh the page and pick the teacher again.');

  const classroom = await prisma.classroom.create({
    data: {
      name,
      section,
      academicSessionId,
      teacherId: teacherProfileId,
      roomNumber: roomNumber || null,
      capacity: capacity || 40,
      joinCode: joinCode(),
      status: 'ACTIVE',
      createdById: req.user.id,
    },
  });

  if (Array.isArray(subjectIds) && subjectIds.length) {
    await Promise.all(
      subjectIds.map((subjectId) =>
        prisma.teacherClassSubject.upsert({
          where: { teacherId_classroomId_subjectId: { teacherId: teacherProfileId, classroomId: classroom.id, subjectId } },
          update: { isActive: true },
          create: { teacherId: teacherProfileId, classroomId: classroom.id, subjectId },
        })
      )
    );
  }

  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'Classroom', entityId: classroom.id, meta: { name, section, teacherId: teacherProfileId } });
  res.status(201).json({ success: true, message: 'Classroom created', data: { classroom } });
});

const getClassroom = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const classroom = await prisma.classroom.findUnique({
    where: { id },
    include: {
      teacher: { include: { user: true } },
      academicSession: true,
      classSubjects: { include: { teacher: { include: { user: true } }, subject: true } },
      enrollments: { include: { student: { include: { user: true } } } },
      assignments: { include: { subject: true }, orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });
  if (!classroom) throw ApiError.notFound('Classroom not found');

  const analytics = await computeClassroomAnalytics(id);
  res.json({ success: true, data: { classroom, analytics } });
});

const updateClassroom = asyncHandler(async (req, res) => {
  const data = { ...req.body };
  if (data.teacherId !== undefined) {
    const teacherProfileId = await resolveTeacherProfileId(data.teacherId);
    if (!teacherProfileId) throw ApiError.badRequest('Teacher not found. Refresh the page and pick the teacher again.');
    data.teacherId = teacherProfileId;
  }
  const classroom = await prisma.classroom.update({
    where: { id: Number(req.params.id) },
    data,
  });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Classroom', entityId: classroom.id, meta: req.body });
  res.json({ success: true, message: 'Classroom updated', data: { classroom } });
});

const assignSubjectTeacher = asyncHandler(async (req, res) => {
  const classroomId = Number(req.params.id);
  const { teacherId, subjectId } = req.body;

  const [classroom, teacherProfileId, subject] = await Promise.all([
    prisma.classroom.findUnique({ where: { id: classroomId } }),
    resolveTeacherProfileId(teacherId),
    prisma.subject.findUnique({ where: { id: subjectId } }),
  ]);
  if (!classroom) throw ApiError.notFound('Classroom not found');
  if (!teacherProfileId) throw ApiError.badRequest('Teacher not found. Refresh the page and pick the teacher again.');
  if (!subject) throw ApiError.badRequest('Subject not found');

  const link = await prisma.teacherClassSubject.upsert({
    where: { teacherId_classroomId_subjectId: { teacherId: teacherProfileId, classroomId, subjectId } },
    update: { isActive: true },
    create: { teacherId: teacherProfileId, classroomId, subjectId },
  });

  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'TeacherClassSubject', entityId: link.id, meta: { classroomId, teacherId: teacherProfileId, subjectId } });
  res.status(201).json({ success: true, message: 'Subject teacher assigned', data: { link } });
});

const removeSubjectTeacher = asyncHandler(async (req, res) => {
  const link = await prisma.teacherClassSubject.findUnique({ where: { id: Number(req.params.id) } });
  if (!link) throw ApiError.notFound('Assignment not found');
  await prisma.teacherClassSubject.delete({ where: { id: link.id } });
  recordAudit(req, { action: AUDIT_ACTIONS.DELETE, entity: 'TeacherClassSubject', entityId: link.id });
  res.json({ success: true, message: 'Subject teacher removed' });
});

/* ----------------------------- classroom requests -------------------------- */

const listRequests = asyncHandler(async (req, res) => {
  const status = req.validatedQuery?.status;
  const requests = await prisma.classroomRequest.findMany({
    where: { ...(status ? { status } : {}) },
    include: {
      teacher: { include: { user: { select: { fullName: true, email: true } } } },
      subject: true,
      classroom: true,
      reviewedBy: { select: { fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: { requests } });
});

const reviewRequest = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { decision, adminNote } = req.body;
  const request = await prisma.classroomRequest.findUnique({
    where: { id },
    include: { teacher: { include: { user: true } }, subject: true },
  });
  if (!request) throw ApiError.notFound('Request not found');
  if (request.status !== 'PENDING') throw ApiError.conflict('This request has already been reviewed');

  if (decision === 'REJECT') {
    const updated = await prisma.classroomRequest.update({
      where: { id },
      data: { status: 'REJECTED', adminNote: adminNote || null, reviewedById: req.user.id, reviewedAt: new Date() },
    });
    await notify({
      userId: request.teacher.userId,
      title: 'Classroom request rejected',
      message: `Your request for ${request.requestedName} - ${request.requestedSection} was rejected.${adminNote ? ` Note: ${adminNote}` : ''}`,
      type: NOTIFICATION_TYPES.CLASSROOM_DECIDED,
      link: '/teacher/classrooms',
    });
    recordAudit(req, { action: AUDIT_ACTIONS.REJECT, entity: 'ClassroomRequest', entityId: id, meta: { adminNote } });
    return res.json({ success: true, message: 'Request rejected', data: { request: updated } });
  }

  const session = await prisma.academicSession.findFirst({ where: { isActive: true } });
  if (!session) throw ApiError.badRequest('No active academic session. Create one before approving classroom requests.');

  const duplicate = await prisma.classroom.findFirst({
    where: { name: request.requestedName, section: request.requestedSection, academicSessionId: session.id },
  });
  if (duplicate) throw ApiError.conflict('A classroom with this name and section already exists for the active session');

  const classroom = await prisma.classroom.create({
    data: {
      name: request.requestedName,
      section: request.requestedSection,
      academicSessionId: session.id,
      teacherId: request.teacherId,
      joinCode: joinCode(),
      status: 'ACTIVE',
      createdById: req.user.id,
    },
  });

  if (request.subjectId) {
    await prisma.teacherClassSubject.create({
      data: { teacherId: request.teacherId, classroomId: classroom.id, subjectId: request.subjectId },
    });
  }

  const updated = await prisma.classroomRequest.update({
    where: { id },
    data: { status: 'APPROVED', adminNote: adminNote || null, reviewedById: req.user.id, reviewedAt: new Date(), classroomId: classroom.id },
  });

  await notify({
    userId: request.teacher.userId,
    title: 'Classroom request approved',
    message: `Your classroom ${request.requestedName} - ${request.requestedSection} is now active. Students can request to join.`,
    type: NOTIFICATION_TYPES.CLASSROOM_DECIDED,
    link: '/teacher/classrooms',
  });
  recordAudit(req, { action: AUDIT_ACTIONS.APPROVE, entity: 'ClassroomRequest', entityId: id, meta: { classroomId: classroom.id } });

  res.json({ success: true, message: 'Request approved and classroom created', data: { request: updated, classroom } });
});

/* --------------------------------- sessions -------------------------------- */

const listSessions = asyncHandler(async (req, res) => {
  const sessions = await prisma.academicSession.findMany({
    orderBy: { startDate: 'desc' },
    include: { _count: { select: { classrooms: true, students: true } } },
  });
  res.json({ success: true, data: { sessions } });
});

const createSession = asyncHandler(async (req, res) => {
  const { name, startDate, endDate, isActive } = req.body;
  if (isActive) await prisma.academicSession.updateMany({ data: { isActive: false } });
  const session = await prisma.academicSession.create({ data: { name, startDate, endDate, isActive: !!isActive } });
  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'AcademicSession', entityId: session.id, meta: { name } });
  res.status(201).json({ success: true, message: 'Academic session created', data: { session } });
});

const updateSession = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (req.body.isActive) await prisma.academicSession.updateMany({ where: { id: { not: id } }, data: { isActive: false } });
  const session = await prisma.academicSession.update({ where: { id }, data: req.body });
  res.json({ success: true, message: 'Academic session updated', data: { session } });
});

/* -------------------------------- audit logs ------------------------------- */

const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const { action, entity } = req.validatedQuery || {};
  const where = { ...(action ? { action } : {}), ...(entity ? { entity } : {}) };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { fullName: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);
  res.json({ success: true, data: paginated(logs, total, { page, limit }) });
});

/* ------------------------- admin assignment overview ----------------------- */

const listAssignments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 10 });
  const { status, classroomId, subjectId, search } = req.validatedQuery || {};
  const where = {
    ...(status ? { status } : {}),
    ...(classroomId ? { classroomId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(search ? { title: { contains: search } } : {}),
  };

  const [assignments, total] = await Promise.all([
    prisma.assignment.findMany({
      where,
      include: {
        classroom: true,
        subject: true,
        teacher: { include: { user: { select: { fullName: true } } } },
        _count: { select: { submissions: true, attachments: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.assignment.count({ where }),
  ]);

  res.json({ success: true, data: paginated(assignments, total, { page, limit }) });
});

const subjectPerformance = asyncHandler(async (req, res) => {
  const data = await computeSubjectAnalytics({});
  res.json({ success: true, data: { subjects: data } });
});

module.exports = {
  getStats,
  listTeachers,
  createTeacher,
  getTeacher,
  updateTeacher,
  setTeacherStatus,
  resetTeacherPassword,
  teacherActivity,
  listStudents,
  getStudent,
  setStudentStatus,
  listSubjects,
  createSubject,
  updateSubject,
  listClassrooms,
  createClassroom,
  getClassroom,
  updateClassroom,
  assignSubjectTeacher,
  removeSubjectTeacher,
  listRequests,
  reviewRequest,
  listSessions,
  createSession,
  updateSession,
  listAuditLogs,
  listAssignments,
  subjectPerformance,
};
