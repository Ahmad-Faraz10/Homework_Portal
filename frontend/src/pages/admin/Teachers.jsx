import React, { useState } from 'react';
import { Alert, Button, Card, Form, Modal, Spinner } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable, ErrorAlert, Loader, PageHeader, StatusPill, formatDate } from '../../components/ui.jsx';

/** Admin can add a teacher, look at a profile and remove the account. */
export default function AdminTeachers() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');
  const [created, setCreated] = useState(null);
  const [form, setForm] = useState({ fullName: '', email: '', employeeId: '', department: '', password: '' });

  const updateField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const openAdd = () => {
    setForm({ fullName: '', email: '', employeeId: '', department: '', password: '' });
    setAddError('');
    setCreated(null);
    setAdding(true);
  };

  const closeAdd = () => {
    setAdding(false);
    setCreated(null);
    setAddError('');
  };

  const submitTeacher = async (event) => {
    event.preventDefault();
    setAddError('');
    setAddBusy(true);
    try {
      const response = await apiPost('/admin/teachers', form);
      setCreated(response.data.credentials);
      toast.success(response.message || 'Teacher added');
      reload();
    } catch (err) {
      setAddError(err.message || 'Could not add the teacher');
    } finally {
      setAddBusy(false);
    }
  };

  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/teachers'), []);
  const teachers = (data?.teachers || []).filter((teacher) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [teacher.name, teacher.email, teacher.employeeId, teacher.department].filter(Boolean).join(' ').toLowerCase().includes(term);
  });

  const openProfile = async (teacher) => {
    setSelected(teacher);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await apiGet(`/admin/teachers/${teacher.id}`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleAccount = async (teacher) => {
    const removing = teacher.status === 'ACTIVE';
    if (removing && !window.confirm(`Remove ${teacher.name}? They will not be able to sign in.`)) return;
    setBusyId(teacher.id);
    try {
      const response = removing
        ? await apiDelete(`/admin/users/${teacher.id}`)
        : await apiPatch(`/admin/users/${teacher.id}/restore`);
      toast.success(response.message || 'Account updated');
      setSelected(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const deletePermanently = async (teacher) => {
    const ok = window.confirm(
      `Delete ${teacher.name} permanently? Their homework and the answers to it will be removed too. This cannot be undone.`,
    );
    if (!ok) return;
    setBusyId(teacher.id);
    try {
      const response = await apiDelete(`/admin/teachers/${teacher.id}/permanent`);
      toast.success(response.message || 'Teacher deleted');
      setSelected(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Add a teacher, open a profile to see the homework they gave, or remove the account."
        actions={
          <>
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 240 }}
              placeholder="Search teacher"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Button size="sm" variant="primary" onClick={openAdd}>Add teacher</Button>
          </>
        }
      />
      <ErrorAlert message={error} onRetry={reload} />
      <Card className="border-0 shadow-sm">
        <Card.Body>
          {loading ? (
            <Loader />
          ) : (
            <DataTable
              rows={teachers}
              empty="No teachers found"
              columns={[
                { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                { label: 'Email', render: (row) => row.email || '—' },
                { label: 'Employee ID', render: (row) => row.employeeId || '—' },
                { label: 'Department', render: (row) => row.department || '—' },
                { label: 'Homework', render: (row) => row.homeworkCount ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                { label: 'Joined', render: (row) => formatDate(row.joinedAt) },
                {
                  label: '',
                  render: (row) => (
                    <div className="d-flex gap-2 justify-content-end">
                      <Button size="sm" variant="outline-primary" onClick={() => openProfile(row)}>View</Button>
                      <Button
                        size="sm"
                        variant={row.status === 'ACTIVE' ? 'outline-danger' : 'outline-success'}
                        disabled={busyId === row.id}
                        onClick={() => toggleAccount(row)}
                      >
                        {row.status === 'ACTIVE' ? 'Remove' : 'Restore'}
                      </Button>
                      <Button size="sm" variant="danger" disabled={busyId === row.id} onClick={() => deletePermanently(row)}>
                        Delete
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card.Body>
      </Card>

      <Modal show={Boolean(selected)} onHide={() => setSelected(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Teacher profile</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailLoading && <Loader />}
          {!detailLoading && detail && (
            <>
              <dl className="row mb-3">
                <dt className="col-5 col-sm-4">Name</dt><dd className="col-7 col-sm-8 fw-semibold">{detail.teacher.name}</dd>
                <dt className="col-5 col-sm-4">Employee ID</dt><dd className="col-7 col-sm-8">{detail.teacher.employeeId || '—'}</dd>
                <dt className="col-5 col-sm-4">Email</dt><dd className="col-7 col-sm-8">{detail.teacher.email || '—'}</dd>
                <dt className="col-5 col-sm-4">Department</dt><dd className="col-7 col-sm-8">{detail.teacher.department || '—'}</dd>
                <dt className="col-5 col-sm-4">Qualification</dt><dd className="col-7 col-sm-8">{detail.teacher.qualification || '—'}</dd>
                <dt className="col-5 col-sm-4">Homework given</dt><dd className="col-7 col-sm-8">{detail.teacher.homeworkCount ?? 0}</dd>
                <dt className="col-5 col-sm-4">Status</dt><dd className="col-7 col-sm-8"><StatusPill status={detail.teacher.status} /></dd>
                <dt className="col-5 col-sm-4">Joined</dt><dd className="col-7 col-sm-8">{formatDate(detail.teacher.joinedAt)}</dd>
              </dl>
              <h3 className="h6 fw-semibold">Homework given</h3>
              <DataTable
                rows={detail.homework}
                empty="This teacher has not given homework yet"
                columns={[
                  { label: 'Title', render: (row) => row.title },
                  { label: 'Class', render: (row) => row.className },
                  { label: 'Subject', render: (row) => row.subject },
                  { label: 'Answers', render: (row) => row.submittedCount ?? 0 },
                  { label: 'Due', render: (row) => formatDate(row.dueDate) },
                ]}
              />
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          {selected && (
            <Button variant="danger" disabled={busyId === selected.id} onClick={() => deletePermanently(selected)}>
              Delete permanently
            </Button>
          )}
          {selected && (
            <Button
              variant={selected.status === 'ACTIVE' ? 'danger' : 'success'}
              disabled={busyId === selected.id}
              onClick={() => toggleAccount(selected)}
            >
              {busyId === selected.id && <Spinner size="sm" animation="border" className="me-2" />}
              {selected.status === 'ACTIVE' ? 'Remove account' : 'Restore account'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
        </Modal.Footer>
      </Modal>
      <Modal show={adding} onHide={closeAdd} centered>
        <Form onSubmit={submitTeacher}>
          <Modal.Header closeButton>
            <Modal.Title className="h6 mb-0">Add a teacher</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {addError && <Alert variant="danger" className="py-2 small">{addError}</Alert>}
            {created ? (
              <Alert variant="success" className="small mb-0">
                <div className="fw-semibold mb-1">Teacher added. Give them these sign-in details:</div>
                <div>Email: <strong>{created.email}</strong></div>
                <div>Password: <strong>{created.password}</strong></div>
                <div className="text-muted mt-1">Write the password down now. They can change it after signing in.</div>
              </Alert>
            ) : (
              <>
                <Form.Group className="mb-3" controlId="teacher-name">
                  <Form.Label>Full name</Form.Label>
                  <Form.Control required value={form.fullName} onChange={updateField('fullName')} placeholder="Priya Sharma" />
                </Form.Group>
                <Form.Group className="mb-3" controlId="teacher-email">
                  <Form.Label>Email (used to sign in)</Form.Label>
                  <Form.Control
                    required
                    type="email"
                    value={form.email}
                    onChange={updateField('email')}
                    placeholder="priya.sharma@school.edu"
                  />
                </Form.Group>
                <div className="row g-3 mb-3">
                  <Form.Group className="col-sm-6" controlId="teacher-employee-id">
                    <Form.Label>Employee ID <span className="text-muted">(optional)</span></Form.Label>
                    <Form.Control value={form.employeeId} onChange={updateField('employeeId')} placeholder="Made for you if blank" />
                  </Form.Group>
                  <Form.Group className="col-sm-6" controlId="teacher-department">
                    <Form.Label>Department <span className="text-muted">(optional)</span></Form.Label>
                    <Form.Control value={form.department} onChange={updateField('department')} placeholder="Mathematics" />
                  </Form.Group>
                </div>
                <Form.Group className="mb-0" controlId="teacher-password">
                  <Form.Label>Password <span className="text-muted">(optional)</span></Form.Label>
                  <Form.Control
                    type="text"
                    value={form.password}
                    onChange={updateField('password')}
                    placeholder="Leave blank and we make one for you"
                  />
                  <Form.Text muted>At least 6 characters when you type your own.</Form.Text>
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            {created ? (
              <Button variant="primary" onClick={closeAdd}>Done</Button>
            ) : (
              <>
                <Button variant="secondary" onClick={closeAdd} disabled={addBusy}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={addBusy}>
                  {addBusy && <Spinner size="sm" animation="border" className="me-2" />}
                  Add teacher
                </Button>
              </>
            )}
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
