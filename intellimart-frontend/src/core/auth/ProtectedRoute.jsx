
import PropTypes from 'prop-types';
import { Navigate } from 'react-router-dom';

import { useAuth } from '@features/auth/hooks';

/**
 * Protected Route Component
 * Protects routes based on authentication and user role.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {string} [props.redirectTo='/login']
 * @param {string[]} [props.allowedRoles=[]]
 */
function ProtectedRoute({
  children,
  redirectTo = '/login',
  allowedRoles = [],
}) {
  const { isAuthenticated, isLoading, user } = useAuth();

  // Tunggu proses pengecekan autentikasi
  if (isLoading) {
    return null;
  }

  // Jika belum login, arahkan ke halaman login
  if (!isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  // Ambil role user dari data autentikasi
  const role = (
    user?.role ||
    user?.role_name ||
    ''
  )
    .toString()
    .trim()
    .toLowerCase();

  // Periksa apakah role user diizinkan mengakses halaman
  if (
    allowedRoles.length > 0 &&
    !allowedRoles.some(
      (allowedRole) =>
        allowedRole.toLowerCase() === role
    )
  ) {
    // Manager diarahkan ke dashboard Manager
    if (role === 'manager') {
      return <Navigate to="/manager/dashboard" replace />;
    }

    // Owner diarahkan ke dashboard Owner
    if (role === 'owner') {
      return <Navigate to="/dashboard" replace />;
    }

    // Role lainnya diarahkan ke login
    return <Navigate to="/login" replace />;
  }

  return children;
}

ProtectedRoute.propTypes = {
  children: PropTypes.node.isRequired,
  redirectTo: PropTypes.string,
  allowedRoles: PropTypes.arrayOf(PropTypes.string),
};

export default ProtectedRoute;
