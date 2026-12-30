import { useState } from 'react'
import { ChevronDown, Plus, Users } from 'lucide-react'
import type { UserRole } from '../../../lib/supabase'
import { CMDB_PERMISSION_KEYS, type CmdbPermission } from '../../../hooks/useCmdbData'
import { PERMISSION_LABELS, PERMISSION_TEMPLATES, type CmdbRole } from '../permissions'
import Modal, { Notice } from '../Modal'
import { categoryLabel } from '../categoryIcons'
import { ConfirmDialog } from './SimpleModals'
import NewUserForm from './NewUserForm'

export type PendingRoleAction =
  | { type: 'change'; email: string; role: CmdbRole }
  | { type: 'delete'; email: string }

const ROLE_LABELS: Record<CmdbRole, string> = { superuser: 'Superuser', admin: 'Admin', viewer: 'Viewer' }

export default function AccessControlModal({
  roles,
  currentUserEmail,
  currentUserRole,
  canManagePermissions,
  newRoleEmail,
  onNewRoleEmailChange,
  newRoleValue,
  onNewRoleValueChange,
  onAddRole,
  onUserSaved,
  savingRoleEmail,
  roleError,
  rolePermissions,
  roleCategoryAccess,
  categories,
  onTogglePermission,
  onApplyTemplate,
  onToggleCategoryAccess,
  pendingAction,
  onRequestAction,
  onConfirmAction,
  onCancelAction,
  onClose,
}: {
  roles: UserRole[]
  currentUserEmail?: string
  currentUserRole: CmdbRole
  canManagePermissions: boolean
  newRoleEmail: string
  onNewRoleEmailChange: (value: string) => void
  newRoleValue: CmdbRole
  onNewRoleValueChange: (value: CmdbRole) => void
  onAddRole: () => void
  onUserSaved: () => Promise<void>
  savingRoleEmail: string | null
  roleError: string
  rolePermissions: Record<string, Set<CmdbPermission>>
  roleCategoryAccess: Record<string, Record<string, { view: boolean; edit: boolean }>>
  categories: string[]
  onTogglePermission: (roleId: string, permission: CmdbPermission, allowed: boolean) => void
  onApplyTemplate: (roleId: string, template: string) => void
  onToggleCategoryAccess: (roleId: string, category: string, field: 'view' | 'edit', allowed: boolean) => void
  pendingAction: PendingRoleAction | null
  onRequestAction: (action: PendingRoleAction) => void
  onConfirmAction: () => Promise<void>
  onCancelAction: () => void
  onClose: () => void
}) {
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null)
  const superuserCount = roles.filter(role => role.role === 'superuser').length
  const isSuperuser = currentUserRole === 'superuser'

  return (
    <>
      <Modal
        title="Access control"
        subtitle={`${roles.length} users with access`}
        icon={<Users size={16} />}
        size="xl"
        onClose={onClose}
        bodyClassName="p-0"
        toolbar={isSuperuser ? <NewUserForm onSaved={onUserSaved} /> : (
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={event => { event.preventDefault(); onAddRole() }}
          >
            <label htmlFor="new-role-email" className="sr-only">User email</label>
            <input
              id="new-role-email"
              type="email"
              value={newRoleEmail}
              onChange={event => onNewRoleEmailChange(event.target.value)}
              placeholder="name@company.com"
              className="field min-w-0 flex-1"
            />
            <label htmlFor="new-role-value" className="sr-only">Role</label>
            <select
              id="new-role-value"
              value={newRoleValue}
              onChange={event => onNewRoleValueChange(event.target.value as CmdbRole)}
              className="field w-full cursor-pointer sm:w-36"
            >
              <option value="admin">Admin</option>
              <option value="viewer">Viewer</option>
            </select>
            <button type="submit" disabled={!newRoleEmail.trim() || savingRoleEmail !== null} className="btn btn-primary h-9">
              <Plus size={14} />
              {savingRoleEmail === newRoleEmail.trim() ? 'Adding…' : 'Add user'}
            </button>
          </form>
        )}
      >
        {roleError && <div className="px-5 pt-4"><Notice tone="danger">{roleError}</Notice></div>}
        {roles.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No users have access yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {roles.map(role => {
              const expanded = expandedRoleId === role.id
              const isSelf = role.user_email === currentUserEmail
              const lockedSuperuser = role.role === 'superuser' && (!isSuperuser || superuserCount === 1)
              return (
                <li key={role.id}>
                  <div className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="min-w-0 truncate text-sm font-medium text-fg" title={role.user_email}>
                      {role.user_email}
                      {isSelf && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={role.role}
                        onChange={event => onRequestAction({ type: 'change', email: role.user_email, role: event.target.value as CmdbRole })}
                        disabled={savingRoleEmail !== null || lockedSuperuser || isSelf}
                        title={isSelf ? 'You can’t change your own role' : undefined}
                        className="field h-8 w-auto cursor-pointer px-2 text-[13px] disabled:opacity-50"
                        aria-label={`Role for ${role.user_email}`}
                      >
                        {(isSuperuser || role.role === 'superuser') && <option value="superuser">Superuser</option>}
                        <option value="admin">Admin</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      {canManagePermissions && (
                        <button
                          type="button"
                          onClick={() => setExpandedRoleId(expanded ? null : role.id)}
                          aria-expanded={expanded}
                          className="btn btn-ghost h-8 px-2 text-xs"
                        >
                          Permissions
                          <ChevronDown size={13} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => onRequestAction({ type: 'delete', email: role.user_email })}
                          disabled={savingRoleEmail !== null || role.role === 'superuser'}
                          title={role.role === 'superuser' ? 'Superusers cannot be removed here' : 'Remove access'}
                          className="btn btn-ghost h-8 px-2 text-xs hover:text-danger"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {canManagePermissions && expanded && (
                    <div className="space-y-4 bg-bg/60 px-5 py-4">
                      <div>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-muted">Permissions for {ROLE_LABELS[role.role as CmdbRole] ?? role.role}</p>
                          {role.role !== 'superuser' && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="mr-1 text-xs text-muted">Apply template</span>
                              {Object.keys(PERMISSION_TEMPLATES).map(template => (
                                <button key={template} type="button" onClick={() => onApplyTemplate(role.id, template)} className="btn h-7 px-2 text-xs">
                                  {template}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                          {CMDB_PERMISSION_KEYS.map(permission => (
                            <label key={permission} className="flex items-center gap-2 text-[13px] text-fg">
                              <input
                                type="checkbox"
                                checked={role.role === 'superuser' || rolePermissions[role.id]?.has(permission) || false}
                                disabled={role.role === 'superuser'}
                                onChange={event => onTogglePermission(role.id, permission, event.target.checked)}
                                className="h-4 w-4"
                              />
                              {PERMISSION_LABELS[permission]}
                            </label>
                          ))}
                        </div>
                      </div>
                      {role.role !== 'superuser' && categories.length > 0 && (
                        <div>
                          <p className="mb-2 text-xs font-medium text-muted">Category access</p>
                          <div className="overflow-hidden rounded-control border border-line">
                            <table className="w-full text-[13px]">
                              <thead className="bg-raised/50 text-xs text-muted">
                                <tr>
                                  <th className="px-3 py-1.5 text-left font-medium">Category</th>
                                  <th className="w-16 px-3 py-1.5 text-center font-medium">View</th>
                                  <th className="w-16 px-3 py-1.5 text-center font-medium">Edit</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {categories.map(category => {
                                  const access = roleCategoryAccess[role.id]?.[category]
                                  const canView = access?.view ?? true
                                  const canEdit = access?.edit ?? (rolePermissions[role.id]?.has('records.edit') || false)
                                  return (
                                    <tr key={category}>
                                      <td className="px-3 py-1.5 text-fg">{categoryLabel(category)}</td>
                                      <td className="px-3 py-1.5 text-center">
                                        <input
                                          type="checkbox"
                                          checked={canView}
                                          onChange={event => onToggleCategoryAccess(role.id, category, 'view', event.target.checked)}
                                          className="h-4 w-4"
                                          aria-label={`View ${category}`}
                                        />
                                      </td>
                                      <td className="px-3 py-1.5 text-center">
                                        <input
                                          type="checkbox"
                                          checked={canView && canEdit}
                                          disabled={!canView}
                                          onChange={event => onToggleCategoryAccess(role.id, category, 'edit', event.target.checked)}
                                          className="h-4 w-4 disabled:opacity-40"
                                          aria-label={`Edit ${category}`}
                                        />
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Modal>

      {pendingAction && (
        <ConfirmDialog
          layer="top"
          title={pendingAction.type === 'change' ? 'Change role' : 'Remove access'}
          message={pendingAction.type === 'change'
            ? `Change ${pendingAction.email} to ${ROLE_LABELS[pendingAction.role]}?`
            : `Remove CMDB access for ${pendingAction.email}?`}
          detail="Permissions change immediately for this user."
          confirmLabel={pendingAction.type === 'change' ? 'Change role' : 'Remove access'}
          tone={pendingAction.type === 'delete' ? 'danger' : 'primary'}
          focusCancel
          onConfirm={onConfirmAction}
          onCancel={onCancelAction}
        />
      )}
    </>
  )
}
