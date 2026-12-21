import React from 'react';
import { Card, Col, Row } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { ErrorAlert, Loader, PageHeader, StatCard } from '../../components/ui.jsx';

/** The student's own name and class are always shown here. */
export default function StudentProfile() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/profile'), []);
  const stats = data?.stats || {};

  return (
    <>
      <PageHeader title="My profile" subtitle="This is me and my class." />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      <Row className="g-3">
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Body>
              <h2 className="h6 fw-semibold mb-3">About me</h2>
              <dl className="row mb-0">
                <dt className="col-5">Name</dt><dd className="col-7 fw-semibold">{data?.user?.fullName || user?.fullName}</dd>
                <dt className="col-5">Class</dt>
                <dd className="col-7 fw-semibold">{data?.className || user?.className || '—'}</dd>
                <dt className="col-5">Mobile number</dt>
                <dd className="col-7">{data?.user?.studentProfile?.mobile || data?.user?.phone || '—'}</dd>
                <dt className="col-5">Parent&apos;s name</dt>
                <dd className="col-7">{data?.user?.studentProfile?.parentName || '—'}</dd>
                <dt className="col-5">Admission no.</dt>
                <dd className="col-7">{data?.user?.studentProfile?.admissionNo || '—'}</dd>
              </dl>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Row className="g-3">
            <Col sm={6}><StatCard label="Homework" value={stats.total ?? 0} icon="📚" /></Col>
            <Col sm={6}><StatCard label="Sent" value={stats.done ?? 0} icon="✅" /></Col>
            <Col sm={6}><StatCard label="Checked" value={stats.graded ?? 0} icon="📝" /></Col>
            <Col sm={6}>
              <StatCard
                label="Percentage"
                value={typeof stats.percentage === 'number' ? `${stats.percentage}%` : '—'}
                icon="⭐"
              />
            </Col>
          </Row>
        </Col>
      </Row>
    </>
  );
}
