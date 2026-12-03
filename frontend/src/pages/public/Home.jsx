import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Container, Row } from 'react-bootstrap';

const STEPS = [
  { step: '1', title: 'A teacher gives homework', text: 'The teacher picks the class, the subject and writes what to do.' },
  { step: '2', title: 'Students see it at once', text: 'Every student in that class finds the homework waiting on their home page.' },
  { step: '3', title: 'Students send their work', text: 'Type the answers or add a photo of the notebook, then press Send.' },
  { step: '4', title: 'The teacher checks it', text: 'Marks and a kind comment appear on the student’s marks page.' },
];

export default function Home() {
  return (
    <>
      <section className="hero-section">
        <Container>
          <Row className="align-items-center g-5">
            <Col lg={6}>
              <span className="badge bg-white text-primary mb-3">School Homework Portal</span>
              <h1 className="display-5 fw-bold mb-3">Homework in four easy steps</h1>
              <p className="lead text-white-50 mb-4">
                Teachers give homework. Students send their answers with a photo. Teachers add marks.
                Everybody can see the result straight away.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Button as={Link} to="/register" size="lg" variant="light" className="text-primary fw-semibold">
                  I am a student — join
                </Button>
                <Button as={Link} to="/login" size="lg" variant="outline-light">
                  Sign in
                </Button>
              </div>
            </Col>
            <Col lg={6}>
              <Card className="shadow-lg border-0">
                <Card.Body className="p-4">
                  <div className="fw-semibold mb-3">Who does what</div>
                  <div className="row g-3">
                    {[
                      ['🎒 Student', 'Join with your name and class. See homework and marks.'],
                      ['🧑‍🏫 Teacher', 'Give homework to a class and check the answers.'],
                      ['🏫 Admin', 'See every teacher and student, and remove an account if needed.'],
                      ['📱 Any device', 'Works on a phone, tablet or computer.'],
                    ].map(([title, text]) => (
                      <div className="col-6" key={title}>
                        <div className="p-3 rounded-3 bg-primary-subtle h-100">
                          <div className="fw-semibold text-primary">{title}</div>
                          <div className="small text-muted">{text}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Container>
      </section>

      <Container className="py-5">
        <h2 className="fw-bold text-center mb-4">How it works</h2>
        <Row className="g-4">
          {STEPS.map((item) => (
            <Col md={6} lg={3} key={item.step}>
              <Card className="h-100 border-0 shadow-sm">
                <Card.Body>
                  <div className="step-badge mb-3">{item.step}</div>
                  <h6 className="fw-semibold">{item.title}</h6>
                  <p className="text-muted small mb-0">{item.text}</p>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      </Container>

      <section className="bg-white py-5 border-top">
        <Container className="text-center">
          <h2 className="fw-bold mb-3">Simple for everyone</h2>
          <p className="text-muted mb-4">
            No approvals to wait for. No complicated menus. Just homework, answers and marks.
          </p>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            <Button as={Link} to="/register" variant="primary">Student registration</Button>
            <Button as={Link} to="/login" variant="outline-primary">Sign in</Button>
          </div>
        </Container>
      </section>
    </>
  );
}
