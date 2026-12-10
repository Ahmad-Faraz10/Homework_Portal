'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherIdOf, studentIdOf } = require('../services/actors');
const { getStudentAssignment } = require('../services/access');
const { recordAudit } = require('../middleware/audit');
const { notify, notifyTeacherOfClassroom } = require('../services/notify');
const { getPagination, paginated } = require('../utils/pagination');
const { ROLES, NOTIFICATION_TYPES, AUDIT_ACTIONS } = require('../config/constants');

const submissionInclude = {
  assignment: {
    include: {
      subject: true,
      classroom: true,
      teacher: { include: { user: { select: { fullName: true } } } },
      attachments: true,
    },
  },
  student: { include: { user: { select: { id: true, fullName: true, email: true, phone: true } }, academicSession: true } },
  attempts: { orderBy: { attemptNo: 'desc' }, include: { files: true, evaluation: true } },
};

/** Hides draft marks from students; teachers/admins see everything. */
function presentSubmission(submission, role) {
  if (!submission) return null;
  if (role !== ROLES.STUDENT) return submission;
  return {
    ...submission,
    attempts: submission.attempts.map((attempt) => ({
      ...attempt,
      evaluation:
        attempt.evaluation && attempt.evaluation.status === 'PUBLISHED'
          ? attempt.evaluation
          : null,
    })),
    obtainedMarks: submission.obtainedMarks ?? null,
    feedback: submission.feedback ?? null,
  };
}

const submit = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const assignmentId = req.body.assignmentId;
  const answerText = (req.body.answerText || '').trim();
  const files = req.files || [];

  if (!answerText && files.length === 0) {
    throw ApiError.badRequest('Provide a written answer or upload at least one file');
  }

  const assignment = await getStudentAssignment(studentId, assignmentId);
  if (assignment.status === 'CLOSED') throw ApiError.badRequest('This assignment is closed for submissions');
  if (assignment.status !== 'PUBLISHED') throw ApiError.badRequest('This assignment is not published yet');

  const existing = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId, studentId } },
    include: { attempts: { orderBy: { attemptNo: 'desc' } } },
  });

  if (existing) {
    if (['SUBMITTED', 'LATE', 'UNDER_REVIEW'].includes(existing.status) && !assignment.allowResubmission) {
      throw ApiError.badRequest('Homework already submitted and resubmission is not allowed for this assignment');
    }
    if (existing.status === 'EVALUATED' && !assignment.allowResubmission) {
      throw ApiError.badRequest('Homework already evaluated and resubmission is not allowed');
    }
  }

  const now = new Date();
  const isLate = now > assignment.dueDate;
  if (isLate && !assignment.allowLate) {
    throw ApiError.badRequest('The submission deadline has passed and late submissions are not allowed');
  }

  const attemptNo = (existing?.attemptCount || 0) + 1;
  // Marks the teacher already gave are never wiped: sending the answer again
  // only asks for a fresh look, and the student keeps the old marks until the
  // teacher changes them.
  const alreadyGraded =
    Boolean(existing) &&
    (existing.obtainedMarks !== null && existing.obtainedMarks !== undefined || Boolean(existing.evaluatedAt));
  const status = alreadyGraded ? 'RESUBMITTED' : isLate ? 'LATE' : 'SUBMITTED';

  const { submission } = await prisma.$transaction(async (tx) => {
    const record = existing
      ? await tx.submission.update({
          where: { id: existing.id },
          data: {
            status,
            submittedAt: now,
            isLate,
            attemptCount: attemptNo,
          },
        })
      : await tx.submission.create({
          data: { assignmentId, studentId, status, submittedAt: now, isLate, attemptCount: attemptNo },
        });

    await tx.submissionAttempt.create({
      data: {
        submissionId: record.id,
        attemptNo,
        answerText: answerText || null,
        submittedAt: now,
        isLate,
        files: files.length
          ? {
              create: files.map((file) => ({
                fileName: file.originalname,
                storedName: file.filename,
                mimeType: file.mimetype,
                size: file.size,
              })),
            }
          : undefined,
      },
    });

    return { submission: record };
  });

  await notify({
    userId: req.user.id,
    title: 'Homework submitted',
    message: `Your submission for "${assignment.title}" was received${isLate ? ' (late)' : ''}.`,
    type: NOTIFICATION_TYPES.SUBMISSION_RECEIVED,
    link: `/student/assignments/${assignmentId}`,
  });

  await notifyTeacherOfClassroom(
    assignment.classroomId,
    {
      title: 'New homework submission',
      message: `${req.user.fullName} submitted "${assignment.title}".`,
      type: NOTIFICATION_TYPES.SUBMISSION_RECEIVED,
      link: `/teacher/submissions?assignmentId=${assignmentId}`,
    },
    req.user.id
  );

  recordAudit(req, { action: AUDIT_ACTIONS.SUBMIT, entity: 'Submission', entityId: submission.id, meta: { assignmentId, attemptNo, isLate } });

  res.status(existing ? 200 : 201).json({
    success: true,
    message: isLate ? 'Homework submitted (marked late)' : 'Homework submitted successfully',
    data: { submissionId: submission.id, attemptNo, isLate },
  });
});

const mySubmissions = asyncHandler(async (req, res) => {
  const studentId = await studentIdOf(req);
  const { page, limit, skip } = getPagination(req.query);
  const where = { studentId };

  const [items, total] = await Promise.all([
    prisma.submission.findMany({
      where,
      include: {
        assignment: { include: { subject: true, classroom: true } },
        attempts: { orderBy: { attemptNo: 'desc' }, include: { files: true, evaluation: true } },
      },
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.submission.count({ where }),
  ]);

  res.json({ success: true, data: paginated(items.map((item) => presentSubmission(item, ROLES.STUDENT)), total, { page, limit }) });
});

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = req.validatedQuery || {};
  const teacherId = req.user.role === ROLES.TEACHER ? await teacherIdOf(req) : null;

  const where = {
    ...(filters.assignmentId ? { assignmentId: filters.assignmentId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.late !== undefined ? { isLate: filters.late } : {}),
    assignment: {
      ...(teacherId ? { teacherId } : {}),
      ...(filters.classroomId ? { classroomId: filters.classroomId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    },
    ...(filters.search ? { student: { user: { fullName: { contains: filters.search } } } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.submission.findMany({
      where,
      include: submissionInclude,
      orderBy: [{ submittedAt: 'desc' }, { updatedAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.submission.count({ where }),
  ]);

  res.json({ success: true, data: paginated(items, total, { page, limit }) });
});

const pending = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const submissions = await prisma.submission.findMany({
    where: {
      assignment: { teacherId },
      status: { in: ['SUBMITTED', 'LATE', 'UNDER_REVIEW'] },
    },
    include: submissionInclude,
    orderBy: [{ isLate: 'desc' }, { submittedAt: 'asc' }],
    take: 100,
  });
  res.json({ success: true, data: { submissions } });
});

const detail = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const submission = await prisma.submission.findUnique({ where: { id }, include: submissionInclude });
  if (!submission) throw ApiError.notFound('Submission not found');

  if (req.user.role === ROLES.STUDENT) {
    const studentId = await studentIdOf(req);
    if (submission.studentId !== studentId) throw ApiError.forbidden('You can only view your own submissions');
  } else if (req.user.role === ROLES.TEACHER) {
    const teacherId = await teacherIdOf(req);
    if (submission.assignment.teacherId !== teacherId) throw ApiError.forbidden('This submission is not for one of your assignments');
  }

  res.json({ success: true, data: { submission: presentSubmission(submission, req.user.role) } });
});

module.exports = { submit, mySubmissions, list, pending, detail };
