'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherIdOf } = require('../services/actors');
const { recordAudit } = require('../middleware/audit');
const { notify } = require('../services/notify');
const { NOTIFICATION_TYPES, AUDIT_ACTIONS, ROLES } = require('../config/constants');

const include = {
  assignment: { include: { subject: true, classroom: true } },
  student: { include: { user: { select: { fullName: true, email: true } } } },
  attempts: { orderBy: { attemptNo: 'desc' }, include: { files: true, evaluation: true } },
};

const get = asyncHandler(async (req, res) => {
  const submissionId = Number(req.params.submissionId);
  const submission = await prisma.submission.findUnique({ where: { id: submissionId }, include });
  if (!submission) throw ApiError.notFound('Submission not found');

  if (req.user.role === ROLES.TEACHER) {
    const teacherId = await teacherIdOf(req);
    if (submission.assignment.teacherId !== teacherId) throw ApiError.forbidden('This submission is not for one of your assignments');
  }

  res.json({ success: true, data: { submission } });
});

const save = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const submissionId = Number(req.params.submissionId);
  const { marks, comments, publish, requestCorrection } = req.body;

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: true,
      student: { include: { user: { select: { id: true, fullName: true } } } },
      attempts: { orderBy: { attemptNo: 'desc' }, include: { evaluation: true } },
    },
  });
  if (!submission) throw ApiError.notFound('Submission not found');
  if (submission.assignment.teacherId !== teacherId) {
    throw ApiError.forbidden('Only the teacher who published this assignment can evaluate it');
  }

  const latestAttempt = submission.attempts[0];
  if (!latestAttempt) throw ApiError.badRequest('The student has not submitted any attempt yet');

  if (requestCorrection) {
    if (!submission.assignment.allowResubmission) {
      throw ApiError.badRequest('Resubmission is not enabled for this assignment');
    }
    await prisma.submission.update({ where: { id: submissionId }, data: { status: 'RESUBMISSION_REQUESTED' } });
    await notify({
      userId: submission.student.user.id,
      title: 'Correction requested',
      message: `Your teacher requested a correction for "${submission.assignment.title}".${comments ? ` Note: ${comments}` : ''}`,
      type: NOTIFICATION_TYPES.CORRECTION_REQUESTED,
      link: `/student/assignments/${submission.assignmentId}`,
    });
    recordAudit(req, { action: AUDIT_ACTIONS.EVALUATE, entity: 'Submission', entityId: submissionId, meta: { requestCorrection: true } });
    return res.json({ success: true, message: 'Correction requested from the student' });
  }

  if (marks === undefined || marks === null) throw ApiError.badRequest('Marks are required to save an evaluation');
  if (!Number.isInteger(marks)) throw ApiError.badRequest('Marks must be a whole number');
  if (marks < 0 || marks > submission.assignment.maxMarks) {
    throw ApiError.badRequest(`Marks must be between 0 and ${submission.assignment.maxMarks}`);
  }

  const status = publish ? 'PUBLISHED' : 'DRAFT';
  const now = new Date();

  const evaluation = await prisma.evaluation.upsert({
    where: { attemptId: latestAttempt.id },
    update: {
      marks,
      comments: comments || null,
      status,
      evaluatorId: teacherId,
      publishedAt: publish ? now : null,
    },
    create: {
      attemptId: latestAttempt.id,
      submissionId,
      evaluatorId: teacherId,
      marks,
      comments: comments || null,
      status,
      publishedAt: publish ? now : null,
    },
  });

  await prisma.submission.update({
    where: { id: submissionId },
    data: publish
      ? { status: 'EVALUATED', obtainedMarks: marks, feedback: comments || null, evaluatedAt: now }
      : { status: 'UNDER_REVIEW' },
  });

  if (publish) {
    await notify({
      userId: submission.student.user.id,
      title: 'Marks published',
      message: `Your homework "${submission.assignment.title}" was evaluated: ${marks}/${submission.assignment.maxMarks}.`,
      type: NOTIFICATION_TYPES.MARKS_PUBLISHED,
      link: '/student/results',
    });
  }

  recordAudit(req, {
    action: AUDIT_ACTIONS.EVALUATE,
    entity: 'Evaluation',
    entityId: evaluation.id,
    meta: { submissionId, marks, status },
  });

  res.json({
    success: true,
    message: publish ? 'Marks published to the student' : 'Evaluation saved as draft',
    data: { evaluation },
  });
});

module.exports = { get, save };
