import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, StatCard, Loader, ErrorAlert, DataTable, formatDateTime, StatusPill,
} from '../../components/ui.jsx';

const QUICK_LINKS = [
  ['/admin/teachers', 'Manage teachers', 'Create accounts and assign subjects'],
  ['/admin/classes', 'Classes & sections', 'Build classrooms and map subject teachers'],
  ['/admin/requests', 'Classroom requests', 'Review teacher requests for new classrooms'],
  ['/admin/students', 'Student approvals', 'Approve or deactivate student accounts'],
];

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/stats'));
  const totals = data?.totals || {};
  const activity = data?.recentActivity || [];

  return (
    <>
      <PageHeader
        title="School overview"
        subtitle="Live statistics across teachers, classrooms, homework and evaluations."
        actions={<Button variant="primary" as={Link} to="/admin/teachers">Add teacher</Button>}
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && !data ? <Loader label="Loading dashboard…" /> : null}

      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><StatCard label="Students" value={totals.students ?? 0} hint={`${totals.pendingStudents ?? 0} pending approval`} /></Col>
        <Col sm={6} xl={3}><StatCard label="Teachers" value={totals.teachers ?? 0} hint="Active faculty accounts" /></Col>
        <Col sm={6} xl={3}><StatCard label="Classrooms" value={totals.classrooms ?? 0} hint="Across all sessions" /></Col>
        <Col sm={6} xl={3}><StatCard label="Subjects" value={totals.subjects ?? 0} hint="Curriculum catalogue" /></Col>
        <Col sm={6} xl={3}><StatCard label="Assignments" value={totals.assignments ?? 0} hint={`${totals.publishedAssignments ?? 0} published`} /></Col>
        <Col sm={6} xl={3}><StatCard label="Submissions" value={totals.submissions ?? 0} hint="Student homework received" /></Col>
        <Col sm={6} xl={3}><StatCard label="Pending evaluations" value={totals.pendingEvaluations ?? 0} hint="Waiting for teacher marks" /></Col>
        <Col sm={6} xl={3}><StatCard label="Classroom requests" value={totals.pendingRequests ?? 0} hint="Awaiting admin review" /></Col>
      </Row>

      <Row className="g-3">
        <Col lg={7}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold d-flex justify-content-between align-items-center">
              <span>Recent activity</span>
              <Link to="/admin/settings" className="small">Audit log</Link>
            </Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={activity}
                empty="No activity recorded yet"
                columns={[
                  { label: 'Action', render: (row) => <span className="fw-semibold">{String(row.action || '').replaceAll('_', ' ')}</span> },
                  { label: 'Entity', render: (row) => row.entity || '—' },
                  { label: 'By', render: (row) => row.user?.fullName || 'System' },
                  { label: 'When', render: (row) => <span className="text-muted small">{formatDateTime(row.createdAt)}</span> },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>
        <Col lg={5}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Administration</Card.Header>
            <Card.Body className="d-grid gap-2">
              {QUICK_LINKS.map(([to, title, hint]) => (
                <Link key={to} to={to} className="text-decoration-none">
                  <div className="border rounded-3 p-3 d-flex justify-content-between align-items-center">
                    <div>
                      <div className="fw-semibold text-dark">{title}</div>
                      <div className="small text-muted">{hint}</div>
                    </div>
                    <span className="text-primary">→</span>
                  </div>
                </Link>
              ))}
            </Card.Body>
          </Card>
          <Card className="mt-3">
            <Card.Header className="bg-white fw-semibold">Approval queues</Card.Header>
            <Card.Body className="small">
              <div className="d-flex justify-content-between py-1">
                <span>Students awaiting approval</span>
                <StatusPill status={totals.pendingStudents ? 'PENDING' : 'APPROVED'} />
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Classroom requests</span>
                <span className="fw-semibold">{totals.pendingRequests ?? 0}</span>
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Homework awaiting marks</span>
                <span className="fw-semibold">{totals.pendingEvaluations ?? 0}</span>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
