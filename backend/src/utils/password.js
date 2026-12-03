'use strict';
const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 12;

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);
const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// Temporary credentials generated for teacher/admin-created accounts.
const generateTemporaryPassword = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let body = '';
  const bytes = require('crypto').randomBytes(10);
  for (let i = 0; i < bytes.length; i += 1) body += alphabet[bytes[i] % alphabet.length];
  return `${body}@1`;
};

module.exports = { hashPassword, verifyPassword, generateTemporaryPassword };
