import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, RefreshCw, Users } from 'lucide-react';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { Doughnut } from '../../components/charts.jsx';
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
  formatBytes,
  formatDate,
} from '../../components/ui.jsx';

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/overview'), []);
  const storage = useFetch(() => apiGet('/admin/storage'), []);
  const reloadStorage = storage.reload;
  const [refreshing, setRefreshing] = useState(false);

  // Keep the database figure live. It is measured again when the dashboard opens
  // (so every fresh sign-in starts from a new reading), whenever the administrator
  // returns to this tab, and on a short timer, so records stored by anybody else
  // show up without a manual page reload.
  const refreshStorage = useCallback(async (silent = true) => {
    setRefreshing(true);
    try {
      await reloadStorage({ silent });
    } finally {
      setRefreshing(false);
    }
  }, [reloadStorage]);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible') refreshStorage(true);
    };
    const timer = setInterval(onReturn, 15000);
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refreshStorage]);

  const stats = data?.stats || {};
  const checkedPct = stats.submissions ? Math.round((stats.graded / stats.submissions) * 100) : 0;

  const storageInfo = storage.data || {};
  const usedBytes = Number(storageInfo.usedBytes || 0);
  const capacityBytes = Number(storageInfo.capacityBytes || 0);
  const hasCapacity = capacityBytes > 0;
  const freeBytes = hasCapacity ? Math.max(capacityBytes - usedBytes, 0) : 0;
  const usedPct = hasCapacity ? Math.min(100, (usedBytes / capacityBytes) * 100) : 0;
  const usedPctLabel = !hasCapacity
    ? '—'
    : usedPct === 0
      ? '0%'
      : usedPct < 0.1
        ? '<0.1%'
        : usedPct >= 10
          ? `${Math.round(usedPct)}%`
          : `${usedPct.toFixed(1)}%`;
  const storageChartData = {
    labels: hasCapacity ? ['Used', 'Free'] : ['Used'],
    datasets: [
      {
        data: hasCapacity ? [usedBytes, freeBytes] : [usedBytes || 1],
        backgroundColor: hasCapacity ? ['#1d4ed8', '#e2e8f0'] : ['#1d4ed8'],
        borderWidth: 0,
        hoverOffset: 3,
      },
    ],
  };
  const storageChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '72%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 9, boxHeight: 9, padding: 14 },
      },
      tooltip: {
        callbacks: { label: (item) => `${item.label}: ${formatBytes(item.parsed)}` },
      },
    },
  };
  const storageEngineLabel = storageInfo.engine === 'sqlite' ? 'SQLite file database' : 'MySQL database';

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
              title="Database storage"
              subtitle={
                storage.data
                  ? `${storageEngineLabel}${storageInfo.persistent ? ' on the persistent disk' : ' inside the app container'}`
                  : 'How much of the database is used'
              }
              action={
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
                  onClick={() => refreshStorage(true)}
                  disabled={refreshing || storage.loading}
                >
                  <RefreshCw size={14} strokeWidth={2} />
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
              }
              bodyClassName="pt-2"
            >
              <ErrorAlert message={storage.error} onRetry={storage.reload} />
              {storage.loading && <Loader label="Reading database size…" />}
              {storage.data && (
                <div className="d-flex flex-wrap align-items-center gap-4">
                  <div className="storage-figure">
                    <Doughnut data={storageChartData} options={storageChartOptions} />
                    <div className="storage-figure-center">
                      <div className="storage-pct">{usedPctLabel}</div>
                      <div className="small muted">used</div>
                    </div>
                  </div>
                  <div className="flex-grow-1" style={{ minWidth: 220 }}>
                    <div className="d-flex align-items-baseline flex-wrap gap-2">
                      <span className="fw-bold" style={{ fontSize: '1.5rem', color: 'var(--ink)' }}>
                        {formatBytes(usedBytes)}
                      </span>
                      <span className="small muted">
                        of {hasCapacity ? formatBytes(capacityBytes) : 'unknown capacity'} used
                      </span>
                    </div>
                    <div className="small muted mt-1">
                      {hasCapacity ? `${formatBytes(freeBytes)} still free` : 'No capacity limit reported'}
                      {' · '}
                      {storageInfo.tableCount ?? 0} tables
                    </div>
                    <div className="small muted mt-1">
                      File {formatBytes(Number(storageInfo.fileBytes || usedBytes))}
                      {Number(storageInfo.reusableBytes) > 0
                        ? ` · ${formatBytes(Number(storageInfo.reusableBytes))} reusable space`
                        : ''}
                      {storageInfo.checkedAt
                        ? ` · measured ${new Date(storageInfo.checkedAt).toLocaleTimeString()}`
                        : ''}
                    </div>
                    <div className="mt-3">
                      <Progress value={hasCapacity ? usedPct : 0} max={100} tone={usedPct >= 85 ? 'warn' : 'brand'} />
                    </div>
                    <div className="small muted mt-2">
                      {storageInfo.limitSource === 'quota'
                        ? 'Measured against the database limit set for this deployment.'
                        : storageInfo.limitSource === 'disk'
                          ? 'Measured against the disk that holds the database file.'
                          : 'Only the used size is available for this database.'}
                    </div>
                  </div>
                </div>
              )}
            </SectionCard>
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
