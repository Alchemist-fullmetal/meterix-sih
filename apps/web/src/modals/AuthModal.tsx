import { useState } from 'react';
import { Modal } from '../components/Modal';
import { ApiError, apiRequest, setAccessToken } from '../lib/api';
import type { Role, User } from '../types/domain';
import { useToast } from '../components/ToastProvider';

interface AuthSession { accessToken: string; user: User; jurisdictionStatus?: string; message?: string }
interface Props {
  initialRole: Role;
  onClose: () => void;
  onAuthenticated: (user: User) => Promise<void> | void;
}

const registrationLabel: Record<Role, string> = {
  OWNER: 'Register business',
  ADMIN: 'Register admin',
  OFFICER: 'Register officer',
};

const workspaceLabel: Record<Role, string> = {
  OWNER: 'Business',
  ADMIN: 'Admin',
  OFFICER: 'Officer',
};

export function AuthModal({ initialRole, onClose, onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<Role>(initialRole);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const isRegister = mode === 'register';

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (isRegister && String(data.password || '') !== String(data.confirmPassword || '')) {
      toast('Password and confirm password do not match.', 'error');
      return;
    }

    setBusy(true);
    try {
      // Do not let users submit credentials while the API/database/regulatory layer is still starting.
      await apiRequest('/api/health/readiness');
      let result: AuthSession;
      if (!isRegister) {
        result = await apiRequest<AuthSession>('/api/auth/login', {
          method: 'POST',
          body: { email: data.email, password: data.password, expectedRole: role },
        });
      } else if (role === 'OWNER') {
        result = await apiRequest<AuthSession>('/api/auth/register-business', {
          method: 'POST',
          body: {
            organizationName: data.organizationName,
            address: data.address,
            district: data.district,
            state: data.state,
            displayName: data.displayName,
            email: data.email,
            password: data.password,
          },
        });
      } else if (role === 'ADMIN') {
        result = await apiRequest<AuthSession>('/api/auth/register-admin', {
          method: 'POST',
          body: {
            setupCode: data.setupCode,
            jurisdictionCode: data.jurisdictionCode,
            jurisdictionName: data.jurisdictionName,
            district: data.district,
            state: data.state,
            officeName: data.officeName,
            officeAddress: data.officeAddress,
            displayName: data.displayName,
            email: data.email,
            password: data.password,
            employeeId: data.employeeId,
            phoneNumber: data.phoneNumber,
            designation: data.designation,
            department: data.department,
          },
        });
      } else {
        result = await apiRequest<AuthSession>('/api/auth/register-officer', {
          method: 'POST',
          body: {
            referenceCode: data.referenceCode,
            displayName: data.displayName,
            email: data.email,
            password: data.password,
            employeeId: data.employeeId,
            phoneNumber: data.phoneNumber,
            designation: data.designation,
            department: data.department,
          },
        });
      }

      if (result.user.role !== role) throw new Error(`This account cannot open the ${workspaceLabel[role]} workspace.`);
      setAccessToken(result.accessToken);
      // At this point the backend has authenticated/created the account successfully.
      // Workspace loading is a separate concern and must never roll back a valid login.
      await onAuthenticated(result.user);
      toast(result.message || (isRegister ? `${registrationLabel[role]} account created.` : 'Logged in.'), 'success');
    } catch (error) {
      if (isRegister && error instanceof ApiError && error.status === 409 && /account with this email already exists/i.test(error.message)) {
        setMode('login');
        toast('This email already has a Meterix account. Registration was not repeated; use Login with the existing password.', 'error');
      } else {
        toast(error instanceof Error ? error.message : 'Authentication failed.', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Meterix access" onClose={onClose}>
      <div className="auth-tabs">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Login</button>
        <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>{registrationLabel[role]}</button>
      </div>
      <div className="auth-role-picker" aria-label="Account type">
        {(['OWNER', 'ADMIN', 'OFFICER'] as Role[]).map((candidate) => (
          <button key={candidate} type="button" className={role === candidate ? 'active' : ''} onClick={() => { setRole(candidate); setMode('login'); }}>
            {workspaceLabel[candidate]}
          </button>
        ))}
      </div>

      {isRegister && role === 'ADMIN' ? <div className="notice" style={{ marginBottom: 16 }}>
        <strong>First administrator only.</strong>
        <div style={{ marginTop: 6 }}>Use the one-time server setup code. Your official Employee / Service ID and department identity are stored with the account. After the first administrator exists, this public bootstrap closes.</div>
      </div> : null}
      {isRegister && role === 'OFFICER' ? <div className="notice" style={{ marginBottom: 16 }}>
        <strong>Identity-bound officer registration.</strong>
        <div style={{ marginTop: 6 }}>Your administrator must generate a single-use code for your Legal Metrology Office. The name, official email, Employee / Service ID, phone, designation and department entered here must match the identity bound to that code.</div>
      </div> : null}

      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          {!isRegister ? <>
            <div className="field full"><label>{role === 'OWNER' ? 'Email' : 'Official email'}</label><input name="email" type="email" autoComplete="email" required /></div>
            <div className="field full"><label>Password</label><input name="password" type="password" minLength={10} maxLength={128} autoComplete="current-password" required /></div>
          </> : null}

          {isRegister && role === 'OWNER' ? <>
            <div className="field"><label>Your name</label><input name="displayName" minLength={2} maxLength={120} autoComplete="name" required /></div>
            <div className="field"><label>Email</label><input name="email" type="email" autoComplete="email" required /></div>
            <PasswordFields />
            <div className="field full"><label>Organization / Company name</label><input name="organizationName" maxLength={160} required /></div>
            <div className="field"><label>State</label><input name="state" maxLength={120} required /></div>
            <div className="field"><label>District</label><input name="district" maxLength={120} required /></div>
            <div className="field full"><label>Organization address</label><textarea name="address" maxLength={240} required /></div>
          </> : null}

          {isRegister && role === 'ADMIN' ? <>
            <div className="field full"><label>One-time admin setup code</label><input name="setupCode" type="password" maxLength={256} autoComplete="off" required /><small>Generated/configured on the Meterix server. Accepted only while no administrator exists.</small></div>
            <OfficialIdentityFields role="ADMIN" />
            <PasswordFields />
            <div className="field"><label>Jurisdiction code</label><input name="jurisdictionCode" maxLength={60} placeholder="Official department jurisdiction code" required /></div>
            <div className="field"><label>Jurisdiction name</label><input name="jurisdictionName" maxLength={160} placeholder="Legal Metrology jurisdiction" required /></div>
            <div className="field"><label>State</label><input name="state" maxLength={120} required /></div>
            <div className="field"><label>District</label><input name="district" maxLength={120} required /></div>
            <div className="field full"><label>Legal Metrology Office name</label><input name="officeName" maxLength={160} required /></div>
            <div className="field full"><label>Office address</label><textarea name="officeAddress" maxLength={240} required /></div>
          </> : null}

          {isRegister && role === 'OFFICER' ? <>
            <div className="field full"><label>Officer registration code</label><input className="mono" name="referenceCode" maxLength={80} placeholder="OFF-XXXX-XXXX-XXXX-XXXX" autoComplete="off" required /></div>
            <OfficialIdentityFields role="OFFICER" />
            <PasswordFields />
          </> : null}
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegister ? registrationLabel[role] : `Open ${workspaceLabel[role]} workspace`}</button>
      </form>
    </Modal>
  );
}

function PasswordFields() {
  return <>
    <div className="field"><label>Password</label><input name="password" type="password" minLength={10} maxLength={128} autoComplete="new-password" required /></div>
    <div className="field"><label>Confirm password</label><input name="confirmPassword" type="password" minLength={10} maxLength={128} autoComplete="new-password" required /></div>
    <div className="field full"><small>At least 10 characters with upper-case, lower-case and a number.</small></div>
  </>;
}

function OfficialIdentityFields({ role }: { role: 'ADMIN' | 'OFFICER' }) {
  return <>
    <div className="field"><label>Full legal name</label><input name="displayName" minLength={2} maxLength={120} autoComplete="name" required /></div>
    <div className="field"><label>Employee / Service ID</label><input name="employeeId" minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{2,79}" autoCapitalize="characters" autoComplete="off" required /></div>
    <div className="field"><label>Official email</label><input name="email" type="email" autoComplete="email" required /></div>
    <div className="field"><label>Official phone number</label><input name="phoneNumber" type="tel" maxLength={25} pattern="\+?[0-9 ()-]{7,25}" placeholder="+919000000001" autoComplete="tel" required /></div>
    <div className="field"><label>Designation</label><input name="designation" minLength={2} maxLength={120} placeholder={role === 'ADMIN' ? 'Deputy Controller of Legal Metrology' : 'Legal Metrology Officer'} required /></div>
    <div className="field"><label>Department</label><input name="department" minLength={2} maxLength={160} placeholder="Legal Metrology Department" required /></div>
  </>;
}
