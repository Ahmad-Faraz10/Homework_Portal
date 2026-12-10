import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Button, Container, Nav, Navbar } from 'react-bootstrap';
import { LayoutDashboard, School } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_HOME = { ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' };

export default function PublicLayout() {
  const { user } = useAuth();

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar expand="lg" className="public-nav py-2">
        <Container>
          <Navbar.Brand as={Link} to="/" className="d-flex align-items-center gap-2 fw-bold">
            <span className="brand-mark" style={{ width: 34, height: 34, borderRadius: 10 }} aria-hidden="true">
              <School size={18} strokeWidth={2} />
            </span>
            <span style={{ letterSpacing: '-0.02em' }}>
              Blue Bells
              <span className="d-block muted fw-normal" style={{ fontSize: '.68rem', letterSpacing: '.09em', textTransform: 'uppercase' }}>
                School portal
              </span>
            </span>
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="public-nav" />
          <Navbar.Collapse id="public-nav">
            <Nav className="ms-auto align-items-lg-center gap-lg-1">
              <Nav.Link as={NavLink} to="/" end>Home</Nav.Link>
              <Nav.Link as={NavLink} to="/about">About</Nav.Link>
              <Nav.Link as={NavLink} to="/contact">Contact</Nav.Link>
              {user ? (
                <Button as={Link} to={ROLE_HOME[user.role] || '/'} size="sm" variant="primary" className="ms-lg-2 d-inline-flex align-items-center gap-2">
                  <LayoutDashboard size={16} strokeWidth={2} />
                  Go to dashboard
                </Button>
              ) : (
                <>
                  <Nav.Link as={NavLink} to="/login">Login</Nav.Link>
                  <Button as={Link} to="/register" size="sm" variant="primary" className="ms-lg-2">
                    Student registration
                  </Button>
                </>
              )}
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <main className="flex-grow-1">
        <Outlet />
      </main>

      <footer className="public-footer mt-auto">
        <Container className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="muted small">© {new Date().getFullYear()} Blue Bells School Portal · Homework made simple</div>
          <div className="d-flex gap-3">
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </Container>
      </footer>
    </div>
  );
}
