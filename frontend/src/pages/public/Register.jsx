import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { apiPost } from '../../services/api.js';

const EMPTY = {
  fullName: '',
  mobile: '',
  classLevel: '',
  section: '',
  contact: '',
};

export default function Register() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const response = await apiPost('/auth/register', {
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        classLevel: form.classLevel.trim(),
        section: form.section.trim(),
        contact: form.contact.trim(),
      });
      setResult({
        message: response.message || 'Registration submitted.',
        loginId: response.data?.loginId,
        temporaryPassword: response.data?.temporaryPassword,
      });
      setForm(EMPTY);
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Col lg={7} md={9}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h1 className="h4 fw-bold mb-1">Student registration</h1>
              <p className="text-muted small mb-4">
                Enter your details once. Your class teacher must approve the request before homework and marks become visible.
              </p>

              {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}

              {result && (
                <Alert variant="success" className="small">
                  <div className="fw-semibold mb-1">{result.message}</div>
                  {result.temporaryPassword && (
                    <div className="mb-1">
                      Sign in with mobile number <strong>{result.loginId}</strong> and password{' '}
                      <code className="fs-6">{result.temporaryPassword}</code>. Change it after your first sign in.
                    </div>
                  )}
                  <Link to="/login" className="alert-link">Go to sign in</Link>
                </Alert>
              )}

              <Form onSubmit={handleSubmit}>
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Group controlId="reg-name">
                      <Form.Label>Full name</Form.Label>
                      <Form.Control
                        value={form.fullName}
                        onChange={update('fullName')}
                        required
                        minLength={3}
                        placeholder="Aarav Mehta"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="reg-mobile">
                      <Form.Label>Mobile number</Form.Label>
                      <Form.Control
                        value={form.mobile}
                        onChange={update('mobile')}
                        required
                        inputMode="tel"
                        pattern="[0-9+\-\s()]{7,20}"
                        placeholder="98765 43210"
                      />
                      <Form.Text>This becomes your sign-in ID.</Form.Text>
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="reg-class">
                      <Form.Label>Class</Form.Label>
                      <Form.Control
                        value={form.classLevel}
                        onChange={update('classLevel')}
                        required
                        placeholder="Grade 10"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="reg-section">
                      <Form.Label>Section</Form.Label>
                      <Form.Control
                        value={form.section}
                        onChange={update('section')}
                        required
                        placeholder="A"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="reg-contact">
                      <Form.Label>Contact number</Form.Label>
                      <Form.Control
                        value={form.contact}
                        onChange={update('contact')}
                        required
                        inputMode="tel"
                        pattern="[0-9+\-\s()]{7,20}"
                        placeholder="Parent or guardian contact"
                      />
                    </Form.Group>
                  </Col>
                </Row>

                <Button type="submit" className="mt-4" disabled={busy}>
                  {busy ? <><Spinner size="sm" animation="border" className="me-2" />Submitting…</> : 'Submit registration'}
                </Button>
                <Link to="/login" className="btn btn-link">I already have an account</Link>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
