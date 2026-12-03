'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { ApiError } = require('../utils/ApiError');

const ALLOWED_MIME = new Map([
  ['application/pdf', '.pdf'],
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['text/plain', '.txt'],
]);

fs.mkdirSync(env.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.uploadDir),
  filename: (req, file, cb) => {
    const ext = ALLOWED_MIME.get(file.mimetype) || path.extname(file.originalname).toLowerCase() || '.bin';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME.has(file.mimetype)) {
    return cb(new ApiError(415, `Unsupported file type: ${file.mimetype}. Allowed: PDF, images, DOC/DOCX, TXT`));
  }
  return cb(null, true);
};

const makeUploader = (maxFiles, field) =>
  multer({
    storage,
    fileFilter,
    limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: maxFiles },
  }).array(field, maxFiles);

// Multer errors are converted into ApiError instances so the error handler can format them.
const wrap = (uploader) => (req, res, next) =>
  uploader(req, res, (error) => {
    if (!error) return next();
    if (error instanceof ApiError) return next(error);
    if (error.code && error.code.startsWith('LIMIT_')) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? `File is too large. Maximum size is ${env.maxUploadMb}MB`
          : 'Too many files uploaded';
      return next(new ApiError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message));
    }
    return next(new ApiError(400, error.message || 'Upload failed'));
  });

const uploadQuestionFiles = wrap(makeUploader(3, 'attachments'));
const uploadSubmissionFiles = wrap(makeUploader(5, 'files'));

const removeFile = (storedName) => {
  if (!storedName) return;
  const full = path.join(env.uploadDir, path.basename(storedName));
  fs.promises.unlink(full).catch(() => {});
};

module.exports = { uploadQuestionFiles, uploadSubmissionFiles, ALLOWED_MIME, removeFile };
