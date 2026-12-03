'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { teacherIdOf } = require('../services/actors');
const { ROLES } = require('../config/constants');

/** Role-scoped subject listing. */
const list = asyncHandler(async (req, res) => {
  let where = {};
  if (req.user.role === ROLES.TEACHER) {
    const teacherId = await teacherIdOf(req);
    where = { classSubjects: { some: { teacherId } } };
  } else if (req.user.role === ROLES.STUDENT) {
    where = {
      classSubjects: {
        some: { classroom: { enrollments: { some: { student: { userId: req.user.id }, status: 'APPROVED' } } } },
      },
    };
  }

  const subjects = await prisma.subject.findMany({
    where,
    include: {
      classSubjects: {
        include: {
          classroom: { select: { id: true, name: true, section: true } },
          teacher: { include: { user: { select: { fullName: true } } } },
        },
      },
    },
    orderBy: { name: 'asc' },
  });
  res.json({ success: true, data: { subjects } });
});

module.exports = { list };
