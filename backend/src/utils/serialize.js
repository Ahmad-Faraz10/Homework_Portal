'use strict';

/** Safe API projections - password hashes and internal fields never leave the server. */
function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone || null,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    teacherProfile: user.teacherProfile
      ? {
          id: user.teacherProfile.id,
          employeeId: user.teacherProfile.employeeId,
          qualification: user.teacherProfile.qualification || null,
          department: user.teacherProfile.department || null,
          joiningDate: user.teacherProfile.joiningDate || null,
          bio: user.teacherProfile.bio || null,
        }
      : null,
    studentProfile: user.studentProfile
      ? {
          id: user.studentProfile.id,
          admissionNo: user.studentProfile.admissionNo,
          rollNo: user.studentProfile.rollNo || null,
          mobile: user.studentProfile.mobile || null,
          guardianName: user.studentProfile.guardianName,
          guardianPhone: user.studentProfile.guardianPhone,
          approvalStatus: user.studentProfile.approvalStatus,
          rejectionReason: user.studentProfile.rejectionReason || null,
          requestedClass: user.studentProfile.requestedClass,
          requestedSection: user.studentProfile.requestedSection,
          academicSessionId: user.studentProfile.academicSessionId,
        }
      : null,
  };
}

const serializeAttachment = (file) => ({
  id: file.id,
  fileName: file.fileName,
  mimeType: file.mimeType,
  size: file.size,
  url: `/api/files/assignment/${file.id}`,
  createdAt: file.createdAt,
});

const serializeSubmissionFile = (file) => ({
  id: file.id,
  fileName: file.fileName,
  mimeType: file.mimeType,
  size: file.size,
  url: `/api/files/submission/${file.id}`,
});

module.exports = { serializeUser, serializeAttachment, serializeSubmissionFile };
