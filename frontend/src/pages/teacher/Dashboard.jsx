import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardList, Inbox, PlusCircle, Users } from 'lucide-react';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  DataTable,
  ErrorAlert,
  Loader,
  PageHeader,
  Progress,
  Ring,
  SectionCard,
  StatCard,
  StatusPill,
  formatDate,
} from '../../components/ui.jsx';

export default function TeacherDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/homework'), []);
  const stats = data?.stats || {};
  const checked = Math.max(0, (stats.submitted ?? 0) - (stats.toGrade ?? 0));
  const checkedPct = stats.submitted ? Math.round((checked / stats.submitted) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Teaching"
        title="My homework"
        subtitle="Everything you have sent to your classes."
        actions={
          <Link to="/teacher/new" className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2">
            <PlusCircle size={16} strokeWidth={2} />
            Give homework
          </Link>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />

      <div className="bento mb-4">
        <div className="span-3">
          <StatCard label="Homework given" value={stats.homework ?? 0} icon={<BookOpen size={19} strokeWidth={1.9} />} tone="brand" hint="Sent to your classes" />
        </div>
        <div className="span-3">
          <StatCard label="Students" value={stats.students ?? 0} icon={<Users size={19} strokeWidth={1.9} />} tone="accent" hint="In your classes" />
        </div>
        <div className="span-3">
          <StatCard label="Answers received" value={stats.submitted ?? 0} icon={<Inbox size={19} strokeWidth={1.9} />} tone="ok" hint="All homework together" />
        </div>
        <div className="span-3">
          <StatCard label="Waiting to check" value={stats.toGrade ?? 0} icon={<ClipboardList size={19} strokeWidth={1.9} />} tone="warn" hint="Needs your marks" />
        </div>
      </div>

      {loading && <Loader />}

      {data && (
        <div className="bento">
          <div className="span-8">
            <SectionCard
              title="Homework you have given"
              subtitle="Open any homework to read answers and give marks"
              action={<Link to="/teacher/new" className="small fw-semibold">New</Link>}
              bodyClassName="pt-2"
            >
              <DataTable
                rows={data.homeworks}
                empty="You have not given any homework yet"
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
                        {row.waitingCount ? (
                          <span className="pill pill-amber mt-1">{row.waitingCount} to check</span>
                        ) : (
                          <span className="small muted">all checked</span>
                        )}
                      </div>
                    ),
                  },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                  {
                    label: '',
                    render: (row) => (
                      <div className="text-end">
                        <Link to={`/teacher/homework/${row.id}`} className="btn btn-sm btn-outline-primary">
                          Open
                        </Link>
                      </div>
                    ),
                  },
                ]}
              />
            </SectionCard>
          </div>

          <div className="span-4">
            <div className="surface-card h-100 d-flex flex-column">
              <div className="card-body d-flex flex-column gap-3">
                <div>
                  <div className="eyebrow">Marking</div>
                  <div className="section-title mt-1">Answers checked</div>
                </div>
                <div className="d-flex align-items-center gap-3">
                  <Ring percent={checkedPct} />
                  <div className="small muted">
                    <div className="fw-semibold" style={{ color: 'var(--ink)' }}>
                      {checked} of {stats.submitted ?? 0}
                    </div>
                    <div className="mt-1">answers already marked</div>
                  </div>
                </div>
                <Progress value={checked} max={stats.submitted || 1} tone="ok" />
                {stats.toGrade > 0 && (
                  <div className="alert alert-warning mb-0 py-2 small">
                    {stats.toGrade} answer{stats.toGrade === 1 ? '' : 's'} still waiting for marks.
                  </div>
                )}
                <div className="mt-auto d-grid gap-2">
                  <Link className="quick-link" to="/teacher/new">
                    <span className="q-icon"><PlusCircle size={17} strokeWidth={1.9} /></span>
                    <span className="flex-grow-1">Give homework</span>
                    <ArrowRight size={16} className="muted" />
                  </Link>
                  <Link className="quick-link" to="/teacher/profile">
                    <span className="q-icon"><Users size={17} strokeWidth={1.9} /></span>
                    <span className="flex-grow-1">My profile</span>
                    <ArrowRight size={16} className="muted" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
