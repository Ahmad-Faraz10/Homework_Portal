import React, { useState } from 'react';
import { Button, Card, Col, Container, Form, Row } from 'react-bootstrap';

const SCHOOL_EMAIL = 'office@school.edu';

export default function Contact() {
  const [form, setForm] = useState({ name: '', email: '', role: 'Parent / Guardian', message: '' });
  const [error, setError] = useState('');

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setError('Please complete your name, email and message.');
      return;
    }
    setError('');
    const subject = encodeURIComponent(`School portal enquiry — ${form.role}`);
    const body = encodeURIComponent(`Name: ${form.name}\nEmail: ${form.email}\nRole: ${form.role}\n\n${form.message}`);
    window.location.href = `mailto:${SCHOOL_EMAIL}?subject=${subject}&body=${body}`;
  };

  return (
    <Container className="py-5">
      <Row className="g-4 justify-content-center">
        <Col lg={5}>
          <h1 className="fw-bold mb-3">Contact the school</h1>
          <p className="text-muted">
            Questions about registration, homework access or missing marks? The school office handles portal
            enquiries during working hours.
          </p>
          <Card className="border-0 shadow-sm">
            <Card.Body>
              <div className="mb-3">
                <div className="text-muted small">Email</div>
                <a href={`mailto:${SCHOOL_EMAIL}`} className="fw-semibold text-decoration-none">{SCHOOL_EMAIL}</a>
              </div>
              <div className="mb-3">
                <div className="text-muted small">Office hours</div>
                <div className="fw-semibold">Monday – Friday, 8:00 – 16:00</div>
              </div>
              <div>
                <div className="text-muted small">Portal support</div>
                <div className="fw-semibold">Your class teacher can approve registrations and reset access</div>
              </div>
            </Card.Body>
          </Card>
        </Col>
        <Col lg={6}>
          <Card className="border-0 shadow-sm">
            <Card.Body className="p-4">
              <h5 className="fw-semibold mb-3">Send a message</h5>
              {error && <div className="alert alert-danger py-2 small">{error}</div>}
              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3" controlId="contact-name">
                  <Form.Label>Your name</Form.Label>
                  <Form.Control value={form.name} onChange={update('name')} placeholder="Full name" required />
                </Form.Group>
                <Form.Group className="mb-3" controlId="contact-email">
                  <Form.Label>Email address</Form.Label>
                  <Form.Control type="email" value={form.email} onChange={update('email')} placeholder="you@example.com" required />
                </Form.Group>
                <Form.Group className="mb-3" controlId="contact-role">
                  <Form.Label>I am a</Form.Label>
                  <Form.Select value={form.role} onChange={update('role')}>
                    <option>Parent / Guardian</option>
                    <option>Student</option>
                    <option>Teacher</option>
                    <option>Other</option>
                  </Form.Select>
                </Form.Group>
                <Form.Group className="mb-3" controlId="contact-message">
                  <Form.Label>Message</Form.Label>
                  <Form.Control as="textarea" rows={5} value={form.message} onChange={update('message')} required />
                </Form.Group>
                <Button type="submit" className="w-100">Open email draft</Button>
                <p className="text-muted small mt-2 mb-0">
                  This opens your email application with the message pre-filled, so you keep a copy of what you send.
                </p>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
