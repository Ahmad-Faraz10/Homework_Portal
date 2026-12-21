'use strict';
const { classLabel } = require('../services/classroom');

/** Safe API projections - password hashes never leave the server. */
function serializeUser(user) {
  if (!user) return null;
  const student = user.studentProfile || null;
  const teacher = user.teacherProfile || null;
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    email: user.email || null,
    phone: user.phone || null,
    status: user.status,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    className: student ? classLabel(student.requestedClass, student.requestedSection) : null,
    studentProfile: student
      ? {
          id: student.id,
          admissionNo: student.admissionNo,
          mobile: student.mobile || null,
          contact: student.guardianPhone || null,
          parentName: student.guardianName || null,
          classLevel: student.requestedClass,
          section: student.requestedSection,
          className: classLabel(student.requestedClass, student.requestedSection),
          pendingClass: student.pendingClass || null,
          pendingClassName: student.pendingClass
            ? classLabel(student.pendingClass, student.requestedSection)
            : null,
          pendingClassRequestedAt: student.pendingClassRequestedAt || null,
          hasPendingClassChange: Boolean(student.pendingClass),
        }
      : null,
    teacherProfile: teacher
      ? {
          id: teacher.id,
          employeeId: teacher.employeeId,
          department: teacher.department || null,
          qualification: teacher.qualification || null,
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
});

const serializeSubmissionFile = (file) => ({
  id: file.id,
  fileName: file.fileName,
  mimeType: file.mimeType,
  size: file.size,
  url: `/api/files/submission/${file.id}`,
});

const serializeHomework = (assignment, extra = {}) => ({
  id: assignment.id,
  title: assignment.title,
  instructions: assignment.instructions,
  subject: assignment.subject ? assignment.subject.name : null,
  teacher: assignment.teacher && assignment.teacher.user ? assignment.teacher.user.fullName : null,
  classLevel: assignment.classroom ? assignment.classroom.name : null,
  section: assignment.classroom ? assignment.classroom.section : null,
  className: assignment.classroom ? classLabel(assignment.classroom.name, assignment.classroom.section) : null,
  maxMarks: assignment.maxMarks,
  dueDate: assignment.dueDate,
  publishedOn: assignment.publishDate || assignment.createdAt,
  status: assignment.status,
  allowLate: assignment.allowLate,
  attachments: (assignment.attachments || []).map(serializeAttachment),
  ...extra,
});

module.exports = {
  serializeUser,
  serializeAttachment,
  serializeSubmissionFile,
  serializeHomework,
};
