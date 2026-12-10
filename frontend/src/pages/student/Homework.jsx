import React, { useState } from 'react';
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
  const history = homework?.history || [];
  const deadlinePassed = homework?.dueDate ? new Date(homework.dueDate) < new Date() : false;
  const canSend = homework ? homework.canSubmit !== false && (!deadlinePassed || homework.allowLate) : false;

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
      setAnswer('');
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

          {alreadySent && (
            <Card className="border-0 shadow-sm mb-3">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-2">What I sent</h2>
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

          {history.length > 1 && (
            <Card className="border-0 shadow-sm mb-3">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-1">Everything I sent before</h2>
                <p className="text-muted small">Sending again never removes an older answer or the teacher&apos;s remark.</p>
                <div className="d-grid gap-2">
                  {history.map((item) => (
                    <div key={item.attemptNo} className="border rounded-3 p-2">
                      <div className="d-flex justify-content-between flex-wrap gap-1">
                        <span className="fw-semibold small">
                          Try {item.attemptNo} · {formatDateTime(item.submittedAt)}{item.isLate ? ' (late)' : ''}
                        </span>
                        <span className="small">
                          {typeof item.marks === 'number' ? `${item.marks} / ${homework.maxMarks}` : 'Not checked yet'}
                        </span>
                      </div>
                      {item.answerText && (
                        <div className="small mt-1" style={{ whiteSpace: 'pre-wrap' }}>{item.answerText}</div>
                      )}
                      {item.files?.length > 0 && <div className="mt-1"><InlineFiles files={item.files} /></div>}
                      {item.comment && <div className="small text-muted mt-1">Teacher: {item.comment}</div>}
                    </div>
                  ))}
                </div>
              </Card.Body>
            </Card>
          )}

          {canSend ? (
            <Card className="border-0 shadow-sm">
              <Card.Body>
                <h2 className="h6 fw-semibold mb-1">{alreadySent ? 'Send again with more details' : 'My answer'}</h2>
                {alreadySent && (
                  <p className="text-muted small">
                    Your earlier answer and marks stay saved. Your teacher is told to check it again and can change the marks.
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
                    Send homework
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          ) : (
            <Alert variant={deadlinePassed ? 'warning' : 'secondary'}>
              {deadlinePassed
                ? 'The last date for this homework is over, so it can no longer be sent.'
                : 'You already sent this homework. Ask your teacher if you need to send it again.'}
            </Alert>
          )}
        </>
      )}
    </>
  );
}
