'use strict';
const { ApiError } = require('../utils/ApiError');
const { verifyToken } = require('../utils/token');
const prisma = require('../config/db');
const { ROLES, USER_STATUS } = require('../config/constants');

// Resolves the bearer token into req.user, including the role-specific profile id.
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized();

    let payload;
    try {
      payload = verifyToken(token);
    } catch (error) {
      throw ApiError.unauthorized('Session expired or invalid, please sign in again');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { teacherProfile: true, studentProfile: true },
    });
    if (!user) throw ApiError.unauthorized('Account no longer exists');
    if (user.status !== USER_STATUS.ACTIVE) {
      throw ApiError.forbidden('Your account is deactivated. Contact the school administrator.');
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      status: user.status,
      teacherProfileId: user.teacherProfile?.id || null,
      studentProfileId: user.studentProfile?.id || null,
      studentApprovalStatus: user.studentProfile?.approvalStatus || null,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden('This area is restricted to: ' + roles.join(', ')));
  return next();
};

// Students must be approved by a classroom teacher before classroom data is exposed.
const requireApprovedStudent = (req, res, next) => {
  if (req.user?.role !== ROLES.STUDENT) return next();
  if (req.user.studentApprovalStatus !== 'APPROVED') {
    return next(ApiError.forbidden('Your registration is awaiting teacher approval'));
  }
  return next();
};

const requireTeacherProfile = (req, res, next) => {
  if (!req.user?.teacherProfileId) return next(ApiError.forbidden('Teacher profile missing'));
  return next();
};

module.exports = { authenticate, authorize, requireApprovedStudent, requireTeacherProfile };
