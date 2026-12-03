import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { apiDelete, apiGet, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDateTime,
} from '../../components/ui.jsx';

export default function TeacherAssignments() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [flash, setFlash] = useState(null);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);
  if (search.trim()) query.set('search', search.trim());

  const { data, loading, error, reload } = useFetch(() => apiGet(`/assignments?${query.toString()}`), [page, status, search]);
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  const action = async (row, kind) => {
    try {
      if (kind === 'publish') await apiPost(`/assignments/${row.id}/publish`, {});
      if (kind === 'close') await apiPost(`/assignments/${row.id}/close`, {});
      if (kind === 'delete') {
        if (!window.confirm(`Delete “${row.title}”? This cannot be undone.`)) return;
        await apiDelete(`/assignments/${row.id}`);
      }
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Publish, edit and close homework for your classrooms."
        actions={<Button as={Link} to="/teacher/assignments/new" variant="primary">Create assignment</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control placeholder="Search assignment title" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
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
              empty="No assignments yet — create your first homework"
              columns={[
                { label: 'Title', render: (row) => <span className="fw-semibold">{row.title}</span> },
                { label: 'Class', render: (row) => row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : '—' },
                { label: 'Subject', render: (row) => row.subject?.name || '—' },
                { label: 'Marks', render: (row) => row.maxMarks },
                { label: 'Due', render: (row) => <span className="small">{formatDateTime(row.dueDate)}</span> },
                { label: 'Submissions', render: (row) => row._count?.submissions ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: 'Actions',
                  render: (row) => (
                    <div className="d-flex flex-wrap gap-1">
                      <Button size="sm" variant="outline-secondary" as={Link} to={`/teacher/submissions?assignmentId=${row.id}`}>Submissions</Button>
                      {row.status !== 'CLOSED' ? (
                        <Button size="sm" variant="outline-primary" as={Link} to={`/teacher/assignments/${row.id}/edit`}>Edit</Button>
                      ) : null}
                      {row.status === 'DRAFT' ? (
                        <Button size="sm" variant="success" onClick={() => action(row, 'publish')}>Publish</Button>
                      ) : null}
                      {row.status === 'PUBLISHED' ? (
                        <Button size="sm" variant="outline-warning" onClick={() => action(row, 'close')}>Close</Button>
                      ) : null}
                      {row.status === 'DRAFT' ? (
                        <Button size="sm" variant="outline-danger" onClick={() => action(row, 'delete')}>Delete</Button>
                      ) : null}
                    </div>
                  ),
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
