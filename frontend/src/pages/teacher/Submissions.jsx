import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router-dom';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDateTime,
} from '../../components/ui.jsx';

export default function TeacherSubmissions() {
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const assignmentId = params.get('assignmentId') || '';

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);
  if (search.trim()) query.set('search', search.trim());
  if (assignmentId) query.set('assignmentId', assignmentId);

  const { data, loading, error, reload } = useFetch(() => apiGet(`/submissions?${query.toString()}`), [page, status, search, assignmentId]);
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  return (
    <>
      <PageHeader
        title="Homework submissions"
        subtitle="Open a submission to read answers, download photographs and award marks."
      />
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control placeholder="Search student or assignment" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
            </Col>
            <Col md={3}>
              <Form.Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
                <option value="">All statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="LATE">Late</option>
                <option value="EVALUATED">Evaluated</option>
                <option value="RESUBMISSION_REQUESTED">Correction requested</option>
              </Form.Select>
            </Col>
            {assignmentId ? (
              <Col md={4} className="d-flex align-items-center">
                <span className="small text-muted me-2">Filtered by assignment #{assignmentId}</span>
                <Button size="sm" variant="outline-secondary" as={Link} to="/teacher/submissions">Clear</Button>
              </Col>
            ) : null}
          </Row>

          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No submissions in this queue"
              columns={[
                { label: 'Student', render: (row) => <span className="fw-semibold">{row.student?.fullName || row.studentName || '—'}</span> },
                { label: 'Assignment', render: (row) => row.assignment?.title || '—' },
                { label: 'Class', render: (row) => row.assignment?.classroom ? `${row.assignment.classroom.name} · ${row.assignment.classroom.section}` : '—' },
                { label: 'Submitted', render: (row) => <span className="small">{formatDateTime(row.submittedAt || row.createdAt)}</span> },
                { label: 'Late', render: (row) => (row.isLate ? <StatusPill status="LATE" /> : <span className="small text-muted">On time</span>) },
                { label: 'Marks', render: (row) => (row.obtainedMarks !== null && row.obtainedMarks !== undefined ? `${row.obtainedMarks} / ${row.assignment?.maxMarks ?? '—'}` : '—') },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: '',
                  render: (row) => <Button size="sm" variant="primary" as={Link} to={`/teacher/submissions/${row.id}`}>Open</Button>,
                },
              ]}
            />
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>
    </>
  );
}
