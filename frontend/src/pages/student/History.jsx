import React, { useState } from 'react';
import { Button, Card } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function StudentHistory() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useFetch(() => apiGet(`/submissions/my?page=${page}&limit=10`), [page]);
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  return (
    <>
      <PageHeader title="Submission history" subtitle="Every attempt you have made, including previous sessions." />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && !data ? <Loader /> : (
        <Card>
          <Card.Body className="p-0">
            <DataTable
              rows={rows}
              empty="You have not submitted any homework yet"
              columns={[
                { label: 'Assignment', render: (row) => <span className="fw-semibold">{row.assignment?.title}</span> },
                { label: 'Subject', render: (row) => row.assignment?.subject?.name || '—' },
                { label: 'Class', render: (row) => row.assignment?.classroom ? `${row.assignment.classroom.name} · ${row.assignment.classroom.section}` : '—' },
                { label: 'Submitted', render: (row) => <span className="small">{formatDateTime(row.submittedAt)}</span> },
                { label: 'Attempts', render: (row) => row.attemptCount ?? (row.attempts || []).length },
                {
                  label: 'Marks',
                  render: (row) => {
                    const published = (row.attempts || []).find((attempt) => attempt.evaluation);
                    if (!published) return <span className="small text-muted">Not published</span>;
                    return `${published.evaluation.marks} / ${row.assignment?.maxMarks ?? '—'}`;
                  },
                },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: '',
                  render: (row) => (
                    <Button size="sm" variant="outline-primary" as={Link} to={`/student/assignments/${row.assignmentId}/submit`}>View</Button>
                  ),
                },
              ]}
            />
          </Card.Body>
        </Card>
      )}
      <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
    </>
  );
}
