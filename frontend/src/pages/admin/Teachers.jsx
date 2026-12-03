import React, { useState } from 'react';
import { Button, Card, Modal, Spinner } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable, ErrorAlert, Loader, PageHeader, StatusPill, formatDate } from '../../components/ui.jsx';

/** Admin can look at a teacher profile and remove the account. Nothing else. */
export default function AdminTeachers() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/teachers'), []);
  const teachers = (data?.teachers || []).filter((teacher) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [teacher.name, teacher.email, teacher.employeeId].filter(Boolean).join(' ').toLowerCase().includes(term);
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

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Open a profile to see the homework a teacher has given, or remove the account."
        actions={
          <input
            className="form-control form-control-sm"
            style={{ maxWidth: 240 }}
            placeholder="Search teacher"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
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
    </>
  );
}
