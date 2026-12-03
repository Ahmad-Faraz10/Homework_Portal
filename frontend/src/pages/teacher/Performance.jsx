import React, { useState } from 'react';
import { Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, StatCard, EmptyState } from '../../components/ui.jsx';

export default function TeacherPerformance() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/reports'));
  const { data: enrollmentData } = useFetch(() => apiGet('/teachers/enrollments?status=APPROVED'));
  const [studentId, setStudentId] = useState('');
  const { data: studentReport, loading: studentLoading } = useFetch(
    () => (studentId ? apiGet(`/teachers/students/${studentId}/performance`) : Promise.resolve(null)),
    [studentId]
  );

  const classRows = data?.classPerformance || [];
  const subjectRows = data?.subjectPerformance || [];
  const completion = data?.completion || {};
  const lateSubmissions = data?.lateSubmissions ?? 0;
  const pendingEvaluations = data?.pendingEvaluations ?? 0;
  const enrollments = enrollmentData?.enrollments || [];
  const seen = new Set();
  const students = enrollments
    .map((enrollment) => enrollment.student)
    .filter((student) => student && !seen.has(student.id) && seen.add(student.id));

  const summaryEntries = studentReport
    ? Object.entries(studentReport).filter(([, value]) => typeof value === 'number' || typeof value === 'string').slice(0, 10)
    : [];

  return (
    <>
      <PageHeader title="Student performance" subtitle="Completion, late work and marks across your classrooms." />
      <ErrorAlert message={error} onRetry={reload} />

      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><StatCard label="Late submissions" value={lateSubmissions} /></Col>
        <Col sm={6} xl={3}><StatCard label="Pending evaluations" value={pendingEvaluations} /></Col>
        <Col sm={6} xl={3}><StatCard label="Completion rate" value={completion.rate ?? completion.percentage ?? '—'} /></Col>
        <Col sm={6} xl={3}><StatCard label="Submitted" value={completion.submitted ?? completion.total ?? 0} /></Col>
      </Row>

      <Row className="g-3">
        <Col lg={6}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Class performance</Card.Header>
            <Card.Body className="p-0">
              {loading && !data ? <Loader /> : (
                <DataTable
                  rows={classRows}
                  empty="No classroom data yet"
                  columns={[
                    { label: 'Classroom', render: (row) => row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : row.name || '—' },
                    { label: 'Students', render: (row) => row.students ?? row._count?.enrollments ?? '—' },
                    { label: 'Average %', render: (row) => row.averagePercentage ?? row.percentage ?? '—' },
                  ]}
                />
              )}
            </Card.Body>
          </Card>
        </Col>
        <Col lg={6}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Subject performance</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={subjectRows}
                empty="No subject data yet"
                columns={[
                  { label: 'Subject', render: (row) => row.subject?.name || row.name || '—' },
                  { label: 'Evaluations', render: (row) => row.evaluations ?? row.count ?? '—' },
                  { label: 'Average %', render: (row) => row.averagePercentage ?? row.percentage ?? '—' },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Individual student report</Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={5}>
                  <Form.Select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
                    <option value="">Select a student</option>
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>{student.fullName}</option>
                    ))}
                  </Form.Select>
                </Col>
                <Col md={7}>
                  {studentLoading ? <Loader /> : studentId && summaryEntries.length > 0 ? (
                    <Row className="g-2">
                      {summaryEntries.map(([key, value]) => (
                        <Col sm={6} key={key}>
                          <div className="border rounded-3 p-2">
                            <div className="text-muted small">{key.replace(/([A-Z])/g, ' $1')}</div>
                            <div className="fw-semibold">{typeof value === 'number' ? Math.round(value * 100) / 100 : value}</div>
                          </div>
                        </Col>
                      ))}
                    </Row>
                  ) : (
                    <EmptyState title="Select a student" hint="Approved students from your classrooms appear here." />
                  )}
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
