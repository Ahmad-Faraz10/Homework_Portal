'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherClassroomIds, assertTeacherClassroom } = require('../services/access');
const { recordAudit } = require('../middleware/audit');
const { notify, notifyMany } = require('../services/notify');
const { computeSubjectAnalytics, computeClassroomAnalytics, computeStudentAnalytics } = require('../services/analytics');
const { serializeUser } = require('../utils/serialize');
const { APPROVAL, NOTIFICATION_TYPES, AUDIT_ACTIONS, ROLES } = require('../config/constants');

/** Resolves the teacher profile id for the authenticated user (works with or without middleware enrichment). */
async function teacherIdOf(req) {
  if (req.user?.teacherProfileId) return req.user.teacherProfileId;
  const profile = await prisma.teacherProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
  if (!profile) throw ApiError.forbidden('Teacher profile not found');
  return profile.id;
}

const getProfile = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const profile = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    include: {
      user: true,
      classSubjects: { include: { classroom: true, subject: true } },
      classrooms: { include: { academicSession: true } },
    },
  });
  if (!profile) throw ApiError.notFound('Teacher profile not found');

  res.json({
    success: true,
    data: {
      user: serializeUser(profile.user),
      classrooms: profile.classrooms,
      subjects: profile.classSubjects.map((link) => ({
        id: link.subject.id,
        name: link.subject.name,
        code: link.subject.code,
        classroomId: link.classroomId,
        classroom: `${link.classroom.name} - ${link.classroom.section}`,
      })),
    },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const profile = await prisma.teacherProfile.findUnique({ where: { id: teacherId } });
  if (!profile) throw ApiError.notFound('Teacher profile not found');

  const { fullName, phone, qualification, department, bio } = req.body;
  const user = await prisma.user.update({
    where: { id: profile.userId },
    data: {
      ...(fullName ? { fullName } : {}),
      ...(phone !== undefined ? { phone: phone || null } : {}),
    },
    include: { teacherProfile: true },
  });
  await prisma.teacherProfile.update({
    where: { id: teacherId },
    data: {
      ...(qualification !== undefined ? { qualification: qualification || null } : {}),
      ...(department !== undefined ? { department: department || null } : {}),
      ...(bio !== undefined ? { bio: bio || null } : {}),
    },
  });

  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'TeacherProfile', entityId: teacherId, meta: { fields: Object.keys(req.body) } });
  res.json({ success: true, message: 'Profile updated', data: { user: serializeUser(user) } });
});

const dashboard = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomIds = await teacherClassroomIds(teacherId);

  const [assignmentsCount, publishedCount, pendingEvaluations, students, pendingEnrollments, recentSubmissions, upcoming, lateCount, subjectPerformance] =
    await Promise.all([
      prisma.assignment.count({ where: { teacherId } }),
      prisma.assignment.count({ where: { teacherId, status: 'PUBLISHED' } }),
      prisma.submission.count({
        where: { assignment: { teacherId }, status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW'] } },
      }),
      prisma.studentEnrollment.count({ where: { classroomId: { in: classroomIds }, status: APPROVAL.APPROVED } }),
      prisma.studentEnrollment.count({ where: { classroomId: { in: classroomIds }, status: APPROVAL.PENDING } }),
      prisma.submission.findMany({
        where: { assignment: { teacherId }, status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW'] } },
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          assignment: { select: { id: true, title: true, maxMarks: true, dueDate: true } },
        },
        orderBy: [{ submittedAt: 'desc' }],
        take: 6,
      }),
      prisma.assignment.findMany({
        where: { teacherId, status: 'PUBLISHED', dueDate: { gte: new Date() } },
        include: { subject: true, classroom: true },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      prisma.submission.count({ where: { assignment: { teacherId }, isLate: true } }),
      computeSubjectAnalytics({ teacherProfileId: teacherId }),
    ]);

  res.json({
    success: true,
    data: {
      totals: {
        classrooms: classroomIds.length,
        assignments: assignmentsCount,
        publishedAssignments: publishedCount,
        pendingEvaluations,
        students,
        pendingEnrollments,
        lateSubmissions: lateCount,
      },
      recentSubmissions,
      upcomingDeadlines: upcoming,
      subjectPerformance,
    },
  });
});

const listClassrooms = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomIds = await teacherClassroomIds(teacherId);

  const classrooms = await prisma.classroom.findMany({
    where: { id: { in: classroomIds } },
    include: {
      academicSession: true,
      classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
      _count: { select: { assignments: true, enrollments: true } },
      enrollments: { where: { status: APPROVAL.PENDING }, select: { id: true } },
    },
    orderBy: [{ name: 'asc' }, { section: 'asc' }],
  });

  res.json({
    success: true,
    data: {
      classrooms: classrooms.map((classroom) => ({
        ...classroom,
        isOwner: classroom.teacherId === teacherId,
        pendingApprovals: classroom.enrollments.length,
        enrollments: undefined,
      })),
    },
  });
});

const classroomDetail = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomId = Number(req.params.id);
  await assertTeacherClassroom(teacherId, classroomId);

  const [classroom, analytics] = await Promise.all([
    prisma.classroom.findUnique({
      where: { id: classroomId },
      include: {
        academicSession: true,
        teacher: { include: { user: { select: { fullName: true, email: true } } } },
        classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
        enrollments: { include: { student: { include: { user: true } } }, orderBy: { requestedAt: 'desc' } },
        assignments: { include: { subject: true, _count: { select: { submissions: true } } }, orderBy: { createdAt: 'desc' }, take: 20 },
      },
    }),
    computeClassroomAnalytics(classroomId),
  ]);

  res.json({ success: true, data: { classroom, analytics, isOwner: classroom.teacherId === teacherId } });
});

const requestClassroom = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const { requestedName, requestedSection, subjectId, reason } = req.body;

  const request = await prisma.classroomRequest.create({
    data: {
      teacherId,
      requestedName,
      requestedSection,
      subjectId: subjectId || null,
      reason: reason || null,
    },
  });

  const admins = await prisma.user.findMany({ where: { role: ROLES.ADMIN, status: 'ACTIVE' }, select: { id: true } });
  await notifyMany(
    admins.map((admin) => admin.id),
    {
      title: 'New classroom request',
      message: `${req.user.fullName} requested ${requestedName} - ${requestedSection}.`,
      type: NOTIFICATION_TYPES.CLASSROOM_DECIDED,
      link: '/admin/requests',
    }
  );

  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'ClassroomRequest', entityId: request.id, meta: { requestedName, requestedSection } });
  res.status(201).json({ success: true, message: 'Request submitted for admin review', data: { request } });
});

const listEnrollments = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomIds = await teacherClassroomIds(teacherId);
  const { status, classroomId } = req.validatedQuery || {};

  if (classroomId) await assertTeacherClassroom(teacherId, classroomId);

  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      classroomId: classroomId ? classroomId : { in: classroomIds },
      ...(status ? { status } : {}),
    },
    include: {
      student: { include: { user: true, academicSession: true } },
      classroom: true,
    },
    orderBy: [{ status: 'asc' }, { requestedAt: 'desc' }],
  });

  res.json({ success: true, data: { enrollments } });
});

const decideEnrollment = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const { decision, note } = req.body;

  const enrollment = await prisma.studentEnrollment.findUnique({
    where: { id },
    include: { student: { include: { user: true } }, classroom: true },
  });
  if (!enrollment) throw ApiError.notFound('Enrollment request not found');
  await assertTeacherClassroom(teacherId, enrollment.classroomId);

  if (decision === 'APPROVE') {
    await prisma.studentEnrollment.update({
      where: { id },
      data: { status: APPROVAL.APPROVED, approvedById: req.user.id, approvedAt: new Date(), note: note || null },
    });
    await prisma.studentProfile.update({
      where: { id: enrollment.studentId },
      data: { approvalStatus: APPROVAL.APPROVED, approvedById: req.user.id, approvedAt: new Date(), rejectionReason: null },
    });
    await notify({
      userId: enrollment.student.userId,
      title: 'Classroom membership approved',
      message: `You have been approved for ${enrollment.classroom.name} - ${enrollment.classroom.section}. Assignments are now available.`,
      type: NOTIFICATION_TYPES.ENROLLMENT_DECIDED,
      link: '/student/assignments',
    });
  } else {
    await prisma.studentEnrollment.update({
      where: { id },
      data: { status: APPROVAL.REJECTED, note: note || null, approvedById: req.user.id, approvedAt: new Date() },
    });
    const remaining = await prisma.studentEnrollment.count({
      where: { studentId: enrollment.studentId, status: APPROVAL.APPROVED },
    });
    if (remaining === 0) {
      await prisma.studentProfile.update({
        where: { id: enrollment.studentId },
        data: { approvalStatus: APPROVAL.REJECTED, rejectionReason: note || 'Registration rejected by classroom teacher' },
      });
    }
    await notify({
      userId: enrollment.student.userId,
      title: 'Classroom membership rejected',
      message: `Your request to join ${enrollment.classroom.name} - ${enrollment.classroom.section} was rejected.${note ? ` Note: ${note}` : ''}`,
      type: NOTIFICATION_TYPES.ENROLLMENT_DECIDED,
      link: '/student/classrooms',
    });
  }

  recordAudit(req, { action: decision === 'APPROVE' ? AUDIT_ACTIONS.APPROVE : AUDIT_ACTIONS.REJECT, entity: 'StudentEnrollment', entityId: id, meta: { note } });
  res.json({ success: true, message: `Enrollment ${decision === 'APPROVE' ? 'approved' : 'rejected'}` });
});

const studentPerformance = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomIds = await teacherClassroomIds(teacherId);
  const studentId = Number(req.params.id);

  const enrollment = await prisma.studentEnrollment.findFirst({
    where: { studentId, classroomId: { in: classroomIds }, status: APPROVAL.APPROVED },
  });
  if (!enrollment) throw ApiError.forbidden('This student is not enrolled in your classrooms');

  const [student, analytics, submissions] = await Promise.all([
    prisma.studentProfile.findUnique({ where: { id: studentId }, include: { user: true, academicSession: true } }),
    computeStudentAnalytics(studentId),
    prisma.submission.findMany({
      where: { studentId, assignment: { teacherId } },
      include: {
        assignment: { include: { subject: true } },
        attempts: { include: { evaluation: true }, orderBy: { attemptNo: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  res.json({ success: true, data: { student: { user: serializeUser(student.user), academicSession: student.academicSession }, analytics, submissions } });
});

const reports = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const classroomIds = await teacherClassroomIds(teacherId);

  const [subjectPerformance, assignments, pendingEvaluations, lateSubmissions, classPerformance] = await Promise.all([
    computeSubjectAnalytics({ teacherProfileId: teacherId }),
    prisma.assignment.findMany({
      where: { teacherId },
      include: {
        subject: true,
        classroom: true,
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.submission.findMany({
      where: { assignment: { teacherId }, status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW'] } },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        assignment: { select: { title: true, maxMarks: true, dueDate: true } },
      },
      orderBy: { submittedAt: 'asc' },
      take: 50,
    }),
    prisma.submission.findMany({
      where: { assignment: { teacherId }, isLate: true },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        assignment: { select: { title: true, dueDate: true } },
      },
      orderBy: { submittedAt: 'desc' },
      take: 50,
    }),
    Promise.all(
      classroomIds.map(async (classroomId) => {
        const classroom = await prisma.classroom.findUnique({ where: { id: classroomId }, select: { id: true, name: true, section: true } });
        const analytics = await computeClassroomAnalytics(classroomId);
        return { classroom, average: analytics.average, students: analytics.students };
      })
    ),
  ]);

  const totalStudents = await prisma.studentEnrollment.count({
    where: { classroomId: { in: classroomIds }, status: APPROVAL.APPROVED },
  });

  res.json({
    success: true,
    data: {
      subjectPerformance,
      classPerformance,
      pendingEvaluations,
      lateSubmissions,
      completion: assignments.map((assignment) => {
        const submitted = assignment._count.submissions;
        return {
          id: assignment.id,
          title: assignment.title,
          subject: assignment.subject.name,
          classroom: `${assignment.classroom.name} - ${assignment.classroom.section}`,
          status: assignment.status,
          dueDate: assignment.dueDate,
          submitted,
          expected: totalStudents,
          percentage: totalStudents ? Math.round((submitted / totalStudents) * 100) : 0,
        };
      }),
    },
  });
});

module.exports = {
  getProfile,
  updateProfile,
  dashboard,
  listClassrooms,
  classroomDetail,
  requestClassroom,
  listEnrollments,
  decideEnrollment,
  studentPerformance,
  reports,
};
