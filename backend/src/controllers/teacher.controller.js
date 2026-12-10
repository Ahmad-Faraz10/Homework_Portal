'use strict';
/**
 * Teacher module.
 *
 * A teacher gives homework in three fields: class, subject, what to do.
 * The classroom and subject rows are created automatically, so there is no
 * admin setup step and no approval step before homework reaches students.
 */
const prisma = require('../config/db');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherHomework, homeworkInclude } = require('../services/access');
const { notifyMany } = require('../services/notify');
const { normalizeClass, normalizeSection, classLabel, activeSession, ensureSubject, ensureClassroom } = require('../services/classroom');
const { serializeHomework, serializeSubmissionFile } = require('../utils/serialize');
const { ASSIGNMENT_STATUS, SUBMISSION_STATUS, EVALUATION_STATUS } = require('../config/constants');
const { removeFile } = require('../middleware/upload');

/** How many students sit in each class + section. */
const classCounts = async () => {
  const rows = await prisma.studentProfile.groupBy({
    by: ['requestedClass', 'requestedSection'],
    _count: { _all: true },
  });
  const map = new Map();
  rows.forEach((row) => map.set(`${row.requestedClass}|${row.requestedSection}`, row._count._all));
  return map;
};

const parseDueDate = (value) => {
  const raw = String(value || '').trim();
  if (!raw) throw ApiError.badRequest('Please choose the last date to submit');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:00`) : new Date(raw);
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest('That date is not valid');
  return date;
};

const listHomework = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const assignments = await prisma.assignment.findMany({
    where: { teacherId },
    include: { classroom: true, subject: true, attachments: true, submissions: { select: { status: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const counts = await classCounts();

  const classes = new Map();
  let toGrade = 0;
  let submitted = 0;

  const homeworks = assignments.map((assignment) => {
    const key = `${assignment.classroom.name}|${assignment.classroom.section}`;
    const totalStudents = counts.get(key) || 0;
    if (!classes.has(key)) {
      classes.set(key, {
        className: assignment.classroom.name,
        section: assignment.classroom.section,
        label: classLabel(assignment.classroom.name, assignment.classroom.section),
        studentCount: totalStudents,
      });
    }
    const sent = assignment.submissions.filter((item) => item.status !== SUBMISSION_STATUS.PENDING).length;
    const graded = assignment.submissions.filter((item) => item.status === SUBMISSION_STATUS.EVALUATED).length;
    submitted += sent;
    toGrade += Math.max(0, sent - graded);

    return serializeHomework(assignment, {
      totalStudents,
      submittedCount: sent,
      gradedCount: graded,
      waitingCount: Math.max(0, sent - graded),
    });
  });

  res.json({
    success: true,
    data: {
      homeworks,
      classes: [...classes.values()],
      subjects: [...new Set(assignments.map((item) => item.subject.name))].sort(),
      stats: {
        homework: homeworks.length,
        open: homeworks.filter((item) => item.status === ASSIGNMENT_STATUS.PUBLISHED).length,
        students: [...classes.values()].reduce((sum, item) => sum + item.studentCount, 0),
        submitted,
        toGrade,
      },
    },
  });
});

const createHomework = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;

  const title = String(req.body.title || '').trim().slice(0, 160);
  if (title.length < 3) throw ApiError.badRequest('Please write what the homework is');

  const instructions = String(req.body.instructions || '').trim();
  if (!instructions) throw ApiError.badRequest('Please write what the students have to do');

  const classLevel = normalizeClass(req.body.classLevel);
  const section = normalizeSection(req.body.section);
  if (!classLevel) throw ApiError.badRequest('Please choose the class');
  if (!section) throw ApiError.badRequest('Please choose the section');

  const subjectName = String(req.body.subject || '').trim();
  if (!subjectName) throw ApiError.badRequest('Please write the subject');

  const maxMarks = Number(req.body.maxMarks || 0);
  if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
    throw ApiError.badRequest('Total marks must be a whole number from 1 to 1000');
  }

  const dueDate = parseDueDate(req.body.dueDate);

  const session = await activeSession();
  const classroom = await ensureClassroom({
    name: classLevel,
    section,
    teacherId,
    sessionId: session.id,
    createdById: req.user.id,
  });
  const subject = await ensureSubject(subjectName);

  const assignment = await prisma.assignment.create({
    data: {
      title,
      instructions,
      classroomId: classroom.id,
      subjectId: subject.id,
      teacherId,
      maxMarks,
      publishDate: new Date(),
      dueDate,
      allowLate: true,
      allowResubmission: true,
      status: ASSIGNMENT_STATUS.PUBLISHED,
    },
  });

  const files = req.files || [];
  if (files.length) {
    await prisma.assignmentAttachment.createMany({
      data: files.map((file) => ({
        assignmentId: assignment.id,
        fileName: file.originalname,
        storedName: file.filename,
        mimeType: file.mimetype,
        size: file.size,
      })),
    });
  }

  const full = await prisma.assignment.findUnique({ where: { id: assignment.id }, include: homeworkInclude });
  res.status(201).json({
    success: true,
    message: `Homework sent to ${classLabel(classroom.name, classroom.section)}`,
    data: { homework: serializeHomework(full) },
  });
});

const getHomework = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const assignment = await teacherHomework(teacherId, req.params.id);

  const [profiles, submissions] = await Promise.all([
    prisma.studentProfile.findMany({
      where: { requestedClass: assignment.classroom.name, requestedSection: assignment.classroom.section },
      include: { user: { select: { id: true, fullName: true, status: true } } },
      orderBy: { user: { fullName: 'asc' } },
    }),
    prisma.submission.findMany({
      where: { assignmentId: assignment.id },
      include: { attempts: { orderBy: { attemptNo: 'desc' }, take: 1, include: { files: true } } },
    }),
  ]);

  const byStudent = new Map(submissions.map((item) => [item.studentId, item]));
  const students = profiles.map((profile) => {
    const submission = byStudent.get(profile.id);
    const attempt = submission && submission.attempts[0];
    return {
      studentId: profile.id,
      name: profile.user ? profile.user.fullName : 'Student',
      className: classLabel(profile.requestedClass, profile.requestedSection),
      submissionId: submission ? submission.id : null,
      status: submission ? submission.status : 'NOT_SENT',
      submittedAt: submission ? submission.submittedAt : null,
      isLate: submission ? submission.isLate : false,
      answerText: attempt ? attempt.answerText : null,
      files: attempt ? attempt.files.map(serializeSubmissionFile) : [],
      marks: submission ? submission.obtainedMarks : null,
      comment: submission ? submission.feedback : null,
      evaluatedAt: submission ? submission.evaluatedAt : null,
    };
  });

  const sent = students.filter((item) => item.submissionId).length;
  res.json({
    success: true,
    data: {
      homework: serializeHomework(assignment, { totalStudents: students.length, submittedCount: sent }),
      students,
      stats: {
        totalStudents: students.length,
        submitted: sent,
        waiting: students.length - sent,
        graded: students.filter((item) => item.status === SUBMISSION_STATUS.EVALUATED).length,
      },
    },
  });
});

const gradeSubmission = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const submissionId = Number(req.params.id);
  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    throw ApiError.badRequest('That answer was not found');
  }
  const submission = await prisma.submission.findFirst({
    where: { id: submissionId, assignment: { teacherId } },
    include: { assignment: true },
  });
  if (!submission) throw ApiError.notFound('That answer was not found');

  const maxMarks = submission.assignment.maxMarks;
  const marks = Number(req.body.marks);
  if (!Number.isInteger(marks) || marks < 0) {
    throw ApiError.badRequest(`Please write marks from 0 to ${maxMarks}`);
  }
  if (marks > maxMarks) {
    throw ApiError.badRequest(`Marks cannot be more than ${maxMarks}`);
  }

  const comments = String(req.body.comment || '').trim().slice(0, 1000) || null;
  const attempt = await prisma.submissionAttempt.findFirst({
    where: { submissionId: submission.id },
    orderBy: { attemptNo: 'desc' },
  });
  if (!attempt) throw ApiError.badRequest('This student has not sent an answer yet');

  const now = new Date();
  await prisma.$transaction([
    prisma.evaluation.upsert({
      where: { attemptId: attempt.id },
      create: {
        attemptId: attempt.id,
        submissionId: submission.id,
        evaluatorId: teacherId,
        marks,
        comments,
        status: EVALUATION_STATUS.PUBLISHED,
        publishedAt: now,
      },
      update: {
        marks,
        comments,
        evaluatorId: teacherId,
        status: EVALUATION_STATUS.PUBLISHED,
        publishedAt: now,
      },
    }),
    prisma.submission.update({
      where: { id: submission.id },
      data: {
        status: SUBMISSION_STATUS.EVALUATED,
        obtainedMarks: marks,
        feedback: comments,
        evaluatedAt: now,
      },
    }),
  ]);

  res.json({
    success: true,
    message: `Marks saved: ${marks} out of ${maxMarks}. The student can see them now.`,
    data: { marks, maxMarks },
  });
});

const updateHomework = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const assignment = await teacherHomework(teacherId, req.params.id);
  const data = {};

  const status = String(req.body.status || '').toUpperCase();
  if (status) {
    if (![ASSIGNMENT_STATUS.CLOSED, ASSIGNMENT_STATUS.PUBLISHED].includes(status)) {
      throw ApiError.badRequest('Homework can only be closed or reopened');
    }
    data.status = status;
  }

  if (req.body.title !== undefined) {
    const title = String(req.body.title).trim().slice(0, 160);
    if (title.length < 3) throw ApiError.badRequest('Please write the homework title');
    data.title = title;
  }
  if (req.body.instructions !== undefined) {
    const instructions = String(req.body.instructions || '').trim();
    if (!instructions) throw ApiError.badRequest('Please write what the class should do');
    data.instructions = instructions;
  }
  if (req.body.maxMarks !== undefined) {
    const maxMarks = Number(req.body.maxMarks);
    if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
      throw ApiError.badRequest('Total marks must be a whole number from 1 to 1000');
    }
    data.maxMarks = maxMarks;
  }
  if (req.body.dueDate !== undefined) {
    const dueDate = new Date(req.body.dueDate);
    if (Number.isNaN(dueDate.getTime())) throw ApiError.badRequest('Please choose a valid last date');
    data.dueDate = dueDate;
  }
  if (req.body.allowLate !== undefined) data.allowLate = Boolean(req.body.allowLate);
  if (req.body.allowResubmission !== undefined) data.allowResubmission = Boolean(req.body.allowResubmission);

  if (!Object.keys(data).length) throw ApiError.badRequest('Nothing to update');

  const updated = await prisma.assignment.update({ where: { id: assignment.id }, data });

  // Students of the class are told when the homework itself changed.
  const edited = data.title !== undefined || data.instructions !== undefined || data.dueDate !== undefined || data.maxMarks !== undefined;
  if (edited) {
    const classmates = await prisma.studentProfile.findMany({
      where: {
        requestedClass: assignment.classroom.name,
        requestedSection: assignment.classroom.section,
        approvalStatus: 'APPROVED',
      },
      select: { user: { select: { id: true } } },
    });
    await notifyMany(classmates.map((item) => item.user.id), {
      title: 'Homework updated',
      message: `Your teacher changed "${updated.title}". Please read it again.`,
      type: 'ASSIGNMENT_PUBLISHED',
      link: `/student/homework/${updated.id}`,
    });
  }

  res.json({
    success: true,
    message: data.status === ASSIGNMENT_STATUS.CLOSED ? 'Homework closed' : 'Homework updated',
    data: {
      status: updated.status,
      title: updated.title,
      instructions: updated.instructions,
      maxMarks: updated.maxMarks,
      dueDate: updated.dueDate,
      allowLate: updated.allowLate,
      allowResubmission: updated.allowResubmission,
    },
  });
});

const deleteHomework = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const assignment = await teacherHomework(teacherId, req.params.id);
  const files = await prisma.assignmentAttachment.findMany({ where: { assignmentId: assignment.id } });
  await prisma.assignment.delete({ where: { id: assignment.id } });
  files.forEach((file) => removeFile(file.storedName));
  res.json({ success: true, message: 'Homework deleted' });
});

const getProfile = asyncHandler(async (req, res) => {
  const teacherId = req.user.teacherProfileId;
  const assignments = await prisma.assignment.findMany({
    where: { teacherId },
    include: { classroom: true, subject: true },
  });
  const counts = await classCounts();
  const classes = new Map();
  assignments.forEach((assignment) => {
    const key = `${assignment.classroom.name}|${assignment.classroom.section}`;
    if (!classes.has(key)) {
      classes.set(key, {
        className: assignment.classroom.name,
        section: assignment.classroom.section,
        label: classLabel(assignment.classroom.name, assignment.classroom.section),
        studentCount: counts.get(key) || 0,
      });
    }
  });

  const profile = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    select: { employeeId: true, department: true, qualification: true },
  });

  res.json({
    success: true,
    data: {
      classes: [...classes.values()],
      subjects: [...new Set(assignments.map((item) => item.subject.name))].sort(),
      homeworkCount: assignments.length,
      profile: {
        employeeId: profile ? profile.employeeId : null,
        department: profile ? profile.department || null : null,
        qualification: profile ? profile.qualification || null : null,
      },
    },
  });
});

module.exports = {
  listHomework,
  createHomework,
  getHomework,
  gradeSubmission,
  updateHomework,
  deleteHomework,
  getProfile,
};
