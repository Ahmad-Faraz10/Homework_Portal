import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { apiPost } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { CLASS_LEVELS, SECTION_LETTERS } from '../../config/academics.js';

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  classLevel: '',
  section: '',
  subject: '',
  title: '',
  instructions: '',
  maxMarks: 10,
  dueDate: today(),
};

/** Three questions matter: which class, which subject, what to do. */
export default function NewHomework() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      files.forEach((file) => body.append('attachments', file));

      const response = await apiPost('/teachers/homework', body);
      toast.success(response.message || 'Homework sent');
      navigate('/teacher', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not send the homework');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Give homework" subtitle="Students in that class see it right away." />

      <Card className="border-0 shadow-sm">
        <Card.Body className="p-4">
          {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}

          <Form onSubmit={handleSubmit}>
            <Row className="g-3">
              <Col md={4}>
                <Form.Group controlId="hw-class">
                  <Form.Label>Class</Form.Label>
                  <Form.Select value={form.classLevel} onChange={update('classLevel')} required>
                    <option value="">Choose class</option>
                    {CLASS_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        Class {level}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="hw-section">
                  <Form.Label>Section</Form.Label>
                  <Form.Select value={form.section} onChange={update('section')} required>
                    <option value="">Choose section</option>
                    {SECTION_LETTERS.map((letter) => (
                      <option key={letter} value={letter}>
                        {letter}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="hw-subject">
                  <Form.Label>Subject</Form.Label>
                  <Form.Control value={form.subject} onChange={update('subject')} required placeholder="Mathematics" />
                </Form.Group>
              </Col>

              <Col md={8}>
                <Form.Group controlId="hw-title">
                  <Form.Label>Homework name</Form.Label>
                  <Form.Control
                    value={form.title}
                    onChange={update('title')}
                    required
                    minLength={3}
                    placeholder="Addition practice"
                  />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="hw-marks">
                  <Form.Label>Total marks</Form.Label>
                  <Form.Control type="number" min={1} max={1000} value={form.maxMarks} onChange={update('maxMarks')} required />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="hw-due">
                  <Form.Label>Last date</Form.Label>
                  <Form.Control type="date" value={form.dueDate} onChange={update('dueDate')} required />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="hw-instructions">
                  <Form.Label>What should the students do?</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={4}
                    value={form.instructions}
                    onChange={update('instructions')}
                    required
                    placeholder="Solve question 1 to 10 on page 12 and write the answers here."
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="hw-files">
                  <Form.Label>Add a question paper or photo (optional)</Form.Label>
                  <Form.Control
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                    onChange={(event) => setFiles([...event.target.files])}
                  />
                  <Form.Text>PDF, Word or a picture. Up to 5 files.</Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <div className="d-flex gap-2 mt-4">
              <Button type="submit" disabled={busy}>
                {busy && <Spinner size="sm" animation="border" className="me-2" />}
                Send homework
              </Button>
              <Button type="button" variant="outline-secondary" onClick={() => navigate('/teacher')}>
                Cancel
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </>
  );
}
