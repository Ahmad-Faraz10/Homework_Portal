import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Col, Container, Row } from 'react-bootstrap';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Send,
  ShieldCheck,
  Sparkles,
  Smartphone,
  Users,
} from 'lucide-react';

const STEPS = [
  { step: '1', title: 'A teacher gives homework', text: 'The teacher picks the class, the subject and writes what to do.', icon: BookOpenCheck },
  { step: '2', title: 'Students see it at once', text: 'Every student in that class finds the homework waiting on their home page.', icon: Users },
  { step: '3', title: 'Students send their work', text: 'Type the answers or add a photo of the notebook, then press Send.', icon: Send },
  { step: '4', title: 'The teacher checks it', text: 'Marks and a kind comment appear on the student’s marks page.', icon: ClipboardCheck },
];

const ROLES = [
  {
    icon: GraduationCap,
    title: 'Student',
    text: 'Join with your name and class. See homework, send answers with a photo and read your marks.',
  },
  {
    icon: Users,
    title: 'Teacher',
    text: 'Give homework to a class, open every answer and publish marks with a comment.',
  },
  {
    icon: ShieldCheck,
    title: 'Admin',
    text: 'See every teacher and student, approve new accounts and keep the school tidy.',
  },
  {
    icon: Smartphone,
    title: 'Any device',
    text: 'A clean, touch-friendly layout that works on a phone, tablet or computer.',
  },
];

export default function Home() {
  return (
    <>
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="hero-section">
        <Container>
          <Row className="align-items-center g-5">
            <Col lg={6}>
              <span className="hero-badge mb-3">
                <Sparkles size={14} strokeWidth={2.2} />
                School Homework Portal
              </span>
              <h1 className="hero-title mb-3">
                Homework, marks and
                <span style={{ color: 'var(--brand)' }}> peace of mind</span>
              </h1>
              <p className="hero-lead mb-4">
                Teachers give homework. Students send their answers with a photo. Teachers add marks.
                Everybody can see the result straight away — no paperwork, no waiting.
              </p>
              <div className="d-flex flex-wrap gap-2 mb-4">
                <Button as={Link} to="/register" size="lg" variant="primary" className="d-inline-flex align-items-center gap-2">
                  I am a student — join
                  <ArrowRight size={17} strokeWidth={2.2} />
                </Button>
                <Button as={Link} to="/login" size="lg" variant="outline-primary">
                  Sign in
                </Button>
              </div>
              <div className="d-flex flex-wrap gap-4">
                {[
                  ['Four', 'simple steps'],
                  ['Three', 'roles, one portal'],
                  ['100%', 'mobile friendly'],
                ].map(([big, small]) => (
                  <div key={small}>
                    <div className="fw-bold" style={{ fontSize: '1.05rem', letterSpacing: '-0.02em' }}>{big}</div>
                    <div className="muted" style={{ fontSize: '.78rem' }}>{small}</div>
                  </div>
                ))}
              </div>
            </Col>

            <Col lg={6}>
              <div className="glass-card p-3 p-md-4">
                {/* mini dashboard preview */}
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-2">
                    <span className="brand-mark" style={{ width: 32, height: 32, borderRadius: 10 }}>
                      <LayoutDashboard size={16} strokeWidth={2} />
                    </span>
                    <div>
                      <div className="fw-semibold" style={{ fontSize: '.88rem' }}>Today’s homework</div>
                      <div className="muted" style={{ fontSize: '.72rem' }}>Class 7 · Science</div>
                    </div>
                  </div>
                  <span className="pill pill-green"><CheckCircle2 size={12} strokeWidth={2.4} /> on time</span>
                </div>

                <div className="surface-card p-3 mb-2">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div>
                      <div className="fw-semibold" style={{ fontSize: '.9rem' }}>Chapter 4 — Photosynthesis</div>
                      <div className="muted" style={{ fontSize: '.76rem' }}>Read pages 40–46 and answer questions 1–5.</div>
                    </div>
                    <span className="pill pill-blue">20 marks</span>
                  </div>
                  <div className="meter mt-3"><span style={{ width: '72%' }} /></div>
                </div>

                <div className="row g-2">
                  {[
                    ['Award', '18 / 20', 'Latest marks'],
                    ['Users', 'Class 7-A', 'Your class'],
                    ['Send', '6 sent', 'This month'],
                  ].map(([icon, value, label]) => {
                    const Icon = { Award, Users, Send }[icon];
                    return (
                      <div className="col-4" key={label}>
                        <div className="surface-card p-2 text-center h-100">
                          <Icon size={16} strokeWidth={2} style={{ color: 'var(--brand)' }} />
                          <div className="fw-semibold mt-1" style={{ fontSize: '.86rem' }}>{value}</div>
                          <div className="muted" style={{ fontSize: '.68rem' }}>{label}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Col>
          </Row>
        </Container>
      </section>

      {/* ------------------------------ Features ---------------------------- */}
      <Container className="py-5">
        <div className="text-center mb-4">
          <div className="eyebrow mb-1">Built for a real school</div>
          <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>Everything in one calm place</h2>
          <p className="muted mb-0" style={{ maxWidth: '52ch', margin: '0 auto' }}>
            One shared record of homework, answers and marks — visible to the people who need it, and nobody else.
          </p>
        </div>

        <div className="bento">
          {ROLES.map((role) => {
            const Icon = role.icon;
            return (
              <div className="span-3" key={role.title}>
                <div className="feature-card">
                  <div className="feature-icon">
                    <Icon size={19} strokeWidth={1.9} />
                  </div>
                  <div className="fw-semibold mb-1">{role.title}</div>
                  <p className="muted small mb-0">{role.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Container>

      {/* ------------------------------ Workflow ---------------------------- */}
      <section style={{ background: '#fff', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }} className="py-5">
        <Container>
          <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
            <div>
              <div className="eyebrow mb-1">How it works</div>
              <h2 className="fw-bold mb-0" style={{ letterSpacing: '-0.03em' }}>Homework in four easy steps</h2>
            </div>
            <Button as={Link} to="/register" variant="outline-primary" size="sm">Get started</Button>
          </div>

          <div className="bento">
            {STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div className="span-3" key={item.step}>
                  <div className="surface-card p-3 h-100">
                    <div className="d-flex align-items-center gap-2 mb-3">
                      <span className="step-badge">{item.step}</span>
                      <Icon size={18} strokeWidth={1.9} style={{ color: 'var(--muted)' }} />
                    </div>
                    <div className="fw-semibold mb-1" style={{ fontSize: '.93rem' }}>{item.title}</div>
                    <p className="muted small mb-0">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* -------------------------------- CTA ------------------------------- */}
      <Container className="py-5">
        <div className="tile-feature text-center" style={{ padding: 'clamp(28px, 4vw, 46px)' }}>
          <div className="position-relative">
            <h2 className="fw-bold text-white mb-2" style={{ letterSpacing: '-0.03em' }}>Simple for everyone</h2>
            <p className="mb-4 mx-auto" style={{ color: 'rgba(255,255,255,.86)', maxWidth: '48ch' }}>
              No approvals to wait for. No complicated menus. Just homework, answers and marks.
            </p>
            <div className="d-flex justify-content-center gap-2 flex-wrap">
              <Button as={Link} to="/register" variant="light" className="text-primary fw-semibold">
                Student registration
              </Button>
              <Button as={Link} to="/login" variant="outline-light">
                Sign in
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}
