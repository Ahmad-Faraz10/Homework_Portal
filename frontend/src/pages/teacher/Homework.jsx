import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet, apiPatch, apiPost, downloadFile } from '../../services/api.js';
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
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => apiGet(`/teachers/homework/${id}`), [id]);

  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);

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
                  <div className="d-flex flex-wrap gap-2">
                    {homework.attachments.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => downloadFile(file.url, file.fileName)}
                      >
                        ⬇ {file.fileName}
                      </button>
                    ))}
                  </div>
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
                        <div style={{ maxWidth: 320 }}>
                          {row.answerText ? (
                            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{row.answerText}</div>
                          ) : (
                            <span className="text-muted small">Only a photo was sent</span>
                          )}
                          {row.files?.length > 0 && (
                            <div className="d-flex flex-wrap gap-1 mt-1">
                              {row.files.map((file) => (
                                <button
                                  key={file.id}
                                  type="button"
                                  className="btn btn-sm btn-outline-secondary py-0"
                                  onClick={() => downloadFile(file.url, file.fileName)}
                                >
                                  ⬇ {file.fileName}
                                </button>
                              ))}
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
                        <div style={{ minWidth: 200 }}>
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
    </>
  );
}
