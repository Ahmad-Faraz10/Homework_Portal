import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Users } from 'lucide-react';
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

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/overview'), []);
  const stats = data?.stats || {};
  const checkedPct = stats.submissions ? Math.round((stats.graded / stats.submissions) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="School dashboard"
        subtitle="Who is in the school and what has been handed in."
        actions={
          <Link className="btn btn-outline-primary btn-sm" to="/admin/teachers">
            Manage teachers
          </Link>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      {data && (
        <div className="bento">
          <div className="span-3">
            <StatCard label="Students" value={stats.students ?? 0} icon={<GraduationCap size={19} strokeWidth={1.9} />} tone="brand" hint="Registered accounts" />
          </div>
          <div className="span-3">
            <StatCard label="Teachers" value={stats.teachers ?? 0} icon={<Users size={19} strokeWidth={1.9} />} tone="accent" hint="Teaching staff" />
          </div>
          <div className="span-3">
            <StatCard label="Homework" value={stats.homework ?? 0} icon={<BookOpen size={19} strokeWidth={1.9} />} tone="warn" hint="Published tasks" />
          </div>
          <div className="span-3">
            <StatCard
              label="Answers checked"
              value={stats.graded ?? 0}
              icon={<CheckCircle2 size={19} strokeWidth={1.9} />}
              tone="ok"
              hint={`${stats.submissions ?? 0} answers received`}
            />
          </div>

          <div className="span-8">
            <SectionCard
              title="Newest students"
              subtitle="Latest registrations, newest first"
              action={<Link to="/admin/students" className="small fw-semibold">See all</Link>}
              bodyClassName="pt-2"
            >
              <DataTable
                rows={data.recentStudents}
                empty="No students have registered yet"
                columns={[
                  { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                  { label: 'Class', render: (row) => row.className || '—' },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                  { label: 'Joined', render: (row) => <span className="muted">{formatDate(row.joinedAt)}</span> },
                ]}
              />
            </SectionCard>
          </div>

          <div className="span-4">
            <div className="surface-card h-100 d-flex flex-column">
              <div className="card-body d-flex flex-column gap-3">
                <div>
                  <div className="eyebrow">Marking progress</div>
                  <div className="section-title mt-1">Homework checked</div>
                </div>
                <div className="d-flex align-items-center gap-3">
                  <Ring percent={checkedPct} />
                  <div className="small muted">
                    <div className="fw-semibold" style={{ color: 'var(--ink)' }}>
                      {stats.graded ?? 0} of {stats.submissions ?? 0} answers
                    </div>
                    <div className="mt-1">checked by teachers</div>
                  </div>
                </div>
                <Progress value={stats.graded ?? 0} max={stats.submissions || 1} tone="ok" />
                <div className="mt-auto d-grid gap-2">
                  <Link className="quick-link" to="/admin/students">
                    <span className="q-icon"><GraduationCap size={17} strokeWidth={1.9} /></span>
                    <span className="flex-grow-1">Students</span>
                    <ArrowRight size={16} className="muted" />
                  </Link>
                  <Link className="quick-link" to="/admin/teachers">
                    <span className="q-icon"><Users size={17} strokeWidth={1.9} /></span>
                    <span className="flex-grow-1">Teachers</span>
                    <ArrowRight size={16} className="muted" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="span-12">
            <SectionCard
              title="Newest teachers"
              subtitle="Staff and how much homework they have given"
              action={<Link to="/admin/teachers" className="small fw-semibold">See all</Link>}
              bodyClassName="pt-2"
            >
              <DataTable
                rows={data.recentTeachers}
                empty="No teachers have joined yet"
                columns={[
                  { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                  { label: 'Employee ID', render: (row) => <span className="muted">{row.employeeId || '—'}</span> },
                  { label: 'Homework given', render: (row) => row.homeworkCount ?? 0 },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                ]}
              />
            </SectionCard>
          </div>
        </div>
      )}
    </>
  );
}
