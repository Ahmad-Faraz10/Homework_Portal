'use strict';
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const controller = require('../controllers/admin.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/overview', controller.overview);
router.get('/teachers', controller.listTeachers);
router.post('/teachers', controller.createTeacher);
router.get('/teachers/:id', controller.getTeacher);
router.get('/students', controller.listStudents);
router.get('/students/:id', controller.getStudent);
router.delete('/users/:id', controller.removeUser);
router.patch('/users/:id/restore', controller.restoreUser);

module.exports = router;
