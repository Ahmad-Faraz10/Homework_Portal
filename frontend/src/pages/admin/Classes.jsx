import React, { useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import {
  PageHeader, DataTable, Loader, ErrorAlert, PaginationBar, StatusPill, EmptyState, formatDate,
} from '../../components/ui.jsx';

const EMPTY = { name: '', section: '', academicSessionId: '', teacherId: '', roomNumber: '', capacity: 40, subjectIds: [] };

export default function AdminClasses() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [detail, setDetail] = useState(null);
  const [assign, setAssign] = useState({ teacherId: '', subjectId: '' });
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) query.set('search', search.trim());

  const { data, loading, error, reload } = useFetch(() => apiGet(`/admin/classes?${query.toString()}`), [page, search]);
  const { data: sessionData } = useFetch(() => apiGet('/admin/sessions'));
  const { data: teacherData } = useFetch(() => apiGet('/admin/teachers?limit=100'));
  const { data: subjectData } = useFetch(() => apiGet('/admin/subjects'));

  const classrooms = data?.classrooms || data?.items || [];
  const pagination = data?.pagination || { page, limit: 10, total: classrooms.length };
  const sessions = sessionData?.sessions || [];
  const teachers = teacherData?.items || [];
  const subjects = subjectData?.subjects || [];

  const activeSession = useMemo(() => sessions.find((session) => session.isActive), [sessions]);

  const openCreate = () => {
    setForm({ ...EMPTY, academicSessionId: activeSession ? String(activeSession.id) : '' });
    setShowCreate(true);
  };

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost('/admin/classes', {
        ...form,
        academicSessionId: Number(form.academicSessionId),
        teacherId: Number(form.teacherId),
        capacity: Number(form.capacity) || undefined,
        subjectIds: form.subjectIds.map(Number),
      });
      setFlash({ type: 'success', message: 'Classroom created' });
      setShowCreate(false);
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (row) => {
    try {
      const result = await apiGet(`/admin/classes/${row.id}`);
      setDetail(result.classroom ? result : { classroom: result });
      setAssign({ teacherId: '', subjectId: '' });
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const reloadDetail = async () => {
    if (!detail?.classroom?.id) return;
    const result = await apiGet(`/admin/classes/${detail.classroom.id}`);
    setDetail(result.classroom ? result : { classroom: result });
  };

  const addSubjectTeacher = async (event) => {
    event.preventDefault();
    try {
      await apiPost(`/admin/classes/${detail.classroom.id}/subject-teachers`, {
        teacherId: Number(assign.teacherId),
        subjectId: Number(assign.subjectId),
      });
      setFlash({ type: 'success', message: 'Subject teacher assigned' });
      await reloadDetail();
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const removeLink = async (linkId) => {
    try {
      await apiDelete(`/admin/classes/${detail.classroom.id}/subject-teachers/${linkId}`);
      await reloadDetail();
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const toggleStatus = async (row) => {
    try {
      await apiPatch(`/admin/classes/${row.id}`, { status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      reload();
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  const classroom = detail?.classroom;
  const links = detail?.subjectTeachers || detail?.classSubjects || classroom?.classSubjects || [];
  const students = detail?.students || detail?.enrollments || classroom?.enrollments || [];

  return (
    <>
      <PageHeader
        title="Classes & sections"
        subtitle="Create classrooms, assign the class teacher and map subject teachers."
        actions={<Button variant="primary" onClick={openCreate}>New classroom</Button>}
      />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}
      <ErrorAlert message={error} onRetry={reload} />

      <Card>
        <Card.Body>
          <Row className="g-2 mb-3">
            <Col md={5}>
              <Form.Control placeholder="Search class or section" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
            </Col>
          </Row>
          {loading && !data ? <Loader /> : (
            <DataTable
              rows={classrooms}
              empty="No classrooms yet"
              columns={[
                { label: 'Class', render: (row) => <span className="fw-semibold">{row.name} · {row.section}</span> },
                { label: 'Session', render: (row) => row.academicSession?.name || '—' },
                { label: 'Class teacher', render: (row) => row.classTeacher?.fullName || '—' },
                { label: 'Subjects', render: (row) => row._count?.classSubjects ?? (row.classSubjects || []).length },
                { label: 'Students', render: (row) => row._count?.enrollments ?? 0 },
                { label: 'Status', render: (row) => <StatusPill status={row.status} /> },
                {
                  label: 'Actions',
                  render: (row) => (
                    <div className="d-flex gap-1">
                      <Button size="sm" variant="outline-primary" onClick={() => openDetail(row)}>Manage</Button>
                      <Button size="sm" variant={row.status === 'ACTIVE' ? 'outline-danger' : 'outline-success'} onClick={() => toggleStatus(row)}>
                        {row.status === 'ACTIVE' ? 'Disable' : 'Enable'}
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

      <Modal show={showCreate} onHide={() => setShowCreate(false)} centered size="lg">
        <Form onSubmit={create}>
          <Modal.Header closeButton><Modal.Title className="h5">Create classroom</Modal.Title></Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={4}><Form.Label>Class</Form.Label><Form.Control required maxLength={40} placeholder="Grade 10" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Col>
              <Col md={3}><Form.Label>Section</Form.Label><Form.Control required maxLength={10} placeholder="A" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} /></Col>
              <Col md={5}>
                <Form.Label>Academic session</Form.Label>
                <Form.Select required value={form.academicSessionId} onChange={(e) => setForm({ ...form, academicSessionId: e.target.value })}>
                  <option value="">Select session</option>
                  {sessions.map((session) => <option key={session.id} value={session.id}>{session.name}{session.isActive ? ' (active)' : ''}</option>)}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label>Class teacher</Form.Label>
                <Form.Select required value={form.teacherId} onChange={(e) => setForm({ ...form, teacherId: e.target.value })}>
                  <option value="">Select teacher</option>
                  {teachers.map((teacher) => <option key={teacher.id} value={teacher.teacherProfile?.id ?? teacher.id}>{teacher.fullName}</option>)}
                </Form.Select>
              </Col>
              <Col md={3}><Form.Label>Room</Form.Label><Form.Control maxLength={20} value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} /></Col>
              <Col md={3}><Form.Label>Capacity</Form.Label><Form.Control type="number" min={1} max={200} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Col>
              <Col md={12}>
                <Form.Label>Subjects</Form.Label>
                <div className="border rounded-3 p-2 d-flex flex-wrap gap-3">
                  {subjects.length === 0 ? <span className="small text-muted">Create subjects first.</span> : subjects.filter((s) => s.isActive).map((subject) => (
                    <Form.Check
                      key={subject.id}
                      type="checkbox"
                      id={`subject-${subject.id}`}
                      label={`${subject.code} · ${subject.name}`}
                      checked={form.subjectIds.includes(subject.id)}
                      onChange={(e) => setForm({
                        ...form,
                        subjectIds: e.target.checked
                          ? [...form.subjectIds, subject.id]
                          : form.subjectIds.filter((id) => id !== subject.id),
                      })}
                    />
                  ))}
                </div>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Creating…' : 'Create classroom'}</Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={Boolean(detail)} onHide={() => setDetail(null)} centered size="lg">
        <Modal.Header closeButton><Modal.Title className="h5">{classroom ? `${classroom.name} · ${classroom.section}` : 'Classroom'}</Modal.Title></Modal.Header>
        <Modal.Body>
          {!classroom ? <Loader /> : (
            <>
              <Row className="g-3 mb-3">
                <Col md={6}><div className="text-muted small">Class teacher</div><div className="fw-semibold">{classroom.classTeacher?.fullName || '—'}</div></Col>
                <Col md={3}><div className="text-muted small">Session</div><div>{classroom.academicSession?.name || '—'}</div></Col>
                <Col md={3}><div className="text-muted small">Status</div><StatusPill status={classroom.status} /></Col>
              </Row>

              <h6 className="fw-semibold">Subject teachers</h6>
              <DataTable
                rows={links}
                empty="No subject teacher assigned yet"
                columns={[
                  { label: 'Subject', render: (row) => row.subject?.name || row.subjectName || '—' },
                  { label: 'Teacher', render: (row) => row.teacher?.fullName || row.teacherName || '—' },
                  { label: 'Since', render: (row) => <span className="small text-muted">{formatDate(row.createdAt)}</span> },
                  { label: '', render: (row) => <Button size="sm" variant="outline-danger" onClick={() => removeLink(row.id)}>Remove</Button> },
                ]}
              />
              <Form onSubmit={addSubjectTeacher} className="row g-2 align-items-end mt-2">
                <Col md={5}>
                  <Form.Label className="small">Teacher</Form.Label>
                  <Form.Select required value={assign.teacherId} onChange={(e) => setAssign({ ...assign, teacherId: e.target.value })}>
                    <option value="">Select teacher</option>
                    {teachers.map((teacher) => <option key={teacher.id} value={teacher.teacherProfile?.id ?? teacher.id}>{teacher.fullName}</option>)}
                  </Form.Select>
                </Col>
                <Col md={5}>
                  <Form.Label className="small">Subject</Form.Label>
                  <Form.Select required value={assign.subjectId} onChange={(e) => setAssign({ ...assign, subjectId: e.target.value })}>
                    <option value="">Select subject</option>
                    {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}
                  </Form.Select>
                </Col>
                <Col md={2}><Button type="submit" className="w-100">Assign</Button></Col>
              </Form>

              <h6 className="fw-semibold mt-4">Enrolled students</h6>
              {students.length === 0 ? <EmptyState title="No approved students yet" hint="Students appear once their registration is approved." /> : (
                <ul className="list-unstyled small mb-0">
                  {students.map((student) => (
                    <li key={student.id} className="d-flex justify-content-between border-bottom py-1">
                      <span>{student.student?.fullName || student.user?.fullName || student.fullName || 'Student'}</span>
                      <StatusPill status={student.status || student.approvalStatus} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Modal.Body>
      </Modal>
    </>
  );
}
