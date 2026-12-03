import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDate, formatDateTime,
} from '../../components/ui.jsx';

export default function AdminStudents() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [approvalStatus, setApprovalStatus] = useState('');
  const [detail, setDetail] = useState(null);
  const [flash, setFlash] = useState(null);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) query.set('search', search.trim());
  if (approvalStatus) query.set('approvalStatus', approvalStatus);

  const { data, loading, error, reload } = useFetch(
    () => apiGet(`/admin/students?${query.toString()}`),
    [page, search, approvalStatus]
  );
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  const openDetail = async (row) => {
    try {
      const result = await apiGet(`/admin/students/${row.id}`);
      setDetail(result.student || result);
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const toggleStatus = async (row) => {
    try {
      await apiPatch(`/admin/students/${row.id}/status`, { status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  return (
    <>
      <PageHeader title="Students" subtitle="Registered students, approval status and academic history." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control
                placeholder="Search by name, email or admission number"
                value={search}
                onChange={(event) => { setPage(1); setSearch(event.target.value); }}
              />
            </Col>
            <Col md={3}>
              <Form.Select value={approvalStatus} onChange={(event) => { setPage(1); setApprovalStatus(event.target.value); }}>
                <option value="">All approval states</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Form.Select>
            </Col>
          </Row>

          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No students match this filter"
              columns={[
                {
                  label: 'Student',
                  render: (row) => (
                    <div>
                      <div className="fw-semibold">{row.fullName}</div>
                      <div className="small text-muted">{row.email || row.mobile || '—'}</div>
                    </div>
                  ),
                },
                { label: 'Admission no', render: (row) => row.studentProfile?.admissionNo || '—' },
                { label: 'Roll no', render: (row) => row.studentProfile?.rollNo || '—' },
                { label: 'Class', render: (row) => `${row.studentProfile?.requestedClass || '—'} ${row.studentProfile?.requestedSection || ''}` },
                { label: 'Approval', render: (row) => <StatusPill status={row.studentProfile?.approvalStatus} /> },
                { label: 'Account', render: (row) => <StatusPill status={row.status} /> },
                { label: 'Registered', render: (row) => <span className="small">{formatDate(row.createdAt)}</span> },
                {
                  label: 'Actions',
                  render: (row) => (
                    <div className="d-flex flex-wrap gap-1">
                      <Button size="sm" variant="outline-primary" onClick={() => openDetail(row)}>Profile</Button>
                      <Button size="sm" variant={row.status === 'ACTIVE' ? 'outline-danger' : 'outline-success'} onClick={() => toggleStatus(row)}>
                        {row.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
          <PaginationBar page={pagination.page || page} limit={pagination.limit || 10} total={pagination.total || 0} onChange={setPage} />
        </Card.Body>
      </Card>

      <Modal show={Boolean(detail)} onHide={() => setDetail(null)} centered size="lg">
        <Modal.Header closeButton><Modal.Title className="h5">Student profile</Modal.Title></Modal.Header>
        <Modal.Body>
          {detail ? (
            <Row className="g-3">
              <Col md={6}><div className="text-muted small">Full name</div><div className="fw-semibold">{detail.user?.fullName || detail.fullName}</div></Col>
              <Col md={6}><div className="text-muted small">Mobile / email</div><div className="fw-semibold">{detail.mobile || detail.user?.mobile || detail.user?.email || '—'}</div></Col>
              <Col md={4}><div className="text-muted small">Admission no</div><div>{detail.admissionNo}</div></Col>
              <Col md={4}><div className="text-muted small">Roll no</div><div>{detail.rollNo || '—'}</div></Col>
              <Col md={4}><div className="text-muted small">Session</div><div>{detail.academicSession?.name || '—'}</div></Col>
              <Col md={6}><div className="text-muted small">Guardian</div><div>{detail.guardianName} · {detail.guardianPhone}</div></Col>
              <Col md={6}><div className="text-muted small">Approval</div><div><StatusPill status={detail.approvalStatus} /></div></Col>
              <Col md={12}>
                <div className="text-muted small mb-1">Classroom enrolments</div>
                {(detail.enrollments || []).length === 0 ? <div className="small text-muted">No enrolments recorded.</div> : (
                  <ul className="list-unstyled small mb-0">
                    {(detail.enrollments || []).map((enrollment) => (
                      <li key={enrollment.id} className="d-flex justify-content-between border-bottom py-1">
                        <span>{enrollment.classroom?.name} {enrollment.classroom?.section} · {enrollment.classroom?.academicSession?.name}</span>
                        <StatusPill status={enrollment.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </Col>
              <Col md={12}><div className="text-muted small">Last login</div><div className="small">{formatDateTime(detail.user?.lastLoginAt)}</div></Col>
            </Row>
          ) : <Loader />}
        </Modal.Body>
      </Modal>
    </>
  );
}
