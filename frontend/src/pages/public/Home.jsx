import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Container, Row } from 'react-bootstrap';

const FEATURES = [
  {
    title: 'Publish homework in minutes',
    text: 'Teachers create assignments for their own subjects and classrooms, attach the question paper and set a deadline with late-submission rules.',
  },
  {
    title: 'Submit from any device',
    text: 'Students type answers in the editor or upload photographs and PDFs of their work, with a preview before the final submission.',
  },
  {
    title: 'Evaluate and publish marks',
    text: 'Teachers review every submission, award marks up to the maximum, add comments and publish results when ready.',
  },
  {
    title: 'Track real academic progress',
    text: 'Overall percentage, subject-wise and monthly charts are calculated from published evaluations only — never from pending work.',
  },
  {
    title: 'Controlled classroom access',
    text: 'Admins assign classrooms and subjects; teachers can only reach their authorised students and homework.',
  },
  {
    title: 'Approval workflows built in',
    text: 'Student registrations and teacher classroom requests stay pending until the responsible approver acts on them.',
  },
];

const WORKFLOW = [
  { step: '1', title: 'Admin sets up the school', text: 'Academic sessions, classes, sections and subjects are created, then teachers are assigned to them.' },
  { step: '2', title: 'Students register', text: 'A student picks a class and section and waits for the class teacher to approve the registration.' },
  { step: '3', title: 'Homework is published', text: 'Assigned teachers publish assignments with instructions, attachments, marks and a deadline.' },
  { step: '4', title: 'Work is submitted and graded', text: 'Students submit answers, teachers evaluate them and published marks feed the performance reports.' },
];

export default function Home() {
  return (
    <>
      <section className="hero-section">
        <Container>
          <Row className="align-items-center g-5">
            <Col lg={6}>
              <span className="badge bg-white text-primary mb-3">School Homework Portal</span>
              <h1 className="display-5 fw-bold mb-3">Assignments, submissions and marks in one place</h1>
              <p className="lead text-white-50 mb-4">
                A complete portal for administrators, teachers and students. Publish homework, collect answers
                with photographs, evaluate submissions and follow academic performance across the session.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Button as={Link} to="/register" size="lg" variant="light" className="text-primary fw-semibold">
                  Register as a student
                </Button>
                <Button as={Link} to="/login" size="lg" variant="outline-light">
                  Sign in
                </Button>
              </div>
            </Col>
            <Col lg={6}>
              <Card className="shadow-lg border-0">
                <Card.Body className="p-4">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div className="fw-semibold">Today at a glance</div>
                    <span className="badge bg-primary-subtle text-primary">Live data</span>
                  </div>
                  <div className="row g-3">
                    {[
                      ['Assignments', 'Published homework for each classroom'],
                      ['Submissions', 'Written answers, photos and documents'],
                      ['Evaluations', 'Marks and comments from teachers'],
                      ['Reports', 'Class, subject and student analytics'],
                    ].map(([title, text]) => (
                      <div className="col-6" key={title}>
                        <div className="p-3 rounded-3 bg-primary-subtle h-100">
                          <div className="fw-semibold text-primary">{title}</div>
                          <div className="small text-muted">{text}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <hr />
                  <div className="small text-muted">
                    Every figure in the portal comes from the database — nothing is hard-coded on the page.
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Container>
      </section>

      <Container className="py-5">
        <div className="text-center mb-4">
          <h2 className="fw-bold">Built for the whole school</h2>
          <p className="text-muted">Three connected workspaces, one source of truth.</p>
        </div>
        <Row className="g-4">
          {[
            { role: 'Administrators', points: ['Teacher and student management', 'Subjects, classes and sections', 'Classroom requests and reports'] },
            { role: 'Teachers', points: ['Publish homework for assigned classes', 'Approve student registrations', 'Evaluate submissions and publish marks'] },
            { role: 'Students', points: ['See homework and deadlines', 'Submit answers with photos', 'Track marks and performance'] },
          ].map((item) => (
            <Col md={4} key={item.role}>
              <Card className="h-100 shadow-sm border-0">
                <Card.Body>
                  <h5 className="fw-semibold">{item.role}</h5>
                  <ul className="list-unstyled small text-muted mb-0">
                    {item.points.map((point) => (
                      <li key={point} className="mb-2 d-flex gap-2">
                        <span className="text-primary">✓</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      </Container>

      <section className="bg-white py-5 border-top border-bottom">
        <Container>
          <h2 className="fw-bold text-center mb-4">Everything the portal handles</h2>
          <Row className="g-4">
            {FEATURES.map((feature) => (
              <Col md={6} lg={4} key={feature.title}>
                <div className="h-100">
                  <h6 className="fw-semibold">{feature.title}</h6>
                  <p className="text-muted small mb-0">{feature.text}</p>
                </div>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      <Container className="py-5">
        <h2 className="fw-bold text-center mb-4">How a homework cycle works</h2>
        <Row className="g-4">
          {WORKFLOW.map((item) => (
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

      <section className="py-5 bg-primary text-white">
        <Container className="text-center">
          <h2 className="fw-bold mb-3">Ready to use the portal?</h2>
          <p className="text-white-50 mb-4">
            Students can register now. Teachers and administrators receive accounts from the school office.
          </p>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            <Button as={Link} to="/register" variant="light" className="text-primary fw-semibold">
              Student registration
            </Button>
            <Button as={Link} to="/login" variant="outline-light">
              Sign in
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}
