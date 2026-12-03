'use strict';
/**
 * Seed script for the School Homework Portal.
 *
 * Core dataset (always): admin account, two academic sessions, four subjects.
 * Demo dataset (opt-in, SEED_DEMO_DATA=true): teachers, classrooms, students,
 * assignments, submissions and published evaluations.
 *
 * Usage:
 *   npm run seed                      -> admin + sessions + subjects only
 *   SEED_DEMO_DATA=true npm run seed  -> full demo school for screenshots/tests
 *
 * Credentials come from env where provided:
 *   ADMIN_EMAIL / ADMIN_PASSWORD, DEMO_PASSWORD
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@school.edu';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@12345';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@12345';

const days = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

async function reset() {
  // Child-first deletion keeps foreign keys valid on both MySQL and SQLite.
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.submissionFile.deleteMany();
  await prisma.submissionAttempt.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.assignmentAttachment.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.studentEnrollment.deleteMany();
  await prisma.classroomRequest.deleteMany();
  await prisma.teacherClassSubject.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.teacherProfile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.academicSession.deleteMany();
}

async function main() {
  await reset();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 10);

  const session = await prisma.academicSession.create({
    data: { name: '2025-2026', startDate: new Date('2025-06-01'), endDate: new Date('2026-04-30'), isActive: true },
  });
  const previousSession = await prisma.academicSession.create({
    data: { name: '2024-2025', startDate: new Date('2024-06-01'), endDate: new Date('2025-04-30'), isActive: false },
  });

  const admin = await prisma.user.create({
    data: { email: ADMIN_EMAIL, passwordHash: adminHash, fullName: 'Portal Administrator', role: 'ADMIN', status: 'ACTIVE' },
  });

  const subjectSeeds = [
    { code: 'MATH10', name: 'Mathematics', description: 'Algebra, geometry and statistics' },
    { code: 'SCI10', name: 'Science', description: 'Physics, chemistry and biology' },
    { code: 'ENG10', name: 'English', description: 'Literature and language skills' },
    { code: 'HIS10', name: 'History', description: 'World and national history' },
  ];
  const subjects = {};
  for (const seed of subjectSeeds) {
    subjects[seed.code] = await prisma.subject.create({ data: { ...seed, isActive: true } });
  }

  // Demo teachers/students are opt-in. The default seed leaves the school empty
  // so the admin starts from a clean state and students self-register.
  const demoEnabled = /^(1|true|yes)$/i.test(String(process.env.SEED_DEMO_DATA || ''));
  if (!demoEnabled) {
    console.log('Seed complete: core dataset only (no teachers or students).');
    console.log(`  Admin    : ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
    console.log('  Teachers : none — create accounts in Admin → Teachers');
    console.log('  Students : none — students self-register, then a teacher approves them');
    console.log(`  Sessions : ${session.name} (active), ${previousSession.name}`);
    console.log(`  Subjects : ${Object.keys(subjects).length}`);
    console.log('  Full demo school: SEED_DEMO_DATA=true npm run seed');
    return;
  }

  const teacherSeeds = [
    { fullName: 'Priya Sharma', email: 'priya.sharma@school.edu', employeeId: 'TCH-1001', department: 'Mathematics', qualification: 'M.Sc, B.Ed' },
    { fullName: 'Rahul Verma', email: 'rahul.verma@school.edu', employeeId: 'TCH-1002', department: 'Languages', qualification: 'M.A, B.Ed' },
  ];
  const teachers = [];
  for (const seed of teacherSeeds) {
    const user = await prisma.user.create({
      data: { email: seed.email, passwordHash, fullName: seed.fullName, role: 'TEACHER', status: 'ACTIVE' },
    });
    const profile = await prisma.teacherProfile.create({
      data: {
        userId: user.id,
        employeeId: seed.employeeId,
        department: seed.department,
        qualification: seed.qualification,
        joiningDate: new Date('2021-06-15'),
      },
    });
    teachers.push({ user, profile });
  }

  const classroomA = await prisma.classroom.create({
    data: {
      name: 'Grade 10', section: 'A', roomNumber: 'R-204', capacity: 40, joinCode: 'G10A2026',
      academicSessionId: session.id, teacherId: teachers[0].profile.id, createdById: admin.id, status: 'ACTIVE',
    },
  });
  const classroomB = await prisma.classroom.create({
    data: {
      name: 'Grade 9', section: 'B', roomNumber: 'R-108', capacity: 36, joinCode: 'G9B2026',
      academicSessionId: session.id, teacherId: teachers[1].profile.id, createdById: admin.id, status: 'ACTIVE',
    },
  });

  await prisma.teacherClassSubject.createMany({
    data: [
      { teacherId: teachers[0].profile.id, classroomId: classroomA.id, subjectId: subjects.MATH10.id },
      { teacherId: teachers[0].profile.id, classroomId: classroomA.id, subjectId: subjects.SCI10.id },
      { teacherId: teachers[1].profile.id, classroomId: classroomA.id, subjectId: subjects.ENG10.id },
      { teacherId: teachers[1].profile.id, classroomId: classroomA.id, subjectId: subjects.HIS10.id },
      { teacherId: teachers[1].profile.id, classroomId: classroomB.id, subjectId: subjects.ENG10.id },
    ],
  });

  const studentSeeds = [
    { fullName: 'Aarav Mehta', email: 'aarav@student.edu', mobile: '9876543201', admissionNo: 'ADM-2026-001', rollNo: '10A-01', classroomId: classroomA.id, approval: 'APPROVED' },
    { fullName: 'Sara Khan', email: 'sara@student.edu', mobile: '9876543202', admissionNo: 'ADM-2026-002', rollNo: '10A-02', classroomId: classroomA.id, approval: 'APPROVED' },
    { fullName: 'Dev Patel', email: 'dev@student.edu', mobile: '9876543203', admissionNo: 'ADM-2026-003', rollNo: '10A-03', classroomId: classroomA.id, approval: 'APPROVED' },
    { fullName: 'Nina Roy', email: 'nina@student.edu', mobile: '9876543204', admissionNo: 'ADM-2026-004', rollNo: '9B-01', classroomId: classroomB.id, approval: 'APPROVED' },
    { fullName: 'Imran Ali', email: 'imran@student.edu', mobile: '9876543205', admissionNo: 'ADM-2026-005', rollNo: '10A-04', classroomId: classroomA.id, approval: 'PENDING' },
  ];

  const students = [];
  for (const seed of studentSeeds) {
    const user = await prisma.user.create({
      data: { email: seed.email, phone: seed.mobile, passwordHash, fullName: seed.fullName, role: 'STUDENT', status: 'ACTIVE' },
    });
    const profile = await prisma.studentProfile.create({
      data: {
        userId: user.id,
        admissionNo: seed.admissionNo,
        rollNo: seed.rollNo,
        mobile: seed.mobile,
        guardianName: `${seed.fullName.split(' ')[1]} Guardian`,
        guardianPhone: '9876500011',
        academicSessionId: session.id,
        requestedClass: seed.classroomId === classroomA.id ? 'Grade 10' : 'Grade 9',
        requestedSection: seed.classroomId === classroomA.id ? 'A' : 'B',
        approvalStatus: seed.approval,
        approvedById: seed.approval === 'APPROVED' ? admin.id : null,
        approvedAt: seed.approval === 'APPROVED' ? new Date() : null,
      },
    });
    await prisma.studentEnrollment.create({
      data: {
        studentId: profile.id,
        classroomId: seed.classroomId,
        status: seed.approval === 'APPROVED' ? 'APPROVED' : 'PENDING',
        approvedById: seed.approval === 'APPROVED' ? admin.id : null,
        approvedAt: seed.approval === 'APPROVED' ? new Date() : null,
      },
    });
    students.push({ user, profile, approved: seed.approval === 'APPROVED' });
  }

  const approvedStudents = students.filter((student) => student.approved);

  const assignments = [];
  const assignmentSeeds = [
    {
      title: 'Quadratic Equations Practice Set',
      instructions: 'Solve all 12 problems from the worksheet. Show each step of the working and box the final answer. Attach a photo of every page.',
      classroomId: classroomA.id, subjectId: subjects.MATH10.id, teacherId: teachers[0].profile.id,
      maxMarks: 25, publishDate: days(-12), dueDate: days(-5), status: 'CLOSED', allowLate: true, allowResubmission: false,
    },
    {
      title: 'Photosynthesis Lab Report',
      instructions: 'Write a 400-word lab report describing the experiment, observations and conclusion. Include a labelled diagram.',
      classroomId: classroomA.id, subjectId: subjects.SCI10.id, teacherId: teachers[0].profile.id,
      maxMarks: 20, publishDate: days(-8), dueDate: days(-2), status: 'PUBLISHED', allowLate: true, allowResubmission: true,
    },
    {
      title: 'Essay: The Role of Media',
      instructions: 'Write a 500-word essay. Use at least three references and submit as PDF or clear photographs.',
      classroomId: classroomA.id, subjectId: subjects.ENG10.id, teacherId: teachers[1].profile.id,
      maxMarks: 30, publishDate: days(-6), dueDate: days(3), status: 'PUBLISHED', allowLate: false, allowResubmission: true,
    },
    {
      title: 'World War II Timeline',
      instructions: 'Create a timeline of ten key events with dates and one-line significance for each.',
      classroomId: classroomA.id, subjectId: subjects.HIS10.id, teacherId: teachers[1].profile.id,
      maxMarks: 15, publishDate: days(-3), dueDate: days(6), status: 'PUBLISHED', allowLate: true, allowResubmission: false,
    },
    {
      title: 'Reading Comprehension Unit 3',
      instructions: 'Read the passage and answer the eight questions in full sentences.',
      classroomId: classroomB.id, subjectId: subjects.ENG10.id, teacherId: teachers[1].profile.id,
      maxMarks: 20, publishDate: days(-4), dueDate: days(2), status: 'PUBLISHED', allowLate: true, allowResubmission: false,
    },
    {
      title: 'Trigonometry Revision (Draft)',
      instructions: 'Draft assignment - will be published after the revision class.',
      classroomId: classroomA.id, subjectId: subjects.MATH10.id, teacherId: teachers[0].profile.id,
      maxMarks: 20, publishDate: null, dueDate: days(10), status: 'DRAFT', allowLate: false, allowResubmission: false,
    },
  ];

  for (const seed of assignmentSeeds) {
    assignments.push(await prisma.assignment.create({ data: seed }));
  }

  const [quadratics, photosynthesis, essay, timeline, reading] = assignments;

  // Submission 1: evaluated, published marks.
  const s1 = await prisma.submission.create({
    data: {
      assignmentId: quadratics.id, studentId: approvedStudents[0].profile.id, status: 'EVALUATED',
      submittedAt: days(-7), isLate: false, attemptCount: 1, obtainedMarks: 22, feedback: 'Excellent working. Revise question 9.', evaluatedAt: days(-4),
    },
  });
  const a1 = await prisma.submissionAttempt.create({
    data: { submissionId: s1.id, attemptNo: 1, answerText: 'Solved all 12 questions, attached photos of pages 1-4.', submittedAt: days(-7), isLate: false },
  });
  await prisma.evaluation.create({
    data: { attemptId: a1.id, submissionId: s1.id, evaluatorId: teachers[0].profile.id, marks: 22, comments: 'Excellent working. Revise question 9.', status: 'PUBLISHED', publishedAt: days(-4) },
  });

  // Submission 2: evaluated, published.
  const s2 = await prisma.submission.create({
    data: {
      assignmentId: quadratics.id, studentId: approvedStudents[1].profile.id, status: 'EVALUATED',
      submittedAt: days(-6), isLate: false, attemptCount: 1, obtainedMarks: 18, feedback: 'Good effort, show more steps.', evaluatedAt: days(-4),
    },
  });
  const a2 = await prisma.submissionAttempt.create({
    data: { submissionId: s2.id, attemptNo: 1, answerText: 'Answers attached as photos.', submittedAt: days(-6), isLate: false },
  });
  await prisma.evaluation.create({
    data: { attemptId: a2.id, submissionId: s2.id, evaluatorId: teachers[0].profile.id, marks: 18, comments: 'Good effort, show more steps.', status: 'PUBLISHED', publishedAt: days(-4) },
  });

  // Submission 3: late, awaiting evaluation.
  const s3 = await prisma.submission.create({
    data: {
      assignmentId: photosynthesis.id, studentId: approvedStudents[0].profile.id, status: 'LATE',
      submittedAt: days(-1), isLate: true, attemptCount: 1,
    },
  });
  await prisma.submissionAttempt.create({
    data: { submissionId: s3.id, attemptNo: 1, answerText: 'Lab report attached. Submitted one day after the deadline.', submittedAt: days(-1), isLate: true },
  });

  // Submission 4: submitted, pending evaluation.
  const s4 = await prisma.submission.create({
    data: {
      assignmentId: photosynthesis.id, studentId: approvedStudents[2].profile.id, status: 'SUBMITTED',
      submittedAt: days(-2), isLate: false, attemptCount: 1,
    },
  });
  await prisma.submissionAttempt.create({
    data: { submissionId: s4.id, attemptNo: 1, answerText: 'Report with diagram attached.', submittedAt: days(-2), isLate: false },
  });

  // Submission 5: essay submitted on time, awaiting marks.
  const s5 = await prisma.submission.create({
    data: {
      assignmentId: essay.id, studentId: approvedStudents[1].profile.id, status: 'SUBMITTED',
      submittedAt: days(-1), isLate: false, attemptCount: 1,
    },
  });
  await prisma.submissionAttempt.create({
    data: { submissionId: s5.id, attemptNo: 1, answerText: 'Essay attached in PDF form.', submittedAt: days(-1), isLate: false },
  });

  // Reading comprehension evaluated for the Grade 9 classroom.
  const s6 = await prisma.submission.create({
    data: {
      assignmentId: reading.id, studentId: students[3].profile.id, status: 'EVALUATED',
      submittedAt: days(-2), isLate: false, attemptCount: 1, obtainedMarks: 17, feedback: 'Well structured answers.', evaluatedAt: days(-1),
    },
  });
  const a6 = await prisma.submissionAttempt.create({
    data: { submissionId: s6.id, attemptNo: 1, answerText: 'Answers written in the text box.', submittedAt: days(-2), isLate: false },
  });
  await prisma.evaluation.create({
    data: { attemptId: a6.id, submissionId: s6.id, evaluatorId: teachers[1].profile.id, marks: 17, comments: 'Well structured answers.', status: 'PUBLISHED', publishedAt: days(-1) },
  });

  // Previous-session historical result for academic history.
  const historyAssignment = await prisma.assignment.create({
    data: {
      title: 'Linear Equations Test',
      instructions: 'Previous session test paper.',
      classroomId: classroomA.id, subjectId: subjects.MATH10.id, teacherId: teachers[0].profile.id,
      maxMarks: 20, publishDate: new Date('2025-02-01'), dueDate: new Date('2025-02-08'), status: 'CLOSED',
    },
  });
  const s7 = await prisma.submission.create({
    data: {
      assignmentId: historyAssignment.id, studentId: approvedStudents[0].profile.id, status: 'EVALUATED',
      submittedAt: new Date('2025-02-07'), isLate: false, attemptCount: 1, obtainedMarks: 16, feedback: 'Solid work.', evaluatedAt: new Date('2025-02-10'),
    },
  });
  const a7 = await prisma.submissionAttempt.create({
    data: { submissionId: s7.id, attemptNo: 1, answerText: 'Test paper answered.', submittedAt: new Date('2025-02-07'), isLate: false },
  });
  await prisma.evaluation.create({
    data: { attemptId: a7.id, submissionId: s7.id, evaluatorId: teachers[0].profile.id, marks: 16, comments: 'Solid work.', status: 'PUBLISHED', publishedAt: new Date('2025-02-10') },
  });

  // Pending classroom request for the admin review queue.
  await prisma.classroomRequest.create({
    data: {
      teacherId: teachers[0].profile.id,
      requestedName: 'Grade 11', requestedSection: 'C',
      subjectId: subjects.MATH10.id,
      reason: 'Grade 11 mathematics section needs an additional classroom for the new term.',
      status: 'PENDING',
    },
  });

  await prisma.notification.createMany({
    data: [
      { userId: approvedStudents[0].user.id, title: 'Homework evaluated', message: `Quadratic Equations Practice Set: 22 / 25.`, type: 'EVALUATION', link: '/student/results' },
      { userId: approvedStudents[0].user.id, title: 'New homework published', message: 'Essay: The Role of Media is due in 3 days.', type: 'ASSIGNMENT', link: '/student/assignments' },
      { userId: teachers[0].user.id, title: 'Submission received', message: 'Sara Khan submitted Photosynthesis Lab Report.', type: 'SUBMISSION', link: '/teacher/submissions' },
      { userId: admin.id, title: 'Pending approvals', message: 'A classroom request and one student registration await review.', type: 'APPROVAL', link: '/admin/classroom-requests' },
    ],
  });

  await prisma.auditLog.create({
    data: { userId: admin.id, action: 'SEED', entity: 'Database', entityId: null, meta: 'Demo dataset generated' },
  });

  console.log('Seed complete.');
  console.log(`  Admin    : ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`  Teacher  : priya.sharma@school.edu / ${DEMO_PASSWORD}`);
  console.log(`  Student  : aarav@student.edu / ${DEMO_PASSWORD}`);
  console.log(`  Sessions : ${session.name} (active), ${previousSession.name}`);
  console.log(`  Records  : ${teachers.length} teachers, ${students.length} students, ${assignments.length + 1} assignments`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
