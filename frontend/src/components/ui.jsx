import React from 'react';
import { Spinner, Table, Alert, Pagination } from 'react-bootstrap';

export function Loader({ label = 'Loading…' }) {
  return (
    <div className="d-flex align-items-center gap-2 text-muted py-4">
      <Spinner animation="border" size="sm" /> <span>{label}</span>
    </div>
  );
}

export function ErrorAlert({ message, onRetry }) {
  if (!message) return null;
  return (
    <Alert variant="danger" className="d-flex justify-content-between align-items-center">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Retry
        </button>
      )}
    </Alert>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
      <div>
        <h1 className="h4 mb-1 fw-bold">{title}</h1>
        {subtitle && <div className="text-muted small">{subtitle}</div>}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, hint }) {
  return (
    <div className="stat-card d-flex justify-content-between align-items-center">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="text-muted small mt-1">{hint}</div>}
      </div>
      {icon && <div className="stat-icon">{icon}</div>}
    </div>
  );
}

const STATUS_TONE = {
  ACTIVE: 'green', APPROVED: 'green', EVALUATED: 'green', PUBLISHED: 'green', SUBMITTED: 'blue',
  PENDING: 'amber', UNDER_REVIEW: 'amber', RESUBMISSION_REQUESTED: 'amber', DRAFT: 'grey',
  LATE: 'red', REJECTED: 'red', INACTIVE: 'grey', CLOSED: 'grey',
};

export function StatusPill({ status }) {
  if (!status) return null;
  const tone = STATUS_TONE[status] || 'grey';
  return <span className={`pill pill-${tone}`}>{String(status).replaceAll('_', ' ')}</span>;
}

export function EmptyState({ title = 'Nothing here yet', hint }) {
  return (
    <div className="empty-state">
      <div className="fw-semibold mb-1">{title}</div>
      {hint && <div className="small">{hint}</div>}
    </div>
  );
}

export function DataTable({ columns, rows, empty, rowKey }) {
  if (!rows?.length) return <EmptyState title={empty || 'No records found'} />;
  return (
    <div className="table-responsive">
      <Table hover className="align-middle mb-0">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key || column.label}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey ? rowKey(row) : row.id ?? index}>
              {columns.map((column) => (
                <td key={column.key || column.label}>
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function PaginationBar({ page, limit, total, onChange }) {
  const pages = Math.max(1, Math.ceil((total || 0) / (limit || 10)));
  if (pages <= 1) return null;
  const items = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, start + 4);
  for (let i = start; i <= end; i += 1) items.push(i);

  return (
    <div className="d-flex justify-content-between align-items-center mt-3 flex-wrap gap-2">
      <div className="text-muted small">
        Page {page} of {pages} · {total} records
      </div>
      <Pagination size="sm" className="mb-0">
        <Pagination.Prev disabled={page <= 1} onClick={() => onChange(page - 1)} />
        {items.map((item) => (
          <Pagination.Item key={item} active={item === page} onClick={() => onChange(item)}>
            {item}
          </Pagination.Item>
        ))}
        <Pagination.Next disabled={page >= pages} onClick={() => onChange(page + 1)} />
      </Pagination>
    </div>
  );
}

export const formatDate = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
