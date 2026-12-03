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
      select: { classroomId: true },
    }),
  ]);
  return Array.from(new Set([...owned.map((c) => c.id), ...assigned.map((a) => a.classroomId)]));
}

async function teacherClassroomPairs(teacherProfileId) {
  return prisma.teacherClassSubject.findMany({
    where: { teacherId: teacherProfileId, isActive: true },
    include: { classroom: true, subject: true },
    orderBy: [{ classroom: { name: 'asc' } }, { subject: { name: 'asc' } }],
  });
}

async function assertTeacherClassroom(teacherProfileId, classroomId) {
  const classroom = await prisma.classroom.findUnique({ where: { id: classroomId } });
  if (!classroom) throw ApiError.notFound('Classroom not found');
  if (classroom.teacherId === teacherProfileId) return classroom;
  const link = await prisma.teacherClassSubject.findFirst({
    where: { teacherId: teacherProfileId, classroomId, isActive: true },
  });
  if (!link) throw ApiError.forbidden('You are not assigned to this classroom');
  return classroom;
}

async function assertTeacherClassroomSubject(teacherProfileId, classroomId, subjectId) {
  const classroom = await assertTeacherClassroom(teacherProfileId, classroomId);
  const link = await prisma.teacherClassSubject.findFirst({
    where: { teacherId: teacherProfileId, classroomId, subjectId, isActive: true },
  });
  if (!link) throw ApiError.forbidden('You do not teach this subject in this classroom');
  return { classroom, link };
}

async function studentClassroomIds(studentProfileId) {
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { studentId: studentProfileId, status: 'APPROVED' },
    select: { classroomId: true },
  });
  return enrollments.map((e) => e.classroomId);
}

async function assertStudentClassroom(studentProfileId, classroomId) {
  const enrollment = await prisma.studentEnrollment.findUnique({
    where: { studentId_classroomId: { studentId: studentProfileId, classroomId } },
  });
  if (!enrollment || enrollment.status !== 'APPROVED') {
    throw ApiError.forbidden('You do not have approved access to this classroom');
  }
  return enrollment;
}

/** Returns an assignment only when it belongs to one of the student's approved classrooms. */
async function getStudentAssignment(studentProfileId, assignmentId) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { subject: true, classroom: true, teacher: { include: { user: true } } },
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
