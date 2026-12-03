import React, { useState } from 'react';
import { Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { apiGet, downloadFile } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, EmptyState, formatDateTime,
} from '../../components/ui.jsx';

export default function StudentAssignments() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('');

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) query.set('search', search.trim());
  if (submissionStatus) query.set('submissionStatus', submissionStatus);

  const { data, loading, error, reload } = useFetch(() => apiGet(`/assignments?${query.toString()}`), [page, search, submissionStatus]);
  const { data: classroomData } = useFetch(() => apiGet('/students/classrooms'));
  const [subjectId, setSubjectId] = useState('');

  const rows = (data?.items || []).filter((row) => (subjectId ? String(row.subjectId) === subjectId : true));
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  const subjects = [];
  const seen = new Set();
  for (const enrollment of classroomData?.enrollments || []) {
    for (const link of enrollment.classroom?.classSubjects || []) {
      if (link.subject && !seen.has(link.subject.id)) {
        seen.add(link.subject.id);
        subjects.push(link.subject);
      }
    }
  }

  return (
    <>
      <PageHeader title="My homework" subtitle="All assignments published for your approved classrooms." />
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={4}>
              <Form.Control placeholder="Search homework" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
            </Col>
            <Col md={3}>
              <Form.Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">All subjects</option>
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Select value={submissionStatus} onChange={(e) => { setPage(1); setSubmissionStatus(e.target.value); }}>
                <option value="">All submission states</option>
                <option value="PENDING">Pending</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="LATE">Late</option>
                <option value="REVIEWED">Reviewed</option>
                <option value="RESUBMISSION_REQUESTED">Correction requested</option>
              </Form.Select>
            </Col>
          </Row>

          {loading && !data ? <Loader /> : rows.length === 0 ? (
            <EmptyState title="No homework yet" hint="Homework appears here once your classroom teacher publishes it." />
          ) : (
            <Row className="g-3">
              {rows.map((row) => (
                <Col md={6} xl={4} key={row.id}>
                  <Card className="h-100 assignment-card">
                    <Card.Body className="d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                        <span className="small text-muted">{row.subject?.name} · {row.classroom?.name} {row.classroom?.section}</span>
                        <StatusPill status={row.submissionStatus} />
                      </div>
                      <h6 className="fw-bold mb-1">{row.title}</h6>
                      <div className="small text-muted mb-2">Due {formatDateTime(row.dueDate)} · {row.maxMarks} marks</div>
                      <div className="small mb-3 flex-grow-1" style={{ whiteSpace: 'pre-wrap' }}>
                        {(row.instructions || '').slice(0, 140)}{(row.instructions || '').length > 140 ? '…' : ''}
                      </div>
                      {(row.attachments || []).length > 0 && (
                        <div className="small mb-2">
                          {row.attachments.map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              className="btn btn-link p-0 me-2 small"
                              onClick={() => downloadFile(`/files/assignment/${file.id}`, file.fileName)}
                            >
                              {file.fileName}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="d-flex gap-2 mt-auto">
                        <Button size="sm" variant="primary" as={Link} to={`/student/assignments/${row.id}/submit`}>
                          {row.mySubmission ? 'View / resubmit' : 'Open homework'}
                        </Button>
                        {row.mySubmission?.isLate ? <span className="pill pill-red align-self-center">late</span> : null}
                      </div>
                    </Card.Body>
                  </Card>
                </Col>
              ))}
            </Row>
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>
    </>
  );
}
