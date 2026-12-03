import React, { useState } from 'react';
import { Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function AdminAssignments() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) query.set('search', search.trim());
  if (status) query.set('status', status);

  const { data, loading, error, reload } = useFetch(() => apiGet(`/admin/assignments?${query.toString()}`), [page, search, status]);
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  return (
    <>
      <PageHeader title="Teacher assignments" subtitle="Every homework published across the school." />
      <ErrorAlert message={error} onRetry={reload} />
      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control placeholder="Search by title" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
            </Col>
            <Col md={3}>
              <Form.Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
                <option value="">All statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="CLOSED">Closed</option>
              </Form.Select>
            </Col>
          </Row>
          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No assignments published yet"
              columns={[
                { label: 'Title', render: (row) => <span className="fw-semibold">{row.title}</span> },
                { label: 'Class', render: (row) => row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : '—' },
                { label: 'Subject', render: (row) => row.subject?.name || '—' },
                { label: 'Teacher', render: (row) => row.teacher?.fullName || '—' },
                { label: 'Marks', render: (row) => row.maxMarks },
                { label: 'Due', render: (row) => <span className="small">{formatDateTime(row.dueDate)}</span> },
                { label: 'Submissions', render: (row) => row._count?.submissions ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
              ]}
            />
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>
    </>
  );
}
