import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Form } from 'react-bootstrap';
import { BookOpen, ClipboardList, Inbox, PlusCircle } from 'lucide-react';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  DataTable,
  ErrorAlert,
  Loader,
  PageHeader,
  SectionCard,
  StatCard,
  StatusPill,
  formatDate,
} from '../../components/ui.jsx';

/** Every homework the teacher has sent, with a direct way to open it and give marks. */
export default function TeacherSentHomework() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/homework'), []);

  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyWaiting, setOnlyWaiting] = useState(false);

  const homeworks = data?.homeworks || [];
  const classes = data?.classes || [];
  const stats = data?.stats || {};

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return homeworks.filter((row) => {
      if (term && !`${row.title || ''} ${row.subject || ''}`.toLowerCase().includes(term)) return false;
      if (classFilter && row.className !== classFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      if (onlyWaiting && !(row.waitingCount > 0)) return false;
      return true;
    });
  }, [homeworks, query, classFilter, statusFilter, onlyWaiting]);

  const filtered = rows.length !== homeworks.length;
  const emptyText = homeworks.length
    ? 'No homework matches these filters'
    : 'You have not sent any homework yet';

  return (
    <>
      <PageHeader
        eyebrow="Teaching"
        title="Sent homework"
        subtitle="All homework you have given. Open any one to read the answers and give marks."
        actions={
          <Link to="/teacher/new" className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2">
            <PlusCircle size={16} strokeWidth={2} />
            Give homework
          </Link>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />

      <div className="bento mb-4">
        <div className="span-4">
          <StatCard
            label="Homework sent"
            value={stats.homework ?? 0}
            icon={<BookOpen size={19} strokeWidth={1.9} />}
            tone="brand"
            hint="To your classes"
          />
        </div>
        <div className="span-4">
          <StatCard
            label="Answers received"
            value={stats.submitted ?? 0}
            icon={<Inbox size={19} strokeWidth={1.9} />}
            tone="ok"
            hint="All homework together"
          />
        </div>
        <div className="span-4">
          <StatCard
            label="Waiting to check"
            value={stats.toGrade ?? 0}
            icon={<ClipboardList size={19} strokeWidth={1.9} />}
            tone="warn"
            hint="Needs your marks"
          />
        </div>
      </div>

      <SectionCard
        title="All homework you have sent"
        subtitle={filtered ? `Showing ${rows.length} of ${homeworks.length}` : 'Newest first'}
        bodyClassName="pt-2"
      >
        <div className="row g-2 align-items-end mb-3">
          <div className="col-12 col-md-4">
            <Form.Label className="small muted mb-1" htmlFor="sent-search">
              Search
            </Form.Label>
            <Form.Control
              id="sent-search"
              size="sm"
              placeholder="Homework title or subject"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="col-6 col-md-3">
            <Form.Label className="small muted mb-1" htmlFor="sent-class">
              Class
            </Form.Label>
            <Form.Select
              id="sent-class"
              size="sm"
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="">All classes</option>
              {classes.map((item) => (
                <option key={`${item.className}-${item.section}`} value={item.label || `${item.className} - ${item.section}`}>
                  {item.label || `${item.className} - ${item.section}`}
                </option>
              ))}
            </Form.Select>
          </div>
          <div className="col-6 col-md-3">
            <Form.Label className="small muted mb-1" htmlFor="sent-status">
              Status
            </Form.Label>
            <Form.Select
              id="sent-status"
              size="sm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">Open and closed</option>
              <option value="PUBLISHED">Open</option>
              <option value="CLOSED">Closed</option>
            </Form.Select>
          </div>
          <div className="col-12 col-md-2 d-flex align-items-center">
            <Form.Check
              id="sent-waiting"
              className="small"
              label="Only to check"
              checked={onlyWaiting}
              onChange={(event) => setOnlyWaiting(event.target.checked)}
            />
          </div>
        </div>

        {loading && <Loader />}

        {data && (
          <DataTable
            rows={rows}
            empty={emptyText}
            columns={[
              {
                label: 'Homework',
                render: (row) => (
                  <div className="min-w-0">
                    <Link
                      to={`/teacher/homework/${row.id}`}
                      className="fw-semibold text-decoration-none d-block text-truncate"
                      title={row.title}
                    >
                      {row.title}
                    </Link>
                    <div className="small muted text-truncate">
                      {row.subject} · due {formatDate(row.dueDate)}
                    </div>
                  </div>
                ),
              },
              {
                label: 'Class',
                render: (row) => <span className="text-nowrap">{row.className}</span>,
              },
              {
                label: 'Answers',
                render: (row) => (
                  <div>
                    <div className="fw-semibold text-nowrap">
                      {row.submittedCount ?? 0} / {row.totalStudents ?? 0}
                    </div>
                    <span className="small muted">students answered</span>
                  </div>
                ),
              },
              {
                label: 'To check',
                render: (row) =>
                  row.waitingCount ? (
                    <span className="pill pill-amber text-nowrap">{row.waitingCount} waiting</span>
                  ) : (
                    <span className="small muted text-nowrap">all checked</span>
                  ),
              },
              { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
              {
                label: '',
                render: (row) => (
                  <div className="text-end">
                    <Link
                      to={`/teacher/homework/${row.id}`}
                      className="btn btn-sm btn-outline-primary text-nowrap"
                      aria-label={`Open ${row.title} to give marks`}
                    >
                      Open &amp; evaluate
                    </Link>
                  </div>
                ),
              },
            ]}
          />
        )}

        {data && filtered && (
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
            <span className="small muted">
              {rows.length} of {homeworks.length} homework shown
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => {
                setQuery('');
                setClassFilter('');
                setStatusFilter('');
                setOnlyWaiting(false);
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </SectionCard>
    </>
  );
}
