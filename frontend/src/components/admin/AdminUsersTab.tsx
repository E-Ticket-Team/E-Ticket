import { Search, ShieldCheck, UserPlus } from 'lucide-react';
import type {
  AdminOverviewData,
  AdminUserRow,
  PaginationMeta,
  Role,
} from '../../types/api';
import { formatPersonName } from '../../utils/format';
import { Pagination } from '../common/Pagination';
import { StatusBadge } from '../StatusBadge';
import { ROLE_CAPABILITIES } from './admin.constants';

interface AdminUsersTabProps {
  overview: AdminOverviewData | null;
  users: AdminUserRow[];
  usersMeta: PaginationMeta;
  actingAdminId?: string;
  userSearch: string;
  roleFilter: Role | 'ALL';
  usersLoading: boolean;
  onSearchChange: (q: string) => void;
  onRoleFilterChange: (role: Role | 'ALL') => void;
  onPageChange: (page: number) => void;
  onOpenCreateUser: () => void;
  onRoleChange: (userId: string, nextRole: Role) => void;
  onToggleActive: (target: AdminUserRow) => void;
}

export function AdminUsersTab({
  overview,
  users,
  usersMeta,
  actingAdminId,
  userSearch,
  roleFilter,
  usersLoading,
  onSearchChange,
  onRoleFilterChange,
  onPageChange,
  onOpenCreateUser,
  onRoleChange,
  onToggleActive,
}: AdminUsersTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {(Object.keys(ROLE_CAPABILITIES) as Role[]).map((rKey) => (
          <div
            key={rKey}
            className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_8px_rgba(5,46,37,0.03)]"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <StatusBadge status={rKey} />
              <span className="text-[11px] font-bold text-[#64766D] tabular-nums">
                {overview?.users.byRole[rKey] ?? 0} users
              </span>
            </div>
            <div className="text-xs font-bold text-[#052E25]">
              {ROLE_CAPABILITIES[rKey].title}
            </div>
            <p className="text-[11.5px] text-[#53665E] mt-1 leading-relaxed">
              {ROLE_CAPABILITIES[rKey].summary}
            </p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_10px_rgba(5,46,37,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#82948B] pointer-events-none"
            />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search user name, organization, email..."
              aria-label="Search platform users"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-medium text-[#102A21] focus:outline-none focus:border-[#087F5B] focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter users by role"
            value={roleFilter}
            onChange={(e) => onRoleFilterChange(e.target.value as Role | 'ALL')}
            className="h-9 px-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-semibold text-[#102A21]"
          >
            <option value="ALL">All Roles</option>
            <option value="CUSTOMER">Customers</option>
            <option value="ORGANIZER">Organizers</option>
            <option value="SCANNER">Gate Scanners</option>
            <option value="ADMIN">Administrators</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs font-semibold text-[#64766D]">
            <strong className="text-[#052E25]">{usersMeta.total}</strong> registered accounts
          </div>
          <button
            type="button"
            onClick={onOpenCreateUser}
            className="btn btn-primary btn-sm"
          >
            <UserPlus size={14} />
            <span>Add User &amp; Role</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E3EBE5] rounded-2xl shadow-[0_2px_10px_rgba(5,46,37,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          {usersLoading ? (
            <div className="p-8 text-center text-sm text-[#64766D]">
              Loading registered users...
            </div>
          ) : users.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64766D]">
              No users matched that filter.
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#F6F8F5] border-b border-[#E3EBE5]">
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Name / Organization
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Email &amp; Phone
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Role Assignment
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    What Role Permits
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Activity
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Status
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Access Control
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === actingAdminId;
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-[#E3EBE5] last:border-b-0 hover:bg-[#FAFCFA] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="text-[13px] font-bold text-[#052E25]">
                          {formatPersonName(u)}
                        </div>
                        {isSelf && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#087F5B]">
                            <ShieldCheck size={11} />
                            Current Admin Session
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-[#102A21]">{u.email}</div>
                        <div className="text-[11px] text-[#82948B] tabular-nums">
                          {u.phoneNumber || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => onRoleChange(u.id, e.target.value as Role)}
                          className="h-8 px-2.5 rounded-lg border border-[#C8D6CD] bg-white text-xs font-semibold text-[#102A21] disabled:opacity-50"
                        >
                          <option value="CUSTOMER">CUSTOMER</option>
                          <option value="ORGANIZER">ORGANIZER</option>
                          <option value="SCANNER">SCANNER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-[11.5px] text-[#53665E] max-w-[230px]">
                        {ROLE_CAPABILITIES[u.role].summary}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#53665E] tabular-nums">
                        {u._count?.events ?? 0} events · {u._count?.orders ?? 0} orders
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={u.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => onToggleActive(u)}
                          className={`btn btn-sm ${
                            u.isActive ? 'btn-danger' : 'btn-secondary'
                          }`}
                        >
                          {u.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Pagination meta={usersMeta} onPageChange={onPageChange} />
    </div>
  );
}
