import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Card, Form, Spinner } from 'react-bootstrap';
import { apiGet, apiPost } from '../../services/api.js';
import FileActions, { InlineFiles } from '../../components/FileActions.jsx';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorAlert, Loader, PageHeader, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function StudentHomework() {
  const { id } = useParams();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => apiGet(`/students/homework/${id}`), [id]);

  const [answer, setAnswer] = useState('');
  const [files, setFiles] = useState([]);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const homework = data?.homework;
  const alreadySent = Boolean(homework?.submissionId);
  const deadlinePassed = homework?.dueDate ? new Date(homework.dueDate) < new Date() : false;
  const canSend = homework ? homework.canSubmit !== false && (!deadlinePassed || homework.allowLate) : false;

  // The box starts with the answer that is already saved, so changing it is a
  // simple edit instead of typing everything again.
  const savedAnswer = homework?.myAnswer || '';
  useEffect(() => {
    setAnswer(savedAnswer);
  }, [savedAnswer, homework?.submissionId]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!answer.trim() && !files.length) {
      setFormError('Please write your answer or add a photo of your work.');
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('answer', answer);
      files.forEach((file) => body.append('files', file));

      const response = await apiPost(`/students/homework/${id}/submit`, body);
      toast.success(response.message || 'Homework sent');
      setFiles([]);
      reload();
    } catch (err) {
      setFormError(err.message || 'Could not send your homework');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={homework ? homework.title : 'Homework'}
        subtitle={homework ? `${homework.subject} · ${homework.maxMarks} marks · last date ${formatDateTime(homework.dueDate)}` : ''}
        actions={<Link to="/student" className="btn btn-outline-secondary btn-sm">Back</Link>}
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      {homework && (
        <>
          <Card className="border-0 shadow-sm mb-3">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                <h2 className="h6 fw-semibold mb-0">What to do</h2>
                <StatusPill status={homework.status} />
              </div>
              <p className="mb-2" style={{ whiteSpace: 'pre-wrap' }}>{homework.instructions}</p>
              <div className="text-muted small">Teacher: {homework.teacher || '—'}</div>
              {homework.attachments?.length > 0 && (
                <div className="mt-3">
                  <div className="small text-muted mb-1">Question paper</div>
                  <InlineFiles files={homework.attachments} title="Question paper" />
                </div>
              )}
            </Card.Body>
          </Card>

          {typeof homework.marks === 'number' && (
            <Alert variant="success">
              <div className="fw-semibold">My marks: {homework.marks} / {homework.maxMarks}</div>
              {homework.comment && <div className="small">Teacher said: {homework.comment}</div>}
            </Alert>
          )}

          {homework.status === 'RESUBMITTED' && (
            <Alert variant="info" className="py-2 small">
              Your teacher will look at this answer again.
              {typeof homework.marks === 'number'
                ? ` Your marks (${homework.marks} / ${homework.maxMarks}) stay the same until they are changed.`
                : ''}
            </Alert>
          )}

          {alreadySent && (
            <Card className="border-0 shadow-sm mb-3">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-2">My answer</h2>
                <div className="text-muted small mb-2">
                  Sent on {formatDateTime(homework.submittedAt)}{homework.isLate ? ' (late)' : ''}
                </div>
                {homework.myAnswer && <p className="mb-2" style={{ whiteSpace: 'pre-wrap' }}>{homework.myAnswer}</p>}
                {homework.myFiles?.length > 0 && (
                  <InlineFiles files={homework.myFiles} title="My uploaded work" />
                )}
              </Card.Body>
            </Card>
          )}

          {canSend ? (
            <Card className="border-0 shadow-sm">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-1">{alreadySent ? 'Change my answer' : 'My answer'}</h2>
                {alreadySent && (
                  <p className="text-muted small">
                    Your answer is already saved. Edit it below and press save — your teacher will be told to check it again.
                  </p>
                )}
                {formError && <Alert variant="danger" className="py-2 small">{formError}</Alert>}
                <Form onSubmit={handleSubmit}>
                  <Form.Group className="mb-3" controlId="answer-text">
                    <Form.Label>Write your answer here</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={5}
                      value={answer}
                      onChange={(event) => setAnswer(event.target.value)}
                      placeholder="Write your answers here…"
                    />
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="answer-files">
                    <Form.Label>Or add a photo of your notebook</Form.Label>
                    <Form.Control
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                      onChange={(event) => setFiles([...event.target.files])}
                    />
                    {files.length > 0 && (
                      <Form.Text>Selected: {files.map((file) => file.name).join(', ')}</Form.Text>
                    )}
                  </Form.Group>

                  <Button type="submit" disabled={busy}>
                    {busy && <Spinner size="sm" animation="border" className="me-2" />}
                    {alreadySent ? 'Save my new answer' : 'Send homework'}
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          ) : (
            <Alert variant={deadlinePassed ? 'warning' : 'secondary'}>
              {deadlinePassed
                ? 'The last date for this homework is over, so it can no longer be changed.'
                : 'You can change this answer until the last date.'}
            </Alert>
          )}
        </>
      )}
    </>
  );
}
