#!/usr/bin/env bash
# Local-only helper used to verify the portal UI; deleted before delivery.
export NODE_ENV=production
export PORT=4318
export DATABASE_URL=file:./verify.db
export JWT_SECRET=verify-secret-local
exec node backend/src/server.js
