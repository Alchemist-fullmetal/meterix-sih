import { Brand } from '../components/Brand';
import { titleCase } from '../lib/format';
import { useWorkspace } from './WorkspaceContext';

export type NavGroup = { group: string; items: Array<[string, string]> };

function countFor(key: string, data: any, offlineSnapshots: any[], offlineEvidence: any[]) {
  const counts: Record<string, number> = {
    applications: data.applications?.length || 0,
    instruments: data.instruments?.length || 0,
    certificates: data.certificates?.length || 0,
    notifications: data.notifications?.filter((n: any) => !n.readAt).length || 0,
    queue: data.applications?.filter((a: any) => ['ASSIGNED', 'INSPECTION_IN_PROGRESS'].includes(a.status)).length || 0,
    offline: offlineSnapshots.length + offlineEvidence.length,
    completed: data.inspections?.filter((i: any) => Boolean(i.completedAt)).length || 0,
  };
  return counts[key] || 0;
}

interface Props {
  nav: NavGroup[];
  tab: string;
  setTab: (tab: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function WorkspaceShell({ nav, tab, setTab, onLogout, children }: Props) {
  const { user, data, loading, offlineSnapshots, syncRows, offlineEvidence } = useWorkspace();
  const queued = syncRows.length + offlineEvidence.length;
  const conflicts = syncRows.filter((row) => row.lastError).length + offlineEvidence.filter((row) => row.lastError).length;
  const syncText = !navigator.onLine ? `Offline · ${queued} queued` : conflicts ? `${conflicts} sync conflict${conflicts === 1 ? '' : 's'}` : queued ? `${queued} queued` : 'Synced';

  function logout() { onLogout(); }

  return (
    <div className="workspace">
      <header className="workspace-top">
        <div className="workspace-brand"><Brand /></div>
        <div className="top-right"><span className="sync-chip">{syncText}</span><span className="role-chip">{titleCase(user.role)}</span><button className="btn btn-cream btn-sm" type="button" onClick={logout}>Log out</button></div>
      </header>
      <div className="shell">
        <aside className="sidebar">
          {nav.map((group) => <div key={group.group}>
            <div className="side-group">{group.group}</div>
            {group.items.map(([key, label]) => {
              const count = countFor(key, data, offlineSnapshots, offlineEvidence);
              return <button type="button" key={key} className={`side-btn ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}><span>{label}</span>{count ? <span className="side-count">{count}</span> : null}</button>;
            })}
          </div>)}
        </aside>
        <main className="main">{loading ? <div className="content"><div className="panel">Loading workspace…</div></div> : children}</main>
      </div>
    </div>
  );
}
