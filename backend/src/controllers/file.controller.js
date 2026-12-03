'use strict';
const path = require('path');
const prisma = require('../config/db');
const env = require('../config/env');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { teacherClassroomIds, studentClassroomIds } = require('../services/access');
const { teacherIdOf } = require('../services/actors');
const { ROLES } = require('../config/constants');

const filePath = (storedName) => path.join(env.uploadDir, path.basename(storedName));

const assignmentAttachment = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const attachment = await prisma.assignmentAttachment.findUnique({
    where: { id },
    include: { assignment: { select: { id: true, classroomId: true, teacherId: true, status: true } } },
  });
  if (!attachment) throw ApiError.notFound('Attachment not found');

  if (req.user.role === ROLES.TEACHER) {
    const allowed = await teacherClassroomIds(await teacherIdOf(req));
    if (!allowed.includes(attachment.assignment.classroomId)) throw ApiError.forbidden('Not authorized for this attachment');
  } else if (req.user.role === ROLES.STUDENT) {
    const allowed = await studentClassroomIds(req.user.studentProfileId);
    if (!allowed.includes(attachment.assignment.classroomId)) throw ApiError.forbidden('Not authorized for this attachment');
    if (attachment.assignment.status === 'DRAFT') throw ApiError.forbidden('This assignment is not published yet');
  }

  res.download(filePath(attachment.storedName), attachment.fileName);
});

const submissionFile = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const file = await prisma.submissionFile.findUnique({
    where: { id },
    include: {
      attempt: {
        include: {
          submission: {
            include: { assignment: { select: { teacherId: true, classroomId: true } } },
          },
        },
      },
    },
  });
  if (!file) throw ApiError.notFound('File not found');

  const submission = file.attempt.submission;
  if (req.user.role === ROLES.STUDENT) {
    if (submission.studentId !== req.user.studentProfileId) throw ApiError.forbidden('Not authorized for this file');
  } else if (req.user.role === ROLES.TEACHER) {
    if (submission.assignment.teacherId !== (await teacherIdOf(req))) throw ApiError.forbidden('Not authorized for this file');
  }

  res.download(filePath(file.storedName), file.fileName);
});

module.exports = { assignmentAttachment, submissionFile };
