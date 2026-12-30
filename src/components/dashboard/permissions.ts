import { CMDB_PERMISSION_KEYS, type CmdbPermission } from '../../hooks/useCmdbData'

export type CmdbRole = 'superuser' | 'admin' | 'viewer'

export const PERMISSION_LABELS: Record<CmdbPermission, string> = {
  'records.view': 'View records',
  'records.create': 'Create records',
  'records.edit': 'Edit records',
  'records.delete': 'Delete records',
  'credentials.view': 'View credentials',
  'credentials.edit': 'Edit credentials',
  'history.view': 'View history',
  'alerts.view': 'View alerts',
  'alerts.configure': 'Configure alerts',
  'quality.view': 'View data quality',
  'quality.configure': 'Configure quality rules',
  'audit.view': 'View audit log',
  'roles.manage': 'Manage roles',
  'permissions.manage': 'Manage permissions',
  'data.transfer': 'Import and export data',
}

export const PERMISSION_TEMPLATES: Record<string, CmdbPermission[]> = {
  Viewer: ['records.view', 'history.view', 'alerts.view', 'quality.view'],
  Support: ['records.view', 'records.create', 'records.edit', 'credentials.view', 'history.view', 'alerts.view', 'quality.view'],
  Renewals: ['records.view', 'records.edit', 'history.view', 'alerts.view', 'quality.view', 'data.transfer'],
  Auditor: ['records.view', 'history.view', 'alerts.view', 'quality.view', 'audit.view', 'data.transfer'],
  Admin: CMDB_PERMISSION_KEYS.filter(permission => permission !== 'permissions.manage'),
}
