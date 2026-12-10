import React from 'react';
import { Card, Col, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { DataTable, ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate } from '../../components/ui.jsx';

export default function StudentMarks() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/results'), []);
  const summary = data?.summary || {};

  return (
    <>
      <PageHeader title="My marks" subtitle={data?.className ? `Class: ${data.className}` : 'Marks your teacher has checked.'} />
      <ErrorAlert message={error} onRetry={reload} />

      <Row className="g-3 mb-4">
        <Col sm={4}><StatCard label="Checked homework" value={summary.graded ?? 0} icon="✅" /></Col>
        <Col sm={4}><StatCard label="Marks" value={`${summary.obtained ?? 0} / ${summary.possible ?? 0}`} icon="📝" /></Col>
        <Col sm={4}>
          <StatCard
            label="Percentage"
            value={typeof summary.percentage === 'number' ? `${summary.percentage}%` : '—'}
            icon="⭐"
            hint="Only checked homework is counted"
          />
        </Col>
      </Row>

      {loading && <Loader />}

      {data && (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <DataTable
              rows={data.results}
              empty="No marks yet. Send your homework and your teacher will check it."
              columns={[
                { label: 'Homework', render: (row) => <span className="fw-semibold wrap-title d-inline-block">{row.title}</span> },
                { label: 'Subject', render: (row) => row.subject },
                { label: 'Sent', render: (row) => formatDate(row.submittedAt) },
                { label: 'Marks', render: (row) => `${row.marks} / ${row.maxMarks}` },
                { label: 'Teacher said', render: (row) => <span className="wrap-title d-inline-block">{row.comment || '—'}</span> },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
              ]}
            />
          </Card.Body>
        </Card>
      )}
    </>
  );
}
