import React, { useState } from 'react';
import { Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatCard, EmptyState, DataTable } from '../../components/ui.jsx';
import { Bar, Line, Doughnut, BLUE, BLUE_SOFT, TEAL, AMBER, RED } from '../../components/charts.jsx';

export default function StudentPerformance() {
  const [sessionId, setSessionId] = useState('');
  const { data: sessionData } = useFetch(() => apiGet('/students/sessions'));
  const query = sessionId ? `?academicSessionId=${sessionId}` : '';
  const { data, loading, error, reload } = useFetch(() => apiGet(`/students/performance${query}`), [sessionId]);

  const sessions = sessionData?.sessions || [];
  const marks = data?.marks || {};
  const totals = data?.totals || {};
  const completion = data?.completion || {};
  const subjectWise = data?.subjectWise || [];
  const monthly = data?.monthly || [];

  return (
    <>
      <PageHeader
        title="Performance report"
        subtitle="Calculated from published evaluations only; pending homework never counts as zero."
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

      {loading && !data ? <Loader /> : (
        <>
          <Row className="g-3 mb-4">
            <Col sm={6} xl={3}><StatCard label="Overall percentage" value={`${marks.percentage ?? 0}%`} /></Col>
            <Col sm={6} xl={3}><StatCard label="Marks obtained" value={`${marks.obtained ?? 0} / ${marks.evaluatedMax ?? 0}`} /></Col>
            <Col sm={6} xl={3}><StatCard label="Completion" value={`${completion.percentage ?? 0}%`} hint={`${totals.submitted ?? 0} of ${totals.assignments ?? 0} submitted`} /></Col>
            <Col sm={6} xl={3}><StatCard label="Pending homework" value={totals.pending ?? 0} hint={`${totals.late ?? 0} late`} /></Col>
          </Row>

          <Row className="g-3 mb-3">
            <Col lg={4}>
              <Card className="h-100">
                <Card.Header className="bg-white fw-semibold">Overall score</Card.Header>
                <Card.Body>
                  {marks.evaluatedMax ? (
                    <div style={{ height: 250 }}>
                      <Doughnut
                        data={{
                          labels: ['Obtained', 'Remaining'],
                          datasets: [{
                            data: [marks.obtained || 0, Math.max((marks.evaluatedMax || 0) - (marks.obtained || 0), 0)],
                            backgroundColor: [BLUE, '#e6edf7'],
                            borderWidth: 0,
                          }],
                        }}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          cutout: '68%',
                          plugins: { legend: { position: 'bottom' } },
                        }}
                      />
                    </div>
                  ) : <EmptyState title="No published marks yet" />}
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="h-100">
                <Card.Header className="bg-white fw-semibold">Subject-wise marks</Card.Header>
                <Card.Body>
                  {subjectWise.length === 0 ? <EmptyState title="No subject data yet" /> : (
                    <div style={{ height: 250 }}>
                      <Bar
                        data={{
                          labels: subjectWise.map((row) => row.subject),
                          datasets: [
                            {
                              label: 'Obtained',
                              data: subjectWise.map((row) => row.obtained),
                              backgroundColor: BLUE,
                              borderRadius: 5,
                            },
                            {
                              label: 'Maximum',
                              data: subjectWise.map((row) => row.max),
                              backgroundColor: BLUE_SOFT,
                              borderRadius: 5,
                            },
                          ],
                        }}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: { y: { beginAtZero: true } },
                          plugins: { legend: { position: 'bottom' } },
                        }}
                      />
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Row className="g-3 mb-3">
            <Col lg={7}>
              <Card className="h-100">
                <Card.Header className="bg-white fw-semibold">Monthly performance</Card.Header>
                <Card.Body>
                  {monthly.length === 0 ? <EmptyState title="No monthly data yet" /> : (
                    <div style={{ height: 250 }}>
                      <Line
                        data={{
                          labels: monthly.map((row) => row.month),
                          datasets: [{
                            label: 'Percentage',
                            data: monthly.map((row) => row.percentage),
                            borderColor: TEAL,
                            backgroundColor: 'rgba(14, 159, 142, 0.15)',
                            fill: true,
                            tension: 0.35,
                          }],
                        }}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (v) => `${v}%` } } },
                          plugins: { legend: { display: false } },
                        }}
                      />
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>

            <Col lg={5}>
              <Card className="h-100">
                <Card.Header className="bg-white fw-semibold">Assignment completion</Card.Header>
                <Card.Body>
                  <div style={{ height: 250 }}>
                    <Doughnut
                      data={{
                        labels: ['Submitted', 'Pending'],
                        datasets: [{
                          data: [totals.submitted || 0, totals.pending || 0],
                          backgroundColor: [TEAL, AMBER],
                          borderWidth: 0,
                        }],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '62%',
                        plugins: { legend: { position: 'bottom' } },
                      }}
                    />
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Card>
            <Card.Header className="bg-white fw-semibold">Subject breakdown</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={subjectWise}
                empty="No subject results yet"
                columns={[
                  { label: 'Subject', render: (row) => <span className="fw-semibold">{row.subject}</span> },
                  { label: 'Obtained', render: (row) => row.obtained },
                  { label: 'Maximum', render: (row) => row.max },
                  { label: 'Percentage', render: (row) => `${row.percentage}%` },
                  { label: 'Evaluations', render: (row) => row.assignments ?? '—' },
                ]}
              />
            </Card.Body>
          </Card>
        </>
      )}
    </>
  );
}
