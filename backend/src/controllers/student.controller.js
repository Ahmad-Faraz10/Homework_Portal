'use strict';
/**
 * Student module.
 *
 * A student registers with name, mobile, class and section and is signed in
 * immediately - the homework for that class is already there to open and answer.
 */
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { studentProfileOf, studentHomeworkWhere, studentHomework, homeworkInclude } = require('../services/access');
const { classLabel } = require('../services/classroom');
const { serializeHomework, serializeSubmissionFile, serializeUser } = require('../utils/serialize');
const { ASSIGNMENT_STATUS, SUBMISSION_STATUS, NOTIFICATION_TYPES } = require('../config/constants');
const { notify } = require('../services/notify');

const PROFILE_INCLUDE = { teacherProfile: true, studentProfile: true };

const percentageOf = (items) => {
  const graded = items.filter((item) => typeof item.marks === 'number');
  const obtained = graded.reduce((sum, item) => sum + item.marks, 0);
  const possible = graded.reduce((sum, item) => sum + item.maxMarks, 0);
  return { graded: graded.length, obtained, possible, percentage: possible > 0 ? Math.round((obtained / possible) * 100) : null };
};

/** Marks the teacher already published stay on the record until they change them. */
const hasMarks = (submission) =>
  Boolean(submission) &&
  submission.obtainedMarks !== null &&
  submission.obtainedMarks !== undefined;

/** All homework for the student's class, with their own answer attached. */
const homeworkFor = async (profile) => {
  // New accounts stay empty-handed until the administrator approves them.
  if (profile.approvalStatus !== 'APPROVED') return [];
  const [assignments, submissions] = await Promise.all([
    prisma.assignment.findMany({
      where: studentHomeworkWhere(profile),
      include: homeworkInclude,
      orderBy: [{ dueDate: 'asc' }],
    }),
    prisma.submission.findMany({
      where: { studentId: profile.id },
      include: { attempts: { orderBy: { attemptNo: 'desc' }, take: 1, include: { files: true } } },
    }),
  ]);

  const byAssignment = new Map(submissions.map((item) => [item.assignmentId, item]));

  return assignments.map((assignment) => {
    const submission = byAssignment.get(assignment.id);
    const attempt = submission && submission.attempts[0];
    const graded = hasMarks(submission);
    return serializeHomework(assignment, {
      submissionId: submission ? submission.id : null,
      status: submission ? submission.status : 'TODO',
      submittedAt: submission ? submission.submittedAt : null,
      isLate: submission ? submission.isLate : false,
      marks: graded ? submission.obtainedMarks : null,
      comment: graded ? submission.feedback : null,
      myAnswer: attempt ? attempt.answerText : null,
      myFiles: attempt ? attempt.files.map(serializeSubmissionFile) : [],
      canSubmit: !submission || submission.status === SUBMISSION_STATUS.RESUBMISSION_REQUESTED,
    });
  });
};

const overview = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: PROFILE_INCLUDE });
  const items = await homeworkFor(profile);

  const done = items.filter((item) => item.submissionId).length;
  const todo = items.filter((item) => !item.submissionId);
  const sent = items
    .filter((item) => item.submissionId)
    .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
  const marks = percentageOf(items);
  const recentMarks = items
    .filter((item) => typeof item.marks === 'number')
    .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0))
    .slice(0, 5);

  res.json({
    success: true,
    data: {
      user: serializeUser(user),
      className: classLabel(profile.requestedClass, profile.requestedSection),
      approvalStatus: profile.approvalStatus,
      stats: {
        total: items.length,
        done,
        todo: todo.length,
        graded: marks.graded,
        obtained: marks.obtained,
        possible: marks.possible,
        percentage: marks.percentage,
      },
      todoList: todo.slice(0, 5),
      sentList: sent.slice(0, 5),
      recentMarks,
    },
  });
});

const listHomework = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const items = await homeworkFor(profile);
  res.json({
    success: true,
    data: {
      className: classLabel(profile.requestedClass, profile.requestedSection),
      homeworks: items,
    },
  });
});

const getHomework = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const assignment = await studentHomework(profile, req.params.id);
  const submission = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: profile.id } },
    include: {
      attempts: {
        orderBy: { attemptNo: 'desc' },
        include: { files: true, evaluation: true },
      },
    },
  });
  const attempts = submission ? submission.attempts : [];
  const attempt = attempts[0];
  const graded = hasMarks(submission);

  const homework = serializeHomework(assignment, {
    submissionId: submission ? submission.id : null,
    status: submission ? submission.status : 'TODO',
    submittedAt: submission ? submission.submittedAt : null,
    isLate: submission ? submission.isLate : false,
    marks: graded ? submission.obtainedMarks : null,
    comment: graded ? submission.feedback : null,
    myAnswer: attempt ? attempt.answerText : null,
    myFiles: attempt ? attempt.files.map(serializeSubmissionFile) : [],
    attemptCount: submission ? submission.attemptCount : 0,
    canSubmit:
      assignment.status !== ASSIGNMENT_STATUS.CLOSED &&
      (new Date() <= new Date(assignment.dueDate) || Boolean(assignment.allowLate)),
  });

  // Every earlier answer stays readable together with the teacher's marks and
  // remarks for that attempt, so sending homework again never erases history.
  homework.history = attempts.map((item) => ({
    attemptNo: item.attemptNo,
    submittedAt: item.submittedAt,
    isLate: item.isLate,
    answerText: item.answerText,
    files: item.files.map(serializeSubmissionFile),
    marks: item.evaluation && item.evaluation.status === 'PUBLISHED' ? item.evaluation.marks : null,
    comment: item.evaluation ? item.evaluation.comments : null,
  }));

  res.json({ success: true, data: { homework } });
});

const submitHomework = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const assignment = await studentHomework(profile, req.params.id);

  if (assignment.status === ASSIGNMENT_STATUS.CLOSED) {
    throw ApiError.badRequest('This homework is closed. Please ask your teacher to open it.');
  }

  const answerText = String(req.body.answer || '').trim();
  const files = req.files || [];
  if (!answerText && !files.length) {
    throw ApiError.badRequest('Please write your answer or add a photo of your work');
  }

  const now = new Date();
  const isLate = now > new Date(assignment.dueDate);
  if (isLate && !assignment.allowLate) {
    throw ApiError.badRequest('The last date is over. Please ask your teacher.');
  }

  const existing = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: profile.id } },
  });
  // A student owns their answer: they may open it again and change it until the
  // last date, so the newest answer is the one the teacher sees and marks.

  const status = isLate
    ? SUBMISSION_STATUS.LATE
    : existing
      ? SUBMISSION_STATUS.RESUBMITTED
      : SUBMISSION_STATUS.SUBMITTED;

  const result = await prisma.$transaction(async (tx) => {
    const latestAttempt = existing
      ? await tx.submissionAttempt.findFirst({
          where: { submissionId: existing.id },
          orderBy: { attemptNo: 'desc' },
        })
      : null;

    const submission = existing
      ? await tx.submission.update({
          where: { id: existing.id },
          data: { status, submittedAt: now, isLate },
        })
      : await tx.submission.create({
          data: {
            assignmentId: assignment.id,
            studentId: profile.id,
            status,
            submittedAt: now,
            isLate,
            attemptCount: 1,
          },
        });

    const fileRows = files.map((file) => ({
      fileName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
    }));

    if (latestAttempt) {
      // Changing an answer replaces the text in place and keeps the photos the
      // student already sent, adding any new ones to the same answer.
      await tx.submissionAttempt.update({
        where: { id: latestAttempt.id },
        data: {
          answerText: answerText || latestAttempt.answerText,
          submittedAt: now,
          isLate,
          files: fileRows.length ? { create: fileRows } : undefined,
        },
      });
    } else {
      await tx.submissionAttempt.create({
        data: {
          submissionId: submission.id,
          attemptNo: 1,
          answerText: answerText || null,
          submittedAt: now,
          isLate,
          status: 'SUBMITTED',
          files: fileRows.length ? { create: fileRows } : undefined,
        },
      });
    }

    return submission;
  });

  // The teacher is asked to look again whenever homework arrives a second time.
  const teacherUserId = assignment.teacher && assignment.teacher.user ? assignment.teacher.user.id : null;
  if (teacherUserId) {
    await notify({
      userId: teacherUserId,
      title: existing ? 'Homework sent again - please check' : 'New homework answer',
      message: `${profile.guardianName ? 'A student' : 'A student'} in Class ${assignment.classroom.name} - ${assignment.classroom.section} ${existing ? 'sent homework again' : 'sent homework'} for "${assignment.title}". Marks and remarks can be changed.`,
      type: NOTIFICATION_TYPES.SUBMISSION_RECEIVED,
      link: `/teacher/homework/${assignment.id}`,
    });
  }

  res.status(201).json({
    success: true,
    message: existing
      ? 'Your answer was updated. Your teacher will check it again.'
      : isLate
        ? 'Homework sent (a little late). Your teacher will check it.'
        : 'Homework sent! Your teacher will check it.',
    data: { submissionId: result.id, status, isLate, submittedAt: now, attemptNo: result.attemptCount },
  });
});

const listResults = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const items = await homeworkFor(profile);
  const graded = items
    .filter((item) => typeof item.marks === 'number')
    .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
  const marks = percentageOf(items);

  res.json({
    success: true,
    data: {
      className: classLabel(profile.requestedClass, profile.requestedSection),
      results: graded,
      summary: marks,
    },
  });
});

const getProfile = asyncHandler(async (req, res) => {
  const profile = await studentProfileOf(req.user.studentProfileId);
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: PROFILE_INCLUDE });
  const items = await homeworkFor(profile);
  const marks = percentageOf(items);

  res.json({
    success: true,
    data: {
      user: serializeUser(user),
      className: classLabel(profile.requestedClass, profile.requestedSection),
      stats: {
        total: items.length,
        done: items.filter((item) => item.submissionId).length,
        graded: marks.graded,
        percentage: marks.percentage,
      },
    },
  });
});

module.exports = { overview, listHomework, getHomework, submitHomework, listResults, getProfile };
