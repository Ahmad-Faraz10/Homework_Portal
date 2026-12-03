import React from 'react';
import { Link } from 'react-router-dom';
import { Card, Col, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { DataTable, ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate } from '../../components/ui.jsx';

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/overview'), []);
  const stats = data?.stats || {};

  return (
    <>
      <PageHeader
        title="School dashboard"
        subtitle="Who is in the school and what has been handed in."
        actions={<Link className="btn btn-outline-primary btn-sm" to="/admin/teachers">Manage teachers</Link>}
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      {data && (
        <>
          <Row className="g-3 mb-4">
            <Col sm={6} lg={3}><StatCard label="Students" value={stats.students ?? 0} icon="🎒" /></Col>
            <Col sm={6} lg={3}><StatCard label="Teachers" value={stats.teachers ?? 0} icon="🧑‍🏫" /></Col>
            <Col sm={6} lg={3}><StatCard label="Homework" value={stats.homework ?? 0} icon="📚" /></Col>
            <Col sm={6} lg={3}><StatCard label="Answers checked" value={stats.graded ?? 0} icon="✅" hint={`${stats.submissions ?? 0} answers received`} /></Col>
          </Row>

          <Row className="g-3">
            <Col lg={6}>
              <Card className="border-0 shadow-sm h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h2 className="h6 fw-semibold mb-0">Newest students</h2>
                    <Link to="/admin/students" className="small">See all</Link>
                  </div>
                  <DataTable
                    rows={data.recentStudents}
                    empty="No students have registered yet"
                    columns={[
                      { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                      { label: 'Class', render: (row) => row.className || '—' },
                      { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                      { label: 'Joined', render: (row) => formatDate(row.joinedAt) },
                    ]}
                  />
                </Card.Body>
              </Card>
            </Col>
            <Col lg={6}>
              <Card className="border-0 shadow-sm h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h2 className="h6 fw-semibold mb-0">Newest teachers</h2>
                    <Link to="/admin/teachers" className="small">See all</Link>
                  </div>
                  <DataTable
                    rows={data.recentTeachers}
                    empty="No teachers have joined yet"
                    columns={[
                      { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                      { label: 'Employee ID', render: (row) => row.employeeId || '—' },
                      { label: 'Homework given', render: (row) => row.homeworkCount ?? 0 },
                      { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                    ]}
                  />
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </>
      )}
    </>
  );
}
