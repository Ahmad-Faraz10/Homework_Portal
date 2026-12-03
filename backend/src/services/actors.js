'use strict';
const prisma = require('../config/db');
const { ApiError } = require('../utils/ApiError');

/** Resolves the authenticated user's role-specific profile ids. */
async function teacherIdOf(req) {
  if (req.user?.teacherProfileId) return req.user.teacherProfileId;
  const profile = await prisma.teacherProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
  if (!profile) throw ApiError.forbidden('Teacher profile not found');
  return profile.id;
}

async function studentIdOf(req) {
  if (req.user?.studentProfileId) return req.user.studentProfileId;
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
  if (!profile) throw ApiError.forbidden('Student profile not found');
  return profile.id;
}

module.exports = { teacherIdOf, studentIdOf };
