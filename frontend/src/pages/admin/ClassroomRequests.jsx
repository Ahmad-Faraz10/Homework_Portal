import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDateTime } from '../../components/ui.jsx';

export default function AdminRequests() {
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(null);
  const [note, setNote] = useState('');
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);

  const { data, loading, error, reload } = useFetch(() => apiGet(`/admin/requests?${query.toString()}`), [page, status]);
  const rows = data?.requests || data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: rows.length };

  const decide = async (decision) => {
    setBusy(true);
    try {
      await apiPatch(`/admin/requests/${review.id}`, { decision, adminNote: note || undefined });
      setFlash({ type: 'success', message: decision === 'APPROVE' ? 'Request approved — the teacher can now create the classroom.' : 'Request rejected.' });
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
      <PageHeader title="Classroom requests" subtitle="Teachers ask to open a new classroom; only approved requests become active." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={4}>
              <Form.Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="">All requests</option>
              </Form.Select>
            </Col>
          </Row>

          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No classroom requests in this queue"
              columns={[
                { label: 'Teacher', render: (row) => <span className="fw-semibold">{row.teacher?.fullName || '—'}</span> },
                { label: 'Requested class', render: (row) => `${row.requestedName || row.name || '—'} ${row.requestedSection || row.section || ''}` },
                { label: 'Session', render: (row) => row.academicSession?.name || '—' },
                { label: 'Reason', render: (row) => <span className="small text-muted">{row.reason || '—'}</span> },
                { label: 'Submitted', render: (row) => <span className="small">{formatDateTime(row.createdAt)}</span> },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: 'Actions',
                  render: (row) => (row.status === 'PENDING' ? (
                    <Button size="sm" variant="outline-primary" onClick={() => { setReview(row); setNote(''); }}>Review</Button>
                  ) : (
                    <span className="small text-muted">{row.adminNote || '—'}</span>
                  )),
                },
              ]}
            />
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>

      <Modal show={Boolean(review)} onHide={() => setReview(null)} centered>
        <Modal.Header closeButton><Modal.Title className="h5">Review classroom request</Modal.Title></Modal.Header>
        <Modal.Body>
          {review && (
            <>
              <div className="mb-2"><span className="text-muted small">Teacher</span><div className="fw-semibold">{review.teacher?.fullName}</div></div>
              <div className="mb-2"><span className="text-muted small">Class</span><div>{review.requestedName || review.name} {review.requestedSection || review.section}</div></div>
              <div className="mb-3"><span className="text-muted small">Reason</span><div className="small">{review.reason || '—'}</div></div>
              <Form.Label className="small">Admin note (optional)</Form.Label>
              <Form.Control as="textarea" rows={2} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setReview(null)}>Cancel</Button>
          <Button variant="outline-danger" disabled={busy} onClick={() => decide('REJECT')}>Reject</Button>
          <Button variant="success" disabled={busy} onClick={() => decide('APPROVE')}>Approve</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
