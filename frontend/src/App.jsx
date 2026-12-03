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
import AdminSubjects from './pages/admin/Subjects.jsx';
import AdminClasses from './pages/admin/Classes.jsx';
import AdminAssignments from './pages/admin/TeacherAssignments.jsx';
import AdminRequests from './pages/admin/ClassroomRequests.jsx';
import AdminReports from './pages/admin/Reports.jsx';
import AdminSettings from './pages/admin/Settings.jsx';

import TeacherDashboard from './pages/teacher/Dashboard.jsx';
import TeacherClassrooms from './pages/teacher/Classrooms.jsx';
import TeacherSubjects from './pages/teacher/Subjects.jsx';
import TeacherStudentApprovals from './pages/teacher/StudentApprovals.jsx';
import TeacherAssignmentForm from './pages/teacher/AssignmentForm.jsx';
import TeacherAssignments from './pages/teacher/Assignments.jsx';
import TeacherSubmissions from './pages/teacher/Submissions.jsx';
import TeacherEvaluate from './pages/teacher/Evaluate.jsx';
import TeacherPerformance from './pages/teacher/Performance.jsx';
import TeacherProfile from './pages/teacher/Profile.jsx';

import StudentDashboard from './pages/student/Dashboard.jsx';
import StudentAssignments from './pages/student/Assignments.jsx';
import StudentSubmit from './pages/student/Submit.jsx';
import StudentClassrooms from './pages/student/Classrooms.jsx';
import StudentSubjects from './pages/student/Subjects.jsx';
import StudentHistory from './pages/student/History.jsx';
import StudentResults from './pages/student/Results.jsx';
import StudentPerformance from './pages/student/Performance.jsx';
import StudentNotifications from './pages/student/Notifications.jsx';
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
        <Route path="subjects" element={<AdminSubjects />} />
        <Route path="classes" element={<AdminClasses />} />
        <Route path="assignments" element={<AdminAssignments />} />
        <Route path="requests" element={<AdminRequests />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="settings" element={<AdminSettings />} />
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
        <Route path="classrooms" element={<TeacherClassrooms />} />
        <Route path="subjects" element={<TeacherSubjects />} />
        <Route path="student-approvals" element={<TeacherStudentApprovals />} />
        <Route path="assignments" element={<TeacherAssignments />} />
        <Route path="assignments/new" element={<TeacherAssignmentForm />} />
        <Route path="assignments/:id/edit" element={<TeacherAssignmentForm />} />
        <Route path="submissions" element={<TeacherSubmissions />} />
        <Route path="submissions/:id" element={<TeacherEvaluate />} />
        <Route path="performance" element={<TeacherPerformance />} />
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
        <Route path="assignments" element={<StudentAssignments />} />
        <Route path="assignments/:id/submit" element={<StudentSubmit />} />
        <Route path="classrooms" element={<StudentClassrooms />} />
        <Route path="subjects" element={<StudentSubjects />} />
        <Route path="history" element={<StudentHistory />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="performance" element={<StudentPerformance />} />
        <Route path="notifications" element={<StudentNotifications />} />
        <Route path="profile" element={<StudentProfile />} />
      </Route>

      <Route path="/404" element={<NotFound />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}
