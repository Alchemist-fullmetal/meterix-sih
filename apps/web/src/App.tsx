import { useEffect, useState } from 'react';
import { LandingPage } from './LandingPage';
import { AuthModal } from './modals/AuthModal';
import { ApiError, apiRequest, clearAccessToken, getAccessToken } from './lib/api';
import type { Organization, PublicConfig, Role, User } from './types/domain';
import { BusinessDashboard } from './dashboards/BusinessDashboard';
import { AdminDashboard } from './dashboards/AdminDashboard';
import { OfficerDashboard } from './dashboards/OfficerDashboard';
import { PublicCertificatePage } from './PublicCertificatePage';
import { useToast } from './components/ToastProvider';

export default function App() {
  const [config, setConfig] = useState<PublicConfig>({ instrumentSchemas: [] });
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [authRole, setAuthRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setOrganization(null);
      setConfig({ instrumentSchemas: [] });
      setAuthRole(null);
      toast('Your session expired. Please sign in again.', 'error');
    };
    window.addEventListener('meterix:unauthorized', onUnauthorized);
    return () => window.removeEventListener('meterix:unauthorized', onUnauthorized);
  }, [toast]);

  useEffect(() => {
    let alive = true;
    async function restore() {
      if (!getAccessToken()) return;
      try {
        const me = await apiRequest<User>('/api/auth/me');
        if (!alive) return;
        setUser({ ...me, name: me.displayName });

        const [orgResult, typesResult] = await Promise.allSettled([
          apiRequest<Organization>('/api/organization'),
          apiRequest<any[]>('/api/regulatory/instrument-types'),
        ]);
        if (!alive) return;
        if (orgResult.status === 'fulfilled') setOrganization(orgResult.value);
        if (typesResult.status === 'fulfilled') setConfig({ instrumentSchemas: typesResult.value });
        if (orgResult.status === 'rejected' || typesResult.status === 'rejected') {
          toast('Your session is valid, but some workspace data could not be loaded yet. The workspace will retry automatically.', 'error');
        }
      } catch (error) {
        // Only a real authentication rejection invalidates the stored session.
        // Network/API-startup failures must not destroy an otherwise valid token.
        if (error instanceof ApiError && error.status === 401) {
          clearAccessToken();
        } else if (alive) {
          toast(error instanceof Error ? error.message : 'Unable to restore Meterix session.', 'error');
        }
      }
    }
    restore().finally(() => { if (alive) setLoading(false); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    return () => { alive = false; };
  }, [toast]);

  const verifyMatch = location.pathname.match(/^\/verify\/([^/]+)$/);
  if (verifyMatch) return <PublicCertificatePage certificateId={decodeURIComponent(verifyMatch[1])} />;

  if (loading) return <div style={{ padding: 40 }}><div className="panel">Loading Meterix…</div></div>;

  const authenticated = (nextUser: User) => {
    // Authentication is committed immediately when the backend returns a valid user + JWT.
    // Auxiliary workspace loading happens in the background and can never turn a successful login
    // or registration into an authentication failure.
    setUser({ ...nextUser, name: nextUser.displayName });
    setAuthRole(null);

    void Promise.allSettled([
      apiRequest<Organization>('/api/organization'),
      apiRequest<any[]>('/api/regulatory/instrument-types'),
    ]).then(([orgResult, typesResult]) => {
      if (orgResult.status === 'fulfilled') setOrganization(orgResult.value);
      if (typesResult.status === 'fulfilled') setConfig({ instrumentSchemas: typesResult.value });
      if (orgResult.status === 'rejected' || typesResult.status === 'rejected') {
        toast('Signed in successfully. Some workspace data is still loading and will retry inside the workspace.', 'error');
      }
    });
  };

  const logoutLocal = () => {
    clearAccessToken();
    setUser(null);
    setOrganization(null);
    setConfig({ instrumentSchemas: [] });
  };

  let content: React.ReactNode;
  if (!user) content = <LandingPage onOpenAuth={setAuthRole} />;
  else if (user.role === 'OWNER') content = <BusinessDashboard user={user} config={config} organization={organization} onLogout={logoutLocal} />;
  else if (user.role === 'ADMIN') content = <AdminDashboard user={user} config={config} organization={organization} onLogout={logoutLocal} />;
  else content = <OfficerDashboard user={user} config={config} organization={organization} onLogout={logoutLocal} />;

  return <>{content}{authRole && !user ? <AuthModal initialRole={authRole} onClose={() => setAuthRole(null)} onAuthenticated={authenticated} /> : null}</>;
}
