'use strict';
/**
 * Allowed school classes and sections.
 *
 * The portal is used by a school with classes 4 to 12 and two sections, A and
 * B. Registration, teacher homework forms and admin filters all read these
 * lists so a class or section can never be typed in by hand.
 */
const CLASS_LEVELS = Object.freeze(['4', '5', '6', '7', '8', '9', '10', '11', '12']);
const SECTION_LETTERS = Object.freeze(['A', 'B']);

const normalizeClassLevel = (value) => {
  const digits = String(value === undefined || value === null ? '' : value).replace(/[^\d]/g, '');
  return CLASS_LEVELS.includes(digits) ? digits : null;
};

const normalizeSectionLetter = (value) => {
  const letter = String(value === undefined || value === null ? '' : value).trim().toUpperCase();
  return SECTION_LETTERS.includes(letter) ? letter : null;
};

module.exports = {
  CLASS_LEVELS,
  SECTION_LETTERS,
  normalizeClassLevel,
  normalizeSectionLetter,
};
