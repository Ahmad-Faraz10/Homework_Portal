'use strict';
/**
 * Seeds the portal.
 *
 * Creates the administrator from ADMIN_EMAIL / ADMIN_PASSWORD and the academic
 * session. Set SEED_DEMO_DATA=true to also add one demo teacher, one class with
 * homework and one student with marks.
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'production';

const prisma = require('../src/config/db');
const env = require('../src/config/env');
const { hashPassword } = require('../src/utils/password');
const { ROLES, USER_STATUS, ASSIGNMENT_STATUS, SUBMISSION_STATUS, EVALUATION_STATUS } = require('../src/config/constants');
const { ensureSubject, ensureClassroom, activeSession } = require('../src/services/classroom');

async function seedAdmin() {
  const email = String(env.adminEmail || 'ahmad@school.edu').toLowerCase();
  const password = String(env.adminPassword || 'Ahmad@123');
  const passwordHash = await hashPassword(password);

  const existing = await prisma.user.findFirst({ where: { email } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: ROLES.ADMIN, status: USER_STATUS.ACTIVE, passwordHash },
    });
    console.log(`[seed] administrator ready: ${email}`);
    return;
  }

  await prisma.user.create({
    data: { fullName: 'Portal Administrator', email, passwordHash, role: ROLES.ADMIN, status: USER_STATUS.ACTIVE },
  });
  console.log(`[seed] administrator created: ${email}`);
}

async function seedDemo() {
  const passwordHash = await hashPassword(env.demoPassword || 'Demo@12345');
  const session = await activeSession();

  const teacher = await prisma.user.upsert({
    where: { email: 'priya.sharma@school.edu' },
    update: { passwordHash, status: USER_STATUS.ACTIVE },
    create: {
      fullName: 'Priya Sharma',
      email: 'priya.sharma@school.edu',
      passwordHash,
      role: ROLES.TEACHER,
      status: USER_STATUS.ACTIVE,
      teacherProfile: { create: { employeeId: 'TCH-DEMO-1', department: 'Mathematics', joiningDate: new Date() } },
    },
    include: { teacherProfile: true },
  });

  const subject = await ensureSubject('Mathematics');
  const classroom = await ensureClassroom({
    name: 'Class 5',
    section: 'A',
    teacherId: teacher.teacherProfile.id,
    sessionId: session.id,
    createdById: teacher.id,
  });

  const dueDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  const homework = await prisma.assignment.upsert({
    where: { id: (await prisma.assignment.findFirst({ where: { title: 'Addition practice' } }))?.id || 0 },
    update: {},
    create: {
      title: 'Addition practice',
      instructions: 'Solve question 1 to 10 on page 12. Write the answers in the box below, or take a photo of your notebook.',
      classroomId: classroom.id,
      subjectId: subject.id,
      teacherId: teacher.teacherProfile.id,
      maxMarks: 10,
      publishDate: new Date(),
      dueDate,
      allowLate: true,
      allowResubmission: true,
      status: ASSIGNMENT_STATUS.PUBLISHED,
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'aarav@student.edu' },
    update: { passwordHash, status: USER_STATUS.ACTIVE },
    create: {
      fullName: 'Aarav Sharma',
      email: 'aarav@student.edu',
      phone: '9000000001',
      passwordHash,
      role: ROLES.STUDENT,
      status: USER_STATUS.ACTIVE,
      studentProfile: {
        create: {
          admissionNo: 'ADM-DEMO-1',
          mobile: '9000000001',
          guardianPhone: '9000000002',
          academicSessionId: session.id,
          requestedClass: 'Class 5',
          requestedSection: 'A',
          approvalStatus: 'APPROVED',
          approvedAt: new Date(),
        },
      },
    },
    include: { studentProfile: true },
  });

  const existing = await prisma.submission.findUnique({
    where: { assignmentId_studentId: { assignmentId: homework.id, studentId: student.studentProfile.id } },
  });

  if (!existing) {
    const now = new Date();
    await prisma.submission.create({
      data: {
        assignmentId: homework.id,
        studentId: student.studentProfile.id,
        status: SUBMISSION_STATUS.EVALUATED,
        submittedAt: now,
        attemptCount: 1,
        obtainedMarks: 9,
        feedback: 'Very neat work. Well done!',
        evaluatedAt: now,
        attempts: {
          create: {
            attemptNo: 1,
            answerText: '1) 12  2) 15  3) 18  4) 20  5) 25  6) 30  7) 33  8) 40  9) 44  10) 50',
            submittedAt: now,
            status: SUBMISSION_STATUS.EVALUATED,
          },
        },
      },
    });

    const attempt = await prisma.submissionAttempt.findFirst({
      where: { submission: { assignmentId: homework.id, studentId: student.studentProfile.id } },
    });
    if (attempt) {
      await prisma.evaluation.create({
        data: {
          attemptId: attempt.id,
          submissionId: (await prisma.submission.findUnique({
            where: { assignmentId_studentId: { assignmentId: homework.id, studentId: student.studentProfile.id } },
          })).id,
          evaluatorId: teacher.teacherProfile.id,
          marks: 9,
          comments: 'Very neat work. Well done!',
          status: EVALUATION_STATUS.PUBLISHED,
          publishedAt: now,
        },
      });
    }
  }

  console.log('[seed] demo teacher priya.sharma@school.edu, student 9000000001 and homework ready');
}

async function main() {
  await seedAdmin();
  await activeSession();
  // env.seedDemoData resolves the documented default (false): a fresh install
  // starts with the admin account only, so no sample teachers or students are
  // invented. Set SEED_DEMO_DATA=true to load the optional demo class.
  if (env.seedDemoData) {
    await seedDemo();
  }
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error('[seed] failed:', error);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
