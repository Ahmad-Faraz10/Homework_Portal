import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { apiGet, apiPut, downloadFile } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function TeacherEvaluate() {
  const { id } = useParams();
  const { data, loading, error, reload } = useFetch(() => apiGet(`/submissions/${id}`), [id]);
  const { data: evaluationData, reload: reloadEvaluation } = useFetch(() => apiGet(`/evaluations/${id}`), [id]);
  const [marks, setMarks] = useState('');
  const [comments, setComments] = useState('');
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const submission = data?.submission || data;
  const evaluation = evaluationData?.evaluation || evaluationData;
  const assignment = submission?.assignment;
  const attempts = submission?.attempts || [];
  const latest = attempts[0] || null;
  const files = latest?.files || submission?.files || [];

  useEffect(() => {
    if (evaluation && (evaluation.marks !== undefined || evaluation.comments)) {
      setMarks(evaluation.marks ?? '');
      setComments(evaluation.comments || '');
    }
  }, [evaluation]);

  const save = async (options) => {
    setBusy(true);
    setFlash(null);
    try {
      const payload = { comments: comments || undefined, ...options };
      if (marks !== '' && marks !== null) payload.marks = Number(marks);
      if (payload.marks !== undefined && assignment?.maxMarks && payload.marks > assignment.maxMarks) {
        throw new Error(`Marks cannot exceed the maximum of ${assignment.maxMarks}`);
      }
      const res = await apiPut(`/evaluations/${id}`, payload);
      setFlash({ type: 'success', message: res.message || 'Evaluation saved' });
      reloadEvaluation();
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Evaluate homework"
        subtitle="Read the answers, check the uploaded photographs and publish marks."
        actions={<Button as={Link} to="/teacher/submissions" variant="outline-secondary">Back to queue</Button>}
      />
      <ErrorAlert message={error} onRetry={reload} />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      {loading && !data ? <Loader label="Loading submission…" /> : !submission ? null : (
        <Row className="g-3">
          <Col lg={7}>
            <Card>
              <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                <span className="fw-semibold">{assignment?.title || 'Submission'}</span>
                <StatusPill status={submission.status} />
              </Card.Header>
              <Card.Body>
                <Row className="g-2 mb-3 small">
                  <Col sm={6}><span className="text-muted">Student</span><div className="fw-semibold">{submission.student?.fullName || '—'}</div></Col>
                  <Col sm={3}><span className="text-muted">Class</span><div>{assignment?.classroom ? `${assignment.classroom.name} · ${assignment.classroom.section}` : '—'}</div></Col>
                  <Col sm={3}><span className="text-muted">Max marks</span><div>{assignment?.maxMarks ?? '—'}</div></Col>
                  <Col sm={6}><span className="text-muted">Submitted</span><div>{formatDateTime(submission.submittedAt || submission.createdAt)}</div></Col>
                  <Col sm={6}><span className="text-muted">Late</span><div>{submission.isLate ? 'Yes' : 'No'}</div></Col>
                </Row>

                <h6 className="fw-semibold">Written answer</h6>
                <div className="border rounded-3 p-3 bg-light small" style={{ whiteSpace: 'pre-wrap' }}>
                  {latest?.answerText || submission.answerText || 'No written answer provided.'}
                </div>

                <h6 className="fw-semibold mt-3">Uploaded files</h6>
                {files.length === 0 ? <div className="small text-muted">No photographs or documents uploaded.</div> : (
                  <ul className="list-unstyled small mb-0">
                    {files.map((file) => (
                      <li key={file.id} className="d-flex justify-content-between border-bottom py-1">
                        <button
                          type="button"
                          className="btn btn-link p-0 small"
                          onClick={() => downloadFile(`/files/submission/${file.id}`, file.fileName)}
                        >
                          {file.fileName}
                        </button>
                        <span className="text-muted">{file.mimeType || ''}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {attempts.length > 1 && (
                  <>
                    <h6 className="fw-semibold mt-3">Submission history</h6>
                    <ul className="list-unstyled small mb-0">
                      {attempts.map((attempt, index) => (
                        <li key={attempt.id || index} className="border-bottom py-1">
                          Attempt {attempts.length - index} · {formatDateTime(attempt.submittedAt || attempt.createdAt)}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card.Body>
            </Card>
          </Col>

          <Col lg={5}>
            <Card>
              <Card.Header className="bg-white fw-semibold">Award marks</Card.Header>
              <Card.Body>
                {evaluation?.publishedAt ? (
                  <Alert variant="success" className="small">
                    Published on {formatDateTime(evaluation.publishedAt)}
                  </Alert>
                ) : null}
                <Form onSubmit={(event) => { event.preventDefault(); save({ publish: true }); }} className="d-grid gap-3">
                  <div>
                    <Form.Label className="small">Marks obtained</Form.Label>
                    <Form.Control
                      type="number"
                      min={0}
                      max={assignment?.maxMarks || 1000}
                      value={marks}
                      onChange={(e) => setMarks(e.target.value)}
                      placeholder={`0 – ${assignment?.maxMarks ?? 1000}`}
                    />
                  </div>
                  <div>
                    <Form.Label className="small">Teacher comments</Form.Label>
                    <Form.Control as="textarea" rows={4} maxLength={4000} value={comments} onChange={(e) => setComments(e.target.value)} />
                  </div>
                  <div className="d-grid gap-2">
                    <Button type="submit" disabled={busy || marks === ''}>{busy ? 'Saving…' : 'Publish marks'}</Button>
                    <Button type="button" variant="outline-primary" disabled={busy} onClick={() => save({ publish: false })}>Save draft</Button>
                    <Button type="button" variant="outline-warning" disabled={busy} onClick={() => save({ requestCorrection: true, publish: false })}>
                      Request correction
                    </Button>
                  </div>
                  <div className="small text-muted">
                    Drafts stay private. Published marks appear in the student's results immediately.
                  </div>
                </Form>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </>
  );
}
