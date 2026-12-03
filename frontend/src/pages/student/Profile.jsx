import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert, StatusPill, DataTable, formatDate } from '../../components/ui.jsx';

export default function StudentProfile() {
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/profile'));
  const [form, setForm] = useState({ fullName: '', phone: '', parentName: '', parentContact: '' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const student = data?.student;

  useEffect(() => {
    if (!student) return;
    setForm({
      fullName: student.user?.fullName || '',
      phone: student.user?.phone || '',
      parentName: student.parentName || '',
      parentContact: student.parentContact || '',
    });
  }, [student]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFlash(null);
    try {
      const res = await apiPatch('/students/profile', form);
      setFlash({ type: 'success', message: res.message || 'Profile updated' });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFlash(null);
    try {
      const res = await apiPost('/students/change-password', passwords);
      setFlash({ type: 'success', message: res.message || 'Password updated' });
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !student) return <Loader label="Loading profile…" />;
  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  if (!student) return null;

  const enrollments = student.enrollments || [];

  return (
    <>
      <PageHeader title="My profile" subtitle="Keep your contact details up to date." />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}

      <Row className="g-3">
        <Col lg={5}>
          <Card className="mb-3">
            <Card.Header className="bg-white fw-semibold">Account details</Card.Header>
            <Card.Body>
              <Row className="g-2 small">
                <Col xs={6}><span className="text-muted">Admission number</span><div className="fw-semibold">{student.admissionNo}</div></Col>
                <Col xs={6}><span className="text-muted">Roll number</span><div className="fw-semibold">{student.rollNo}</div></Col>
                <Col xs={6}><span className="text-muted">Mobile number</span><div>{student.mobile || student.user?.phone || '—'}</div></Col>
                <Col xs={6}><span className="text-muted">Academic session</span><div>{student.academicSession?.name || '—'}</div></Col>
                <Col xs={6}><span className="text-muted">Account status</span><div><StatusPill status={student.user?.status} /></div></Col>
                <Col xs={6}><span className="text-muted">Registered</span><div>{formatDate(student.user?.createdAt)}</div></Col>
              </Row>
            </Card.Body>
          </Card>

          <Card>
            <Card.Header className="bg-white fw-semibold">Change password</Card.Header>
            <Card.Body>
              <Form onSubmit={changePassword} className="d-grid gap-2">
                <Form.Control
                  required
                  type="password"
                  placeholder="Current password"
                  value={passwords.currentPassword}
                  onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                />
                <Form.Control
                  required
                  type="password"
                  placeholder="New password (min 8 chars)"
                  minLength={8}
                  value={passwords.newPassword}
                  onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                />
                <Button type="submit" variant="outline-primary" disabled={busy}>Update password</Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={7}>
          <Card className="mb-3">
            <Card.Header className="bg-white fw-semibold">Editable details</Card.Header>
            <Card.Body>
              <Form onSubmit={saveProfile}>
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Label className="small">Full name</Form.Label>
                    <Form.Control required minLength={2} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                  </Col>
                  <Col md={6}>
                    <Form.Label className="small">Mobile number</Form.Label>
                    <Form.Control value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </Col>
                  <Col md={6}>
                    <Form.Label className="small">Parent / guardian name</Form.Label>
                    <Form.Control value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} />
                  </Col>
                  <Col md={6}>
                    <Form.Label className="small">Parent / guardian contact</Form.Label>
                    <Form.Control value={form.parentContact} onChange={(e) => setForm({ ...form, parentContact: e.target.value })} />
                  </Col>
                </Row>
                <Button type="submit" className="mt-3" disabled={busy}>Save changes</Button>
              </Form>
            </Card.Body>
          </Card>

          <Card>
            <Card.Header className="bg-white fw-semibold">My classrooms</Card.Header>
            <Card.Body className="p-0">
              <DataTable
                rows={enrollments}
                empty="No classroom enrolment yet"
                columns={[
                  { label: 'Classroom', render: (row) => row.classroom ? `${row.classroom.name} · ${row.classroom.section}` : '—' },
                  { label: 'Teacher', render: (row) => row.classroom?.teacher?.user?.fullName || '—' },
                  { label: 'Session', render: (row) => row.classroom?.academicSession?.name || '—' },
                  { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                ]}
              />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
