// Wraps one route with its access rule and layout. OWNER: PM.
// This is the client-side half of role-based authorization. It gives a good user experience
// (redirects), but the real protection is on the server: every API route checks the role again.
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import LoadingState from '../components/LoadingState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import AppLayout from '../layouts/AppLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import PublicLayout from '../layouts/PublicLayout.jsx';
import { afterLoginPath, paths } from '../lib/paths.js';

const LAYOUTS = { public: PublicLayout, auth: AuthLayout, app: AppLayout };

export default function RouteShell({ route }) {
  const { user, loading, signedOut } = useAuth();
  const location = useLocation();

  useEffect(() => {
    document.title = route.title ? `${route.title} | VoltFlow` : 'VoltFlow | EV Charging Reservations';
  }, [route.title]);

  if (loading) return <LoadingState label="Checking your session..." />;

  // Signed in on the login or register page: go to the page asked for before login (if the role
  // may open it), otherwise home. React Router draws page changes as low-priority transitions, so
  // this runs before LoginPage's own navigate() lands; both must therefore pick the same target.
  if (route.access === 'guest' && user) return <Navigate to={afterLoginPath(user, location.state?.from)} replace />;

  if (['user', 'customer', 'admin'].includes(route.access)) {
    // Not signed in: go to the login page and come back afterwards. Not after signing out: the
    // page the user left must not be reopened for the next person who signs in.
    if (!user) return <Navigate to={paths.login} replace state={signedOut ? undefined : { from: location.pathname + location.search }} />;
    // Signed in with the wrong role.
    if (route.access !== 'user' && user.role !== route.access) return <Navigate to={paths.unauthorized} replace />;
  }

  const Layout = LAYOUTS[route.layout] ?? PublicLayout;
  return <Layout>{route.element}</Layout>;
}
