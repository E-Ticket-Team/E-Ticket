import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { Role } from '../../types/api';
import { AlertBanner } from '../AlertBanner';
import { ROLE_CAPABILITIES } from './admin.constants';

export interface CreateAdminUserValues {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  organizationName?: string;
  phoneNumber?: string;
  role: Role;
}

interface CreateAdminUserModalProps {
  open: boolean;
  creating: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: CreateAdminUserValues) => Promise<boolean>;
}

export function CreateAdminUserModal({
  open,
  creating,
  error,
  onClose,
  onSubmit,
}: CreateAdminUserModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState<Role>('ORGANIZER');

  useEffect(() => {
    if (!open) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !creating) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, creating, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    const created = await onSubmit({
      email: email.trim(),
      password,
      firstName: firstName.trim() || undefined,
      lastName: lastName.trim() || undefined,
      organizationName: organizationName.trim() || undefined,
      phoneNumber: phoneNumber.trim() || undefined,
      role,
    });
    if (created) {
      setEmail('');
      setPassword('');
      setFirstName('');
      setLastName('');
      setOrganizationName('');
      setPhoneNumber('');
      setRole('ORGANIZER');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create Platform User"
      onClick={() => !creating && onClose()}
    >
      <div
        className="modal-panel max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E3EBE5]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#E7F5EE] text-[#087F5B] flex items-center justify-center">
              <UserPlus size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#052E25]">
                Create User &amp; Assign Role
              </h2>
              <p className="text-xs text-[#64766D]">
                Configure account access and permissions immediately.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close create user dialog"
            onClick={() => !creating && onClose()}
            className="p-1.5 rounded-lg text-[#64766D] hover:bg-[#F6F8F5]"
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="mb-3">
            <AlertBanner variant="error" message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="input-group">
              <label htmlFor="new-user-email" className="input-label">
                Email *
              </label>
              <input
                id="new-user-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@company.com"
                className="input"
              />
            </div>
            <div className="input-group">
              <label htmlFor="new-user-password" className="input-label">
                Password * (min 8 chars)
              </label>
              <input
                id="new-user-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password123!"
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="input-group">
              <label htmlFor="new-user-first" className="input-label">
                First Name
              </label>
              <input
                id="new-user-first"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="input"
              />
            </div>
            <div className="input-group">
              <label htmlFor="new-user-last" className="input-label">
                Last Name
              </label>
              <input
                id="new-user-last"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="input-group">
              <label htmlFor="new-user-role" className="input-label">
                Role *
              </label>
              <select
                id="new-user-role"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="select"
              >
                <option value="ORGANIZER">ORGANIZER (Organization Admin)</option>
                <option value="SCANNER">SCANNER (Gate Staff)</option>
                <option value="ADMIN">ADMIN (Full Super Admin)</option>
                <option value="CUSTOMER">CUSTOMER (Buyer)</option>
              </select>
            </div>
            <div className="input-group">
              <label htmlFor="new-user-phone" className="input-label">
                Phone Number
              </label>
              <input
                id="new-user-phone"
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+855 12 888 999"
                className="input"
              />
            </div>
          </div>

          {role === 'ORGANIZER' && (
            <div className="input-group">
              <label htmlFor="new-user-org" className="input-label">
                Organization Name
              </label>
              <input
                id="new-user-org"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Cambodia Events Studio"
                className="input"
              />
            </div>
          )}

          <div className="rounded-xl bg-[#E7F5EE] border border-[#D5EDE1] px-3.5 py-2.5 text-xs text-[#064E3B]">
            <strong>Permissions:</strong> {ROLE_CAPABILITIES[role].summary}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={creating} className="btn btn-primary">
              <UserPlus size={15} />
              <span>{creating ? 'Creating...' : 'Create User'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
