import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, ListGroup, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, StatCard, Loader, ErrorAlert, EmptyState, StatusPill, formatDate, formatDateTime } from '../../components/ui.jsx';
import { Bar, Line, Doughnut, BLUE, BLUE_SOFT, TEAL } from '../../components/charts.jsx';

export default function StudentDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/dashboard'));

  if (loading && !data) return <Loader label="Loading your dashboard…" />;
  if (error) return <ErrorAlert message={error} onRetry={reload} />;

  const totals = data?.totals || {};
  const marks = data?.marks || {};
  const completion = data?.completion || {};
  const subjectWise = data?.subjectWise || [];
  const monthly = data?.monthly || [];
  const recentResults = data?.recentResults || [];
  const notifications = data?.notifications || [];
  const enrollments = data?.enrollments || [];
  const approved = enrollments.filter((item) => item.status === 'APPROVED');

  return (
    <>
      <PageHeader
        title="My dashboard"
        subtitle="Your homework, marks and progress at a glance."
        actions={<Button as={Link} to="/student/assignments" variant="primary">My homework</Button>}
      />

      {approved.length === 0 && (
        <div className="alert alert-warning small">
          Your classroom enrolment is still awaiting teacher approval. Homework becomes available once approved.
        </div>
      )}

      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><StatCard label="Total assignments" value={totals.assignments ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Submitted" value={totals.submitted ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Pending" value={totals.pending ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Reviewed" value={totals.reviewed ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Late submissions" value={totals.late ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Overall percentage" value={`${marks.percentage ?? 0}%`} hint={`${marks.obtained ?? 0} / ${marks.evaluatedMax ?? 0} marks`} /></Col>
        <Col sm={6} xl={3}><StatCard label="Completion" value={`${completion.percentage ?? 0}%`} /></Col>
        <Col sm={6} xl={3}><StatCard label="Notifications" value={data?.unreadNotifications ?? 0} hint="unread" /></Col>
      </Row>

      <Row className="g-3">
        <Col lg={7}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Subject-wise performance</Card.Header>
            <Card.Body>
              {subjectWise.length === 0 ? (
                <EmptyState title="No published marks yet" hint="Charts appear once your teacher publishes marks." />
              ) : (
                <div style={{ height: 260 }}>
                  <Bar
                    data={{
                      labels: subjectWise.map((row) => row.subject),
                      datasets: [{
                        label: 'Percentage',
                        data: subjectWise.map((row) => row.percentage),
                        backgroundColor: BLUE_SOFT,
                        borderColor: BLUE,
                        borderWidth: 1.5,
                        borderRadius: 6,
                      }],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (v) => `${v}%` } } },
                      plugins: { legend: { display: false } },
                    }}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={5}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Monthly progress</Card.Header>
            <Card.Body>
              {monthly.length === 0 ? (
                <EmptyState title="No monthly data yet" />
              ) : (
                <div style={{ height: 260 }}>
                  <Line
                    data={{
                      labels: monthly.map((row) => row.month),
                      datasets: [{
                        label: 'Percentage',
                        data: monthly.map((row) => row.percentage),
                        borderColor: TEAL,
                        backgroundColor: 'rgba(14, 159, 142, 0.15)',
                        fill: true,
                        tension: 0.35,
                      }],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (v) => `${v}%` } } },
                      plugins: { legend: { display: false } },
                    }}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={7}>
          <Card className="h-100">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Recent results</span>
              <Button size="sm" variant="outline-primary" as={Link} to="/student/results">All results</Button>
            </Card.Header>
            <Card.Body className="p-0">
              {recentResults.length === 0 ? <div className="p-3"><EmptyState title="No published results yet" /></div> : (
                <ListGroup variant="flush">
                  {recentResults.map((result) => (
                    <ListGroup.Item key={result.submissionId} className="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="fw-semibold small">{result.assignmentTitle}</div>
                        <div className="text-muted small">{result.subject} · {formatDate(result.evaluatedAt)}</div>
                        {result.comments ? <div className="small fst-italic mt-1">“{result.comments}”</div> : null}
                      </div>
                      <span className="pill pill-blue">{result.marks} / {result.maxMarks}</span>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={5}>
          <Card className="h-100">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Notifications</span>
              <Button size="sm" variant="outline-primary" as={Link} to="/student/notifications">View all</Button>
            </Card.Header>
            <Card.Body className="p-0">
              {notifications.length === 0 ? <div className="p-3"><EmptyState title="Nothing new" /></div> : (
                <ListGroup variant="flush">
                  {notifications.map((item) => (
                    <ListGroup.Item key={item.id}>
                      <div className="d-flex justify-content-between align-items-start gap-2">
                        <span className="fw-semibold small">{item.title}</span>
                        {!item.isRead ? <StatusPill status="PENDING" /> : null}
                      </div>
                      <div className="small text-muted">{item.message}</div>
                      <div className="small text-muted">{formatDateTime(item.createdAt)}</div>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
