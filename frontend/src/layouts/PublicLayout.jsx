import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Button, Container, Nav, Navbar } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_HOME = { ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' };

export default function PublicLayout() {
  const { user } = useAuth();

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar bg="white" expand="lg" className="border-bottom py-2">
        <Container>
          <Navbar.Brand as={Link} to="/" className="fw-bold text-primary">
          BLUE BELLS  School Portal
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="public-nav" />
          <Navbar.Collapse id="public-nav">
            <Nav className="ms-auto align-items-lg-center gap-lg-2">
              <Nav.Link as={NavLink} to="/" end>Home</Nav.Link>
              <Nav.Link as={NavLink} to="/about">About</Nav.Link>
              <Nav.Link as={NavLink} to="/contact">Contact</Nav.Link>
              {user ? (
                <Button as={Link} to={ROLE_HOME[user.role] || '/'} size="sm" variant="primary">
                  Go to dashboard
                </Button>
              ) : (
                <>
                  <Nav.Link as={NavLink} to="/login">Login</Nav.Link>
                  <Button as={Link} to="/register" size="sm" variant="primary">Student registration</Button>
                </>
              )}
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <main className="flex-grow-1">
        <Outlet />
      </main>

      <footer className="bg-white border-top py-4 mt-auto">
        <Container className="d-flex flex-wrap justify-content-between gap-2 text-muted small">
          <div>© {new Date().getFullYear()} BLUE BELLS Homework Portal</div>
          <div className="d-flex gap-3">
            <Link to="/about" className="text-muted text-decoration-none">About</Link>
            <Link to="/contact" className="text-muted text-decoration-none">Contact</Link>
            <Link to="/login" className="text-muted text-decoration-none">Sign in</Link>
          </div>
        </Container>
      </footer>
    </div>
  );
}
