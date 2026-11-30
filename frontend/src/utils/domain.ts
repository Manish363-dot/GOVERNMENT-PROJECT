/**
 * Hostname helper to isolate the Admin Control Subdomain (`amazpa.zilapanchayatalmora.in`)
 * from the Public Citizen Website (`zilapanchayatalmora.in`).
 */
export const isAdminPortalHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();

  if (host.startsWith('amazpa.') || host.startsWith('admin.')) {
    return true;
  }

  // Local development toggle: http://localhost:5175/?portal=admin or http://amazpa.localhost:5175
  if (host === 'localhost' || host === '127.0.0.1') {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('portal');
      if (q === 'admin') {
        sessionStorage.setItem('zpa_local_admin_portal', '1');
        return true;
      }
      if (q === 'public') {
        sessionStorage.removeItem('zpa_local_admin_portal');
        return false;
      }
      return sessionStorage.getItem('zpa_local_admin_portal') === '1';
    } catch {
      return false;
    }
  }

  return false;
};

export const PUBLIC_WEBSITE_URL = 'https://zilapanchayatalmora.in';
