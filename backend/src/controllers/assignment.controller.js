'use strict';
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherIdOf, studentIdOf } = require('../services/actors');
const { assertTeacherClassroom, assertTeacherClassroomSubject, studentClassroomIds, getStudentAssignment } = require('../services/access');
const { recordAudit } = require('../middleware/audit');
const { notify, notifyMany } = require('../services/notify');
const { removeFile } = require('../middleware/upload');
const { getPagination, paginated } = require('../utils/pagination');
const { ROLES, NOTIFICATION_TYPES, AUDIT_ACTIONS, ASSIGNMENT_STATUS } = require('../config/constants');

const attachmentSelect = { id: true, fileName: true, storedName: true, mimeType: true, size: true, createdAt: true };

const mapFiles = (files = []) =>
  files.map((file) => ({ fileName: file.originalname, storedName: file.filename, mimeType: file.mimetype, size: file.size }));

function publicEvaluation(evaluation) {
  if (!evaluation || evaluation.status !== 'PUBLISHED') return null;
  return {
    id: evaluation.id,
    marks: evaluation.marks,
    comments: evaluation.comments,
    status: evaluation.status,
    publishedAt: evaluation.publishedAt,
  };
}

/** Derives the student-facing submission state, including whether resubmission is allowed. */
function studentSubmissionView(assignment, submission) {
  if (!submission) {
    return {
      submissionStatus: 'PENDING',
      canSubmit: assignment.status === ASSIGNMENT_STATUS.PUBLISHED,
      mySubmission: null,
    };
  }
  const attempts = [...(submission.attempts || [])].sort((a, b) => b.attemptNo - a.attemptNo);
  const latest = attempts[0];
  const evaluation = publicEvaluation(latest?.evaluation);
  const isOpen = assignment.status !== ASSIGNMENT_STATUS.CLOSED;
  let canSubmit = false;
  if (isOpen) {
    if (submission.status === 'RESUBMISSION_REQUESTED') canSubmit = true;
    else if (submission.status === 'EVALUATED') canSubmit = Boolean(assignment.allowResubmission);
    else canSubmit = Boolean(assignment.allowResubmission);
  }
  return {
    submissionStatus: submission.status,
    canSubmit,
    mySubmission: {
      id: submission.id,
      status: submission.status,
      submittedAt: submission.submittedAt,
      isLate: submission.isLate,
      attemptCount: submission.attemptCount,
      answerText: latest?.answerText || null,
      files: latest?.files || [],
      evaluation,
      attempts: attempts.map((attempt) => ({
        id: attempt.id,
        attemptNo: attempt.attemptNo,
        answerText: attempt.answerText,
        submittedAt: attempt.submittedAt,
        isLate: attempt.isLate,
        files: attempt.files,
        evaluation: publicEvaluation(attempt.evaluation),
      })),
    },
  };
}

async function notifyClassroomStudents(classroomId, payload) {
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { classroomId, status: 'APPROVED' },
    include: { student: { select: { userId: true } } },
  });
  await notifyMany(enrollments.map((enrollment) => enrollment.student.userId), payload);
}

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = req.validatedQuery || {};
  const search = filters.search ? { title: { contains: filters.search } } : {};
  const subjectFilter = filters.subjectId ? { subjectId: filters.subjectId } : {};
  const classroomFilter = filters.classroomId ? { classroomId: filters.classroomId } : {};

  if (req.user.role === ROLES.TEACHER) {
    const teacherId = await teacherIdOf(req);
    const where = {
      teacherId,
      ...(filters.status ? { status: filters.status } : {}),
      ...subjectFilter,
      ...classroomFilter,
      ...search,
    };
    const [items, total] = await Promise.all([
      prisma.assignment.findMany({
        where,
        include: {
          subject: true,
          classroom: true,
          attachments: { select: attachmentSelect },
          _count: { select: { submissions: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.assignment.count({ where }),
    ]);
    return res.json({ success: true, data: paginated(items, total, { page, limit }) });
  }

  if (req.user.role === ROLES.STUDENT) {
    const studentId = await studentIdOf(req);
    const classroomIds = await studentClassroomIds(studentId);
    const where = {
      classroomId: filters.classroomId ? filters.classroomId : { in: classroomIds },
      status: { in: [ASSIGNMENT_STATUS.PUBLISHED, ASSIGNMENT_STATUS.CLOSED] },
      ...subjectFilter,
      ...search,
    };
    const assignments = await prisma.assignment.findMany({
      where,
      include: {
        subject: true,
        classroom: true,
        teacher: { include: { user: { select: { fullName: true } } } },
        attachments: { select: attachmentSelect },
        submissions: {
          where: { studentId },
          include: {
            attempts: {
              orderBy: { attemptNo: 'desc' },
              include: { files: true, evaluation: true },
            },
          },
        },
      },
      orderBy: { dueDate: 'desc' },
      take: 500,
    });

    const enriched = assignments.map((assignment) => {
      const { submissions, ...rest } = assignment;
      return {
        ...rest,
        teacherName: assignment.teacher?.user?.fullName,
        ...studentSubmissionView(assignment, submissions[0]),
      };
    });

    const wanted = filters.submissionStatus;
    const filtered = wanted
      ? enriched.filter((item) =>
          wanted === 'REVIEWED'
            ? item.submissionStatus === 'EVALUATED'
            : wanted === 'PENDING'
              ? ['PENDING', 'RESUBMISSION_REQUESTED'].includes(item.submissionStatus)
              : item.submissionStatus === wanted
        )
      : enriched;

    return res.json({
      success: true,
      data: {
        ...paginated(filtered.slice(skip, skip + limit), filtered.length, { page, limit }),
      },
    });
  }

  // ADMIN
  const where = { ...(filters.status ? { status: filters.status } : {}), ...subjectFilter, ...classroomFilter, ...search };
  const [items, total] = await Promise.all([
    prisma.assignment.findMany({
      where,
      include: {
        subject: true,
        classroom: true,
        teacher: { include: { user: { select: { fullName: true } } } },
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.assignment.count({ where }),
  ]);
  res.json({ success: true, data: paginated(items, total, { page, limit }) });
});

const detail = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const include = {
    subject: true,
    classroom: { include: { academicSession: true } },
    teacher: { include: { user: { select: { fullName: true, email: true } } } },
    attachments: { select: attachmentSelect },
    _count: { select: { submissions: true } },
  };

  if (req.user.role === ROLES.STUDENT) {
    const studentId = await studentIdOf(req);
    const assignment = await getStudentAssignment(studentId, id);
    const submission = await prisma.submission.findUnique({
      where: { assignmentId_studentId: { assignmentId: id, studentId } },
      include: { attempts: { orderBy: { attemptNo: 'desc' }, include: { files: true, evaluation: true } } },
    });
    const full = await prisma.assignment.findUnique({ where: { id }, include });
    return res.json({
      success: true,
      data: { assignment: { ...full, teacherName: assignment.teacher.user.fullName }, ...studentSubmissionView(full, submission || undefined) },
    });
  }

  const assignment = await prisma.assignment.findUnique({ where: { id }, include });
  if (!assignment) throw ApiError.notFound('Assignment not found');

  if (req.user.role === ROLES.TEACHER) {
    const teacherId = await teacherIdOf(req);
    if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only view your own assignments');
  }

  const statusCounts = await prisma.submission.groupBy({
    by: ['status'],
    where: { assignmentId: id },
    _count: { _all: true },
  });

  res.json({
    success: true,
    data: {
      assignment: { ...assignment, teacherName: assignment.teacher.user.fullName },
      statusCounts: statusCounts.map((row) => ({ status: row.status, count: row._count._all })),
    },
  });
});

const create = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const { classroomId, subjectId, dueDate, publishDate, status } = req.body;
  await assertTeacherClassroomSubject(teacherId, classroomId, subjectId);

  const effectivePublishDate = status === ASSIGNMENT_STATUS.PUBLISHED ? publishDate || new Date() : publishDate || null;
  if (effectivePublishDate && dueDate <= effectivePublishDate) {
    throw ApiError.badRequest('Submission deadline must be after the publication date');
  }

  const assignment = await prisma.assignment.create({
    data: {
      title: req.body.title,
      instructions: req.body.instructions,
      classroomId,
      subjectId,
      teacherId,
      maxMarks: req.body.maxMarks,
      dueDate,
      publishDate: effectivePublishDate,
      allowLate: Boolean(req.body.allowLate),
      allowResubmission: Boolean(req.body.allowResubmission),
      status: status === ASSIGNMENT_STATUS.PUBLISHED ? ASSIGNMENT_STATUS.PUBLISHED : ASSIGNMENT_STATUS.DRAFT,
      attachments: req.files?.length ? { create: mapFiles(req.files) } : undefined,
    },
    include: { subject: true, classroom: true, attachments: { select: attachmentSelect } },
  });

  if (assignment.status === ASSIGNMENT_STATUS.PUBLISHED) {
    await notifyClassroomStudents(assignment.classroomId, {
      title: 'New homework published',
      message: `${assignment.subject.name}: "${assignment.title}" is due ${assignment.dueDate.toLocaleString()}.`,
      type: NOTIFICATION_TYPES.ASSIGNMENT_PUBLISHED,
      link: `/student/assignments/${assignment.id}`,
    });
  }

  recordAudit(req, { action: AUDIT_ACTIONS.CREATE, entity: 'Assignment', entityId: assignment.id, meta: { title: assignment.title, status: assignment.status } });
  res.status(201).json({ success: true, message: assignment.status === 'PUBLISHED' ? 'Assignment published' : 'Draft saved', data: { assignment } });
});

const update = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const assignment = await prisma.assignment.findUnique({ where: { id } });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only edit your own assignments');
  if (assignment.status !== ASSIGNMENT_STATUS.DRAFT) throw ApiError.badRequest('Only unpublished (draft) assignments can be edited');

  const classroomId = req.body.classroomId || assignment.classroomId;
  const subjectId = req.body.subjectId || assignment.subjectId;
  await assertTeacherClassroomSubject(teacherId, classroomId, subjectId);

  const dueDate = req.body.dueDate || assignment.dueDate;
  const publishDate = req.body.publishDate !== undefined ? req.body.publishDate : assignment.publishDate;
  if (publishDate && dueDate <= publishDate) throw ApiError.badRequest('Submission deadline must be after the publication date');

  const updated = await prisma.assignment.update({
    where: { id },
    data: {
      ...(req.body.title !== undefined ? { title: req.body.title } : {}),
      ...(req.body.instructions !== undefined ? { instructions: req.body.instructions } : {}),
      classroomId,
      subjectId,
      ...(req.body.maxMarks !== undefined ? { maxMarks: req.body.maxMarks } : {}),
      dueDate,
      publishDate: publishDate || null,
      ...(req.body.allowLate !== undefined ? { allowLate: Boolean(req.body.allowLate) } : {}),
      ...(req.body.allowResubmission !== undefined ? { allowResubmission: Boolean(req.body.allowResubmission) } : {}),
      attachments: req.files?.length ? { create: mapFiles(req.files) } : undefined,
    },
    include: { subject: true, classroom: true, attachments: { select: attachmentSelect } },
  });

  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Assignment', entityId: id });
  res.json({ success: true, message: 'Assignment updated', data: { assignment: updated } });
});

const publish = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const assignment = await prisma.assignment.findUnique({ where: { id }, include: { subject: true } });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only publish your own assignments');
  if (assignment.status === ASSIGNMENT_STATUS.PUBLISHED) throw ApiError.badRequest('Assignment is already published');
  if (assignment.dueDate <= new Date()) throw ApiError.badRequest('The deadline is in the past; update the deadline before publishing');

  const updated = await prisma.assignment.update({
    where: { id },
    data: { status: ASSIGNMENT_STATUS.PUBLISHED, publishDate: assignment.publishDate || new Date() },
  });

  await notifyClassroomStudents(updated.classroomId, {
    title: 'New homework published',
    message: `${assignment.subject.name}: "${updated.title}" is due ${updated.dueDate.toLocaleString()}.`,
    type: NOTIFICATION_TYPES.ASSIGNMENT_PUBLISHED,
    link: `/student/assignments/${updated.id}`,
  });

  recordAudit(req, { action: AUDIT_ACTIONS.PUBLISH, entity: 'Assignment', entityId: id });
  res.json({ success: true, message: 'Assignment published to students', data: { assignment: updated } });
});

const close = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const assignment = await prisma.assignment.findUnique({ where: { id } });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only close your own assignments');

  const updated = await prisma.assignment.update({ where: { id }, data: { status: ASSIGNMENT_STATUS.CLOSED } });
  recordAudit(req, { action: AUDIT_ACTIONS.UPDATE, entity: 'Assignment', entityId: id, meta: { status: 'CLOSED' } });
  res.json({ success: true, message: 'Assignment closed for new submissions', data: { assignment: updated } });
});

const remove = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const assignment = await prisma.assignment.findUnique({ where: { id }, include: { attachments: true, _count: { select: { submissions: true } } } });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only delete your own assignments');
  if (assignment._count.submissions > 0) throw ApiError.badRequest('Assignments with submissions cannot be deleted');

  await prisma.assignment.delete({ where: { id } });
  assignment.attachments.forEach((attachment) => removeFile(attachment.storedName));
  recordAudit(req, { action: AUDIT_ACTIONS.DELETE, entity: 'Assignment', entityId: id });
  res.json({ success: true, message: 'Assignment deleted' });
});

const removeAttachment = asyncHandler(async (req, res) => {
  const teacherId = await teacherIdOf(req);
  const id = Number(req.params.id);
  const attachmentId = Number(req.params.attachmentId);
  const assignment = await prisma.assignment.findUnique({ where: { id } });
  if (!assignment) throw ApiError.notFound('Assignment not found');
  if (assignment.teacherId !== teacherId) throw ApiError.forbidden('You can only modify your own assignments');

  const attachment = await prisma.assignmentAttachment.findFirst({ where: { id: attachmentId, assignmentId: id } });
  if (!attachment) throw ApiError.notFound('Attachment not found');

  await prisma.assignmentAttachment.delete({ where: { id: attachmentId } });
  removeFile(attachment.storedName);
  res.json({ success: true, message: 'Attachment removed' });
});

module.exports = { list, detail, create, update, publish, close, remove, removeAttachment };
