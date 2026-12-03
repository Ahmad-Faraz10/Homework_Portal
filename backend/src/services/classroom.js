'use strict';
/**
 * Class helpers for the simplified portal.
 *
 * There is no admin class/subject setup any more: a teacher simply picks
 * "Class 5, Section A" when posting homework and the matching classroom and
 * subject rows are created on demand. Students are matched to homework by the
 * class + section they typed at registration, so a student sees homework the
 * moment a teacher posts it.
 */
const prisma = require('../config/db');

const normalizeClass = (value) => {
  const raw = String(value || '').trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  const digits = raw.match(/^(\d{1,2})$/);
  if (digits) return `Class ${digits[1]}`;
  const worded = raw.match(/^(?:class|grade|std|standard)\s*(\d{1,2})$/i);
  if (worded) return `Class ${worded[1]}`;
  return raw;
};

const normalizeSection = (value) => String(value || '').trim().toUpperCase().slice(0, 2);

const classLabel = (name, section) => (name && section ? `${name} - ${section}` : name || '');

const activeSession = async () => {
  const current = await prisma.academicSession.findFirst({
    where: { isActive: true },
    orderBy: { id: 'desc' },
  });
  if (current) return current;
  const year = new Date().getFullYear();
  return prisma.academicSession.create({
    data: {
      name: `${year}-${year + 1}`,
      startDate: new Date(`${year}-06-01T00:00:00.000Z`),
      endDate: new Date(`${year + 1}-04-30T00:00:00.000Z`),
      isActive: true,
    },
  });
};

const ensureSubject = async (name) => {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!clean) return null;
  const all = await prisma.subject.findMany({ select: { id: true, code: true, name: true } });
  const found = all.find((subject) => subject.name.toLowerCase() === clean.toLowerCase());
  if (found) return prisma.subject.findUnique({ where: { id: found.id } });

  const base = clean.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'SUBJECT';
  let code = base;
  let suffix = 1;
  while (all.some((subject) => subject.code === code)) {
    suffix += 1;
    code = `${base}${suffix}`.slice(0, 20);
  }
  return prisma.subject.create({ data: { code, name: clean, isActive: true } });
};

const makeJoinCode = async (name, section) => {
  const stem = `${name}${section}`.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = `${stem}${Math.random().toString(36).slice(2, 6).toUpperCase()}`.slice(0, 12);
    const clash = await prisma.classroom.findUnique({ where: { joinCode: code }, select: { id: true } });
    if (!clash) return code;
  }
  return `${stem}${Date.now().toString(36).slice(-4).toUpperCase()}`.slice(0, 12);
};

const ensureClassroom = async ({ name, section, teacherId, sessionId, createdById = null }) => {
  const className = normalizeClass(name);
  const sec = normalizeSection(section);
  const existing = await prisma.classroom.findFirst({
    where: { name: className, section: sec, academicSessionId: sessionId },
  });
  if (existing) return existing;
  return prisma.classroom.create({
    data: {
      name: className,
      section: sec,
      academicSessionId: sessionId,
      teacherId,
      createdById,
      status: 'ACTIVE',
      joinCode: await makeJoinCode(className, sec),
    },
  });
};

module.exports = {
  normalizeClass,
  normalizeSection,
  classLabel,
  activeSession,
  ensureSubject,
  ensureClassroom,
};
