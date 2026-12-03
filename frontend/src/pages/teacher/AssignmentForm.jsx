import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiDelete, apiGet, apiPatch, apiPost, downloadFile } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { PageHeader, Loader, ErrorAlert } from '../../components/ui.jsx';

const EMPTY = {
  title: '', classroomId: '', subjectId: '', instructions: '', maxMarks: 20,
  publishDate: '', dueDate: '', allowLate: false, allowResubmission: false,
};

const toInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export default function TeacherAssignmentForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const { data: profile } = useFetch(() => apiGet('/teachers/profile'));
  const { data: existing, loading: loadingExisting, error: loadError } = useFetch(
    () => (isEdit ? apiGet(`/assignments/${id}`) : Promise.resolve(null)),
    [id]
  );
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);

  const classrooms = profile?.classrooms || [];
  const subjectLinks = profile?.subjects || [];
  const assignment = existing?.assignment || existing;

  useEffect(() => {
    if (!assignment) return;
    setForm({
      title: assignment.title || '',
      classroomId: String(assignment.classroomId || assignment.classroom?.id || ''),
      subjectId: String(assignment.subjectId || assignment.subject?.id || ''),
      instructions: assignment.instructions || '',
      maxMarks: assignment.maxMarks ?? 20,
      publishDate: toInput(assignment.publishDate),
      dueDate: toInput(assignment.dueDate),
      allowLate: Boolean(assignment.allowLate),
      allowResubmission: Boolean(assignment.allowResubmission),
    });
    setAttachments(assignment.attachments || []);
  }, [assignment]);

  const buildFormData = () => {
    const fd = new FormData();
    fd.append('title', form.title);
    fd.append('classroomId', form.classroomId);
    fd.append('subjectId', form.subjectId);
    fd.append('instructions', form.instructions);
    fd.append('maxMarks', String(form.maxMarks));
    fd.append('dueDate', form.dueDate ? new Date(form.dueDate).toISOString() : '');
    if (form.publishDate) fd.append('publishDate', new Date(form.publishDate).toISOString());
    fd.append('allowLate', String(form.allowLate));
    fd.append('allowResubmission', String(form.allowResubmission));
    files.forEach((file) => fd.append('attachments', file));
    return fd;
  };

  const submit = async (status) => {
    setBusy(true);
    setFlash(null);
    try {
      const fd = buildFormData();
      fd.append('status', status);
      if (isEdit) {
        await apiPatch(`/assignments/${id}`, fd);
      } else {
        await apiPost('/assignments', fd);
      }
      navigate('/teacher/assignments');
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const removeAttachment = async (attachmentId) => {
    try {
      await apiDelete(`/assignments/${id}/attachments/${attachmentId}`);
      setAttachments(attachments.filter((item) => item.id !== attachmentId));
    } catch (err) {
      setFlash({ type: 'danger', message: err.message });
    }
  };

  if (isEdit && loadingExisting) return <Loader label="Loading assignment…" />;

  return (
    <>
      <PageHeader
        title={isEdit ? 'Edit assignment' : 'Create assignment'}
        subtitle="Publish homework only for your assigned subjects and classrooms."
        actions={<Button as={Link} to="/teacher/assignments" variant="outline-secondary">Back to list</Button>}
      />
      <ErrorAlert message={loadError} />
      {flash && <Alert variant={flash.type} dismissible onClose={() => setFlash(null)}>{flash.message}</Alert>}

      <Card>
        <Card.Body>
          <Form onSubmit={(event) => { event.preventDefault(); submit('PUBLISHED'); }}>
            <Row className="g-3">
              <Col md={8}>
                <Form.Label>Assignment title</Form.Label>
                <Form.Control required minLength={3} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Col>
              <Col md={4}>
                <Form.Label>Maximum marks</Form.Label>
                <Form.Control required type="number" min={1} max={1000} value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} />
              </Col>
              <Col md={6}>
                <Form.Label>Classroom</Form.Label>
                <Form.Select required value={form.classroomId} onChange={(e) => setForm({ ...form, classroomId: e.target.value })}>
                  <option value="">Select classroom</option>
                  {classrooms.map((classroom) => (
                    <option key={classroom.id} value={classroom.id}>{classroom.name} · {classroom.section}</option>
                  ))}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label>Subject</Form.Label>
                <Form.Select required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                  <option value="">Select subject</option>
                  {subjectLinks.map((link) => {
                    const subject = link.subject || link;
                    return <option key={subject.id} value={subject.id}>{subject.code ? `${subject.code} · ` : ''}{subject.name}</option>;
                  })}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label>Publication date</Form.Label>
                <Form.Control type="datetime-local" value={form.publishDate} onChange={(e) => setForm({ ...form, publishDate: e.target.value })} />
                <Form.Text className="text-muted">Leave blank to publish immediately.</Form.Text>
              </Col>
              <Col md={6}>
                <Form.Label>Submission deadline</Form.Label>
                <Form.Control required type="datetime-local" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </Col>
              <Col md={12}>
                <Form.Label>Instructions</Form.Label>
                <Form.Control required as="textarea" rows={6} minLength={3} maxLength={20000} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
              </Col>
              <Col md={12}>
                <Form.Label>Question attachments</Form.Label>
                <Form.Control type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
                <Form.Text className="text-muted">PDF, images or documents. Up to 3 files, 10 MB each.</Form.Text>
                {attachments.length > 0 && (
                  <ul className="list-unstyled small mt-2 mb-0">
                    {attachments.map((file) => (
                      <li key={file.id} className="d-flex justify-content-between border-bottom py-1">
                        <button
                          type="button"
                          className="btn btn-link p-0 small"
                          onClick={() => downloadFile(`/files/assignment/${file.id}`, file.fileName)}
                        >
                          {file.fileName || file.originalName}
                        </button>
                        {isEdit ? <Button size="sm" variant="outline-danger" onClick={() => removeAttachment(file.id)}>Remove</Button> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Col>
              <Col md={6}>
                <Form.Check type="switch" id="allowLate" label="Allow late submissions" checked={form.allowLate} onChange={(e) => setForm({ ...form, allowLate: e.target.checked })} />
              </Col>
              <Col md={6}>
                <Form.Check type="switch" id="allowResubmission" label="Allow resubmission" checked={form.allowResubmission} onChange={(e) => setForm({ ...form, allowResubmission: e.target.checked })} />
              </Col>
            </Row>
            <div className="d-flex gap-2 mt-4">
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Publish assignment'}</Button>
              <Button type="button" variant="outline-primary" disabled={busy} onClick={() => submit('DRAFT')}>Save as draft</Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </>
  );
}
