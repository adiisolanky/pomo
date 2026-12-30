import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RoomProvider } from './context/RoomContext';
import { NotificationProvider } from './context/NotificationContext';
import { useAuth } from './hooks/useAuth';
import { useRoom } from './hooks/useRoom';
import Navbar from './components/Navbar';
import SetupRequired from './components/SetupRequired';
import Login from './pages/Login';
import Signup from './pages/Signup';
import RoomSetup from './pages/RoomSetup';
import Dashboard from './pages/Dashboard';
import Analytics from './pages/Analytics';
import History from './pages/History';
import Profile from './pages/Profile';

function LoadingScreen({ label = 'Loading Parallel…' }) {
  return (
    <div className="loading-screen">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function AuthRequiredRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AppLayout() {
  const { user, profile, loading } = useAuth();
  const { roomLoading } = useRoom();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (!profile?.roomId) return <Navigate to="/room-setup" replace />;
  if (roomLoading) return <LoadingScreen label="Entering your study room…" />;

  return (
    <div className="app-shell">
      <Navbar />
      <Outlet />
    </div>
  );
}

function AppRoutes() {
  const { isConfigured } = useAuth();

  if (!isConfigured) {
    return <SetupRequired />;
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <Login />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnlyRoute>
            <Signup />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/room-setup"
        element={
          <AuthRequiredRoute>
            <RoomSetup />
          </AuthRequiredRoute>
        }
      />

      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/history" element={<History />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NotificationProvider>
        <AuthProvider>
          <RoomProvider>
            <AppRoutes />
          </RoomProvider>
        </AuthProvider>
      </NotificationProvider>
    </BrowserRouter>
  );
}
