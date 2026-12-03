import React, { useState } from 'react';
import { Button, Card, Modal } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable, ErrorAlert, Loader, PageHeader, StatCard, StatusPill, formatDate } from '../../components/ui.jsx';

/** Admin sees every student with their name and class, and can remove an account. */
export default function AdminStudents() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useFetch(() => apiGet('/admin/students'), []);
  const students = (data?.students || []).filter((student) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [student.name, student.mobile, student.className, student.contact].filter(Boolean).join(' ').toLowerCase().includes(term);
  });

  const openProfile = async (student) => {
    setSelected(student);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await apiGet(`/admin/students/${student.id}`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleAccount = async (student) => {
    const removing = student.status === 'ACTIVE';
    if (removing && !window.confirm(`Remove ${student.name}? They will not be able to sign in.`)) return;
    setBusyId(student.id);
    try {
      const response = removing
        ? await apiDelete(`/admin/users/${student.id}`)
        : await apiPatch(`/admin/users/${student.id}/restore`);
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
        title="Students"
        subtitle="Every student with their class, mobile number and marks."
        actions={
          <input
            className="form-control form-control-sm"
            style={{ maxWidth: 240 }}
            placeholder="Search name or class"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />
      <ErrorAlert message={error} onRetry={reload} />

      <div className="mb-3">
        <StatCard label="Students" value={students.length} icon="🎒" />
      </div>

      <Card className="border-0 shadow-sm">
        <Card.Body>
          {loading ? (
            <Loader />
          ) : (
            <DataTable
              rows={students}
              empty="No students found"
              columns={[
                { label: 'Name', render: (row) => <span className="fw-semibold">{row.name}</span> },
                { label: 'Class', render: (row) => row.className || '—' },
                { label: 'Mobile', render: (row) => row.mobile || '—' },
                { label: 'Contact', render: (row) => row.contact || '—' },
                { label: 'Answers sent', render: (row) => row.submittedCount ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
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
          <Modal.Title className="h6 mb-0">Student profile</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailLoading && <Loader />}
          {!detailLoading && detail && (
            <>
              <dl className="row mb-3">
                <dt className="col-5 col-sm-4">Name</dt><dd className="col-7 col-sm-8 fw-semibold">{detail.student.name}</dd>
                <dt className="col-5 col-sm-4">Class</dt><dd className="col-7 col-sm-8">{detail.student.className || '—'}</dd>
                <dt className="col-5 col-sm-4">Mobile</dt><dd className="col-7 col-sm-8">{detail.student.mobile || '—'}</dd>
                <dt className="col-5 col-sm-4">Contact</dt><dd className="col-7 col-sm-8">{detail.student.contact || '—'}</dd>
                <dt className="col-5 col-sm-4">Percentage</dt>
                <dd className="col-7 col-sm-8">{typeof detail.percentage === 'number' ? `${detail.percentage}%` : 'No marks yet'}</dd>
                <dt className="col-5 col-sm-4">Status</dt><dd className="col-7 col-sm-8"><StatusPill status={detail.student.status} /></dd>
                <dt className="col-5 col-sm-4">Joined</dt><dd className="col-7 col-sm-8">{formatDate(detail.student.joinedAt)}</dd>
              </dl>
              <h3 className="h6 fw-semibold">Homework answers</h3>
              <DataTable
                rows={detail.results}
                empty="This student has not sent any answers yet"
                columns={[
                  { label: 'Homework', render: (row) => row.title },
                  { label: 'Subject', render: (row) => row.subject },
                  { label: 'Marks', render: (row) => (typeof row.marks === 'number' ? `${row.marks} / ${row.maxMarks}` : '—') },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                  { label: 'Sent', render: (row) => formatDate(row.submittedAt) },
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
              {selected.status === 'ACTIVE' ? 'Remove account' : 'Restore account'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
