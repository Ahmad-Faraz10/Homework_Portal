import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';

const ROLE_HOME = { ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' };

const DEMO_ACCOUNTS = [
  ['Administrator', 'admin@school.edu', 'Admin@12345'],
  ['Teacher', 'priya.sharma@school.edu', 'Demo@12345'],
  ['Student', 'aarav@student.edu', 'Demo@12345'],
];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (user) navigate(ROLE_HOME[user.role] || '/', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const account = await login(form.email.trim(), form.password);
      const target = location.state?.from || ROLE_HOME[account.role] || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (email, password) => setForm({ email, password });

  return (
    <Container className="py-5">
      <Row className="justify-content-center g-4">
        <Col lg={5} md={7}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h1 className="h4 fw-bold mb-1">Sign in</h1>
              <p className="text-muted small mb-4">Administrators, teachers and students use the same form.</p>

              {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}

              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3" controlId="login-email">
                  <Form.Label>Email address</Form.Label>
                  <Form.Control
                    type="email"
                    autoComplete="username"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </Form.Group>
                <Form.Group className="mb-3" controlId="login-password">
                  <Form.Label>Password</Form.Label>
                  <Form.Control
                    type="password"
                    autoComplete="current-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                  />
                </Form.Group>
                <Button type="submit" className="w-100" disabled={busy}>
                  {busy ? <><Spinner size="sm" animation="border" className="me-2" />Signing in…</> : 'Sign in'}
                </Button>
              </Form>

              <p className="text-muted small mt-3 mb-0">
                New student? <Link to="/register">Create a registration request</Link> — a class teacher must approve it.
              </p>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={4} md={5}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Body>
              <h2 className="h6 fw-semibold mb-2">Demonstration accounts</h2>
              <p className="text-muted small">
                Seeded demo data. Click an account to fill the form, then sign in.
              </p>
              <div className="d-grid gap-2">
                {DEMO_ACCOUNTS.map(([role, email, password]) => (
                  <button
                    type="button"
                    key={email}
                    className="btn btn-light text-start border"
                    onClick={() => fillDemo(email, password)}
                  >
                    <div className="fw-semibold small">{role}</div>
                    <div className="text-muted" style={{ fontSize: '.78rem' }}>{email}</div>
                  </button>
                ))}
              </div>
              <p className="text-muted small mt-3 mb-0">
                Change the seeded passwords from Settings before using the portal with real student data.
              </p>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
