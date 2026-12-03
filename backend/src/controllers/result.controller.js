'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherClassroomIds, studentClassroomIds } = require('../services/access');
const { teacherIdOf } = require('../services/actors');
const { computeStudentAnalytics, publishedEvaluation } = require('../services/analytics');
const { ROLES } = require('../config/constants');

const me = asyncHandler(async (req, res) => {
  const submissions = await prisma.submission.findMany({
    where: { studentId: req.user.studentProfileId },
    include: {
      assignment: { include: { subject: true, classroom: { include: { academicSession: true } } } },
      attempts: { include: { evaluation: true } },
    },
    orderBy: { submittedAt: 'desc' },
  });

  const results = submissions
    .map((submission) => {
      const evaluation = publishedEvaluation(submission);
      if (!evaluation) return null;
      return {
        submissionId: submission.id,
        assignmentId: submission.assignmentId,
        assignmentTitle: submission.assignment.title,
        subject: submission.assignment.subject.name,
        maxMarks: submission.assignment.maxMarks,
        obtainedMarks: evaluation.marks,
        comments: evaluation.comments,
        evaluatedAt: evaluation.publishedAt,
        submittedAt: submission.submittedAt,
        status: submission.status,
      };
    })
    .filter(Boolean);

  res.json({ success: true, data: { results } });
});

/** Admin, or a teacher whose classrooms include the student. */
const forStudent = asyncHandler(async (req, res) => {
  const studentId = Number(req.params.studentId);
  if (req.user.role === ROLES.TEACHER) {
    const [teacherRooms, studentRooms] = await Promise.all([
      teacherClassroomIds(await teacherIdOf(req)),
      studentClassroomIds(studentId),
    ]);
    if (!studentRooms.some((id) => teacherRooms.includes(id))) {
      throw ApiError.forbidden('This student is not in one of your classrooms');
    }
  }

  const student = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: { user: { select: { fullName: true, email: true } }, academicSession: true },
  });
  if (!student) throw ApiError.notFound('Student not found');

  const analytics = await computeStudentAnalytics(studentId);
  res.json({ success: true, data: { student, analytics } });
});

const forAssignment = asyncHandler(async (req, res) => {
  const assignmentId = Number(req.params.assignmentId);
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { subject: true, classroom: true },
  });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (req.user.role === ROLES.TEACHER && assignment.teacherId !== (await teacherIdOf(req))) {
    throw ApiError.forbidden('This assignment does not belong to you');
  }

  const submissions = await prisma.submission.findMany({
    where: { assignmentId },
    include: {
      student: { include: { user: { select: { fullName: true } } } },
      attempts: { include: { evaluation: true } },
    },
  });

  const rows = submissions.map((submission) => {
    const evaluation = publishedEvaluation(submission);
    return {
      submissionId: submission.id,
      student: submission.student.user.fullName,
      admissionNo: submission.student.admissionNo,
      rollNo: submission.student.rollNo,
      status: submission.status,
      isLate: submission.isLate,
      submittedAt: submission.submittedAt,
      obtainedMarks: evaluation?.marks ?? null,
      comments: evaluation?.comments ?? null,
    };
  });

  res.json({ success: true, data: { assignment, results: rows } });
});

module.exports = { me, forStudent, forAssignment };
