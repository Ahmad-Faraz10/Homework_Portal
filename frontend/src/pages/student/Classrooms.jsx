import React from 'react';
import { Alert, Card } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, DataTable, StatusPill } from '../../components/ui.jsx';

export default function StudentClassrooms() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/classrooms'));
  const enrollments = data?.enrollments || [];
  const pending = enrollments.filter((item) => item.status === 'PENDING');

  return (
    <>
      <PageHeader title="My classrooms" subtitle="Classrooms you are enrolled in and their subject teachers." />
      <ErrorAlert message={error} onRetry={reload} />
      {pending.length > 0 && (
        <Alert variant="warning" className="small">
          {pending.length} enrolment {pending.length === 1 ? 'is' : 'are'} awaiting teacher approval. Assignments stay locked until approved.
        </Alert>
      )}
      {loading && !data ? <Loader /> : (
        <Card>
          <Card.Body className="p-0">
            <DataTable
              rows={enrollments}
              empty="You are not enrolled in any classroom yet"
              columns={[
                { label: 'Classroom', render: (row) => <span className="fw-semibold">{row.classroom?.name} · {row.classroom?.section}</span> },
                { label: 'Session', render: (row) => row.classroom?.academicSession?.name || '—' },
                { label: 'Class teacher', render: (row) => row.classroom?.teacher?.user?.fullName || '—' },
                {
                  label: 'Subjects',
                  render: (row) => (row.classroom?.classSubjects || [])
                    .map((link) => link.subject?.name)
                    .filter(Boolean)
                    .join(', ') || '—',
                },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
              ]}
            />
          </Card.Body>
        </Card>
      )}
    </>
  );
}
