import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../services/api.js';
import FileActions from '../../components/FileActions.jsx';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  DataTable,
  ErrorAlert,
  Loader,
  PageHeader,
  StatCard,
  StatusPill,
  formatDate,
  formatDateTime,
} from '../../components/ui.jsx';

export default function TeacherHomework() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => apiGet(`/teachers/homework/${id}`), [id]);

  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const toLocalInput = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (part) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const openEdit = () => {
    setEditForm({
      title: homework.title || '',
      instructions: homework.instructions || '',
      maxMarks: String(homework.maxMarks ?? ''),
      dueDate: toLocalInput(homework.dueDate),
      allowLate: Boolean(homework.allowLate),
      allowResubmission: Boolean(homework.allowResubmission),
    });
    setEditing(true);
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    setSavingEdit(true);
    try {
      const response = await apiPatch(`/teachers/homework/${id}`, {
        title: editForm.title,
        instructions: editForm.instructions,
        maxMarks: Number(editForm.maxMarks),
        dueDate: editForm.dueDate ? new Date(editForm.dueDate).toISOString() : undefined,
        allowLate: editForm.allowLate,
        allowResubmission: editForm.allowResubmission,
      });
      toast.success(response.message || 'Homework updated');
      setEditing(false);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const removeHomework = async () => {
    if (!window.confirm('Remove this homework? Students will no longer see it.')) return;
    setDeleting(true);
    try {
      const response = await apiDelete(`/teachers/homework/${id}`);
      toast.success(response.message || 'Homework removed');
      navigate('/teacher');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const homework = data?.homework;
  const stats = data?.stats || {};

  const draftFor = (row) => drafts[row.submissionId] || { marks: row.marks ?? '', comment: row.comment ?? '' };
  const setDraft = (submissionId, patch) =>
    setDrafts((current) => ({ ...current, [submissionId]: { ...draftFor({ submissionId, marks: null, comment: null }), ...current[submissionId], ...patch } }));

  const saveMarks = async (row) => {
    const draft = draftFor(row);
    if (draft.marks === '' || draft.marks === null) {
      toast.error('Please write the marks first');
      return;
    }
    setBusyId(row.submissionId);
    try {
      const response = await apiPost(`/teachers/submissions/${row.submissionId}/grade`, {
        marks: Number(draft.marks),
        comment: draft.comment,
      });
      toast.success(response.message || 'Marks saved');
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = async () => {
    const next = homework.status === 'CLOSED' ? 'PUBLISHED' : 'CLOSED';
    try {
      const response = await apiPatch(`/teachers/homework/${id}`, { status: next });
      toast.success(response.message || 'Homework updated');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <PageHeader
        title={homework ? homework.title : 'Homework'}
        subtitle={homework ? `${homework.className} · ${homework.subject} · due ${formatDate(homework.dueDate)}` : ''}
        actions={
          <>
            <Link to="/teacher" className="btn btn-outline-secondary btn-sm">Back</Link>
            {homework && (
              <Button size="sm" variant="outline-secondary" onClick={openEdit}>Edit</Button>
            )}
            {homework && (
              <Button size="sm" variant="outline-danger" onClick={removeHomework} disabled={deleting}>
                {deleting ? 'Removing…' : 'Remove'}
              </Button>
            )}
            {homework && (
              <Button size="sm" variant={homework.status === 'CLOSED' ? 'outline-success' : 'outline-danger'} onClick={toggleStatus}>
                {homework.status === 'CLOSED' ? 'Open again' : 'Close homework'}
              </Button>
            )}
          </>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      {homework && (
        <>
          <Row className="g-3 mb-4">
            <Col sm={4}><StatCard label="Students" value={stats.totalStudents ?? 0} icon="🎒" /></Col>
            <Col sm={4}><StatCard label="Answers received" value={stats.submitted ?? 0} icon="📥" /></Col>
            <Col sm={4}><StatCard label="Waiting to check" value={stats.waiting ?? 0} icon="✍️" /></Col>
          </Row>

          <Card className="border-0 shadow-sm mb-4">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                <h2 className="h6 fw-semibold mb-0">What students have to do</h2>
                <StatusPill status={homework.status} />
              </div>
              <p className="mb-2" style={{ whiteSpace: 'pre-wrap' }}>{homework.instructions}</p>
              <div className="text-muted small">
                Total marks: <strong>{homework.maxMarks}</strong> · Last date: <strong>{formatDateTime(homework.dueDate)}</strong>
              </div>
              {homework.attachments?.length > 0 && (
                <div className="mt-3">
                  <div className="small text-muted mb-1">Attached files</div>
                  <FileActions files={homework.attachments} />
                </div>
              )}
            </Card.Body>
          </Card>

          <Card className="border-0 shadow-sm">
            <Card.Body>
              <h2 className="h6 fw-semibold mb-3">Answers from students</h2>
              <DataTable
                rows={data.students}
                empty="No students are in this class yet"
                rowKey={(row) => row.studentId}
                columns={[
                  {
                    label: 'Student',
                    render: (row) => (
                      <div>
                        <div className="fw-semibold">{row.name}</div>
                        <div className="text-muted small">{row.className}</div>
                      </div>
                    ),
                  },
                  {
                    label: 'Answer',
                    render: (row) => {
                      if (!row.submissionId) return <span className="text-muted small">Not sent</span>;
                      return (
                        <div className="answer-cell">
                          {row.answerText ? (
                            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{row.answerText}</div>
                          ) : (
                            <span className="text-muted small">Only a photo was sent</span>
                          )}
                          {row.files?.length > 0 && (
                            <div className="mt-1">
                              <FileActions files={row.files} title={`${row.name} uploaded`} />
                            </div>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    label: 'Sent',
                    render: (row) => (
                      <div className="small">
                        {row.submittedAt ? formatDateTime(row.submittedAt) : '—'}
                        {row.isLate && <div className="text-danger">Late</div>}
                      </div>
                    ),
                  },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                  {
                    label: 'Marks',
                    render: (row) => {
                      if (!row.submissionId) return <span className="text-muted">—</span>;
                      const draft = draftFor(row);
                      return (
                        <div className="marks-cell">
                          {row.status === 'RESUBMITTED' && typeof row.marks === 'number' && (
                            <div className="small text-muted mb-1">
                              Sent again — last marks {row.marks} / {homework.maxMarks} are kept
                            </div>
                          )}
                          <div className="d-flex align-items-center gap-1 mb-1">
                            <Form.Control
                              type="number"
                              size="sm"
                              min={0}
                              max={homework.maxMarks}
                              value={draft.marks}
                              onChange={(event) => setDraft(row.submissionId, { marks: event.target.value })}
                              style={{ maxWidth: 80 }}
                              aria-label={`Marks for ${row.name}`}
                            />
                            <span className="text-muted small">/ {homework.maxMarks}</span>
                          </div>
                          <Form.Control
                            size="sm"
                            placeholder="Comment (optional)"
                            value={draft.comment}
                            onChange={(event) => setDraft(row.submissionId, { comment: event.target.value })}
                          />
                          <Button
                            size="sm"
                            className="mt-2"
                            disabled={busyId === row.submissionId}
                            onClick={() => saveMarks(row)}
                          >
                            {busyId === row.submissionId ? 'Saving…' : 'Save marks'}
                          </Button>
                        </div>
                      );
                    },
                  },
                ]}
              />
            </Card.Body>
          </Card>
        </>
      )}

      <Modal show={editing} onHide={() => setEditing(false)} centered size="lg">
        <Form onSubmit={saveEdit}>
          <Modal.Header closeButton>
            <Modal.Title className="h6 mb-0">Edit homework</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {editForm && (
              <>
                <Form.Group className="mb-3" controlId="edit-title">
                  <Form.Label>Title</Form.Label>
                  <Form.Control
                    value={editForm.title}
                    onChange={(event) => setEditForm({ ...editForm, title: event.target.value })}
                  />
                </Form.Group>
                <Form.Group className="mb-3" controlId="edit-instructions">
                  <Form.Label>What students have to do</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={5}
                    value={editForm.instructions}
                    onChange={(event) => setEditForm({ ...editForm, instructions: event.target.value })}
                  />
                </Form.Group>
                <Row className="g-3 mb-3">
                  <Col sm={6}>
                    <Form.Group controlId="edit-marks">
                      <Form.Label>Total marks</Form.Label>
                      <Form.Control
                        type="number"
                        min={1}
                        value={editForm.maxMarks}
                        onChange={(event) => setEditForm({ ...editForm, maxMarks: event.target.value })}
                      />
                    </Form.Group>
                  </Col>
                  <Col sm={6}>
                    <Form.Group controlId="edit-due">
                      <Form.Label>Last date and time</Form.Label>
                      <Form.Control
                        type="datetime-local"
                        value={editForm.dueDate}
                        onChange={(event) => setEditForm({ ...editForm, dueDate: event.target.value })}
                      />
                    </Form.Group>
                  </Col>
                </Row>
                <Form.Check
                  className="mb-2"
                  id="edit-late"
                  label="Allow students to send after the last date"
                  checked={editForm.allowLate}
                  onChange={(event) => setEditForm({ ...editForm, allowLate: event.target.checked })}
                />
                <Form.Check
                  id="edit-resubmit"
                  label="Allow students to send their homework again"
                  checked={editForm.allowResubmission}
                  onChange={(event) => setEditForm({ ...editForm, allowResubmission: event.target.checked })}
                />
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={savingEdit}>
              {savingEdit ? 'Saving…' : 'Save changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
