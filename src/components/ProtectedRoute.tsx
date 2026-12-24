import { Navigate, Outlet } from 'react-router-dom';
import { isAdmin } from '../utils/auth';

export const ProtectedRoute = () => {
  if (!isAdmin()) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};
