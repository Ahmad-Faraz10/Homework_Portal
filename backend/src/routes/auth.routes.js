'use strict';
const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const { validate, z, email, password, optionalText } = require('../middleware/validate');
const { authLimiter, registerLimiter } = require('../middleware/rateLimit');

const router = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(3, 'Full name is required').max(120),
  admissionNo: z.string().trim().min(2, 'Admission number is required').max(40),
  rollNo: optionalText(20),
  email,
  mobile: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid mobile number'),
  password,
  academicSessionId: z.coerce.number().int().positive('Select an academic session'),
  classLevel: z.string().trim().min(1, 'Select a class').max(40),
  section: z.string().trim().min(1, 'Select a section').max(10),
  guardianName: z.string().trim().min(2, 'Guardian name is required').max(120),
  guardianPhone: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid guardian contact number'),
});

const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

router.post('/register', registerLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.get('/me', authenticate, controller.me);
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), controller.changePassword);
router.get('/sessions', controller.publicSessions);
router.get('/classrooms', controller.publicClassrooms);

module.exports = router;
