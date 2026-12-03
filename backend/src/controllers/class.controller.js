'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherClassroomIds, studentClassroomIds } = require('../services/access');
const { teacherIdOf, studentIdOf } = require('../services/actors');
const { ROLES } = require('../config/constants');

const classroomInclude = {
  academicSession: true,
  teacher: { include: { user: { select: { fullName: true, email: true } } } },
  classSubjects: { include: { subject: true, teacher: { include: { user: { select: { fullName: true } } } } } },
  _count: { select: { enrollments: true, assignments: true } },
};

/** Role-scoped classroom listing. Teachers/students only ever see authorized rooms. */
const list = asyncHandler(async (req, res) => {
  let where = {};
  if (req.user.role === ROLES.TEACHER) {
    where = { id: { in: await teacherClassroomIds(await teacherIdOf(req)) } };
  } else if (req.user.role === ROLES.STUDENT) {
    where = { id: { in: await studentClassroomIds(await studentIdOf(req)) } };
  }

  const classrooms = await prisma.classroom.findMany({
    where,
    include: classroomInclude,
    orderBy: [{ name: 'asc' }, { section: 'asc' }],
  });
  res.json({ success: true, data: { classrooms } });
});

const detail = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const classroom = await prisma.classroom.findUnique({ where: { id }, include: classroomInclude });
  if (!classroom) throw ApiError.notFound('Classroom not found');

  if (req.user.role === ROLES.TEACHER) {
    const allowed = await teacherClassroomIds(await teacherIdOf(req));
    if (!allowed.includes(id)) throw ApiError.forbidden('You are not assigned to this classroom');
  }
  if (req.user.role === ROLES.STUDENT) {
    const allowed = await studentClassroomIds(await studentIdOf(req));
    if (!allowed.includes(id)) throw ApiError.forbidden('You are not enrolled in this classroom');
  }

  res.json({ success: true, data: { classroom } });
});

const students = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role === ROLES.TEACHER) {
    const allowed = await teacherClassroomIds(await teacherIdOf(req));
    if (!allowed.includes(id)) throw ApiError.forbidden('You are not assigned to this classroom');
  }

  const enrollments = await prisma.studentEnrollment.findMany({
    where: { classroomId: id },
    include: {
      student: {
        include: {
          user: { select: { fullName: true, email: true, phone: true, status: true } },
          academicSession: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: { enrollments } });
});

/** Public registration options: active classrooms and sessions. */
const options = asyncHandler(async (req, res) => {
  const [classrooms, sessions] = await Promise.all([
    prisma.classroom.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, section: true, academicSessionId: true, academicSession: { select: { name: true } } },
      orderBy: [{ name: 'asc' }, { section: 'asc' }],
    }),
    prisma.academicSession.findMany({ orderBy: { name: 'desc' } }),
  ]);
  res.json({ success: true, data: { classrooms, sessions } });
});

module.exports = { list, detail, students, options };
