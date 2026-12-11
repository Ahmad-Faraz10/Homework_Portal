import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import {
  Award,
  BookOpen,
  DatabaseBackup,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  School,
  Send,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { initials } from '../components/ui.jsx';

/** Three short menus, one per role. Nothing else to learn. */
const NAV = {
  ADMIN: [
    { to: '/admin', label: 'Dashboard', end: true, icon: LayoutDashboard },
    { to: '/admin/teachers', label: 'Teachers', icon: Users },
    { to: '/admin/students', label: 'Students', icon: GraduationCap },
    { to: '/admin/backup', label: 'Backup', icon: DatabaseBackup },
  ],
  TEACHER: [
    { to: '/teacher', label: 'My homework', end: true, icon: BookOpen },
    { to: '/teacher/new', label: 'Give homework', icon: PlusCircle },
    { to: '/teacher/sent', label: 'Sent homework', icon: Send },
    { to: '/teacher/profile', label: 'My profile', icon: UserRound },
  ],
  STUDENT: [
    { to: '/student', label: 'My homework', end: true, icon: BookOpen },
    { to: '/student/marks', label: 'My marks', icon: Award },
    { to: '/student/profile', label: 'My profile', icon: UserRound },
  ],
};

const ROLE_LABEL = { ADMIN: 'Administrator', TEACHER: 'Teacher', STUDENT: 'Student' };
const ROLE_HINT = {
  ADMIN: 'Whole-school overview',
  TEACHER: 'Your classes and marking',
  STUDENT: 'Your homework and marks',
};
const PROFILE_PATH = { TEACHER: '/teacher/profile', STUDENT: '/student/profile' };
const COLLAPSE_KEY = 'portal.sidebar.collapsed';

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* storage can be unavailable in private mode — layout still works */
    }
  }, [collapsed]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const items = NAV[user?.role] || [];
  const profilePath = PROFILE_PATH[user?.role];
  const activeItem = items.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );
  const pageTitle = activeItem?.label || ROLE_LABEL[user?.role] || 'Portal';

  return (
    <div className={`app-shell ${collapsed ? 'is-collapsed' : ''}`}>
      {open && <div className="backdrop d-md-none" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <School size={20} strokeWidth={2} />
          </span>
          <span className="brand-text">
            <span className="brand-title">School Portal</span>
            <small>Homework &amp; marks</small>
          </span>
        </div>

        <div className="sidebar-scroll">
          <div className="nav-section">{ROLE_LABEL[user?.role]}</div>
          <nav className="nav flex-column">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="nav-link"
                  title={item.label}
                  onClick={() => setOpen(false)}
                >
                  <Icon aria-hidden="true" />
                  <span className="nav-label">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {user?.role !== 'ADMIN' && (
            <div className="sidebar-card mt-3">
              <div className="title">{user?.className || ROLE_HINT[user?.role]}</div>
              <div className="text">
                {user?.role === 'STUDENT' ? 'Homework appears here the moment a teacher posts it.' : 'Post homework, then open answers to give marks.'}
              </div>
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          <button type="button" className="btn btn-light btn-sm w-100 d-flex align-items-center justify-content-center gap-2" onClick={handleLogout}>
            <LogOut size={16} strokeWidth={1.9} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="d-flex align-items-center gap-2 gap-md-3 min-w-0">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setOpen((value) => !value)}
              aria-label="Open navigation"
              aria-expanded={open}
            >
              <Menu size={19} strokeWidth={1.9} />
            </button>
            <button
              type="button"
              className="icon-btn desktop-only"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.9} /> : <PanelLeftClose size={18} strokeWidth={1.9} />}
            </button>
            <div className="min-w-0">
              <div className="topbar-title text-truncate">{pageTitle}</div>
              <div className="topbar-sub d-none d-sm-block text-truncate">
                {ROLE_HINT[user?.role] || 'School portal'}
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2 gap-md-3">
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
                  <span className="fw-semibold d-block" style={{ fontSize: '.875rem', lineHeight: 1.25 }}>
                    {user?.fullName}
                  </span>
                  <span className="d-block" style={{ fontSize: '.76rem', color: 'var(--muted)' }}>
                    {user?.className || ROLE_LABEL[user?.role]}
                  </span>
                </span>
                <span className="profile-avatar">{initials(user?.fullName)}</span>
              </Dropdown.Toggle>
              <Dropdown.Menu className="profile-menu">
                <div className="px-2 pt-2 pb-1">
                  <div className="fw-semibold small">{user?.fullName}</div>
                  <div className="muted" style={{ fontSize: '.76rem' }}>
                    {ROLE_LABEL[user?.role]}
                    {user?.className ? ` · ${user.className}` : ''}
                  </div>
                </div>
                <Dropdown.Divider />
                {profilePath && (
                  <Dropdown.Item as={Link} to={profilePath}>
                    My profile
                  </Dropdown.Item>
                )}
                {user?.role === 'ADMIN' && (
                  <>
                    <Dropdown.Item as={Link} to="/admin/teachers">Teachers</Dropdown.Item>
                    <Dropdown.Item as={Link} to="/admin/students">Students</Dropdown.Item>
                    <Dropdown.Item as={Link} to="/admin/backup">Backup &amp; restore</Dropdown.Item>
                  </>
                )}
                <Dropdown.Divider />
                <Dropdown.Item as="button" type="button" className="text-danger fw-semibold" onClick={handleLogout}>
                  Logout
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </div>
        </header>

        <main className="page-wrap flex-grow-1">
          <Outlet />
        </main>

        <footer className="text-center small py-3" style={{ color: 'var(--muted)' }}>
          School Portal · {user?.fullName}
        </footer>
      </div>
    </div>
  );
}
