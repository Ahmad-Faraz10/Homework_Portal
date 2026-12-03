import React from 'react';
import { Card } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, DataTable, EmptyState } from '../../components/ui.jsx';

export default function TeacherSubjects() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/profile'));
  const subjects = data?.subjects || [];

  return (
    <>
      <PageHeader title="My subjects" subtitle="Subjects you may publish homework for, by classroom." />
      <ErrorAlert message={error} onRetry={reload} />
      <Card>
        <Card.Body>
          {loading && !data ? <Loader /> : subjects.length === 0 ? (
            <EmptyState title="No subject assigned" hint="The administrator assigns subjects to teachers." />
          ) : (
            <DataTable
              rows={subjects}
              empty="No subject assigned"
              columns={[
                { label: 'Subject', render: (row) => <span className="fw-semibold">{row.subject?.name || row.name || '—'}</span> },
                { label: 'Code', render: (row) => row.subject?.code || row.code || '—' },
                { label: 'Classroom', render: (row) => (row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : row.classSubject?.classroom ? `${row.classSubject.classroom.name} · ${row.classSubject.classroom.section}` : '—') },
                { label: 'Session', render: (row) => row.classroom?.academicSession?.name || row.classSubject?.classroom?.academicSession?.name || '—' },
              ]}
            />
          )}
        </Card.Body>
      </Card>
    </>
  );
}
