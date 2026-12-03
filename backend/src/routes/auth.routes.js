'use strict';
const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const { validate, z, mobileNumber, password } = require('../middleware/validate');
const { authLimiter, registerLimiter } = require('../middleware/rateLimit');

const router = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(3, 'Full name is required').max(120),
  mobile: mobileNumber,
  classLevel: z.string().trim().min(1, 'Class is required').max(40),
  section: z.string().trim().min(1, 'Section is required').max(10),
  contact: mobileNumber,
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3, 'Enter your email or mobile number').max(120).optional(),
    email: z.string().trim().min(3).max(120).optional(),
    password: z.string().min(1, 'Password is required'),
  })
  .refine((value) => Boolean(value.identifier || value.email), {
    message: 'Enter your email or mobile number',
    path: ['identifier'],
  });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

router.post('/register', registerLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.get('/me', authenticate, controller.me);
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), controller.changePassword);
router.get('/sessions', controller.publicSessions);
router.get('/classrooms', controller.publicClassrooms);

module.exports = router;
