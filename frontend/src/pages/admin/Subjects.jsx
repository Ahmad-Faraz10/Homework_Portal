import React, { useState } from 'react';
import { Alert, Button, Card, Form, Modal } from 'react-bootstrap';
import { apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, DataTable, Loader, ErrorAlert, StatusPill, formatDate } from '../../components/ui.jsx';

const EMPTY = { code: '', name: '', description: '' };

export default function AdminSubjects() {
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/subjects'));
  const subjects = data?.subjects || [];

  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowForm(true); };
  const openEdit = (subject) => {
    setEditing(subject);
    setForm({ code: subject.code, name: subject.name, description: subject.description || '' });
    setShowForm(true);
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiPatch(`/admin/subjects/${editing.id}`, form);
        setFlash({ type: 'success', message: 'Subject updated' });
      } else {
        await apiPost('/admin/subjects', form);
        setFlash({ type: 'success', message: 'Subject created' });
      }
      setShowForm(false);
      setForm(EMPTY);
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (subject) => {
    try {
      await apiPatch(`/admin/subjects/${subject.id}`, { isActive: !subject.isActive });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  return (
    <>
      <PageHeader
        title="Subjects"
        subtitle="Curriculum catalogue available for classroom assignment."
        actions={<Button variant="primary" onClick={openCreate}>New subject</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          {loading && !data ? <Loader /> : (
            <DataTable
              rows={subjects}
              empty="No subjects yet — create the first one"
              columns={[
                { label: 'Code', render: (row) => <span className="fw-semibold">{row.code}</span> },
                { label: 'Subject', render: (row) => row.name },
                { label: 'Description', render: (row) => <span className="small text-muted">{row.description || '—'}</span> },
                { label: 'Classes', render: (row) => row._count?.classSubjects ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
                { label: 'Created', render: (row) => <span className="small">{formatDate(row.createdAt)}</span> },
                {
                  label: 'Actions',
                  render: (row) => (
                    <div className="d-flex gap-1">
                      <Button size="sm" variant="outline-primary" onClick={() => openEdit(row)}>Edit</Button>
                      <Button size="sm" variant={row.isActive ? 'outline-danger' : 'outline-success'} onClick={() => toggleActive(row)}>
                        {row.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card.Body>
      </Card>

      <Modal show={showForm} onHide={() => setShowForm(false)} centered>
        <Form onSubmit={save}>
          <Modal.Header closeButton><Modal.Title className="h5">{editing ? 'Edit subject' : 'New subject'}</Modal.Title></Modal.Header>
          <Modal.Body className="d-grid gap-3">
            <div>
              <Form.Label>Subject code</Form.Label>
              <Form.Control required minLength={2} maxLength={20} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="MATH" />
            </div>
            <div>
              <Form.Label>Subject name</Form.Label>
              <Form.Control required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Mathematics" />
            </div>
            <div>
              <Form.Label>Description</Form.Label>
              <Form.Control as="textarea" rows={2} maxLength={255} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save subject'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
