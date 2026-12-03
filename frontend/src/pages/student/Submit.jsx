import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, ListGroup, Row } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { apiGet, apiPost, downloadFile } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatusPill, formatDateTime, EmptyState } from '../../components/ui.jsx';

export default function StudentSubmit() {
  const { id } = useParams();
  const { data, loading, error, reload } = useFetch(() => apiGet(`/assignments/${id}`), [id]);
  const [answerText, setAnswerText] = useState('');
  const [files, setFiles] = useState([]);
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const assignment = data?.assignment;
  const mySubmission = data?.mySubmission;
  const canSubmit = Boolean(data?.canSubmit);

  const pickFiles = (event) => {
    const selected = Array.from(event.target.files || []);
    setFiles(selected);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFlash(null);
    try {
      const fd = new FormData();
      fd.append('assignmentId', id);
      if (answerText.trim()) fd.append('answerText', answerText.trim());
      files.forEach((file) => fd.append('files', file));
      const res = await apiPost('/submissions', fd);
      setFlash({ type: res.data?.isLate ? 'warning' : 'success', message: res.message || 'Homework submitted' });
      setAnswerText('');
      setFiles([]);
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Loader label="Loading homework…" />;
  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!assignment) return null;

  return (
    <>
      <PageHeader
        title={assignment.title}
        subtitle={`${assignment.subject?.name || ''} · ${assignment.classroom?.name || ''} ${assignment.classroom?.section || ''}`}
        actions={<Button as={Link} to="/student/assignments" variant="outline-secondary">Back to homework</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}

      <Row className="g-3">
        <Col lg={7}>
          <Card className="mb-3">
            <Card.Header className="bg-white d-flex justify-content-between">
              <span className="fw-semibold">Instructions</span>
              <span className="small text-muted">Due {formatDateTime(assignment.dueDate)}</span>
            </Card.Header>
            <Card.Body>
              <div className="small mb-3" style={{ whiteSpace: 'pre-wrap' }}>{assignment.instructions}</div>
              <Row className="g-2 small mb-3">
                <Col xs={6}><span className="text-muted">Maximum marks</span><div className="fw-semibold">{assignment.maxMarks}</div></Col>
                <Col xs={6}><span className="text-muted">Teacher</span><div>{assignment.teacherName || assignment.teacher?.user?.fullName || '—'}</div></Col>
                <Col xs={6}><span className="text-muted">Late submissions</span><div>{assignment.allowLate ? 'Allowed' : 'Not allowed'}</div></Col>
                <Col xs={6}><span className="text-muted">Resubmission</span><div>{assignment.allowResubmission ? 'Allowed' : 'Not allowed'}</div></Col>
              </Row>
              {(assignment.attachments || []).length > 0 && (
                <>
                  <h6 className="fw-semibold small">Question attachments</h6>
                  <ListGroup variant="flush" className="small">
                    {assignment.attachments.map((file) => (
                      <ListGroup.Item key={file.id} action onClick={() => downloadFile(`/files/assignment/${file.id}`, file.fileName)}>
                        {file.fileName}
                      </ListGroup.Item>
                    ))}
                  </ListGroup>
                </>
              )}
            </Card.Body>
          </Card>

          {mySubmission && (
            <Card>
              <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                <span className="fw-semibold">My submission</span>
                <StatusPill status={mySubmission.status} />
              </Card.Header>
              <Card.Body>
                <div className="small text-muted mb-2">
                  Submitted {formatDateTime(mySubmission.submittedAt)} · attempt {mySubmission.attemptCount}
                  {mySubmission.isLate ? ' · late' : ''}
                </div>
                <div className="border rounded-3 p-3 small bg-light mb-2" style={{ whiteSpace: 'pre-wrap' }}>
                  {mySubmission.answerText || 'No written answer.'}
                </div>
                {(mySubmission.files || []).map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    className="btn btn-link p-0 me-3 small"
                    onClick={() => downloadFile(`/files/submission/${file.id}`, file.fileName)}
                  >
                    {file.fileName}
                  </button>
                ))}
                {mySubmission.evaluation ? (
                  <Alert variant="success" className="small mt-3 mb-0">
                    <strong>{mySubmission.evaluation.marks} / {assignment.maxMarks} marks</strong>
                    {mySubmission.evaluation.comments ? <div className="mt-1">“{mySubmission.evaluation.comments}”</div> : null}
                    <div className="text-muted mt-1">Published {formatDateTime(mySubmission.evaluation.publishedAt)}</div>
                  </Alert>
                ) : (
                  <div className="small text-muted mt-3">Marks will appear once your teacher publishes the evaluation.</div>
                )}
              </Card.Body>
            </Card>
          )}
        </Col>

        <Col lg={5}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Submit homework</Card.Header>
            <Card.Body>
              {!canSubmit ? (
                <EmptyState
                  title="Submissions are closed for this homework"
                  hint={mySubmission ? 'You can still review your submitted answer and published marks.' : 'The deadline has passed and late submissions are not allowed.'}
                />
              ) : (
                <Form onSubmit={submit} className="d-grid gap-3">
                  <div>
                    <Form.Label className="small">Written answer</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={6}
                      maxLength={50000}
                      placeholder="Type your answers here…"
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                    />
                  </div>
                  <div>
                    <Form.Label className="small">Photographs / documents</Form.Label>
                    <Form.Control type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.txt" onChange={pickFiles} />
                    <Form.Text className="text-muted">Up to 5 files, 10 MB each. Multiple photographs are supported.</Form.Text>
                    {files.length > 0 && (
                      <div className="d-flex flex-wrap gap-2 mt-2">
                        {files.map((file) => (
                          <div key={file.name} className="border rounded-3 p-2 small" style={{ maxWidth: 180 }}>
                            {file.type.startsWith('image/') ? (
                              <img
                                src={URL.createObjectURL(file)}
                                alt={file.name}
                                className="img-fluid rounded-2 mb-1"
                                style={{ maxHeight: 90, objectFit: 'cover' }}
                              />
                            ) : null}
                            <div className="text-truncate">{file.name}</div>
                            <div className="text-muted">{Math.round(file.size / 1024)} KB</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button type="submit" disabled={busy || (!answerText.trim() && files.length === 0)}>
                    {busy ? 'Uploading…' : 'Submit homework'}
                  </Button>
                  <div className="small text-muted">
                    The submission time is recorded automatically and marked late if it is past the deadline.
                  </div>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
