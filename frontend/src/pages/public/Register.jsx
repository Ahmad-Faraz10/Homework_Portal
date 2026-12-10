import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { apiPost } from '../../services/api.js';
import { CLASS_LEVELS, SECTION_LETTERS } from '../../config/academics.js';

const EMPTY = {
  fullName: '',
  mobile: '',
  classLevel: '',
  section: '',
  parentName: '',
};

/** Students register with five easy fields: name, mobile, class, section, parent name. */
export default function Register() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.fullName.trim()) return setError('Please write your full name');
    if (!form.mobile.trim()) return setError('Please write your mobile number');
    if (!form.classLevel) return setError('Please choose your class');
    if (!form.section) return setError('Please choose your section');
    if (!form.parentName.trim()) return setError("Please write your parent's name");

    setBusy(true);
    try {
      const response = await apiPost('/auth/register', { ...form, role: 'STUDENT' });
      setResult(response.data || {});
      setForm(EMPTY);
    } catch (err) {
      setError(err.message || 'Could not create your account');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container className="py-4 py-md-5">
      <Row className="justify-content-center">
        <Col md={9} lg={7} xl={6}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h1 className="h4 fw-bold mb-1">Create my account</h1>
              <p className="text-muted small mb-4">
                Fill these five things. Your teacher and the office will see them.
              </p>

              {result ? (
                <>
                  <Alert variant="success" className="small">
                    Your account is created. The admin must approve it before homework appears.
                  </Alert>
                  <dl className="row small mb-3">
                    <dt className="col-5">Login number</dt>
                    <dd className="col-7 fw-semibold">{result.loginId || form.mobile}</dd>
                    <dt className="col-5">Password</dt>
                    <dd className="col-7 fw-semibold">{result.temporaryPassword || 'The password you chose'}</dd>
                  </dl>
                  <p className="small text-muted">
                    Write these down. After the admin approves your account you can sign in and see your homework.
                  </p>
                  <div className="d-flex gap-2">
                    <Link to="/login" className="btn btn-primary btn-sm">Go to login</Link>
                    <Button size="sm" variant="outline-secondary" onClick={() => setResult(null)}>
                      Register another student
                    </Button>
                  </div>
                </>
              ) : (
                <Form onSubmit={handleSubmit} noValidate>
                  {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}

                  <Form.Group className="mb-3" controlId="reg-name">
                    <Form.Label>Full name</Form.Label>
                    <Form.Control
                      value={form.fullName}
                      onChange={change('fullName')}
                      placeholder="e.g. Ali Ahmad"
                      autoComplete="name"
                    />
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="reg-mobile">
                    <Form.Label>Mobile number</Form.Label>
                    <Form.Control
                      value={form.mobile}
                      onChange={change('mobile')}
                      placeholder="e.g. 03001234567"
                      inputMode="numeric"
                      autoComplete="tel"
                    />
                    <Form.Text>This number is also your login.</Form.Text>
                  </Form.Group>

                  <Row className="g-3 mb-3">
                    <Col xs={6}>
                      <Form.Group controlId="reg-class">
                        <Form.Label>Class</Form.Label>
                        <Form.Select value={form.classLevel} onChange={change('classLevel')}>
                          <option value="">Choose class</option>
                          {CLASS_LEVELS.map((level) => (
                            <option key={level} value={level}>Class {level}</option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col xs={6}>
                      <Form.Group controlId="reg-section">
                        <Form.Label>Section</Form.Label>
                        <Form.Select value={form.section} onChange={change('section')}>
                          <option value="">Choose section</option>
                          {SECTION_LETTERS.map((letter) => (
                            <option key={letter} value={letter}>{letter}</option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                  </Row>

                  <Form.Group className="mb-4" controlId="reg-parent">
                    <Form.Label>Parent&apos;s name</Form.Label>
                    <Form.Control
                      value={form.parentName}
                      onChange={change('parentName')}
                      placeholder="e.g. Ahmad Khan"
                    />
                  </Form.Group>

                  <Button type="submit" className="w-100" disabled={busy}>
                    {busy && <Spinner size="sm" animation="border" className="me-2" />}
                    Create my account
                  </Button>

                  <p className="text-center small text-muted mt-3 mb-0">
                    Already registered? <Link to="/login">Sign in</Link>
                  </p>
                </Form>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
