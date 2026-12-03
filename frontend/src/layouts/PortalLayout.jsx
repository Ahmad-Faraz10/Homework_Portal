import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Badge, Button, Container } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext.jsx';
import { apiGet } from '../services/api.js';
import useFetch from '../hooks/useFetch.js';
import { initials } from '../components/ui.jsx';

const NAV = {
  ADMIN: [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/teachers', label: 'Teachers' },
    { to: '/admin/students', label: 'Students' },
    { to: '/admin/subjects', label: 'Subjects' },
    { to: '/admin/classes', label: 'Classes & Sections' },
    { to: '/admin/assignments', label: 'Teacher Assignments' },
    { to: '/admin/requests', label: 'Classroom Requests' },
    { to: '/admin/reports', label: 'Reports' },
    { to: '/admin/settings', label: 'Settings' },
  ],
  TEACHER: [
    { to: '/teacher', label: 'Dashboard', end: true },
    { to: '/teacher/classrooms', label: 'My Classrooms' },
    { to: '/teacher/subjects', label: 'My Subjects' },
    { to: '/teacher/student-approvals', label: 'Student Approvals' },
    { to: '/teacher/assignments/new', label: 'Create Assignment' },
    { to: '/teacher/assignments', label: 'Assignment List' },
    { to: '/teacher/submissions', label: 'Homework Submissions' },
    { to: '/teacher/performance', label: 'Student Performance' },
    { to: '/teacher/profile', label: 'My Profile' },
  ],
  STUDENT: [
    { to: '/student', label: 'Dashboard', end: true },
    { to: '/student/assignments', label: 'My Assignments' },
    { to: '/student/classrooms', label: 'My Classrooms' },
    { to: '/student/subjects', label: 'My Subjects' },
    { to: '/student/history', label: 'Submission History' },
    { to: '/student/results', label: 'My Results' },
    { to: '/student/performance', label: 'Performance Reports' },
    { to: '/student/notifications', label: 'Notifications' },
    { to: '/student/profile', label: 'My Profile' },
  ],
};

const ROLE_LABEL = { ADMIN: 'Administrator', TEACHER: 'Teacher', STUDENT: 'Student' };

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const { data: unread } = useFetch(
    () => (user?.role === 'STUDENT' ? apiGet('/notifications', { params: { unread: true, limit: 1 } }) : Promise.resolve(null)),
    [user?.role]
  );
  const unreadCount = unread?.unread ?? unread?.pagination?.total ?? 0;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const items = NAV[user?.role] || [];
  const pendingApproval = user?.role === 'STUDENT' && user?.studentProfile?.approvalStatus === 'PENDING';

  return (
    <div className="app-shell">
      {open && <div className="backdrop d-lg-none" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="fw-bold fs-5">School Portal</div>
          <small>Homework &amp; Assignments</small>
        </div>
        <nav className="nav flex-column py-2 flex-grow-1 overflow-auto">
          <div className="nav-section">{ROLE_LABEL[user?.role]}</div>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="nav-link"
              onClick={() => setOpen(false)}
            >
              {item.label}
              {item.to === '/student/notifications' && unreadCount > 0 && (
                <Badge bg="light" text="dark" pill className="ms-auto">{unreadCount}</Badge>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-top border-light border-opacity-25">
          <Button size="sm" variant="outline-light" className="w-100" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="d-flex align-items-center gap-2">
            <Button variant="light" size="sm" className="mobile-only border" onClick={() => setOpen((value) => !value)} aria-label="Toggle navigation">
              ☰
            </Button>
            <div className="fw-semibold">{ROLE_LABEL[user?.role]} workspace</div>
          </div>
          <div className="d-flex align-items-center gap-3">
            {unreadCount > 0 && user?.role === 'STUDENT' && (
              <Link to="/student/notifications" className="text-decoration-none small text-muted d-none d-sm-inline">
                <span className="notif-dot me-1" /> {unreadCount} unread
              </Link>
            )}
            <div className="text-end d-none d-md-block">
              <div className="fw-semibold small">{user?.fullName}</div>
              <div className="text-muted" style={{ fontSize: '.76rem' }}>{user?.email}</div>
            </div>
            <div
              className="rounded-circle bg-primary text-white d-grid place-items-center fw-semibold"
              style={{ width: 38, height: 38, display: 'grid', placeItems: 'center' }}
              title={user?.fullName}
            >
              {initials(user?.fullName)}
            </div>
          </div>
        </header>

        <main className="page-wrap flex-grow-1">
          <Container fluid className="px-0">
            {pendingApproval && (
              <div className="alert alert-warning">
                Your registration is awaiting approval from your class teacher. Homework and marks unlock once approved.
              </div>
            )}
            <Outlet />
          </Container>
        </main>

        <footer className="text-center text-muted small py-3">
          School Homework Portal · Signed in as {user?.fullName}
        </footer>
      </div>
    </div>
  );
}
