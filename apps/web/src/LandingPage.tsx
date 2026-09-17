import { Brand } from './components/Brand';
import { landingIds, useLandingMotion, type LandingId } from './hooks/useLandingMotion';
import { AccessSection, FieldSection, HomeSection, LifecycleSection, TrustSection, WhySection } from './sections/LandingSections';
import type { Role } from './types/domain';

const labels: Record<LandingId, string> = {
  home: 'Home',
  about: 'Why it matters',
  workflow: 'Lifecycle',
  field: 'Field',
  trust: 'Trust',
  access: 'Access',
};

export function LandingPage({ onOpenAuth }: { onOpenAuth: (role: Role) => void }) {
  const { activeId, goTo } = useLandingMotion();

  return (
    <main className="landing landing-stack">
      <nav className="landing-nav" aria-label="Primary navigation">
        <button className="brand-button" type="button" onClick={() => goTo('home')} aria-label="Meterix home"><Brand /></button>
        <div className="landing-links">
          {landingIds.map((id) => <button key={id} type="button" onClick={() => goTo(id)} aria-current={activeId === id ? 'true' : undefined}>{labels[id]}</button>)}
        </div>
        <div className="landing-actions"><button className="btn btn-outline" type="button" onClick={() => onOpenAuth('OWNER')}>Login / Register</button></div>
      </nav>

      <aside className="landing-progress" aria-label="Landing page sections">
        {landingIds.map((id) => <button key={id} type="button" className={activeId === id ? 'active' : ''} onClick={() => goTo(id)} aria-label={labels[id]} />)}
      </aside>

      <HomeSection active={activeId === 'home'} onOpenAuth={onOpenAuth} goTo={goTo} />
      <WhySection active={activeId === 'about'} onOpenAuth={onOpenAuth} goTo={goTo} />
      <LifecycleSection active={activeId === 'workflow'} onOpenAuth={onOpenAuth} goTo={goTo} />
      <FieldSection active={activeId === 'field'} onOpenAuth={onOpenAuth} goTo={goTo} />
      <TrustSection active={activeId === 'trust'} onOpenAuth={onOpenAuth} goTo={goTo} />
      <AccessSection active={activeId === 'access'} onOpenAuth={onOpenAuth} goTo={goTo} />
    </main>
  );
}
