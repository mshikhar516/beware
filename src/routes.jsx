import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import SOS from './pages/SOS';
import Contacts from './pages/Contacts';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import OperatorDashboard from './pages/OperatorDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ProtectedRoute from './components/auth/ProtectedRoute';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Citizen / End-User Routes */}
      <Route path="/" element={<Home />} />
      <Route path="/citizen" element={<Home />} />
      <Route path="/sos" element={<SOS />} />
      <Route path="/contacts" element={<Contacts />} />
      <Route path="/reports" element={<Reports />} />
      <Route path="/settings" element={<Settings />} />

      {/* Regional Operator Dashboard (Protected) */}
      <Route
        path="/operator"
        element={
          <ProtectedRoute allowedRoles={['operator', 'admin']}>
            <OperatorDashboard />
          </ProtectedRoute>
        }
      />

      {/* Global Administrator Console (Protected) */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}