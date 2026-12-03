import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatusPill, DataTable, EmptyState } from '../../components/ui.jsx';

export default function TeacherProfile() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/teachers/profile'));
  const [form, setForm] = useState({ fullName: '', phone: '', qualification: '', department: '', bio: '' });
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.user) {
      setForm({
        fullName: data.user.fullName || '',
        phone: data.user.teacherProfile?.phone || '',
        qualification: data.user.teacherProfile?.qualification || '',
        department: data.user.teacherProfile?.department || '',
        bio: data.user.teacherProfile?.bio || '',
      });
    }
  }, [data]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await apiPatch('/teachers/profile', form);
      setFlash({ type: 'success', message: res.message || 'Profile updated' });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const user = data?.user;
  const subjects = data?.subjects || [];
  const classrooms = data?.classrooms || [];

  return (
    <>
      <PageHeader title="My profile" subtitle="Keep your contact details and teaching information current." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />
      {loading && !data ? <Loader /> : (
        <Row className="g-3">
          <Col lg={5}>
            <Card>
              <Card.Header className="bg-white fw-semibold">Account</Card.Header>
              <Card.Body>
                <div className="mb-2"><span className="text-muted small">Email</span><div className="fw-semibold">{user?.email}</div></div>
                <div className="mb-2"><span className="text-muted small">Employee ID</span><div>{user?.teacherProfile?.employeeId || '—'}</div></div>
                <div className="mb-3"><span className="text-muted small">Account status</span><div><StatusPill status={user?.status} /></div></div>
                <Form onSubmit={save} className="d-grid gap-3">
                  <div><Form.Label className="small">Full name</Form.Label><Form.Control required minLength={3} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
                  <div><Form.Label className="small">Phone</Form.Label><Form.Control maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                  <div><Form.Label className="small">Qualification</Form.Label><Form.Control maxLength={120} value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} /></div>
                  <div><Form.Label className="small">Department</Form.Label><Form.Control maxLength={120} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
                  <div><Form.Label className="small">Short bio</Form.Label><Form.Control as="textarea" rows={3} maxLength={2000} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
                  <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>
          <Col lg={7}>
            <Card>
              <Card.Header className="bg-white fw-semibold">My subjects</Card.Header>
              <Card.Body className="p-0">
                <DataTable
                  rows={subjects}
                  empty="No subject assigned yet — ask the administrator"
                  columns={[
                    { label: 'Subject', render: (row) => row.subject?.name || row.name || '—' },
                    { label: 'Code', render: (row) => row.subject?.code || row.code || '—' },
                    { label: 'Class', render: (row) => (row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : row.classSubject?.classroom ? `${row.classSubject.classroom.name} · ${row.classSubject.classroom.section}` : '—') },
                  ]}
                />
              </Card.Body>
            </Card>
            <Card className="mt-3">
              <Card.Header className="bg-white fw-semibold">My classrooms</Card.Header>
              <Card.Body>
                {classrooms.length === 0 ? <EmptyState title="No classroom assigned" hint="Classrooms appear once the admin maps you to one." /> : (
                  <Row className="g-2">
                    {classrooms.map((classroom) => (
                      <Col sm={6} key={classroom.id}>
                        <div className="border rounded-3 p-3 h-100">
                          <div className="fw-semibold">{classroom.name} · {classroom.section}</div>
                          <div className="small text-muted">{classroom.academicSession?.name || ''}</div>
                          <div className="small mt-1">{classroom._count?.enrollments ?? 0} students</div>
                        </div>
                      </Col>
                    ))}
                  </Row>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </>
  );
}
