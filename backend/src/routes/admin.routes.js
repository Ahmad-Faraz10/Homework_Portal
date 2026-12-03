'use strict';
const { Router } = require('express');
const c = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, z, email, password, optionalText } = require('../middleware/validate');
const { ROLES } = require('../config/constants');

const router = Router();
router.use(authenticate, authorize(ROLES.ADMIN));

const statusEnum = z.enum(['ACTIVE', 'INACTIVE']);
const idParams = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().max(20).optional(),
  approvalStatus: z.string().trim().max(20).optional(),
  classroomId: z.coerce.number().int().positive().optional(),
  academicSessionId: z.coerce.number().int().positive().optional(),
  teacherId: z.coerce.number().int().positive().optional(),
  subjectId: z.coerce.number().int().positive().optional(),
  action: z.string().trim().max(40).optional(),
  entity: z.string().trim().max(40).optional(),
});

router.get('/stats', c.getStats);

// Teachers
router.get('/teachers', validate({ query: listQuery }), c.listTeachers);
router.post(
  '/teachers',
  validate({
    body: z.object({
      fullName: z.string().trim().min(3).max(120),
      email,
      employeeId: z.string().trim().min(2).max(40),
      phone: optionalText(20),
      qualification: optionalText(120),
      department: optionalText(120),
      password: password.optional(),
    }),
  }),
  c.createTeacher
);
router.get('/teachers/:id', validate({ params: idParams }), c.getTeacher);
router.patch(
  '/teachers/:id',
  validate({
    params: idParams,
    body: z.object({
      fullName: z.string().trim().min(3).max(120).optional(),
      email: email.optional(),
      phone: optionalText(20),
      qualification: optionalText(120),
      department: optionalText(120),
      bio: optionalText(2000),
      employeeId: z.string().trim().min(2).max(40).optional(),
    }),
  }),
  c.updateTeacher
);
router.patch('/teachers/:id/status', validate({ params: idParams, body: z.object({ status: statusEnum }) }), c.setTeacherStatus);
router.post('/teachers/:id/reset-password', validate({ params: idParams }), c.resetTeacherPassword);
router.get('/teachers/:id/activity', validate({ params: idParams }), c.teacherActivity);

// Students
router.get('/students', validate({ query: listQuery }), c.listStudents);
router.get('/students/:id', validate({ params: idParams }), c.getStudent);
router.patch('/students/:id/status', validate({ params: idParams, body: z.object({ status: statusEnum }) }), c.setStudentStatus);

// Subjects
router.get('/subjects', c.listSubjects);
router.post(
  '/subjects',
  validate({
    body: z.object({
      code: z.string().trim().min(2).max(20).toUpperCase(),
      name: z.string().trim().min(2).max(80),
      description: optionalText(255),
    }),
  }),
  c.createSubject
);
router.patch(
  '/subjects/:id',
  validate({
    params: idParams,
    body: z.object({
      code: z.string().trim().min(2).max(20).toUpperCase().optional(),
      name: z.string().trim().min(2).max(80).optional(),
      description: optionalText(255),
      isActive: z.boolean().optional(),
    }),
  }),
  c.updateSubject
);

// Classrooms
router.get('/classes', validate({ query: listQuery }), c.listClassrooms);
router.post(
  '/classes',
  validate({
    body: z.object({
      name: z.string().trim().min(1).max(40),
      section: z.string().trim().min(1).max(10),
      academicSessionId: z.coerce.number().int().positive(),
      teacherId: z.coerce.number().int().positive(),
      roomNumber: optionalText(20),
      capacity: z.coerce.number().int().min(1).max(200).optional(),
      subjectIds: z.array(z.coerce.number().int().positive()).max(20).optional(),
    }),
  }),
  c.createClassroom
);
router.get('/classes/:id', validate({ params: idParams }), c.getClassroom);
router.patch(
  '/classes/:id',
  validate({
    params: idParams,
    body: z.object({
      name: z.string().trim().min(1).max(40).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      roomNumber: optionalText(20),
      capacity: z.coerce.number().int().min(1).max(200).optional(),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      teacherId: z.coerce.number().int().positive().optional(),
    }),
  }),
  c.updateClassroom
);
router.post(
  '/classes/:id/subject-teachers',
  validate({ params: idParams, body: z.object({ teacherId: z.coerce.number().int().positive(), subjectId: z.coerce.number().int().positive() }) }),
  c.assignSubjectTeacher
);
router.delete('/classes/:id/subject-teachers/:linkId', validate({ params: z.object({ id: z.coerce.number().int().positive(), linkId: z.coerce.number().int().positive() }) }), c.removeSubjectTeacher);

// Classroom requests
router.get('/requests', validate({ query: listQuery }), c.listRequests);
router.patch(
  '/requests/:id',
  validate({
    params: idParams,
    body: z.object({ decision: z.enum(['APPROVE', 'REJECT']), adminNote: optionalText(255) }),
  }),
  c.reviewRequest
);

// Sessions
router.get('/sessions', c.listSessions);
router.post(
  '/sessions',
  validate({
    body: z.object({
      name: z.string().trim().regex(/^\d{4}-\d{4}$/, 'Use the format YYYY-YYYY'),
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
      isActive: z.boolean().optional(),
    }),
  }),
  c.createSession
);
router.patch(
  '/sessions/:id',
  validate({
    params: idParams,
    body: z.object({
      name: z.string().trim().regex(/^\d{4}-\d{4}$/).optional(),
      startDate: z.coerce.date().optional(),
      endDate: z.coerce.date().optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  c.updateSession
);

// Assignments overview + audit
router.get('/assignments', validate({ query: listQuery }), c.listAssignments);
router.get('/audit-logs', validate({ query: listQuery }), c.listAuditLogs);
router.get('/subject-performance', c.subjectPerformance);

module.exports = router;
