/** Classes and sections used by every form and filter (matches the backend). */
export const CLASS_LEVELS = ['4', '5', '6', '7', '8', '9', '10', '11', '12'];
export const SECTION_LETTERS = ['A', 'B'];

export const classOptions = () => CLASS_LEVELS.map((value) => ({ value, label: `Class ${value}` }));
