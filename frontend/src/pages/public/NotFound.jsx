import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Container } from 'react-bootstrap';

export default function NotFound() {
  return (
    <Container className="py-5 text-center">
      <div className="display-4 fw-bold text-primary">404</div>
      <h1 className="h4 fw-semibold mt-2">Page not found</h1>
      <p className="text-muted">The page you asked for does not exist or you no longer have access to it.</p>
      <div className="d-flex justify-content-center gap-2">
        <Button as={Link} to="/">Back to home</Button>
        <Button as={Link} to="/login" variant="outline-primary">Sign in</Button>
      </div>
    </Container>
  );
}
