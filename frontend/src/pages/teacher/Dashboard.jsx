import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, StatCard, Loader, ErrorAlert, DataTable, StatusPill, EmptyState, formatDateTime,
} from '../../components/ui.jsx';

export default function TeacherDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/dashboard'));
  const totals = data?.totals || {};
  const recent = data?.recentSubmissions || [];
  const deadlines = data?.upcomingDeadlines || [];
  const subjects = data?.subjectPerformance || [];

  return (
    <>
      <PageHeader
        title="Teacher dashboard"
        subtitle="Your classrooms, homework pipeline and evaluation queue."
        actions={<Button as={Link} to="/teacher/assignments/new" variant="primary">Create assignment</Button>}
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && !data ? <Loader label="Loading your dashboard…" /> : null}

      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><StatCard label="Classrooms" value={totals.classrooms ?? 0} hint="Authorised classrooms" /></Col>
        <Col sm={6} xl={3}><StatCard label="Students" value={totals.students ?? 0} hint="Approved learners" /></Col>
        <Col sm={6} xl={3}><StatCard label="Assignments" value={totals.assignments ?? 0} hint={`${totals.publishedAssignments ?? 0} published`} /></Col>
        <Col sm={6} xl={3}><StatCard label="Pending evaluations" value={totals.pendingEvaluations ?? 0} hint="Awaiting marks" /></Col>
      </Row>

      <Row className="g-3">
        <Col lg={7}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold d-flex justify-content-between">
              <span>Recent submissions</span>
              <Link to="/teacher/submissions" className="small">All submissions</Link>
            </Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={recent}
                empty="No homework submitted yet"
                columns={[
                  { label: 'Assignment', render: (row) => <span className="fw-semibold">{row.assignment?.title || row.assignmentTitle || '—'}</span> },
                  { label: 'Student', render: (row) => row.student?.fullName || row.studentName || '—' },
                  { label: 'Submitted', render: (row) => <span className="small">{formatDateTime(row.submittedAt || row.createdAt)}</span> },
                  { label: 'Status', render: (row) => <StatusPill status={row.isLate ? 'LATE' : row.status} /> },
                  { label: '', render: (row) => <Link className="small" to={`/teacher/submissions/${row.id}`}>Evaluate</Link> },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>
        <Col lg={5}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Upcoming deadlines</Card.Header>
            <Card.Body>
              {deadlines.length === 0 ? <EmptyState title="Nothing due soon" hint="Published homework deadlines appear here." /> : (
                <ul className="list-unstyled mb-0">
                  {deadlines.map((item) => (
                    <li key={item.id} className="border-bottom py-2 d-flex justify-content-between">
                      <div>
                        <div className="fw-semibold small">{item.title}</div>
                        <div className="text-muted small">{item.classroom ? `${item.classroom.name} · ${item.classroom.section}` : item.subject?.name || ''}</div>
                      </div>
                      <span className="small text-muted">{formatDateTime(item.dueDate)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card.Body>
          </Card>
          <Card className="mt-3">
            <Card.Header className="bg-white fw-semibold">Subject performance</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={subjects}
                empty="No evaluations recorded yet"
                columns={[
                  { label: 'Subject', render: (row) => row.subject?.name || row.subjectName || row.name || '—' },
                  { label: 'Avg %', render: (row) => row.averagePercentage ?? row.percentage ?? '—' },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
