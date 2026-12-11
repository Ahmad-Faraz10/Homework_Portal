import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout.jsx';
import PortalLayout from './layouts/PortalLayout.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import Home from './pages/public/Home.jsx';
import About from './pages/public/About.jsx';
import Contact from './pages/public/Contact.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';
import NotFound from './pages/public/NotFound.jsx';

import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminTeachers from './pages/admin/Teachers.jsx';
import AdminStudents from './pages/admin/Students.jsx';
import AdminBackup from './pages/admin/Backup.jsx';

import TeacherDashboard from './pages/teacher/Dashboard.jsx';
import TeacherNewHomework from './pages/teacher/NewHomework.jsx';
import TeacherSentHomework from './pages/teacher/SentHomework.jsx';
import TeacherHomework from './pages/teacher/Homework.jsx';
import TeacherProfile from './pages/teacher/Profile.jsx';

import StudentDashboard from './pages/student/Dashboard.jsx';
import StudentHomework from './pages/student/Homework.jsx';
import StudentMarks from './pages/student/Marks.jsx';
import StudentProfile from './pages/student/Profile.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['ADMIN']}>
            <PortalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="teachers" element={<AdminTeachers />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="backup" element={<AdminBackup />} />
      </Route>

      <Route
        path="/teacher"
        element={
          <ProtectedRoute roles={['TEACHER']}>
            <PortalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<TeacherDashboard />} />
        <Route path="new" element={<TeacherNewHomework />} />
        <Route path="sent" element={<TeacherSentHomework />} />
        <Route path="homework/:id" element={<TeacherHomework />} />
        <Route path="profile" element={<TeacherProfile />} />
      </Route>

      <Route
        path="/student"
        element={
          <ProtectedRoute roles={['STUDENT']}>
            <PortalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StudentDashboard />} />
        <Route path="homework/:id" element={<StudentHomework />} />
        <Route path="marks" element={<StudentMarks />} />
        <Route path="profile" element={<StudentProfile />} />
      </Route>

      <Route path="/404" element={<NotFound />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}
