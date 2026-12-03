import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function TeacherStudentApprovals() {
  const [status, setStatus] = useState('PENDING');
  const [review, setReview] = useState(null);
  const [decision, setDecision] = useState('APPROVE');
  const [note, setNote] = useState('');
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams();
  if (status) query.set('status', status);
  const { data, loading, error, reload } = useFetch(() => apiGet(`/teachers/enrollments?${query.toString()}`), [status]);
  const rows = data?.enrollments || [];

  const submit = async () => {
    setBusy(true);
    try {
      await apiPatch(`/teachers/enrollments/${review.id}`, { decision, note: note || undefined });
      setFlash({ type: 'success', message: decision === 'APPROVE' ? 'Student approved for this classroom.' : 'Student registration rejected.' });
      setReview(null);
      setNote('');
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Student approvals" subtitle="Approve registrations only for the classrooms you are authorised to manage." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={4}>
              <Form.Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="">All</option>
              </Form.Select>
            </Col>
          </Row>
          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No student registrations in this queue"
              columns={[
                { label: 'Student', render: (row) => <span className="fw-semibold">{row.student?.fullName || row.studentName || '—'}</span> },
                { label: 'Admission no', render: (row) => row.student?.studentProfile?.admissionNo || row.admissionNo || '—' },
                { label: 'Classroom', render: (row) => (row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : '—') },
                { label: 'Requested', render: (row) => <span className="small">{formatDateTime(row.requestedAt || row.createdAt)}</span> },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: 'Actions',
                  render: (row) => (row.status === 'PENDING' ? (
                    <Button size="sm" variant="outline-primary" onClick={() => { setReview(row); setDecision('APPROVE'); setNote(''); }}>Review</Button>
                  ) : <span className="small text-muted">{row.note || '—'}</span>),
                },
              ]}
            />
          )}
        </Card.Body>
      </Card>

      <Modal show={Boolean(review)} onHide={() => setReview(null)} centered>
        <Modal.Header closeButton><Modal.Title className="h5">Student registration</Modal.Title></Modal.Header>
        <Modal.Body>
          {review && (
            <>
              <div className="mb-2"><span className="text-muted small">Student</span><div className="fw-semibold">{review.student?.fullName}</div></div>
              <div className="mb-2"><span className="text-muted small">Classroom</span><div>{review.classroom?.name} · {review.classroom?.section}</div></div>
              <div className="mb-3">
                <Form.Label className="small">Decision</Form.Label>
                <Form.Select value={decision} onChange={(e) => setDecision(e.target.value)}>
                  <option value="APPROVE">Approve registration</option>
                  <option value="REJECT">Reject registration</option>
                </Form.Select>
              </div>
              <Form.Label className="small">Note (optional)</Form.Label>
              <Form.Control as="textarea" rows={2} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setReview(null)}>Cancel</Button>
          <Button variant={decision === 'APPROVE' ? 'success' : 'danger'} disabled={busy} onClick={submit}>
            {busy ? 'Saving…' : decision === 'APPROVE' ? 'Approve' : 'Reject'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
