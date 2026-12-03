import React from 'react';
import { Card } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, DataTable, EmptyState } from '../../components/ui.jsx';

export default function StudentSubjects() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/classrooms'));
  const enrollments = data?.enrollments || [];

  const subjects = [];
  const seen = new Set();
  for (const enrollment of enrollments) {
    if (enrollment.status !== 'APPROVED') continue;
    for (const link of enrollment.classroom?.classSubjects || []) {
      if (!link.subject || seen.has(link.subject.id)) continue;
      seen.add(link.subject.id);
      subjects.push({
        ...link.subject,
        classroom: enrollment.classroom,
        teacher: link.teacher?.user?.fullName || enrollment.classroom?.teacher?.user?.fullName || '—',
      });
    }
  }

  return (
    <>
      <PageHeader title="My subjects" subtitle="Subjects taught in your approved classrooms." />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && !data ? <Loader /> : (
        <Card>
          <Card.Body className="p-0">
            {subjects.length === 0 ? (
              <div className="p-3"><EmptyState title="No subjects available yet" hint="Subjects appear once your classroom enrolment is approved." /></div>
            ) : (
              <DataTable
                rows={subjects}
                columns={[
                  { label: 'Subject', render: (row) => <span className="fw-semibold">{row.name}</span> },
                  { label: 'Code', render: (row) => row.code || '—' },
                  { label: 'Classroom', render: (row) => `${row.classroom?.name} · ${row.classroom?.section}` },
                  { label: 'Teacher', render: (row) => row.teacher },
                ]}
              />
            )}
          </Card.Body>
        </Card>
      )}
    </>
  );
}
