'use strict';
/**
 * Access rules for the simplified portal.
 *
 * - A student sees homework published for the class + section they registered
 *   with. No enrolment or teacher approval step exists.
 * - A teacher sees and grades only homework they created.
 */
const prisma = require('../config/db');
const { ApiError } = require('../utils/ApiError');
const { classLabel, normalizeClass } = require('./classroom');

const studentProfileOf = async (studentProfileId) => {
  if (!studentProfileId) throw ApiError.forbidden('Student profile missing');
  const profile = await prisma.studentProfile.findUnique({ where: { id: studentProfileId } });
  if (!profile) throw ApiError.notFound('Student profile not found');
  return profile;
};

const teacherProfileOf = async (teacherProfileId) => {
  if (!teacherProfileId) throw ApiError.forbidden('Teacher profile missing');
  const profile = await prisma.teacherProfile.findUnique({ where: { id: teacherProfileId } });
  if (!profile) throw ApiError.notFound('Teacher profile not found');
  return profile;
};

const studentHomeworkWhere = (profile) => ({
  status: { in: ['PUBLISHED', 'CLOSED'] },
  classroom: {
    name: normalizeClass(profile.requestedClass),
    section: profile.requestedSection,
  },
});

const homeworkInclude = {
  classroom: true,
  subject: true,
  teacher: { include: { user: { select: { id: true, fullName: true, email: true } } } },
  attachments: true,
};

const studentHomework = async (profile, assignmentId) => {
  // A newly registered student cannot open homework until an administrator
  // approves the account.
  if (profile.approvalStatus !== 'APPROVED') {
    throw ApiError.forbidden('Your account is waiting for the admin to approve it. Please try again later.');
  }
  const assignment = await prisma.assignment.findFirst({
    where: { id: Number(assignmentId), ...studentHomeworkWhere(profile) },
    include: homeworkInclude,
  });
  if (!assignment) throw ApiError.notFound('This homework is not for your class');
  return assignment;
};

const teacherHomework = async (teacherProfileId, assignmentId) => {
  const assignment = await prisma.assignment.findFirst({
    where: { id: Number(assignmentId), teacherId: teacherProfileId },
    include: homeworkInclude,
  });
  if (!assignment) throw ApiError.notFound('Homework not found');
  return assignment;
};

/** Classmates of a student, used by teachers to show who has not submitted. */
const classmatesOf = (profile) =>
  prisma.studentProfile.findMany({
    where: {
      requestedClass: normalizeClass(profile.requestedClass),
      requestedSection: profile.requestedSection,
      approvalStatus: 'APPROVED',
    },
    include: { user: { select: { id: true, fullName: true, status: true } } },
    orderBy: { fullName: 'asc' },
  });

module.exports = {
  studentProfileOf,
  teacherProfileOf,
  studentHomeworkWhere,
  studentHomework,
  teacherHomework,
  homeworkInclude,
  classmatesOf,
  classLabel,
};
