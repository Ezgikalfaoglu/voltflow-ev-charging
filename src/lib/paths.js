// Every URL of the app in one place. OWNER: PM.
// Use these helpers in <Link to=...> and navigate(...) instead of typing path strings, so a route
// can be renamed in one file. Customer pages live under /app, administrator pages under /admin.
export const paths = {
  home: '/',
  login: '/login',
  register: '/register',
  unauthorized: '/unauthorized',

  // Customer
  dashboard: '/app/dashboard',
  stations: '/app/stations',
  station: (id) => `/app/stations/${id}`,
  // availability(3) opens station 3. availability(3, 7) also highlights charger 7 in the grid
  // (the "Find slots" button on station details; SlotAvailabilityPage reads ?charger=).
  availability: (stationId, chargerId) => {
    if (!stationId) return '/app/availability';
    const query = new URLSearchParams({ station: String(stationId) });
    if (chargerId) query.set('charger', String(chargerId));
    return `/app/availability?${query}`;
  },
  newReservation: (query = '') => `/app/reservations/new${query}`,
  reservations: '/app/reservations',
  charging: '/app/charging',
  chargingSession: (id) => `/app/charging/${id}`,
  notifications: '/app/notifications',
  profile: '/app/profile',

  // Administrator
  admin: {
    dashboard: '/admin/dashboard',
    stations: '/admin/stations',
    chargers: '/admin/chargers',
    pricing: '/admin/pricing',
    reservations: '/admin/reservations',
    statistics: '/admin/statistics',
  },
};

/** Where a user lands after signing in. */
export const homePathFor = (user) => (user?.role === 'admin' ? paths.admin.dashboard : paths.dashboard);

// Pages every signed-in user may open, whatever the role.
const SHARED_PAGES = [paths.notifications, paths.profile];

/**
 * Where to go right after signing in. `from` is the page the user asked for before the login page
 * (RouteShell stores it). It is used only when the user's role may open it; otherwise, and when
 * there is none, the user's home page. Admin pages live under /admin/, customer pages under /app/.
 */
export function afterLoginPath(user, from) {
  const home = homePathFor(user);
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return home;
  const pathname = from.split(/[?#]/)[0];
  if (SHARED_PAGES.includes(pathname)) return from;
  const area = user?.role === 'admin' ? '/admin/' : '/app/';
  return pathname.startsWith(area) ? from : home;
}
