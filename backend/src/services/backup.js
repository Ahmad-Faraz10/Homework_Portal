'use strict';
/**
 * Full database backup and restore for the administrator.
 *
 * Two shapes are produced:
 *  - exportBackup(): a complete JSON snapshot of every table plus the uploaded
 *    homework files (base64) that the tables point at. Restoring it puts the
 *    portal back exactly as it was, including ids, passwords and marks.
 *  - exportSectionCsv(): readable spreadsheets for one section at a time
 *    (student logins, teacher logins, homework, student homework reports) so an
 *    administrator can open the data in Excel without a restore.
 *
 * Restore replaces the current contents inside a single transaction: either the
 * whole backup is written or nothing changes.
 */
const fs = require('fs');
const path = require('path');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const env = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { classLabel } = require('./classroom');

const FORMAT = 'school-portal-backup';
const VERSION = 1;
/** Uploaded homework files are embedded as base64; stop once this budget is used. */
const MAX_FILE_BYTES = 40 * 1024 * 1024;

/**
 * Parents before children. A restore inserts in this order and deletes in the
 * reverse order so foreign keys stay satisfied.
 */
const TABLES = [
  'user',
  'academicSession',
  'teacherProfile',
  'studentProfile',
  'classroom',
  'subject',
  'teacherClassSubject',
  'studentEnrollment',
  'classroomRequest',
  'assignment',
  'assignmentAttachment',
  'submission',
  'submissionAttempt',
  'submissionFile',
  'evaluation',
  'notification',
  'auditLog',
];

/** Scalar (non-relation) fields per model, from the generated Prisma metadata. */
const MODEL_FIELDS = (() => {
  const map = {};
  for (const model of Prisma.dmmf.datamodel.models) {
    const key = model.name.charAt(0).toLowerCase() + model.name.slice(1);
    map[key] = model.fields.filter((field) => field.kind === 'scalar' && !field.isList).map((field) => field.name);
  }
  return map;
})();

/**
 * Keep only columns this version of the schema knows about, so a backup taken
 * before a schema change still restores instead of failing on an old field.
 */
const pickScalars = (table, row) => {
  const fields = MODEL_FIELDS[table];
  if (!fields || !row || typeof row !== 'object') return row;
  const out = {};
  for (const field of fields) {
    if (row[field] !== undefined) out[field] = row[field];
  }
  return out;
};

const totalOf = (counts) => Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0);

/** Uploaded files referenced by the tables, embedded as base64. */
const collectFiles = (tables) => {
  const wanted = new Map();
  for (const row of tables.assignmentAttachment || []) if (row.storedName) wanted.set(row.storedName, row.mimeType);
  for (const row of tables.submissionFile || []) if (row.storedName) wanted.set(row.storedName, row.mimeType);

  const files = [];
  let skipped = 0;
  let bytes = 0;
  for (const [storedName, mimeType] of wanted) {
    const safeName = path.basename(storedName);
    let buffer;
    try {
      buffer = fs.readFileSync(path.join(env.uploadDir, safeName));
    } catch {
      skipped += 1;
      continue;
    }
    if (bytes + buffer.length > MAX_FILE_BYTES) {
      skipped += 1;
      continue;
    }
    bytes += buffer.length;
    files.push({
      storedName: safeName,
      mimeType: mimeType || 'application/octet-stream',
      size: buffer.length,
      data: buffer.toString('base64'),
    });
  }
  return { files, skipped, bytes };
};

const exportBackup = async () => {
  const tables = {};
  const counts = {};
  for (const table of TABLES) {
    const rows = await prisma[table].findMany({ orderBy: { id: 'asc' } });
    tables[table] = rows;
    counts[table] = rows.length;
  }
  const uploads = collectFiles(tables);

  return {
    format: FORMAT,
    version: VERSION,
    application: 'school-homework-portal',
    createdAt: new Date().toISOString(),
    engine: env.isSqlite ? 'sqlite' : 'mysql',
    counts,
    totalRecords: totalOf(counts),
    uploads: { included: uploads.files.length, skipped: uploads.skipped, bytes: uploads.bytes },
    tables,
    files: uploads.files,
  };
};

/** Reject anything that is not a complete backup made by this portal. */
const assertBackup = (dump) => {
  if (!dump || typeof dump !== 'object') throw ApiError.badRequest('That file is not a backup file');
  if (dump.format !== FORMAT) {
    throw ApiError.badRequest('This file was not created by the portal’s backup option');
  }
  const version = Number(dump.version || 0);
  if (!version) throw ApiError.badRequest('The backup file has no version number');
  if (version > VERSION) {
    throw ApiError.badRequest(`This backup was made by a newer version (v${version}) of the portal`);
  }
  if (!dump.tables || typeof dump.tables !== 'object') {
    throw ApiError.badRequest('The backup file has no data tables');
  }
  for (const table of TABLES) {
    if (dump.tables[table] !== undefined && !Array.isArray(dump.tables[table])) {
      throw ApiError.badRequest(`The backup table "${table}" is not a list of records`);
    }
  }
  const users = dump.tables.user || [];
  if (!users.some((user) => user && user.role === 'ADMIN')) {
    throw ApiError.badRequest('The backup has no administrator account, so it was rejected');
  }
  return users;
};

const restoreFiles = (dump) => {
  if (!Array.isArray(dump.files) || !dump.files.length) return { filesRestored: 0, filesSkipped: 0 };
  fs.mkdirSync(env.uploadDir, { recursive: true });
  let filesRestored = 0;
  let filesSkipped = 0;
  for (const entry of dump.files) {
    if (!entry || !entry.storedName || typeof entry.data !== 'string') {
      filesSkipped += 1;
      continue;
    }
    try {
      const buffer = Buffer.from(entry.data, 'base64');
      fs.writeFileSync(path.join(env.uploadDir, path.basename(entry.storedName)), buffer);
      filesRestored += 1;
    } catch {
      filesSkipped += 1;
    }
  }
  return { filesRestored, filesSkipped };
};

const restoreBackup = async (dump) => {
  const users = assertBackup(dump);

  const prepared = TABLES.map((table) => ({
    table,
    rows: (dump.tables[table] || []).map((row) => pickScalars(table, row)),
  }));
  const counts = {};
  for (const { table, rows } of prepared) counts[table] = rows.length;

  try {
    await prisma.$transaction(
      async (tx) => {
        for (const table of [...TABLES].reverse()) await tx[table].deleteMany({});
        for (const { table, rows } of prepared) {
          if (rows.length) await tx[table].createMany({ data: rows });
        }
      },
      { timeout: 180000, maxWait: 30000 }
    );
  } catch (error) {
    throw new ApiError(
      422,
      `The backup could not be restored, so nothing was changed (${String(error.message || '').split('\n')[0].slice(0, 180)})`
    );
  }

  const files = restoreFiles(dump);
  const admin = users.find((user) => user.role === 'ADMIN');

  return {
    restoredAt: new Date().toISOString(),
    backupCreatedAt: dump.createdAt || null,
    counts,
    totalRecords: totalOf(counts),
    ...files,
    adminEmail: admin ? admin.email || null : null,
    // The signed-in administrator keeps working only if their account came back.
    adminPreserved: Boolean(admin && admin.email),
  };
};

/* ------------------------------------------------------------------ *
 * Readable per-section spreadsheets
 * ------------------------------------------------------------------ */

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (headers, rows) =>
  `\ufeff${[headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')}\r\n`;

const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');
const moment = (value) => (value ? new Date(value).toISOString().slice(0, 19).replace('T', ' ') : '');

const classForStudent = async () => {
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { status: 'APPROVED' },
    include: { classroom: true },
    orderBy: { id: 'desc' },
  });
  const map = new Map();
  for (const row of enrollments) {
    if (!map.has(row.studentId) && row.classroom) {
      map.set(row.studentId, classLabel(row.classroom.name, row.classroom.section));
    }
  }
  return map;
};

const studentsCsv = async () => {
  const users = await prisma.user.findMany({
    where: { role: 'STUDENT' },
    include: { studentProfile: { include: { academicSession: true } } },
    orderBy: { id: 'asc' },
  });
  const classes = await classForStudent();
  const rows = users.map((user) => {
    const profile = user.studentProfile;
    return [
      profile ? profile.admissionNo : '',
      profile ? profile.rollNo || '' : '',
      user.fullName,
      profile ? profile.mobile || '' : '',
      user.email || '',
      user.issuedPassword || '',
      profile ? profile.guardianName || '' : '',
      profile ? profile.guardianPhone || '' : '',
      (profile && classes.get(profile.id)) || (profile ? classLabel(profile.requestedClass, profile.requestedSection) : ''),
      profile && profile.academicSession ? profile.academicSession.name : '',
      profile ? profile.approvalStatus : '',
      user.status,
      day(user.createdAt),
      moment(user.lastLoginAt),
    ];
  });
  return {
    filename: 'student-logins',
    headers: [
      'Admission No',
      'Roll No',
      'Student Name',
      'Login Mobile',
      'Login Email',
      'Password',
      'Parent Name',
      'Parent Phone',
      'Class',
      'Session',
      'Approval',
      'Status',
      'Registered On',
      'Last Login',
    ],
    rows,
  };
};

const teachersCsv = async () => {
  const users = await prisma.user.findMany({
    where: { role: 'TEACHER' },
    include: {
      teacherProfile: {
        include: {
          _count: { select: { assignments: true, classSubjects: true } },
        },
      },
    },
    orderBy: { id: 'asc' },
  });
  const rows = users.map((user) => {
    const profile = user.teacherProfile;
    return [
      profile ? profile.employeeId : '',
      user.fullName,
      user.email || '',
      user.issuedPassword || '',
      user.phone || '',
      profile ? profile.department || '' : '',
      profile ? profile.qualification || '' : '',
      profile ? profile._count.assignments : 0,
      profile ? profile._count.classSubjects : 0,
      user.status,
      day(user.createdAt),
      moment(user.lastLoginAt),
    ];
  });
  return {
    filename: 'teacher-logins',
    headers: [
      'Employee ID',
      'Teacher Name',
      'Login Email',
      'Password',
      'Phone',
      'Department',
      'Qualification',
      'Homework Given',
      'Classes Taught',
      'Status',
      'Joined On',
      'Last Login',
    ],
    rows,
  };
};

const homeworkCsv = async () => {
  const assignments = await prisma.assignment.findMany({
    include: {
      classroom: true,
      subject: true,
      teacher: { include: { user: true } },
      _count: { select: { submissions: true, attachments: true } },
    },
    orderBy: { id: 'asc' },
  });
  const rows = assignments.map((item) => [
    item.id,
    item.title,
    item.classroom ? classLabel(item.classroom.name, item.classroom.section) : '',
    item.subject ? item.subject.name : '',
    item.teacher && item.teacher.user ? item.teacher.user.fullName : '',
    item.maxMarks,
    moment(item.publishDate),
    moment(item.dueDate),
    item.status,
    item._count.submissions,
    item._count.attachments,
    item.allowLate ? 'Yes' : 'No',
    item.allowResubmission ? 'Yes' : 'No',
    day(item.createdAt),
  ]);
  return {
    filename: 'homework',
    headers: [
      'Homework ID',
      'Title',
      'Class',
      'Subject',
      'Teacher',
      'Max Marks',
      'Published',
      'Due',
      'Status',
      'Answers Received',
      'Attachments',
      'Late Allowed',
      'Resubmission Allowed',
      'Created On',
    ],
    rows,
  };
};

const reportsCsv = async () => {
  const submissions = await prisma.submission.findMany({
    include: {
      student: { include: { user: true } },
      assignment: { include: { classroom: true, subject: true } },
      evaluations: { orderBy: { id: 'desc' } },
      _count: { select: { attempts: true } },
    },
    orderBy: { id: 'asc' },
  });
  const classes = await classForStudent();
  const rows = submissions.map((item) => {
    const latest = item.evaluations[0];
    const marks = item.obtainedMarks !== null && item.obtainedMarks !== undefined ? item.obtainedMarks : latest ? latest.marks : null;
    const maxMarks = item.assignment ? item.assignment.maxMarks : null;
    const percent = marks !== null && marks !== undefined && maxMarks ? Math.round((Number(marks) / Number(maxMarks)) * 1000) / 10 : '';
    return [
      item.student && item.student.user ? item.student.user.fullName : '',
      item.student ? item.student.admissionNo : '',
      item.student ? classes.get(item.student.id) || '' : '',
      item.assignment ? item.assignment.title : '',
      item.assignment && item.assignment.subject ? item.assignment.subject.name : '',
      moment(item.submittedAt),
      item.status,
      marks === null || marks === undefined ? '' : marks,
      maxMarks === null || maxMarks === undefined ? '' : maxMarks,
      percent,
      latest ? latest.comments || '' : item.feedback || '',
      item.attemptCount,
    ];
  });
  return {
    filename: 'student-homework-reports',
    headers: [
      'Student',
      'Admission No',
      'Class',
      'Homework',
      'Subject',
      'Submitted',
      'Status',
      'Marks',
      'Max Marks',
      'Percent',
      'Teacher Remarks',
      'Attempts',
    ],
    rows,
  };
};

const SECTIONS = {
  students: { label: 'Student logins', build: studentsCsv },
  teachers: { label: 'Teacher logins', build: teachersCsv },
  homework: { label: 'Homework', build: homeworkCsv },
  reports: { label: 'Student homework reports', build: reportsCsv },
};

const exportSectionCsv = async (section) => {
  const entry = SECTIONS[String(section || '').toLowerCase()];
  if (!entry) throw ApiError.notFound('Unknown backup section');
  const { filename, headers, rows } = await entry.build();
  return { label: entry.label, filename, csv: toCsv(headers, rows), rowCount: rows.length };
};

module.exports = {
  FORMAT,
  VERSION,
  TABLES,
  SECTIONS,
  exportBackup,
  exportSectionCsv,
  restoreBackup,
};
