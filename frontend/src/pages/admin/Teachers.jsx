import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDate, formatDateTime,
} from '../../components/ui.jsx';

const EMPTY = {
  fullName: '', email: '', employeeId: '', phone: '', qualification: '', department: '', password: '',
};

export default function AdminTeachers() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);
  const [activity, setActivity] = useState(null);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) query.set('search', search.trim());
  if (status) query.set('status', status);

  const { data, loading, error, reload } = useFetch(() => apiGet(`/admin/teachers?${query.toString()}`), [page, search, status]);
  const rows = data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: 0 };

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFlash(null);
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      const res = await apiPost('/admin/teachers', payload);
      setFlash({ type: 'success', message: res.message || 'Teacher account created' });
      setShowForm(false);
      setForm(EMPTY);
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  // The list row is a user account; teacher endpoints are keyed by the teacher profile.
  const teacherIdOf = (row) => row.teacherProfile?.id ?? row.id;

  const toggleStatus = async (row) => {
    try {
      await apiPatch(`/admin/teachers/${teacherIdOf(row)}/status`, { status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const resetPassword = async (row) => {
    try {
      const res = await apiPost(`/admin/teachers/${teacherIdOf(row)}/reset-password`, {});
      setFlash({ type: 'info', message: res.message || 'Temporary password generated' });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const openActivity = async (row) => {
    try {
      const result = await apiGet(`/admin/teachers/${teacherIdOf(row)}/activity`);
      setActivity({
        name: row.fullName,
        rows: result.activities || result.logs || result.items || [],
        summary: result.summary || null,
      });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Create faculty accounts, assign access and review activity."
        actions={<Button variant="primary" onClick={() => setShowForm(true)}>New teacher</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control
                placeholder="Search by name, email or employee ID"
                value={search}
                onChange={(event) => { setPage(1); setSearch(event.target.value); }}
              />
            </Col>
            <Col md={3}>
              <Form.Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}>
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Form.Select>
            </Col>
          </Row>

          {loading && !data ? <Loader /> : (
            <DataTable
              rows={rows}
              empty="No teachers match this filter"
              columns={[
                {
                  label: 'Teacher',
                  render: (row) => (
                    <div>
                      <div className="fw-semibold">{row.fullName}</div>
                      <div className="small text-muted">{row.email}</div>
                    </div>
                  ),
                },
                { label: 'Employee ID', render: (row) => row.teacherProfile?.employeeId || '—' },
                { label: 'Department', render: (row) => row.teacherProfile?.department || '—' },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                { label: 'Last login', render: (row) => <span className="small text-muted">{formatDateTime(row.lastLoginAt)}</span> },
                { label: 'Joined', render: (row) => <span className="small">{formatDate(row.createdAt)}</span> },
                {
                  label: 'Actions',
                  render: (row) => (
                    <div className="d-flex flex-wrap gap-1">
                      <Button size="sm" variant="outline-secondary" onClick={() => openActivity(row)}>Activity</Button>
                      <Button size="sm" variant="outline-primary" onClick={() => resetPassword(row)}>Reset password</Button>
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

      <Modal show={showForm} onHide={() => setShowForm(false)} centered size="lg">
        <Form onSubmit={create}>
          <Modal.Header closeButton><Modal.Title className="h5">Create teacher account</Modal.Title></Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}><Form.Label>Full name</Form.Label><Form.Control required minLength={3} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Col>
              <Col md={6}><Form.Label>Employee ID</Form.Label><Form.Control required value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} /></Col>
              <Col md={6}><Form.Label>Email</Form.Label><Form.Control required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Col>
              <Col md={6}><Form.Label>Phone</Form.Label><Form.Control value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Col>
              <Col md={6}><Form.Label>Qualification</Form.Label><Form.Control value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} /></Col>
              <Col md={6}><Form.Label>Department</Form.Label><Form.Control value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></Col>
              <Col md={12}>
                <Form.Label>Initial password</Form.Label>
                <Form.Control type="text" placeholder="Leave blank to auto-generate" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <Form.Text className="text-muted">The teacher can change this after their first login.</Form.Text>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Creating…' : 'Create teacher'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={Boolean(activity)} onHide={() => setActivity(null)} centered size="lg">
        <Modal.Header closeButton><Modal.Title className="h5">{activity?.name} · activity</Modal.Title></Modal.Header>
        <Modal.Body className="p-0">
          <DataTable
            rows={activity?.rows || []}
            empty="No recorded activity for this teacher"
            columns={[
              { label: 'Action', render: (row) => String(row.action || '').replaceAll('_', ' ') },
              { label: 'Entity', render: (row) => row.entity || '—' },
              { label: 'When', render: (row) => <span className="small text-muted">{formatDateTime(row.createdAt)}</span> },
            ]}
          />
        </Modal.Body>
      </Modal>
    </>
  );
}
