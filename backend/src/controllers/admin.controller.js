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
const { classLabel } = require('../services/classroom');
const { ROLES, USER_STATUS, SUBMISSION_STATUS } = require('../config/constants');

const teacherRow = (user) => ({
  id: user.id,
  teacherProfileId: user.teacherProfile ? user.teacherProfile.id : null,
  name: user.fullName,
  email: user.email || null,
  employeeId: user.teacherProfile ? user.teacherProfile.employeeId : null,
  department: user.teacherProfile ? user.teacherProfile.department : null,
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
    contact: profile ? profile.guardianPhone : null,
    className: profile ? classLabel(profile.requestedClass, profile.requestedSection) : null,
    classLevel: profile ? profile.requestedClass : null,
    section: profile ? profile.requestedSection : null,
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
  const users = await prisma.user.findMany({
    where: { role: ROLES.STUDENT },
    include: { studentProfile: { include: { _count: { select: { submissions: true } } } } },
    orderBy: { fullName: 'asc' },
  });
  res.json({ success: true, data: { students: users.map(studentRow) } });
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
          attempts: { orderBy: { attemptNo: 'desc' }, take: 1 },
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
      })),
    },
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

module.exports = { overview, listTeachers, getTeacher, listStudents, getStudent, removeUser, restoreUser };
