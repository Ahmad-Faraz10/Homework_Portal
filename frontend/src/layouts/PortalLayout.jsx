import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button, Container, Dropdown } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext.jsx';
import { initials } from '../components/ui.jsx';

/** Three short menus, one per role. Nothing else to learn. */
const NAV = {
  ADMIN: [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/teachers', label: 'Teachers' },
    { to: '/admin/students', label: 'Students' },
  ],
  TEACHER: [
    { to: '/teacher', label: 'My homework', end: true },
    { to: '/teacher/new', label: 'Give homework' },
    { to: '/teacher/profile', label: 'My profile' },
  ],
  STUDENT: [
    { to: '/student', label: 'My homework', end: true },
    { to: '/student/marks', label: 'My marks' },
    { to: '/student/profile', label: 'My profile' },
  ],
};

const ROLE_LABEL = { ADMIN: 'Administrator', TEACHER: 'Teacher', STUDENT: 'Student' };

/** Where the "My profile" item points for the roles that have a profile page. */
const PROFILE_PATH = { TEACHER: '/teacher/profile', STUDENT: '/student/profile' };

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const items = NAV[user?.role] || [];
  const profilePath = PROFILE_PATH[user?.role];

  return (
    <div className="app-shell">
      {open && <div className="backdrop d-lg-none" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="fw-bold fs-5">School Portal</div>
          <small>Homework made easy</small>
        </div>
        <nav className="nav flex-column py-2 flex-grow-1">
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
            <Button
              variant="light"
              size="sm"
              className="mobile-only border"
              onClick={() => setOpen((value) => !value)}
              aria-label="Toggle navigation"
            >
              ☰
            </Button>
            <div className="fw-semibold">{ROLE_LABEL[user?.role]} workspace</div>
          </div>
          <div className="d-flex align-items-center gap-3">
            <Dropdown align="end">
              <Dropdown.Toggle
                as="button"
                type="button"
                id="profile-menu"
                className="profile-toggle"
                aria-label={`Account menu for ${user?.fullName || 'user'}`}
                title="Account menu"
              >
                <span className="text-end d-none d-md-block">
                  <span className="fw-semibold small d-block">{user?.fullName}</span>
                  <span className="text-muted d-block" style={{ fontSize: '.76rem' }}>
                    {user?.className || user?.email || ''}
                  </span>
                </span>
                <span className="profile-avatar">{initials(user?.fullName)}</span>
              </Dropdown.Toggle>
              <Dropdown.Menu className="profile-menu shadow-sm">
                <div className="px-3 pt-2 pb-2">
                  <div className="fw-semibold small">{user?.fullName}</div>
                  <div className="text-muted" style={{ fontSize: '.76rem' }}>
                    {ROLE_LABEL[user?.role]}
                  </div>
                </div>
                <Dropdown.Divider />
                {profilePath && (
                  <Dropdown.Item as={Link} to={profilePath}>
                    My profile
                  </Dropdown.Item>
                )}
                <Dropdown.Item as="button" type="button" className="text-danger fw-semibold" onClick={handleLogout}>
                  Logout
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </div>
        </header>

        <main className="page-wrap flex-grow-1">
          <Container fluid className="px-0">
            <Outlet />
          </Container>
        </main>

        <footer className="text-center text-muted small py-3">
          School Homework Portal · {user?.fullName}
        </footer>
      </div>
    </div>
  );
}
