import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Container, Form, Nav, Row, Spinner } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext.jsx';

const ROLE_HOME = { ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' };

const ROLE_TABS = [
  {
    key: 'ADMIN',
    label: 'Administrator',
    hint: 'Use the administrator email and password issued by the school.',
    placeholder: 'name@school.edu',
    help: 'Administrator accounts are provisioned by the school with ADMIN_EMAIL / ADMIN_PASSWORD.',
  },
  {
    key: 'TEACHER',
    label: 'Teacher',
    hint: 'Use the staff email and password the administrator created for you.',
    placeholder: 'name@school.edu',
    help: 'Teacher accounts are created by the administrator in Admin → Teachers.',
  },
  {
    key: 'STUDENT',
    label: 'Student',
    hint: 'Use the mobile number you registered with and the password issued at registration.',
    placeholder: '9876543210',
    help: 'Students register online; a class teacher must approve the registration before homework is visible.',
  },
];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRole] = useState('ADMIN');
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const activeRole = ROLE_TABS.find((tab) => tab.key === role) || ROLE_TABS[0];

  React.useEffect(() => {
    if (user) navigate(ROLE_HOME[user.role] || '/', { replace: true });
  }, [user, navigate]);

  // Selecting a role only opens the form for that role. It never signs anyone
  // in and never pre-fills credentials, so the email and password always have
  // to be typed by the person signing in.
  const selectRole = (nextRole) => {
    if (!nextRole || nextRole === role) return;
    setRole(nextRole);
    setForm({ identifier: '', password: '' });
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.identifier.trim() || !form.password) {
      setError('Enter your email or mobile number and your password.');
      return;
    }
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

  return (
    <Container className="py-5">
      <Row className="justify-content-center g-4">
        <Col lg={5} md={7}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h1 className="h4 fw-bold mb-1">Sign in as {activeRole.label}</h1>
              <p className="text-muted small mb-3">{activeRole.hint}</p>

              <Nav variant="pills" activeKey={role} onSelect={selectRole} className="mb-4 gap-1 flex-nowrap">
                {ROLE_TABS.map((tab) => (
                  <Nav.Item key={tab.key} className="flex-fill text-center">
                    <Nav.Link eventKey={tab.key} className="small px-2">
                      {tab.label}
                    </Nav.Link>
                  </Nav.Item>
                ))}
              </Nav>

              {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}

              <Form onSubmit={handleSubmit} autoComplete="on">
                <Form.Group className="mb-3" controlId="login-identifier">
                  <Form.Label>{role === 'STUDENT' ? 'Mobile number' : 'Email address'}</Form.Label>
                  <Form.Control
                    type="text"
                    autoComplete="username"
                    placeholder={activeRole.placeholder}
                    value={form.identifier}
                    onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                    required
                  />
                  <Form.Text className="text-muted">
                    {role === 'STUDENT'
                      ? 'Use the mobile number you registered with.'
                      : 'Administrators and teachers sign in with their email address.'}
                  </Form.Text>
                </Form.Group>
                <Form.Group className="mb-3" controlId="login-password">
                  <Form.Label>Password</Form.Label>
                  <Form.Control
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                  />
                </Form.Group>
                <Button type="submit" className="w-100" disabled={busy}>
                  {busy ? <><Spinner size="sm" animation="border" className="me-2" />Signing in…</> : `Sign in as ${activeRole.label}`}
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
              <h2 className="h6 fw-semibold mb-2">Where accounts come from</h2>
              <p className="text-muted small mb-3">
                Nothing is signed in automatically. Choose your role, then enter your own email (or mobile
                number) and password.
              </p>
              <ul className="list-unstyled small text-muted mb-0 d-grid gap-2">
                <li><span className="fw-semibold text-body">Administrator</span> — provisioned by the school.</li>
                <li><span className="fw-semibold text-body">Teacher</span> — created by the administrator.</li>
                <li><span className="fw-semibold text-body">Student</span> — self-registers, then a teacher approves.</li>
              </ul>
              <p className="text-muted small mt-3 mb-0">{activeRole.help}</p>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
