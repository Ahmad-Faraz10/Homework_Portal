import React from 'react';
import { Link } from 'react-router-dom';
import { Alert } from 'react-bootstrap';
import { ArrowRight, Award, BookOpen, CheckCircle2, Clock3, PencilLine, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  EmptyState,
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

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/overview'), []);
  const stats = data?.stats || {};
  const percentage = typeof stats.percentage === 'number' ? stats.percentage : null;
  const donePct = stats.total ? Math.round(((stats.done ?? 0) / stats.total) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow="My learning"
        title={`Hello ${user?.fullName?.split(' ')[0] || 'there'}! 👋`}
        subtitle={data?.className ? `Your class: ${data.className}` : 'Your homework is here.'}
      />
      <ErrorAlert message={error} onRetry={reload} />

      {data?.approvalStatus === 'PENDING' && (
        <Alert variant="warning">
          <div className="fw-semibold">Your account is waiting for the admin to approve it.</div>
          <div className="small">Your homework will appear here as soon as the office approves you.</div>
        </Alert>
      )}

      <div className="bento mb-4">
        <div className="span-4">
          <div className="tile-feature h-100 d-flex flex-column gap-3">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="stat-label">My marks</div>
                <div className="stat-value">{percentage === null ? '—' : `${percentage}%`}</div>
              </div>
              <Ring percent={percentage ?? 0} onFeature label={percentage === null ? '—' : undefined} />
            </div>
            <div>
              <div className="stat-hint mb-2">
                {stats.graded ? `${stats.obtained} out of ${stats.possible} marks so far` : 'No marks published yet'}
              </div>
              <Progress value={percentage ?? 0} max={100} onFeature />
            </div>
            <Link to="/student/marks" className="quick-link mt-auto">
              <span className="q-icon"><Award size={17} strokeWidth={1.9} /></span>
              <span className="flex-grow-1">See all my marks</span>
              <ArrowRight size={16} className="muted" />
            </Link>
          </div>
        </div>

        <div className="span-8">
          <div className="bento h-100">
            <div className="span-6">
              <StatCard label="Homework" value={stats.total ?? 0} icon={<BookOpen size={19} strokeWidth={1.9} />} tone="brand" hint="For your class" />
            </div>
            <div className="span-6">
              <StatCard label="Sent" value={stats.done ?? 0} icon={<CheckCircle2 size={19} strokeWidth={1.9} />} tone="ok" hint={`${donePct}% finished`} />
            </div>
            <div className="span-6">
              <StatCard label="To do" value={stats.todo ?? 0} icon={<PencilLine size={19} strokeWidth={1.9} />} tone="warn" hint="Still to send" />
            </div>
            <div className="span-6">
              <StatCard
                label="Late"
                value={stats.late ?? 0}
                icon={<Clock3 size={19} strokeWidth={1.9} />}
                tone="danger"
                hint={stats.late ? 'Past the last date' : 'Nothing overdue'}
              />
            </div>
          </div>
        </div>
      </div>

      {loading && <Loader />}

      {data && (
        <div className="bento">
          <div className="span-7">
            <SectionCard title="Homework to do" subtitle="Open a task to read the paper and send your answer" bodyClassName="pt-1">
              {data.todoList?.length ? (
                <div className="d-grid gap-2">
                  {data.todoList.map((item) => (
                    <div key={item.id} className="list-row">
                      <span className="avatar-soft"><Sparkles size={16} strokeWidth={1.9} /></span>
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-semibold text-truncate">{item.title}</div>
                        <div className="muted" style={{ fontSize: '.78rem' }}>
                          {item.subject} · last date {formatDate(item.dueDate)} · {item.maxMarks} marks
                        </div>
                      </div>
                      <Link to={`/student/homework/${item.id}`} className="btn btn-sm btn-primary">Do it</Link>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={stats.total ? 'All homework is sent 🎉' : 'No homework yet'}
                  hint={stats.total ? 'Your teacher will add more soon.' : 'Check again later.'}
                />
              )}
              {stats.todo > (data.todoList?.length || 0) && (
                <Link to="/student" className="small fw-semibold d-inline-block mt-3">See all homework</Link>
              )}

              {data.sentList?.length > 0 && (
                <div className="mt-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h3 className="section-title">Sent homework</h3>
                    <span className="muted" style={{ fontSize: '.76rem' }}>Open again to read or change</span>
                  </div>
                  <div className="d-grid gap-2">
                    {data.sentList.map((item) => (
                      <div key={item.id} className="list-row">
                        <span className="avatar-soft" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
                          <CheckCircle2 size={16} strokeWidth={1.9} />
                        </span>
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-semibold text-truncate" style={{ fontSize: '.9rem' }}>{item.title}</div>
                          <div className="muted" style={{ fontSize: '.76rem' }}>
                            {item.subject} · sent {formatDate(item.submittedAt)}
                          </div>
                        </div>
                        {typeof item.marks === 'number' && (
                          <span className="pill pill-blue">{item.marks} / {item.maxMarks}</span>
                        )}
                        <Link to={`/student/homework/${item.id}`} className="btn btn-sm btn-outline-primary">Open</Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionCard>
          </div>

          <div className="span-5">
            <SectionCard
              title="My marks"
              subtitle="Published results from your teacher"
              action={<Link to="/student/marks" className="small fw-semibold">See all</Link>}
              bodyClassName="pt-1"
            >
              {data.recentMarks?.length ? (
                <div className="d-grid gap-2">
                  {data.recentMarks.map((item) => (
                    <div key={item.id} className="list-row">
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-semibold text-truncate" style={{ fontSize: '.9rem' }}>{item.title}</div>
                        <div className="muted" style={{ fontSize: '.76rem' }}>{item.subject}</div>
                      </div>
                      <div className="text-end">
                        <div className="fw-semibold">{item.marks} / {item.maxMarks}</div>
                        <StatusPill status={item.status} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No marks yet" hint="Your teacher has not checked any homework yet." />
              )}
            </SectionCard>
          </div>
        </div>
      )}
    </>
  );
}
