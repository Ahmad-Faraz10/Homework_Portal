import React from 'react';
import { Link } from 'react-router-dom';
import { Card, Col, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { DataTable, ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate } from '../../components/ui.jsx';

export default function TeacherDashboard() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/homework'), []);
  const stats = data?.stats || {};

  return (
    <>
      <PageHeader
        title="My homework"
        subtitle="Everything you have sent to your classes."
        actions={<Link to="/teacher/new" className="btn btn-primary btn-sm">＋ Give homework</Link>}
      />
      <ErrorAlert message={error} onRetry={reload} />

      <Row className="g-3 mb-4">
        <Col sm={6} lg={3}><StatCard label="Homework given" value={stats.homework ?? 0} icon="📚" /></Col>
        <Col sm={6} lg={3}><StatCard label="Students" value={stats.students ?? 0} icon="🎒" /></Col>
        <Col sm={6} lg={3}><StatCard label="Answers received" value={stats.submitted ?? 0} icon="📥" /></Col>
        <Col sm={6} lg={3}><StatCard label="Waiting to check" value={stats.toGrade ?? 0} icon="✍️" /></Col>
      </Row>

      {loading && <Loader />}

      {data && (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <DataTable
              rows={data.homeworks}
              empty="You have not given any homework yet"
              columns={[
                {
                  label: 'Homework',
                  render: (row) => (
                    <Link to={`/teacher/homework/${row.id}`} className="fw-semibold text-decoration-none">{row.title}</Link>
                  ),
                },
                { label: 'Class', render: (row) => row.className },
                { label: 'Subject', render: (row) => row.subject },
                { label: 'Last date', render: (row) => formatDate(row.dueDate) },
                { label: 'Answers', render: (row) => `${row.submittedCount ?? 0} / ${row.totalStudents ?? 0}` },
                { label: 'To check', render: (row) => row.waitingCount ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: '',
                  render: (row) => (
                    <div className="text-end">
                      <Link to={`/teacher/homework/${row.id}`} className="btn btn-sm btn-outline-primary">Open</Link>
                    </div>
                  ),
                },
              ]}
            />
          </Card.Body>
        </Card>
      )}
    </>
  );
}
