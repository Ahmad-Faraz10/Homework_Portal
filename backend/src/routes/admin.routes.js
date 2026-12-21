'use strict';
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const controller = require('../controllers/admin.controller');
const { uploadBackupFile } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/overview', controller.overview);
router.get('/teachers', controller.listTeachers);
router.post('/teachers', controller.createTeacher);
router.get('/teachers/:id', controller.getTeacher);
router.delete('/teachers/:id/permanent', controller.deleteTeacherPermanently);
router.get('/students', controller.listStudents);
router.get('/students/pending', controller.listPendingStudents);
router.patch('/students/:id/approval', controller.setStudentApproval);
router.get('/students/class-requests', controller.listClassRequests);
router.patch('/students/:id/class-change', controller.setClassChangeDecision);
router.delete('/students/:id/permanent', controller.deleteStudentPermanently);
router.get('/students/:id', controller.getStudent);
router.delete('/users/:id', controller.removeUser);
router.patch('/users/:id/restore', controller.restoreUser);
router.get('/storage', controller.storageInfo);

// Full database backup: download everything, download one section, or restore.
router.get('/backup', controller.downloadBackup);
router.get('/backup/export/:section', controller.downloadBackupSection);
router.post('/backup/restore', uploadBackupFile, controller.uploadBackup);

module.exports = router;
