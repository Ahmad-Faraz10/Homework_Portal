'use strict';
const prisma = require('../config/db');
const { percentage, round2 } = require('../utils/pagination');

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

/** Latest published evaluation of a submission (falls back to the newest attempt). */
function publishedEvaluation(submission) {
  const attempts = [...(submission.attempts || [])].sort((a, b) => b.attemptNo - a.attemptNo);
  for (const attempt of attempts) {
    if (attempt.evaluation && attempt.evaluation.status === 'PUBLISHED' && attempt.evaluation.marks != null) {
      return attempt.evaluation;
    }
  }
  return null;
}

/**
 * Student analytics from PUBLISHED evaluations only.
 * Pending assignments are never counted as zero marks.
 */
async function computeStudentAnalytics(studentProfileId, filters = {}) {
  const where = { studentId: studentProfileId };
  if (filters.academicSessionId) {
    where.assignment = { classroom: { academicSessionId: filters.academicSessionId } };
  }

  const classroomIds = (
    await prisma.studentEnrollment.findMany({
      where: { studentId: studentProfileId, status: 'APPROVED' },
      select: { classroomId: true },
    })
  ).map((enrollment) => enrollment.classroomId);

  const [assignments, submissions] = await Promise.all([
    prisma.assignment.findMany({
      where: {
        status: { in: ['PUBLISHED', 'CLOSED'] },
        classroomId: { in: classroomIds },
        ...(filters.academicSessionId ? { classroom: { academicSessionId: filters.academicSessionId } } : {}),
      },
      include: { subject: true, classroom: true },
    }),
    prisma.submission.findMany({
      where,
      include: {
        assignment: { include: { subject: true, classroom: true } },
        attempts: { include: { evaluation: true } },
      },
    }),
  ]);

  const submittedStatuses = ['SUBMITTED', 'LATE', 'UNDER_REVIEW', 'EVALUATED', 'RESUBMISSION_REQUESTED'];
  let submitted = 0;
  let late = 0;
  let reviewed = 0;
  let obtained = 0;
  let evaluatedMax = 0;
  const subjectMap = new Map();
  const monthlyMap = new Map();
  const recentResults = [];

  for (const submission of submissions) {
    const status = submission.status;
    if (submittedStatuses.includes(status)) submitted += 1;
    if (submission.isLate) late += 1;

    const evaluation = publishedEvaluation(submission);
    if (!evaluation) continue;

    reviewed += 1;
    const marks = evaluation.marks || 0;
    const max = submission.assignment.maxMarks;
    obtained += marks;
    evaluatedMax += max;

    const subjectKey = submission.assignment.subjectId;
    const subjectEntry = subjectMap.get(subjectKey) || {
      subjectId: subjectKey,
      subject: submission.assignment.subject.name,
      obtained: 0,
      max: 0,
    };
    subjectEntry.obtained += marks;
    subjectEntry.max += max;
    subjectMap.set(subjectKey, subjectEntry);

    const key = monthKey(evaluation.publishedAt || submission.evaluatedAt || submission.updatedAt);
    const monthEntry = monthlyMap.get(key) || { month: key, obtained: 0, max: 0 };
    monthEntry.obtained += marks;
    monthEntry.max += max;
    monthlyMap.set(key, monthEntry);

    recentResults.push({
      submissionId: submission.id,
      assignmentId: submission.assignmentId,
      assignmentTitle: submission.assignment.title,
      subject: submission.assignment.subject.name,
      marks,
      maxMarks: max,
      comments: evaluation.comments || null,
      evaluatedAt: evaluation.publishedAt,
      submittedAt: submission.submittedAt,
    });
  }

  const totalAssignments = assignments.length;
  const pending = Math.max(0, totalAssignments - submitted);

  return {
    totals: {
      assignaments: totalAssignments,
      submitted,
      pending,
      reviewed,
      late,
    },
    marks: {
      obtained,
      evaluatedMax,
      percentage: percentage(obtained, evaluatedMax),
    },
    subjectWise: [...subjectMap.values()]
      .map((entry) => ({ ...entry, percentage: percentage(entry.obtained, entry.max) }))
      .sort((a, b) => a.subject.localeCompare(b.subject)),
    monthly: [...monthlyMap.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((entry) => ({ month: entry.month, percentage: percentage(entry.obtained, entry.max) })),
    recentResults: recentResults
      .sort((a, b) => new Date(b.evaluatedAt || 0) - new Date(a.evaluatedAt || 0))
      .slice(0, 5),
    completion: {
      percentage: totalAssignments ? round2((submitted / totalAssignments) * 100) : 0,
      submitted,
      pending,
    },
  };
}

/** Class-wise performance: published marks per student. */
async function computeClassroomAnalytics(classroomId) {
  const [enrollments, assignaments] = await Promise.all([
    prisma.studentEnrollment.findMany({
      where: { classroomId, status: 'APPROVED' },
      include: { student: { include: { user: true } } },
    }),
    prisma.assignment.findMany({
      where: { classroomId, status: { in: ['PUBLISHED', 'CLOSED'] } },
      select: { id: true, maxMarks: true },
    }),
  ]);

  const submission = assignaments.length
    ? await prisma.submission.findMany({
        where: { assignmentId: { in: assignaments.map((a) => a.id) } },
        include: { attempts: { include: { evaluation: true } } },
      })
    : [];

  const byStudent = new Map();
  for (const row of submission) {
    const evaluation = publishedEvaluation(row);
    if (!evaluation) continue;
    const entry = byStudent.get(row.studentId) || { obtained: 0, max: 0, reviewed: 0, late: 0 };
    entry.obtained += evaluation.marks || 0;
    entry.max += assignaments.find((a) => a.id === row.assignmentId)?.maxMarks || 0;
    entry.reviewed += 1;
    if (row.isLate) entry.late += 1;
    byStudent.set(row.studentId, entry);
  }

  const students = enrollments.map((enrollment) => {
    const stats = byStudent.get(enrollment.studentId) || { obtained: 0, max: 0, reviewed: 0, late: 0 };
    return {
      studentId: enrollment.studentId,
      name: enrollment.student.user.fullName,
      admissionNo: enrollment.student.admissionNo,
      rollNo: enrollment.student.rollNo,
      obtained: stats.obtained,
      max: stats.max,
      reviewed: stats.reviewed,
      late: stats.late,
      percentage: percentage(stats.obtained, stats.max),
    };
  });

  const withMarks = students.filter((s) => s.max > 0);
  const average = withMarks.length
    ? round2(withMarks.reduce((sum, s) => sum + s.percentage, 0) / withMarks.length)
    : 0;

  return { students, average, assignaments: assignaments.length };
}

/** Subject-wise performance, optionally scoped to a classroom or a teacher. */
async function computeSubjectAnalytics({ classroomId, teacherProfileId } = {}) {
  const where = {};
  if (classroomId) where.classroomId = classroomId;
  if (teacherProfileId) where.teacherId = teacherProfileId;
  where.status = { in: ['PUBLISHED', 'CLOSED'] };

  const assignaments = await prisma.assignment.findMany({
    where,
    include: { subject: true, submissions: { include: { attempts: { include: { evaluation: true } } } } },
  });

  const map = new Map();
  for (const assignment of assignaments) {
    const entry = map.get(assignment.subjectId) || {
      subjectId: assignment.subjectId,
      subject: assignment.subject.name,
      assignaments: 0,
      obtained: 0,
      max: 0,
    };
    entry.assignaments += 1;
    for (const submission of assignment.submissions) {
      const evaluation = publishedEvaluation(submission);
      if (!evaluation) continue;
      entry.obtained += evaluation.marks || 0;
      entry.max += assignment.maxMarks;
    }
    map.set(assignment.subjectId, entry);
  }

  return [...map.values()]
    .map((entry) => ({ ...entry, percentage: percentage(entry.obtained, entry.max) }))
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

module.exports = { computeStudentAnalytics, computeClassroomAnalytics, computeSubjectAnalytics, publishedEvaluation };
