import React, { useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { apiGet, apiPatch } from '../../services/api.js';
import useFetch from '../../hooks/useFetch.js';
import { ErrorAlert, Loader, PageHeader, StatCard, formatDateTime } from '../../components/ui.jsx';
import { CLASS_LEVELS, SECTION_LETTERS } from '../../config/academics.js';

const emptyForm = { fullName: '', parentName: '', classLevel: '', section: '', currentPassword: '', newPassword: '' };

/**
 * The student's own profile.
 *
 * Name, parent's name, section and password are changed right here. A class
 * change is sent to the admin: the student keeps the old class (and its
 * homework) until the admin approves it.
 */
export default function StudentProfile() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => apiGet('/students/profile'), []);
  const stats = data?.stats || {};
  const profile = data?.user?.studentProfile || {};
  const currentClass = data?.className || user?.className || '—';
  const currentLevel = String(profile.classLevel || '').replace(/[^\d]/g, '');
  const currentSection = profile.section || '';
  const pendingClassName = data?.pendingClassName || profile.pendingClassName || null;

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(emptyForm);

  const startEdit = () => {
    setFormError('');
    setForm({
      fullName: data?.user?.fullName || user?.fullName || '',
      parentName: profile.parentName || '',
      classLevel: currentLevel,
      section: currentSection,
      currentPassword: '',
      newPassword: '',
    });
    setEditing(true);
  };

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.newPassword && !form.currentPassword) {
      setFormError('Write your current password to set a new password.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        parentName: form.parentName,
        classLevel: form.classLevel,
        section: form.section,
      };
      if (form.newPassword) {
        payload.currentPassword = form.currentPassword;
        payload.newPassword = form.newPassword;
      }
      const response = await apiPatch('/students/profile', payload);
      toast.success(response.message || 'Profile saved');
      setEditing(false);
      setForm(emptyForm);
      await reload();
      await refresh();
    } catch (err) {
      setFormError(err.message || 'Could not save the profile');
      toast.error(err.message || 'Could not save the profile');
    } finally {
      setSaving(false);
    }
  };

  const cancelClassRequest = async () => {
    setSaving(true);
    try {
      const response = await apiPatch('/students/profile', { cancelClassRequest: true });
      toast.success(response.message || 'Class change request cancelled');
      await reload();
      await refresh();
    } catch (err) {
      toast.error(err.message || 'Could not cancel the request');
    } finally {
      setSaving(false);
    }
  };

  const classChanged = editing && form.classLevel && currentLevel && form.classLevel !== currentLevel;

  return (
    <>
      <PageHeader title="My profile" subtitle="Your details, class and password." />
      <ErrorAlert message={error} onRetry={reload} />
      {loading && <Loader />}

      {pendingClassName && (
        <Alert variant="warning" className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <strong>Class change waiting for admin approval.</strong>{' '}
            You asked to move to <strong>{pendingClassName}</strong>
            {data?.pendingClassRequestedAt ? ` on ${formatDateTime(data.pendingClassRequestedAt)}` : ''}.
            Until the admin approves, you stay in <strong>{currentClass}</strong> and see its homework.
          </div>
          <Button size="sm" variant="outline-dark" disabled={saving} onClick={cancelClassRequest}>
            Cancel request
          </Button>
        </Alert>
      )}

      <Row className="g-3">
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Body>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h6 fw-semibold mb-0">About me</h2>
                {!editing && (
                  <Button size="sm" variant="primary" onClick={startEdit}>Edit profile</Button>
                )}
              </div>

              {!editing ? (
                <dl className="row mb-0">
                  <dt className="col-5">Name</dt><dd className="col-7 fw-semibold">{data?.user?.fullName || user?.fullName}</dd>
                  <dt className="col-5">Class</dt>
                  <dd className="col-7 fw-semibold">{currentClass}</dd>
                  <dt className="col-5">Section</dt>
                  <dd className="col-7">{currentSection || '—'}</dd>
                  <dt className="col-5">Mobile number</dt>
                  <dd className="col-7">{profile.mobile || data?.user?.phone || '—'}</dd>
                  <dt className="col-5">Parent&apos;s name</dt>
                  <dd className="col-7">{profile.parentName || '—'}</dd>
                  <dt className="col-5">Admission no.</dt>
                  <dd className="col-7">{profile.admissionNo || '—'}</dd>
                  {pendingClassName && (
                    <>
                      <dt className="col-5">Requested class</dt>
                      <dd className="col-7 text-warning-emphasis fw-semibold">{pendingClassName}</dd>
                    </>
                  )}
                </dl>
              ) : (
                <Form onSubmit={save} noValidate>
                  <Form.Group className="mb-2">
                    <Form.Label className="small fw-semibold">Name</Form.Label>
                    <Form.Control value={form.fullName} onChange={setField('fullName')} placeholder="Your name" />
                  </Form.Group>
                  <Form.Group className="mb-2">
                    <Form.Label className="small fw-semibold">Parent&apos;s name</Form.Label>
                    <Form.Control value={form.parentName} onChange={setField('parentName')} placeholder="Parent's name" />
                  </Form.Group>
                  <Row className="g-2 mb-2">
                    <Col xs={7}>
                      <Form.Group>
                        <Form.Label className="small fw-semibold">Class</Form.Label>
                        <Form.Select value={form.classLevel} onChange={setField('classLevel')} aria-label="Class">
                          {CLASS_LEVELS.map((level) => (
                            <option key={level} value={level}>
                              Class {level}{level === currentLevel ? ' (current)' : ''}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col xs={5}>
                      <Form.Group>
                        <Form.Label className="small fw-semibold">Section</Form.Label>
                        <Form.Select value={form.section} onChange={setField('section')} aria-label="Section">
                          {SECTION_LETTERS.map((letter) => (
                            <option key={letter} value={letter}>{letter}</option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                  </Row>
                  <Form.Text className="d-block text-muted mb-2">
                    Section changes apply right away. A class change needs admin approval — you stay in your current
                    class until the admin approves.
                  </Form.Text>

                  {classChanged && (
                    <Alert variant="info" className="small py-2">
                      You selected <strong>Class {form.classLevel}</strong>. It will be sent to the admin for approval;
                      you remain in <strong>{currentClass}</strong> until then.
                    </Alert>
                  )}

                  <div className="border rounded-3 p-2 mb-3">
                    <div className="small fw-semibold mb-2">Change password (optional)</div>
                    <Row className="g-2">
                      <Col sm={6}>
                        <Form.Group>
                          <Form.Label className="small mb-1">Current password</Form.Label>
                          <Form.Control
                            type="password"
                            autoComplete="current-password"
                            value={form.currentPassword}
                            onChange={setField('currentPassword')}
                            placeholder="Current password"
                          />
                        </Form.Group>
                      </Col>
                      <Col sm={6}>
                        <Form.Group>
                          <Form.Label className="small mb-1">New password</Form.Label>
                          <Form.Control
                            type="password"
                            autoComplete="new-password"
                            value={form.newPassword}
                            onChange={setField('newPassword')}
                            placeholder="At least 6 characters"
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                    <Form.Text className="text-muted">Leave both empty to keep your current password.</Form.Text>
                  </div>

                  {formError && <Alert variant="danger" className="small py-2">{formError}</Alert>}

                  <div className="d-flex flex-wrap gap-2">
                    <Button type="submit" size="sm" variant="primary" disabled={saving}>
                      {saving ? 'Saving…' : 'Save changes'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-secondary"
                      disabled={saving}
                      onClick={() => { setEditing(false); setFormError(''); }}
                    >
                      Cancel
                    </Button>
                  </div>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={6}>
          <Row className="g-3">
            <Col sm={6}><StatCard label="Homework" value={stats.total ?? 0} icon="📚" /></Col>
            <Col sm={6}><StatCard label="Sent" value={stats.done ?? 0} icon="✅" /></Col>
            <Col sm={6}><StatCard label="Checked" value={stats.graded ?? 0} icon="📝" /></Col>
            <Col sm={6}>
              <StatCard
                label="Percentage"
                value={typeof stats.percentage === 'number' ? `${stats.percentage}%` : '—'}
                icon="⭐"
              />
            </Col>
          </Row>
        </Col>
      </Row>
    </>
  );
}
