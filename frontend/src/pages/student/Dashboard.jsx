import React from 'react';
import { Link } from 'react-router-dom';
import { Alert, Card, Col, Row } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate } from '../../components/ui.jsx';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/overview'), []);
  const stats = data?.stats || {};

  return (
    <>
      <PageHeader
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

      <Row className="g-3 mb-4">
        <Col sm={6} lg={3}><StatCard label="Homework" value={stats.total ?? 0} icon="📚" /></Col>
        <Col sm={6} lg={3}><StatCard label="Sent" value={stats.done ?? 0} icon="✅" /></Col>
        <Col sm={6} lg={3}><StatCard label="To do" value={stats.todo ?? 0} icon="✏️" /></Col>
        <Col sm={6} lg={3}>
          <StatCard
            label="My marks"
            value={typeof stats.percentage === 'number' ? `${stats.percentage}%` : '—'}
            icon="⭐"
            hint={stats.graded ? `${stats.obtained} out of ${stats.possible}` : 'No marks yet'}
          />
        </Col>
      </Row>

      {loading && <Loader />}

      {data && (
        <Row className="g-3">
          <Col lg={7}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-3">Homework to do</h2>
                {data.todoList?.length ? (
                  <div className="d-grid gap-2">
                    {data.todoList.map((item) => (
                      <div key={item.id} className="border rounded-3 p-3 d-flex justify-content-between align-items-center gap-2">
                        <div>
                          <div className="fw-semibold">{item.title}</div>
                          <div className="text-muted small">
                            {item.subject} · last date {formatDate(item.dueDate)} · {item.maxMarks} marks
                          </div>
                        </div>
                        <Link to={`/student/homework/${item.id}`} className="btn btn-sm btn-primary">Do it</Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted mb-0">
                    {stats.total ? 'All homework is sent. Well done! 🎉' : 'No homework yet. Check again later.'}
                  </p>
                )}
                {stats.todo > (data.todoList?.length || 0) && (
                  <Link to="/student" className="small d-inline-block mt-3">See all homework</Link>
                )}

                {data.sentList?.length > 0 && (
                  <>
                    <hr className="my-3" />
                    <h3 className="h6 fw-semibold mb-1">Sent homework</h3>
                    <p className="text-muted small mb-2">Open any of these again to read the paper or your answer.</p>
                    <div className="d-grid gap-2">
                      {data.sentList.map((item) => (
                        <div
                          key={item.id}
                          className="border rounded-3 p-2 d-flex justify-content-between align-items-center gap-2"
                        >
                          <div>
                            <div className="fw-semibold small">{item.title}</div>
                            <div className="text-muted" style={{ fontSize: '.76rem' }}>
                              {item.subject} · sent {formatDate(item.submittedAt)}
                            </div>
                          </div>
                          <div className="d-flex align-items-center gap-2">
                            {typeof item.marks === 'number' && (
                              <span className="badge text-bg-light">{item.marks} / {item.maxMarks}</span>
                            )}
                            <Link to={`/student/homework/${item.id}`} className="btn btn-sm btn-outline-primary">
                              Open
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card.Body>
            </Card>
          </Col>

          <Col lg={5}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Body>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h2 className="h6 fw-semibold mb-0">My marks</h2>
                  <Link to="/student/marks" className="small">See all</Link>
                </div>
                {data.recentMarks?.length ? (
                  <ul className="list-unstyled mb-0 d-grid gap-2">
                    {data.recentMarks.map((item) => (
                      <li key={item.id} className="d-flex justify-content-between border rounded-3 p-2">
                        <div>
                          <div className="fw-semibold small">{item.title}</div>
                          <div className="text-muted" style={{ fontSize: '.76rem' }}>{item.subject}</div>
                        </div>
                        <div className="text-end">
                          <div className="fw-semibold">{item.marks} / {item.maxMarks}</div>
                          <StatusPill status={item.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted small mb-0">Your teacher has not checked any homework yet.</p>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </>
  );
}
