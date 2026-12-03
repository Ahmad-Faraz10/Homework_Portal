import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';

const ROLE_HOME = { ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' };

const DEMO_ACCOUNTS = [['Administrator', 'admin@school.edu', 'Admin@12345']];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: '', password: '' });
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
      const account = await login(form.identifier.trim(), form.password);
      const target = location.state?.from || ROLE_HOME[account.role] || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (identifier, password) => setForm({ identifier, password });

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
                <Form.Group className="mb-3" controlId="login-identifier">
                  <Form.Label>Email or mobile number</Form.Label>
                  <Form.Control
                    type="text"
                    autoComplete="username"
                    placeholder="admin@school.edu or 9876543210"
                    value={form.identifier}
                    onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                    required
                  />
                  <Form.Text className="text-muted">Students sign in with the mobile number used at registration.</Form.Text>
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
                Only the administrator account is seeded. Teachers are created by the admin, and students register themselves.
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
                Change the seeded administrator password from Settings before using the portal with real student data.
              </p>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
