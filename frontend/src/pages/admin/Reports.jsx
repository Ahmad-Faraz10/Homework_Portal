import React, { useState } from 'react';
import { Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, StatCard, EmptyState } from '../../components/ui.jsx';

const label = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const pick = (row, keys, fallback = '—') => {
  for (const key of keys) {
    if (row?.[key] !== undefined && row?.[key] !== null) return row[key];
  }
  return fallback;
};

function Summary({ data }) {
  if (!data) return <EmptyState title="Select an option" hint="Choose a class or student to load the report." />;
  const entries = Object.entries(data).filter(([, value]) => typeof value === 'number' || typeof value === 'string').slice(0, 12);
  if (entries.length === 0) return <div className="small text-muted">No summary figures returned for this selection.</div>;
  return (
    <Row className="g-2">
      {entries.map(([key, value]) => (
        <Col sm={6} lg={4} key={key}>
          <div className="border rounded-3 p-2 h-100">
            <div className="text-muted small">{label(key)}</div>
            <div className="fw-semibold">{typeof value === 'number' ? Math.round(value * 100) / 100 : value}</div>
          </div>
        </Col>
      ))}
    </Row>
  );
}

export default function AdminReports() {
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');

  const { data: overview, error: overviewError, reload } = useFetch(() => apiGet('/reports/overview'));
  const { data: subjectData } = useFetch(() => apiGet('/admin/subject-performance'));
  const { data: teacherReport } = useFetch(() => apiGet('/reports/teachers'));
  const { data: classList } = useFetch(() => apiGet('/admin/classes?limit=100'));
  const { data: studentList } = useFetch(() => apiGet('/admin/students?limit=100'));
  const { data: classReport, loading: classLoading } = useFetch(
    () => (classId ? apiGet(`/reports/class/${classId}`) : Promise.resolve(null)),
    [classId]
  );
  const { data: studentReport, loading: studentLoading } = useFetch(
    () => (studentId ? apiGet(`/reports/student/${studentId}`) : Promise.resolve(null)),
    [studentId]
  );

  const subjectRows = subjectData?.subjects || subjectData?.subjectPerformance || [];
  const teacherRows = teacherReport?.teachers || teacherReport?.rows || [];
  const classrooms = classList?.classrooms || classList?.items || [];
  const students = studentList?.items || [];

  return (
    <>
      <PageHeader title="Reports" subtitle="Class, subject, teacher and student performance across the school." />
      <ErrorAlert message={overviewError} onRetry={reload} />

      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><StatCard label="Students" value={overview?.students ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Teachers" value={overview?.teachers ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Classrooms" value={overview?.classrooms ?? 0} /></Col>
        <Col sm={6} xl={3}><StatCard label="Submissions" value={overview?.submissions ?? 0} /></Col>
      </Row>

      <Row className="g-3">
        <Col lg={6}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Subject-wise performance</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={subjectRows}
                empty="No evaluation data yet"
                columns={[
                  { label: 'Subject', render: (row) => pick(row, ['subject', 'name', 'subjectName']) },
                  { label: 'Assignments', render: (row) => pick(row, ['assignments', 'assignmentCount', 'totalAssignments']) },
                  { label: 'Submissions', render: (row) => pick(row, ['submissions', 'submissionCount']) },
                  { label: 'Average %', render: (row) => pick(row, ['averagePercentage', 'percentage', 'average']) },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>
        <Col lg={6}>
          <Card className="h-100">
            <Card.Header className="bg-white fw-semibold">Teacher-wise report</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={teacherRows}
                empty="No teacher activity yet"
                columns={[
                  { label: 'Teacher', render: (row) => pick(row, ['teacher', 'teacherName', 'name']) },
                  { label: 'Assignments', render: (row) => pick(row, ['assignments', 'assignmentCount', 'totalAssignments']) },
                  { label: 'Evaluations', render: (row) => pick(row, ['evaluations', 'evaluated', 'published']) },
                  { label: 'Pending', render: (row) => pick(row, ['pending', 'pendingEvaluations']) },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Class-wise performance</Card.Header>
            <Card.Body>
              <Form.Select value={classId} onChange={(event) => setClassId(event.target.value)} className="mb-3">
                <option value="">Select a classroom</option>
                {classrooms.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>{classroom.name} · {classroom.section} ({classroom.academicSession?.name})</option>
                ))}
              </Form.Select>
              {classLoading ? <Loader /> : <Summary data={classReport} />}
            </Card.Body>
          </Card>
        </Col>
        <Col lg={6}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Student-wise academic report</Card.Header>
            <Card.Body>
              <Form.Select value={studentId} onChange={(event) => setStudentId(event.target.value)} className="mb-3">
                <option value="">Select a student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>{student.fullName} · {student.studentProfile?.admissionNo || ''}</option>
                ))}
              </Form.Select>
              {studentLoading ? <Loader /> : <Summary data={studentReport} />}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
