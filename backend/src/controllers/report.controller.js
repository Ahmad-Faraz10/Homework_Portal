'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherClassroomIds } = require('../services/access');
const { teacherIdOf } = require('../services/actors');
const { computeClassroomAnalytics, computeSubjectAnalytics } = require('../services/analytics');
const { ROLES } = require('../config/constants');

const overview = asyncHandler(async (req, res) => {
  const [students, teachers, classrooms, subjects, assignments, submissions, pendingTeachers, pendingStudents] =
    await Promise.all([
      prisma.studentProfile.count(),
      prisma.teacherProfile.count(),
      prisma.classroom.count(),
      prisma.subject.count(),
      prisma.assignment.count(),
      prisma.submission.count(),
      prisma.user.count({ where: { role: ROLES.TEACHER, status: 'PENDING' } }),
      prisma.studentProfile.count({ where: { approvalStatus: 'PENDING' } }),
    ]);

  res.json({
    success: true,
    data: { students, teachers, classrooms, subjects, assignments, submissions, pendingTeachers, pendingStudents },
  });
});

const classroom = asyncHandler(async (req, res) => {
  const classroomId = Number(req.params.classroomId);
  if (req.user.role === ROLES.TEACHER) {
    const allowed = await teacherClassroomIds(await teacherIdOf(req));
    if (!allowed.includes(classroomId)) throw ApiError.forbidden('You are not assigned to this classroom');
  }

  const record = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { academicSession: true, teacher: { include: { user: { select: { fullName: true } } } } },
  });
  if (!record) throw ApiError.notFound('Classroom not found');

  const analytics = await computeClassroomAnalytics(classroomId);
  res.json({ success: true, data: { classroom: record, ...analytics } });
});

const subjects = asyncHandler(async (req, res) => {
  const teacherProfileId = req.user.role === ROLES.TEACHER ? await teacherIdOf(req) : undefined;
  const rows = await computeSubjectAnalytics({ teacherProfileId });
  res.json({ success: true, data: { subjects: rows } });
});

/** Teacher-wise assignment/evaluation report (admin). */
const teachers = asyncHandler(async (req, res) => {
  const teachers = await prisma.teacherProfile.findMany({
    include: {
      user: { select: { fullName: true, email: true, status: true } },
      assignments: { select: { id: true, status: true, submissions: { select: { id: true, status: true } } } },
    },
    orderBy: { employeeId: 'asc' },
  });

  const rows = teachers.map((teacher) => {
    const assignments = teacher.assignments;
    const submissions = assignments.flatMap((assignment) => assignment.submissions);
    return {
      teacherId: teacher.id,
      name: teacher.user.fullName,
      email: teacher.user.email,
      employeeId: teacher.employeeId,
      status: teacher.user.status,
      assignments: assignments.length,
      published: assignments.filter((assignment) => assignment.status !== 'DRAFT').length,
      submissions: submissions.length,
      evaluated: submissions.filter((submission) => submission.status === 'EVALUATED').length,
      pendingEvaluations: submissions.filter((submission) => ['SUBMITTED', 'LATE', 'UNDER_REVIEW'].includes(submission.status)).length,
    };
  });

  res.json({ success: true, data: { teachers: rows } });
});

const student = asyncHandler(async (req, res) => {
  const studentId = Number(req.params.studentId);
  if (req.user.role === ROLES.TEACHER) {
    const teacherRooms = await teacherClassroomIds(await teacherIdOf(req));
    const enrollments = await prisma.studentEnrollment.findMany({ where: { studentId }, select: { classroomId: true } });
    if (!enrollments.some((enrollment) => teacherRooms.includes(enrollment.classroomId))) {
      throw ApiError.forbidden('This student is not in one of your classrooms');
    }
  }

  const { computeStudentAnalytics } = require('../services/analytics');
  const analytics = await computeStudentAnalytics(studentId);
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: { user: { select: { fullName: true, email: true } }, academicSession: true },
  });
  res.json({ success: true, data: { student, analytics } });
});

module.exports = { overview, classroom, subjects, teachers, student };
