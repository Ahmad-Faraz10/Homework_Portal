import React from 'react';
import { Card, Col, Row } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { ErrorAlert, Loader, PageHeader, StatCard } from '../../components/ui.jsx';

export default function TeacherProfile() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/profile'), []);

  return (
    <>
      <PageHeader title="My profile" subtitle="Your account and the classes you teach." />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      <Row className="g-3">
        <Col lg={5}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Body>
              <h2 className="h6 fw-semibold mb-3">Account</h2>
              <dl className="row mb-0">
                <dt className="col-5">Name</dt><dd className="col-7 fw-semibold">{user?.fullName}</dd>
                <dt className="col-5">Employee ID</dt><dd className="col-7">{data?.profile?.employeeId || user?.teacherProfile?.employeeId || '—'}</dd>
                <dt className="col-5">Email</dt><dd className="col-7">{user?.email || '—'}</dd>
                <dt className="col-5">Department</dt><dd className="col-7">{data?.profile?.department || user?.teacherProfile?.department || '—'}</dd>
                <dt className="col-5">Qualification</dt><dd className="col-7">{data?.profile?.qualification || user?.teacherProfile?.qualification || '—'}</dd>
                <dt className="col-5">Status</dt><dd className="col-7">{user?.status}</dd>
              </dl>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={7}>
          <Row className="g-3 mb-3">
            <Col sm={6}><StatCard label="Homework given" value={data?.homeworkCount ?? 0} icon="📚" /></Col>
            <Col sm={6}><StatCard label="Classes" value={data?.classes?.length ?? 0} icon="🏫" /></Col>
          </Row>
          <Card className="border-0 shadow-sm">
            <Card.Body>
              <h2 className="h6 fw-semibold mb-3">My classes</h2>
              {data?.classes?.length ? (
                <ul className="list-unstyled mb-0 d-grid gap-2">
                  {data.classes.map((item) => (
                    <li key={item.label} className="d-flex justify-content-between border rounded-3 p-2">
                      <span className="fw-semibold">{item.label}</span>
                      <span className="text-muted small">{item.studentCount} students</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted small mb-0">You have not given homework to any class yet.</p>
              )}

              <h2 className="h6 fw-semibold mt-4 mb-2">Subjects I teach</h2>
              {data?.subjects?.length ? (
                <div className="d-flex flex-wrap gap-2">
                  {data.subjects.map((subject) => (
                    <span key={subject} className="badge bg-primary-subtle text-primary">{subject}</span>
                  ))}
                </div>
              ) : (
                <p className="text-muted small mb-0">No subjects yet.</p>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
