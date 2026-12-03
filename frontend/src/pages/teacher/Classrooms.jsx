import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiGet, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatusPill, DataTable, EmptyState, formatDateTime } from '../../components/ui.jsx';

export default function TeacherClassrooms() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/classrooms'));
  const { data: profile } = useFetch(() => apiGet('/teachers/profile'));
  const [showRequest, setShowRequest] = useState(false);
  const [form, setForm] = useState({ requestedName: '', requestedSection: '', subjectId: '', reason: '' });
  const [detail, setDetail] = useState(null);
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const classrooms = data?.classrooms || [];
  const subjects = profile?.subjects || [];

  const request = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form };
      if (!payload.subjectId) delete payload.subjectId;
      const res = await apiPost('/teachers/classrooms/requests', payload);
      setFlash({ type: 'success', message: res.message || 'Request submitted for admin review' });
      setShowRequest(false);
      setForm({ requestedName: '', requestedSection: '', subjectId: '', reason: '' });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (classroom) => {
    try {
      const result = await apiGet(`/teachers/classrooms/${classroom.id}`);
      setDetail(result.classroom ? result : { classroom: result });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  return (
    <>
      <PageHeader
        title="My classrooms"
        subtitle="Only classrooms authorised by the administrator are listed here."
        actions={<Button variant="primary" onClick={() => setShowRequest(true)}>Request new classroom</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      {loading && !data ? <Loader /> : classrooms.length === 0 ? (
        <EmptyState title="No classroom assigned" hint="Request a classroom above; the admin approves new classrooms before they become active." />
      ) : (
        <Row className="g-3">
          {classrooms.map((classroom) => (
            <Col md={6} xl={4} key={classroom.id}>
              <Card className="h-100">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <div className="fw-semibold">{classroom.name} · {classroom.section}</div>
                      <div className="small text-muted">{classroom.academicSession?.name || '—'}</div>
                    </div>
                    <StatusPill status={classroom.status} />
                  </div>
                  <div className="small mt-3">
                    <div>{classroom._count?.enrollments ?? 0} enrolled students</div>
                    <div>{(classroom.classSubjects || []).length} subjects</div>
                    {classroom.pendingApprovals ? <div className="text-warning">{classroom.pendingApprovals} approval(s) pending</div> : null}
                  </div>
                  <Button size="sm" variant="outline-primary" className="mt-3" onClick={() => openDetail(classroom)}>View students</Button>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Modal show={showRequest} onHide={() => setShowRequest(false)} centered>
        <Form onSubmit={request}>
          <Modal.Header closeButton><Modal.Title className="h5">Request a classroom</Modal.Title></Modal.Header>
          <Modal.Body className="d-grid gap-3">
            <div><Form.Label>Class</Form.Label><Form.Control required maxLength={40} placeholder="Grade 9" value={form.requestedName} onChange={(e) => setForm({ ...form, requestedName: e.target.value })} /></div>
            <div><Form.Label>Section</Form.Label><Form.Control required maxLength={10} placeholder="B" value={form.requestedSection} onChange={(e) => setForm({ ...form, requestedSection: e.target.value })} /></div>
            <div>
              <Form.Label>Subject</Form.Label>
              <Form.Select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                <option value="">Not specified</option>
                {subjects.map((subject) => (
                  <option key={subject.subject?.id || subject.id} value={subject.subject?.id || subject.id}>{subject.subject?.name || subject.name}</option>
                ))}
              </Form.Select>
            </div>
            <div><Form.Label>Reason</Form.Label><Form.Control as="textarea" rows={3} maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setShowRequest(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={Boolean(detail)} onHide={() => setDetail(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="h5">
            {detail?.classroom ? `${detail.classroom.name} · ${detail.classroom.section}` : 'Classroom'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-0">
          <DataTable
            rows={detail?.students || detail?.enrollments || detail?.classroom?.enrollments || []}
            empty="No approved students in this classroom yet"
            columns={[
              { label: 'Student', render: (row) => row.student?.fullName || row.user?.fullName || row.fullName || '—' },
              { label: 'Admission no', render: (row) => row.student?.studentProfile?.admissionNo || row.admissionNo || '—' },
              { label: 'Roll no', render: (row) => row.student?.studentProfile?.rollNo || row.rollNo || '—' },
              { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
              { label: 'Since', render: (row) => <span className="small text-muted">{formatDateTime(row.requestedAt || row.createdAt)}</span> },
            ]}
          />
        </Modal.Body>
      </Modal>
    </>
  );
}
