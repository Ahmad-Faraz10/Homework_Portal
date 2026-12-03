'use strict';

function getPagination(query, defaults = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(defaults.max || 100, Math.max(1, Number.parseInt(query.limit, 10) || defaults.limit || 10));
  return { page, limit, skip: (page - 1) * limit };
}

function paginated(items, total, { page, limit }) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
}

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const percentage = (obtained, total) => (total > 0 ? round2((obtained / total) * 100) : 0);

module.exports = { getPagination, paginated, round2, percentage };
