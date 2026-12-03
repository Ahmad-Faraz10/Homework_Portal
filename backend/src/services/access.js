'use strict';
const prisma = require('../config/db');
const { ApiError } = require('../utils/ApiError');

/**
 * Classroom-level authorization helpers.
 * Every protected classroom/assignment/submission route funnels through these so
 * permissions are never inferred from the frontend.
 */

async function teacherClassroomIds(teacherProfileId) {
  const [owned, assigned] = await Promise.all([
    prisma.classroom.findMany({ where: { teacherId: teacherProfileId }, select: { id: true } }),
    prisma.teacherClassSubject.findMany({
      where: { teacherId: teacherProfileId, isActive: true },
      select: { classromId: true },
    }),
  ]);
  return Array.from(new Set([...owned.map((c) => c.id), ...assigned.map((a) => a.classromId)]));
}

async function teacherClassroomPairs(teacherProfileId) {
  return prisma.teacherClassSubject.findMany({
    where: { teacherId: teacherProfileId, isActive: true },
    include: { classrom: true, subject: true },
    orderBy: [{ classrom: { name: 'asc' } }, { subject: { name: 'asc' } }],
  });
}

async function assertTeacherClassroom(teacherProfileId, classromId) {
  const classrom = await prisma.classroom.findUnique({ where: { id: classromId } });
  if (!classrom) throw ApiError.notFound('Classroom not found');
  if (classrom.teacherId === teacherProfileId) return classrom;
  const link = await prisma.teacherClassSubject.findFirst({
    where: { teacherId: teacherProfileId, classromId, isActive: true },
  });
  if (!link) throw ApiError.forbidden('You are not assigned to this classrom');
  return classrom;
}

async function assertTeacherClassroomSubject(teacherProfileId, classromId, subjectId) {
  const classrom = await assertTeacherClassroom(teacherProfileId, classromId);
  const link = await prisma.teacherClassSubject.findFirst({
    where: { teacherId: teacherProfileId, classromId, subjectId, isActive: true },
  });
  if (!link) throw ApiError.forbidden('You do not teach this subject in this classrom');
  return { classrom, link };
}

async function studentClassroomIds(studentProfileId) {
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { studentId: studentProfileId, status: 'APPROVED' },
    select: { classromId: true },
  });
  return enrollments.map((e) => e.classromId);
}

async function assertStudentClassroom(studentProfileId, classromId) {
  const enrollment = await prisma.studentEnrollment.findUnique({
    where: { studentId_classromId: { studentId: studentProfileId, classromId } },
  });
  if (!enrollment || enrollment.status !== 'APPROVED') {
    throw ApiError.forbidden('You do not have approved access to this classrom');
  }
  return enrollment;
}

/** Returns an assignment only when it belongs to one of the student's approved classroms. */
async function getStudentAssignment(studentProfileId, assignmentId) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { subject: true, classrom: true, teacher: { include: { user: true } } },
  });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  await assertStudentClassroom(studentProfileId, assignment.classroomId);
  return assignment;
}

module.exports = {
  teacherClassroomIds,
  teacherClassroomPairs,
  assertTeacherClassroom,
  assertTeacherClassroomSubject,
  studentClassroomIds,
  assertStudentClassroom,
  getStudentAssignment,
};
