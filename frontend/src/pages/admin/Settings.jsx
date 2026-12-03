import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, formatDate, formatDateTime } from '../../components/ui.jsx';

const EMPTY_SESSION = { name: '', startDate: '', endDate: '' };

export default function AdminSettings() {
  const [sessionForm, setSessionForm] = useState(EMPTY_SESSION);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');

  const { data: sessionData, error: sessionError, reload: reloadSessions } = useFetch(() => apiGet('/admin/sessions'));
  const logQuery = new URLSearchParams({ page: String(page), limit: '15' });
  if (action.trim()) logQuery.set('action', action.trim().toUpperCase());
  if (entity.trim()) logQuery.set('entity', entity.trim());
  const { data: logData, loading: logsLoading, reload: reloadLogs } = useFetch(
    () => apiGet(`/admin/audit-logs?${logQuery.toString()}`),
    [page, action, entity]
  );

  const sessions = sessionData?.sessions || [];
  const logs = logData?.items || logData?.logs || [];
  const pagination = logData?.pagination || { page, limit: 15, total: 0 };

  const createSession = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost('/admin/sessions', sessionForm);
      setFlash({ type: 'success', message: 'Academic session created' });
      setSessionForm(EMPTY_SESSION);
      reloadSessions();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const activateSession = async (session) => {
    try {
      await apiPatch(`/admin/sessions/${session.id}`, { isActive: true });
      reloadSessions();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await apiPost('/auth/change-password', passwordForm);
      setFlash({ type: 'success', message: res.message || 'Password updated' });
      setPasswordForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Academic sessions, your password and the school audit trail." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={sessionError} onRetry={reloadSessions} />

      <Row className="g-3">
        <Col lg={7}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Academic sessions</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={sessions}
                empty="No academic session configured"
                columns={[
                  { label: 'Session', render: (row) => <span className="fw-semibold">{row.name}</span> },
                  { label: 'Starts', render: (row) => <span className="small">{formatDate(row.startDate)}</span> },
                  { label: 'Ends', render: (row) => <span className="small">{formatDate(row.endDate)}</span> },
                  { label: 'Status', render: (row) => <StatusPill status={row.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
                  {
                    label: '',
                    render: (row) => (row.isActive ? <span className="small text-muted">Current</span> : (
                      <Button size="sm" variant="outline-primary" onClick={() => activateSession(row)}>Set active</Button>
                    )),
                  },
                ]}
              />
              <Form onSubmit={createSession} className="row g-2 p-3 border-top">
                <Col md={4}>
                  <Form.Label className="small">Session</Form.Label>
                  <Form.Control required placeholder="2026-2027" pattern="\d{4}-\d{4}" value={sessionForm.name} onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })} />
                </Col>
                <Col md={3}>
                  <Form.Label className="small">Start</Form.Label>
                  <Form.Control required type="date" value={sessionForm.startDate} onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })} />
                </Col>
                <Col md={3}>
                  <Form.Label className="small">End</Form.Label>
                  <Form.Control required type="date" value={sessionForm.endDate} onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })} />
                </Col>
                <Col md={2} className="d-flex align-items-end">
                  <Button type="submit" className="w-100" disabled={busy}>Add</Button>
                </Col>
              </Form>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={5}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Change password</Card.Header>
            <Card.Body>
              <Form onSubmit={changePassword} className="d-grid gap-3">
                <div>
                  <Form.Label className="small">Current password</Form.Label>
                  <Form.Control required type="password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} />
                </div>
                <div>
                  <Form.Label className="small">New password</Form.Label>
                  <Form.Control required type="password" minLength={8} value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} />
                  <Form.Text className="text-muted">At least 8 characters with letters and numbers.</Form.Text>
                </div>
                <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12}>
          <Card>
            <Card.Header className="bg-white fw-semibold">Audit log</Card.Header>
            <Card.Body>
              <Row className="g-2 mb-3">
                <Col md={4}>
                  <Form.Control placeholder="Filter by action e.g. LOGIN" value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }} />
                </Col>
                <Col md={4}>
                  <Form.Control placeholder="Filter by entity e.g. Assignment" value={entity} onChange={(e) => { setPage(1); setEntity(e.target.value); }} />
                </Col>
              </Row>
              {logsLoading && !logData ? <Loader /> : (
                <DataTable
                  rows={logs}
                  empty="No audit entries match this filter"
                  columns={[
                    { label: 'When', render: (row) => <span className="small">{formatDateTime(row.createdAt)}</span> },
                    { label: 'Actor', render: (row) => row.user?.fullName || 'System' },
                    { label: 'Action', render: (row) => String(row.action || '').replaceAll('_', ' ') },
                    { label: 'Entity', render: (row) => row.entity || '—' },
                    { label: 'IP', render: (row) => <span className="small text-muted">{row.ipAddress || '—'}</span> },
                  ]}
                />
              )}
              <PaginationBar page={pagination.page || page} limit={pagination.limit || 15} total={pagination.total || 0} onChange={setPage} />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
