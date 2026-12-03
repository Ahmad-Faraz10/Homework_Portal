import React, { useState } from 'react';
import { Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, StatCard, formatDateTime, formatDate } from '../../components/ui.jsx';

export default function StudentResults() {
  const [sessionId, setSessionId] = useState('');
  const { data: sessionData } = useFetch(() => apiGet('/students/sessions'));
  const query = sessionId ? `?academicSessionId=${sessionId}` : '';
  const { data, loading, error, reload } = useFetch(() => apiGet(`/students/results${query}`), [sessionId]);

  const sessions = sessionData?.sessions || [];
  const results = data?.results || [];
  const totalObtained = results.reduce((sum, row) => sum + (row.obtainedMarks || 0), 0);
  const totalMax = results.reduce((sum, row) => sum + (row.maxMarks || 0), 0);
  const percentage = totalMax ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;

  return (
    <>
      <PageHeader
        title="My results"
        subtitle="Only marks published by your teachers are shown."
        actions={
          <Form.Select value={sessionId} onChange={(event) => setSessionId(event.target.value)} style={{ minWidth: 220 }}>
            <option value="">All academic sessions</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>{session.name}</option>
            ))}
          </Form.Select>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />

      <Row className="g-3 mb-4">
        <Col sm={6} xl={4}><StatCard label="Evaluated assignments" value={results.length} /></Col>
        <Col sm={6} xl={4}><StatCard label="Total marks" value={`${totalObtained} / ${totalMax}`} /></Col>
        <Col sm={6} xl={4}><StatCard label="Overall percentage" value={`${percentage}%`} /></Col>
      </Row>

      {loading && !data ? <Loader /> : (
        <Card>
          <Card.Body className="p-0">
            <DataTable
              rows={results}
              empty="No published results yet"
              columns={[
                { label: 'Assignment', render: (row) => <span className="fw-semibold">{row.assignmentTitle}</span> },
                { label: 'Subject', render: (row) => row.subject },
                { label: 'Session', render: (row) => row.academicSession || '—' },
                { label: 'Submitted', render: (row) => <span className="small">{formatDate(row.submittedAt)}</span> },
                { label: 'Marks', render: (row) => <span className="fw-semibold">{row.obtainedMarks} / {row.maxMarks}</span> },
                {
                  label: 'Percentage',
                  render: (row) => `${Math.round(((row.obtainedMarks || 0) / (row.maxMarks || 1)) * 10000) / 100}%`,
                },
                { label: 'Teacher comment', render: (row) => <span className="small">{row.comments || '—'}</span> },
                { label: 'Published', render: (row) => <span className="small">{formatDateTime(row.evaluatedAt)}</span> },
              ]}
            />
          </Card.Body>
        </Card>
      )}
    </>
  );
}
