import React from 'react';
import { Alert, Pagination, Spinner, Table } from 'react-bootstrap';
import { Inbox } from 'lucide-react';

export function Loader({ label = 'Loading…' }) {
  return (
    <div className="d-flex align-items-center gap-2 muted py-4">
      <Spinner animation="border" size="sm" /> <span className="small">{label}</span>
    </div>
  );
}

export function ErrorAlert({ message, onRetry }) {
  if (!message) return null;
  return (
    <Alert variant="danger" className="d-flex justify-content-between align-items-center gap-2">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Retry
        </button>
      )}
    </Alert>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <div className="page-sub">{subtitle}</div>}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Metric tile. `icon` accepts a Lucide element (preferred) or a short string.
 * `tone` paints the icon chip: brand | accent | ok | warn | danger.
 */
export function StatCard({ label, value, icon, hint, tone = 'brand', trend }) {
  return (
    <div className="stat-card">
      <div className="d-flex justify-content-between align-items-start gap-2">
        <div className="min-w-0">
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value}</div>
        </div>
        {icon && <div className={`stat-icon tone-${tone}`}>{icon}</div>}
      </div>
      {(hint || trend) && (
        <div className="stat-hint d-flex align-items-center gap-2 flex-wrap">
          {trend && <span className="stat-trend">{trend}</span>}
          {hint && <span>{hint}</span>}
        </div>
      )}
    </div>
  );
}

/** Rounded panel with an optional title row and trailing action. */
export function SectionCard({ title, subtitle, action, children, className = '', bodyClassName = '' }) {
  return (
    <section className={`surface-card h-100 ${className}`}>
      {(title || action) && (
        <div className="card-header-line">
          <div>
            {title && <h2 className="section-title">{title}</h2>}
            {subtitle && <div className="section-sub">{subtitle}</div>}
          </div>
          {action}
        </div>
      )}
      <div className={`card-body ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Progress({ value = 0, max = 100, tone, onFeature = false }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`meter ${tone ? `tone-${tone}` : ''} ${onFeature ? 'on-feature' : ''}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Ring({ percent = 0, label, onFeature = false }) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={`ring ${onFeature ? 'on-feature' : ''}`} style={{ '--pct': pct }} aria-label={`${pct}%`}>
      <span>{label || `${pct}%`}</span>
    </div>
  );
}

const STATUS_TONE = {
  ACTIVE: 'green', APPROVED: 'green', EVALUATED: 'green', PUBLISHED: 'green', SUBMITTED: 'blue',
  RESUBMITTED: 'blue', PENDING: 'amber', UNDER_REVIEW: 'amber', RESUBMISSION_REQUESTED: 'amber',
  DRAFT: 'grey', LATE: 'red', REJECTED: 'red', INACTIVE: 'grey', CLOSED: 'grey',
};

export function StatusPill({ status }) {
  if (!status) return null;
  const tone = STATUS_TONE[status] || 'grey';
  return (
    <span className={`pill pill-${tone}`}>
      <span className="dot" />
      {String(status).replaceAll('_', ' ').toLowerCase()}
    </span>
  );
}

export function EmptyState({ title = 'Nothing here yet', hint }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Inbox size={20} strokeWidth={1.8} />
      </div>
      <div className="fw-semibold" style={{ color: 'var(--ink)' }}>{title}</div>
      {hint && <div className="small mt-1">{hint}</div>}
    </div>
  );
}

export function DataTable({ columns, rows, empty, rowKey }) {
  if (!rows?.length) return <EmptyState title={empty || 'No records found'} />;
  return (
    <div className="table-responsive data-table-wrap">
      <Table hover className="align-middle mb-0 data-table">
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
                <td
                  key={column.key || column.label}
                  data-label={column.label || undefined}
                  data-empty={column.label ? undefined : 'true'}
                >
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
      <div className="muted small">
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

export const formatBytes = (bytes, decimals = 1) => {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const scaled = value / 1024 ** exponent;
  return `${scaled.toFixed(exponent === 0 ? 0 : decimals)} ${units[exponent]}`;
};

export const formatDate = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
