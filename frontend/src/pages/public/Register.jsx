import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { apiGet, apiPost } from '../../services/api.js';

const EMPTY = {
  fullName: '',
  admissionNo: '',
  rollNo: '',
  email: '',
  mobile: '',
  password: '',
  confirmPassword: '',
  academicSessionId: '',
  classLevel: '',
  section: '',
  guardianName: '',
  guardianPhone: '',
};

export default function Register() {
  const [form, setForm] = useState(EMPTY);
  const [sessions, setSessions] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiGet('/auth/sessions')
      .then((data) => {
        if (!active) return;
        const list = data.sessions || [];
        setSessions(list);
        const activeSession = list.find((s) => s.isActive) || list[0];
        if (activeSession) setForm((current) => ({ ...current, academicSessionId: String(activeSession.id) }));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoadingOptions(false));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!form.academicSessionId) return;
    let active = true;
    apiGet('/auth/classrooms', { params: { academicSessionId: form.academicSessionId } })
      .then((data) => {
        if (!active) return;
        setClassrooms(data.classrooms || []);
        setForm((current) => ({ ...current, classLevel: '', section: '' }));
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [form.academicSessionId]);

  const classLevels = useMemo(
    () => [...new Set(classrooms.map((room) => room.name))].sort(),
    [classrooms]
  );
  const sections = useMemo(
    () => [...new Set(classrooms.filter((room) => room.name === form.classLevel).map((room) => room.section))].sort(),
    [classrooms, form.classLevel]
  );

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (form.password.length < 8) {
      setError('Use at least 8 characters for the password.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        fullName: form.fullName,
        admissionNo: form.admissionNo,
        rollNo: form.rollNo || undefined,
        email: form.email,
        mobile: form.mobile,
        password: form.password,
        academicSessionId: Number(form.academicSessionId),
        classLevel: form.classLevel,
        section: form.section,
        guardianName: form.guardianName,
        guardianPhone: form.guardianPhone,
      };
      const response = await apiPost('/auth/register', payload);
      setSuccess(response.message || 'Registration submitted.');
      setForm({ ...EMPTY, academicSessionId: form.academicSessionId });
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Col lg={9}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h1 className="h4 fw-bold mb-1">Student registration</h1>
              <p className="text-muted small mb-4">
                Your class teacher must approve this request before homework and marks become visible.
              </p>

              {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}
              {success && (
                <Alert variant="success" className="small">
                  {success} <Link to="/login" className="alert-link">Go to sign in</Link>
                </Alert>
              )}

              {loadingOptions ? (
                <div className="text-muted small"><Spinner size="sm" animation="border" className="me-2" />Loading classes…</div>
              ) : (
                <Form onSubmit={handleSubmit}>
                  <h2 className="h6 fw-semibold text-uppercase text-muted mb-3">Student details</h2>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="reg-name">
                        <Form.Label>Full name</Form.Label>
                        <Form.Control value={form.fullName} onChange={update('fullName')} required minLength={3} />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="reg-admission">
                        <Form.Label>Admission number</Form.Label>
                        <Form.Control value={form.admissionNo} onChange={update('admissionNo')} required />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="reg-roll">
                        <Form.Label>Roll number</Form.Label>
                        <Form.Control value={form.rollNo} onChange={update('rollNo')} />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="reg-email">
                        <Form.Label>Email address</Form.Label>
                        <Form.Control type="email" value={form.email} onChange={update('email')} required />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="reg-mobile">
                        <Form.Label>Mobile number</Form.Label>
                        <Form.Control value={form.mobile} onChange={update('mobile')} required placeholder="+91 98765 43210" />
                      </Form.Group>
                    </Col>
                  </Row>

                  <h2 className="h6 fw-semibold text-uppercase text-muted mt-4 mb-3">Class details</h2>
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="reg-session">
                        <Form.Label>Academic session</Form.Label>
                        <Form.Select value={form.academicSessionId} onChange={update('academicSessionId')} required>
                          <option value="">Select session</option>
                          {sessions.map((session) => (
                            <option key={session.id} value={session.id}>
                              {session.name}{session.isActive ? ' (active)' : ''}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group controlId="reg-class">
                        <Form.Label>Class</Form.Label>
                        <Form.Select value={form.classLevel} onChange={update('classLevel')} required>
                          <option value="">Select class</option>
                          {classLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group controlId="reg-section">
                        <Form.Label>Section</Form.Label>
                        <Form.Select value={form.section} onChange={update('section')} required disabled={!form.classLevel}>
                          <option value="">Select section</option>
                          {sections.map((section) => <option key={section} value={section}>{section}</option>)}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                  </Row>
                  {!classrooms.length && (
                    <p className="text-muted small mt-2 mb-0">
                      No active classrooms are open for this session yet. Ask the school office to publish the class list.
                    </p>
                  )}

                  <h2 className="h6 fw-semibold text-uppercase text-muted mt-4 mb-3">Parent / guardian</h2>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="reg-guardian">
                        <Form.Label>Guardian name</Form.Label>
                        <Form.Control value={form.guardianName} onChange={update('guardianName')} required />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="reg-guardian-phone">
                        <Form.Label>Guardian contact</Form.Label>
                        <Form.Control value={form.guardianPhone} onChange={update('guardianPhone')} required />
                      </Form.Group>
                    </Col>
                  </Row>

                  <h2 className="h6 fw-semibold text-uppercase text-muted mt-4 mb-3">Account password</h2>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="reg-password">
                        <Form.Label>Password</Form.Label>
                        <Form.Control type="password" value={form.password} onChange={update('password')} required minLength={8} />
                        <Form.Text>At least 8 characters, including a letter and a number.</Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="reg-confirm">
                        <Form.Label>Confirm password</Form.Label>
                        <Form.Control type="password" value={form.confirmPassword} onChange={update('confirmPassword')} required />
                      </Form.Group>
                    </Col>
                  </Row>

                  <Button type="submit" className="mt-4" disabled={busy}>
                    {busy ? <><Spinner size="sm" animation="border" className="me-2" />Submitting…</> : 'Submit registration'}
                  </Button>
                  <Link to="/login" className="btn btn-link">I already have an account</Link>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
