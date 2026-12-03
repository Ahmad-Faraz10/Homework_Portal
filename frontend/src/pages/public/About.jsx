import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Container, Row } from 'react-bootstrap';

export default function About() {
  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Col lg={9}>
          <h1 className="fw-bold mb-3">About the portal</h1>
          <p className="lead text-muted">
            The School Homework Portal connects administrators, teachers and students around one workflow:
            publish homework, submit answers, evaluate them and follow academic progress.
          </p>

          <Row className="g-4 my-2">
            <Col md={6}>
              <Card className="h-100 border-0 shadow-sm">
                <Card.Body>
                  <h5 className="fw-semibold">What it replaces</h5>
                  <p className="text-muted mb-0 small">
                    Paper homework diaries and scattered chat messages. Every assignment, submission and mark
                    is stored against the correct classroom, subject, student and academic session.
                  </p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={6}>
              <Card className="h-100 border-0 shadow-sm">
                <Card.Body>
                  <h5 className="fw-semibold">How access works</h5>
                  <p className="text-muted mb-0 small">
                    Every request is checked on the server. Teachers only reach the classrooms and subjects the
                    administrator assigned to them, and students only reach approved classrooms.
                  </p>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <h4 className="fw-semibold mt-4">Roles and responsibilities</h4>
          <ul className="text-muted">
            <li className="mb-2">
              <strong>Administrator</strong> — creates teachers, subjects and classrooms, assigns teachers to
              classes and subjects, approves classroom requests and reviews school-wide reports.
            </li>
            <li className="mb-2">
              <strong>Teacher</strong> — publishes homework for assigned subjects and classrooms, approves
              student registrations for those classrooms, evaluates submissions and publishes marks.
            </li>
            <li className="mb-2">
              <strong>Student</strong> — registers for a class and section, submits homework as text or file
              uploads, and tracks results and performance once approved.
            </li>
          </ul>

          <h4 className="fw-semibold mt-4">Academic integrity of results</h4>
          <p className="text-muted">
            Performance percentages use published evaluations only:
            <code className="d-block my-2 p-2 bg-light rounded">
              percentage = (total obtained marks ÷ total maximum marks evaluated) × 100
            </code>
            Pending homework is never counted as zero, and unpublished drafts stay invisible to students.
          </p>

          <div className="d-flex gap-2 mt-4">
            <Button as={Link} to="/register" variant="primary">Register as a student</Button>
            <Button as={Link} to="/contact" variant="outline-primary">Contact the school</Button>
          </div>
        </Col>
      </Row>
    </Container>
  );
}
