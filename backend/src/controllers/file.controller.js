'use strict';
/**
 * Serves uploaded question papers and student homework files.
 *
 * Files are never public: the token must belong to the teacher who set the
 * homework, a student in that class, or the admin.
 */
const path = require('path');
const fs = require('fs');
const prisma = require('../config/db');
const env = require('../config/env');
const { asyncHandler } = require('../utils/asyncHandler');
const { ApiError } = require('../utils/ApiError');
const { studentProfileOf } = require('../services/access');
const { ROLES } = require('../config/constants');

const uploadDir = path.resolve(env.uploadDir);

const send = (req, res, file) => {
  const full = path.join(uploadDir, path.basename(file.storedName));
  if (!fs.existsSync(full)) throw ApiError.notFound('This file is no longer available');
  // ?download=1 forces a save dialog; otherwise the browser shows it inline so
  // students can read a question paper and teachers can review a photo.
  const mode = req.query.download === '1' ? 'attachment' : 'inline';
  const encoded = encodeURIComponent(file.fileName || 'document');
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${mode}; filename="${encoded}"; filename*=UTF-8''${encoded}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(full);
};

const sendAssignmentFile = asyncHandler(async (req, res) => {
  const file = await prisma.assignmentAttachment.findUnique({
    where: { id: Number(req.params.id) },
    include: { assignment: { include: { classroom: true } } },
  });
  if (!file) throw ApiError.notFound('File not found');

  if (req.user.role === ROLES.TEACHER) {
    if (file.assignment.teacherId !== req.user.teacherProfileId) throw ApiError.forbidden();
  } else if (req.user.role === ROLES.STUDENT) {
    const profile = await studentProfileOf(req.user.studentProfileId);
    const classroom = file.assignment.classroom;
    const sameClass =
      classroom && classroom.name === profile.requestedClass && classroom.section === profile.requestedSection;
    if (!sameClass) throw ApiError.forbidden();
  } else if (req.user.role !== ROLES.ADMIN) {
    throw ApiError.forbidden();
  }

  send(req, res, file);
});

const sendSubmissionFile = asyncHandler(async (req, res) => {
  const file = await prisma.submissionFile.findUnique({
    where: { id: Number(req.params.id) },
    include: {
      attempt: {
        include: {
          submission: {
            include: { assignment: true, student: true },
          },
        },
      },
    },
  });
  if (!file) throw ApiError.notFound('File not found');

  const submission = file.attempt.submission;
  if (req.user.role === ROLES.TEACHER) {
    if (submission.assignment.teacherId !== req.user.teacherProfileId) throw ApiError.forbidden();
  } else if (req.user.role === ROLES.STUDENT) {
    if (submission.studentId !== req.user.studentProfileId) throw ApiError.forbidden();
  } else if (req.user.role !== ROLES.ADMIN) {
    throw ApiError.forbidden();
  }

  send(req, res, file);
});

module.exports = { sendAssignmentFile, sendSubmissionFile };
