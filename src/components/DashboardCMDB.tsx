import { Suspense, lazy, useCallback, useEffect, useState, useMemo } from 'react'
import { AlertTriangle, ArrowUpDown, ClipboardList, Fingerprint, Mail, RefreshCw, Users, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import logoImg from '../assets/logo.png'
import { supabase, errorMessage, CmdbItem, getItemStatus } from '../lib/supabase'
import ItemModal from './ItemModal'
import { CMDB_PERMISSION_KEYS, useCmdbData, type CmdbPermission } from '../hooks/useCmdbData'
import { useCmdbFilters } from '../hooks/useCmdbFilters'
import { useCmdbModals } from '../hooks/useCmdbModals'
import AppHeader, { type HeaderMenuAction } from './dashboard/AppHeader'
import CmdbSplash from './dashboard/CmdbSplash'
import ClientRail from './dashboard/ClientRail'
import OverviewView from './dashboard/OverviewView'
import ClientView from './dashboard/ClientView'
import BulkCredentialReplaceModal from './dashboard/BulkCredentialReplaceModal'
import BulkItemReplaceModal from './dashboard/BulkItemReplaceModal'
import BulkDeleteItemsModal from './dashboard/BulkDeleteItemsModal'
import HealthOverviewModal from './dashboard/HealthOverviewModal'
import { PERMISSION_TEMPLATES, type CmdbRole } from './dashboard/permissions'
import { ConfirmDialog, EditClientModal, HistoryModal } from './dashboard/modals/SimpleModals'
import { AlertSettingsModal, NotificationHistoryModal, type AlertSettingsForm, type ExpirationNotification } from './dashboard/modals/AlertModals'
import QualityIssuesModal, { type QualityIssue, type QualityRule } from './dashboard/modals/QualityIssuesModal'
import AuditLogsModal, { type AuditLog } from './dashboard/modals/AuditLogsModal'
import AccessControlModal, { type PendingRoleAction } from './dashboard/modals/AccessControlModal'
import StatsListModal from './dashboard/modals/StatsListModal'
import PasskeysModal from './dashboard/modals/PasskeysModal'

const DataTransferModal = lazy(() => import('./DataTransferModal'))

type DashboardNavigationState = {
  selectedClientId: string | null
  openSections: string[]
  categoryFilter: string
  alertThreshold: number
  alertStatus: string
  alertsExpanded: boolean
}

type BulkScope = { clientId: string; clientName: string; category: string }

const getDashboardStateKey = (userId: string) => `cmdb-dashboard-state:${userId}`

const readDashboardNavigationState = (userId?: string): DashboardNavigationState | null => {
  if (!userId) return null
  try {
    const stored = localStorage.getItem(getDashboardStateKey(userId))
    if (!stored) return null
    const parsed = JSON.parse(stored) as Partial<DashboardNavigationState>
    return {
      selectedClientId: typeof parsed.selectedClientId === 'string' ? parsed.selectedClientId : null,
      openSections: Array.isArray(parsed.openSections)
        ? parsed.openSections.filter((section): section is string => typeof section === 'string')
        : [],
      categoryFilter: typeof parsed.categoryFilter === 'string' ? parsed.categoryFilter : 'All',
      alertThreshold: typeof parsed.alertThreshold === 'number' ? parsed.alertThreshold : 365,
      alertStatus: typeof parsed.alertStatus === 'string' ? parsed.alertStatus : 'All',
      alertsExpanded: typeof parsed.alertsExpanded === 'boolean' ? parsed.alertsExpanded : true,
    }
  } catch {
    return null
  }
}

const byExpiration = (a: CmdbItem, b: CmdbItem) => (a.expiration_date ?? '9999').localeCompare(b.expiration_date ?? '9999')

export default function DashboardCMDB() {
  const { user, signOut } = useAuth()
  const restoredNavigation = useMemo(
    () => readDashboardNavigationState(user?.id),
    [user?.id],
  )
  const {
    clients,
    allItems,
    loading,
    refreshing,
    dataError,
    setDataError,
    userRole,
    hasPermission,
    history,
    loadingHistory,
    allRoles,
    fetchData,
    handleDelete: deleteItem,
    handleDeleteClient: deleteClient,
    handleEditClient: updateClient,
    fetchHistory: loadHistory,
    fetchRoles: loadRoles,
    saveRole: upsertRole,
    deleteRole: removeRole,
  } = useCmdbData(user)
  const {
    search, setSearch,
    categoryFilter, setCategoryFilter,
    alertThreshold, setAlertThreshold,
    alertStatus, setAlertStatus,
    alertsExpanded,
    selectedClientId, setSelectedClientId,
    highlightedItemId, setHighlightedItemId,
    openSections, setOpenSections,
    searchResults,
    matchingClientResults,
    allCategories,
    filteredClients,
    currentClient,
    globalStats,
    expiringItems,
    navigateToItem,
  } = useCmdbFilters(allItems, clients, restoredNavigation ?? undefined)
  const {
    modalOpen,
    editItem,
    newItemDefaults,
    deleteConfirm, setDeleteConfirm,
    editClientId,
    editClientName, setEditClientName,
    savingClient, setSavingClient,
    historyItem, setHistoryItem,
    statsModal,
    modalSearch, setModalSearch,
    rolesModal, setRolesModal,
    openEditModal,
    closeEditModal,
    openNewItem,
    handleEditClient: openEditClientModal,
    closeEditClient,
    openStatsModal,
    closeStatsModal,
  } = useCmdbModals()
  const [splashVisible, setSplashVisible] = useState(true)
  const [splashFading, setSplashFading] = useState(false)
  const [railOpen, setRailOpen] = useState(false)
  const [dataTransferModal, setDataTransferModal] = useState(false)
  const [passkeysModal, setPasskeysModal] = useState(false)
  const [bulkCredentialScope, setBulkCredentialScope] = useState<BulkScope | null>(null)
  const [bulkItemScope, setBulkItemScope] = useState<BulkScope | null>(null)
  const [bulkDeleteScope, setBulkDeleteScope] = useState<(BulkScope & { items: CmdbItem[] }) | null>(null)
  const [rolePermissions, setRolePermissions] = useState<Record<string, Set<CmdbPermission>>>({})
  const [roleCategoryAccess, setRoleCategoryAccess] = useState<Record<string, Record<string, { view: boolean; edit: boolean }>>>({})
  const [auditLogsModal, setAuditLogsModal] = useState(false)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false)
  const [auditLogsError, setAuditLogsError] = useState('')
  const [alertSettingsModal, setAlertSettingsModal] = useState(false)
  const [qualityIssuesModal, setQualityIssuesModal] = useState(false)
  const [healthOverviewModal, setHealthOverviewModal] = useState(false)
  const [qualityIssues, setQualityIssues] = useState<QualityIssue[]>([])
  const [qualityRules, setQualityRules] = useState<QualityRule[]>([])
  const [savingQualityRule, setSavingQualityRule] = useState<string | null>(null)
  const [qualityRuleError, setQualityRuleError] = useState('')
  const [notificationHistoryModal, setNotificationHistoryModal] = useState(false)
  const [notifications, setNotifications] = useState<ExpirationNotification[]>([])
  const [loadingNotifications, setLoadingNotifications] = useState(false)
  const [alertSettings, setAlertSettings] = useState<AlertSettingsForm>({
    enabled: false,
    thresholds: '90, 60, 30, 15, 7, 1, 0',
    recipients: '',
    escalation_recipients: '',
    from_email: '',
  })
  const [savingAlertSettings, setSavingAlertSettings] = useState(false)
  const [sendingAlertsNow, setSendingAlertsNow] = useState(false)
  const [alertSettingsMessage, setAlertSettingsMessage] = useState('')
  const [newRoleEmail, setNewRoleEmail] = useState('')
  const [newRoleValue, setNewRoleValue] = useState<CmdbRole>('viewer')
  const [roleError, setRoleError] = useState('')
  const [savingRoleEmail, setSavingRoleEmail] = useState<string | null>(null)
  const [pendingRoleAction, setPendingRoleAction] = useState<PendingRoleAction | null>(null)

  // A stored client that no longer exists (deleted, or access removed) falls back to the overview.
  useEffect(() => {
    if (!loading && selectedClientId && !clients.some(client => client.id === selectedClientId)) {
      setSelectedClientId(null)
    }
  }, [loading, clients, selectedClientId, setSelectedClientId])

  useEffect(() => {
    if (!user?.id) return
    const navigationState: DashboardNavigationState = {
      selectedClientId,
      openSections: [...openSections],
      categoryFilter,
      alertThreshold,
      alertStatus,
      alertsExpanded,
    }
    localStorage.setItem(getDashboardStateKey(user.id), JSON.stringify(navigationState))
  }, [
    user?.id,
    selectedClientId,
    openSections,
    categoryFilter,
    alertThreshold,
    alertStatus,
    alertsExpanded,
  ])

  const selectClient = useCallback((clientId: string | null) => {
    setSelectedClientId(clientId)
    setRailOpen(false)
    window.scrollTo({ top: 0 })
  }, [setSelectedClientId])

  const openItem = useCallback((item: CmdbItem) => {
    setRailOpen(false)
    navigateToItem(item)
  }, [navigateToItem])

  const highlightSavedItem = (savedItem: { id: string; client_id: string; category: string }) => {
    setSelectedClientId(savedItem.client_id)
    setOpenSections(previous => new Set([...previous, savedItem.category]))
    setHighlightedItemId(savedItem.id)
    setTimeout(() => {
      document.getElementById(`item-${savedItem.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 350)
    setTimeout(() => setHighlightedItemId(null), 4000)
  }

  const duplicateItem = async (item: CmdbItem) => {
    const rest: Partial<CmdbItem> = { ...item }
    delete rest.id
    delete rest.created_at
    delete rest.updated_at
    delete rest.cmdb_clients
    const { data, error } = await supabase
      .from('cmdb_items')
      .insert({
        ...rest,
        name: rest.name + ' (copy)',
        has_credentials: false,
        process_updated_at: rest.process ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .select('id, client_id, category')
      .single()
    if (error) {
      setDataError(`Could not duplicate the record: ${errorMessage(error)}`)
      return
    }
    await fetchData(false)
    highlightSavedItem(data as { id: string; client_id: string; category: string })
  }

  const fetchHistory = async (item: CmdbItem) => {
    setHistoryItem(item)
    try {
      await loadHistory(item)
    } catch (error) {
      setDataError(`Could not load history: ${errorMessage(error)}`)
    }
  }

  const categories = useMemo(
    () => [...new Set(allItems.map(i => i.category).filter(Boolean))].sort(),
    [allItems],
  )
  const licenseTypes = useMemo(() => [...new Set(
    allItems
      .filter(item => item.category === 'Licenses' && item.item_type)
      .map(item => item.item_type),
  )].sort(), [allItems])

  const fetchRoles = async () => {
    const roles = await loadRoles()
    if (hasPermission('permissions.manage') && roles.length > 0) {
      const { data } = await supabase
        .from('cmdb_user_permissions')
        .select('role_id,permission_key,allowed')
        .in('role_id', roles.map(role => role.id))
      const next: Record<string, Set<CmdbPermission>> = {}
      for (const role of roles) {
        const defaults = role.role === 'superuser'
          ? CMDB_PERMISSION_KEYS
          : role.role === 'admin'
            ? CMDB_PERMISSION_KEYS.filter(permission => permission !== 'permissions.manage')
            : ['records.view', 'history.view', 'alerts.view', 'quality.view'] as CmdbPermission[]
        next[role.id] = new Set(defaults)
      }
      for (const row of data ?? []) {
        const permission = row.permission_key as CmdbPermission
        if (row.allowed) next[row.role_id]?.add(permission)
        else next[row.role_id]?.delete(permission)
      }
      setRolePermissions(next)

      const { data: categoryRows } = await supabase
        .from('cmdb_user_category_access')
        .select('role_id,category,can_view,can_edit')
        .in('role_id', roles.map(role => role.id))
      const categoryAccess: Record<string, Record<string, { view: boolean; edit: boolean }>> = {}
      for (const row of categoryRows ?? []) {
        categoryAccess[row.role_id] ??= {}
        categoryAccess[row.role_id][row.category] = { view: row.can_view, edit: row.can_edit }
      }
      setRoleCategoryAccess(categoryAccess)
    }
    setRolesModal(true)
  }

  const toggleRolePermission = async (roleId: string, permission: CmdbPermission, allowed: boolean) => {
    setRoleError('')
    const previous = rolePermissions[roleId] ?? new Set<CmdbPermission>()
    setRolePermissions(current => ({
      ...current,
      [roleId]: new Set(
        allowed ? [...previous, permission] : [...previous].filter(value => value !== permission),
      ),
    }))
    const { error } = await supabase.from('cmdb_user_permissions').upsert({
      role_id: roleId,
      permission_key: permission,
      allowed,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    }, { onConflict: 'role_id,permission_key' })
    if (error) {
      setRoleError(error.message)
      await fetchRoles()
    }
  }

  const applyPermissionTemplate = async (roleId: string, templateName: string) => {
    const selected = new Set(PERMISSION_TEMPLATES[templateName] ?? [])
    setRoleError('')
    setRolePermissions(current => ({ ...current, [roleId]: selected }))
    const { error } = await supabase.from('cmdb_user_permissions').upsert(
      CMDB_PERMISSION_KEYS.map(permission => ({
        role_id: roleId,
        permission_key: permission,
        allowed: selected.has(permission),
        updated_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
      })),
      { onConflict: 'role_id,permission_key' },
    )
    if (error) {
      setRoleError(error.message)
      await fetchRoles()
    }
  }

  const toggleCategoryAccess = async (
    roleId: string,
    category: string,
    field: 'view' | 'edit',
    allowed: boolean,
  ) => {
    const role = allRoles.find(candidate => candidate.id === roleId)
    if (!role) return
    const current = roleCategoryAccess[roleId] ?? {}
    const defaultEdit = rolePermissions[roleId]?.has('records.edit') ?? role.role === 'admin'
    const next = Object.fromEntries(categories.map(name => [
      name,
      current[name] ?? { view: true, edit: defaultEdit },
    ]))
    next[category] = {
      ...next[category],
      [field]: allowed,
      ...(field === 'view' && !allowed ? { edit: false } : {}),
    }
    setRoleCategoryAccess(value => ({ ...value, [roleId]: next }))
    const { error } = await supabase.from('cmdb_user_category_access').upsert(
      Object.entries(next).map(([name, access]) => ({
        role_id: roleId,
        category: name,
        can_view: access.view,
        can_edit: access.edit,
        updated_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
      })),
      { onConflict: 'role_id,category' },
    )
    if (error) {
      setRoleError(error.message)
      await fetchRoles()
    }
  }

  const fetchAuditLogs = async () => {
    setAuditLogsModal(true)
    setLoadingAuditLogs(true)
    setAuditLogsError('')
    const { data, error } = await supabase
      .from('cmdb_audit_logs')
      .select('*')
      .order('occurred_at', { ascending: false })
      .limit(500)
    if (error) {
      console.error('Could not load audit logs:', error)
      setAuditLogsError(error.message)
      setAuditLogs([])
    } else {
      setAuditLogs((data ?? []) as AuditLog[])
    }
    setLoadingAuditLogs(false)
  }

  const fetchQualityIssues = useCallback(async (openModal = false) => {
    const [{ data }, { data: rules }] = await Promise.all([
      supabase.from('cmdb_data_quality_issues')
        .select('*').is('resolved_at', null).order('last_detected_at', { ascending: false }),
      supabase.from('cmdb_quality_rule_settings').select('*').order('severity'),
    ])
    setQualityIssues((data ?? []) as QualityIssue[])
    setQualityRules((rules ?? []) as QualityRule[])
    if (openModal) setQualityIssuesModal(true)
  }, [])

  const toggleQualityRule = async (rule: QualityRule) => {
    if (savingQualityRule) return
    const enabled = !rule.enabled
    setSavingQualityRule(rule.issue_code)
    setQualityRuleError('')
    setQualityRules(current => current.map(candidate =>
      candidate.issue_code === rule.issue_code ? { ...candidate, enabled } : candidate,
    ))
    const { error } = await supabase.from('cmdb_quality_rule_settings').update({
      enabled,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    }).eq('issue_code', rule.issue_code)
    if (error) {
      setQualityRuleError(error.message)
      await fetchQualityIssues()
    }
    setSavingQualityRule(null)
  }

  const fetchNotificationHistory = async () => {
    setNotificationHistoryModal(true)
    setLoadingNotifications(true)
    const [{ data: expirationData }, { data: renewalData }] = await Promise.all([
      supabase.from('cmdb_expiration_notifications').select('*').order('sent_at', { ascending: false }).limit(500),
      supabase.from('cmdb_renewal_notifications').select('*').order('sent_at', { ascending: false }).limit(500),
    ])
    const expirationNotifications = (expirationData ?? []).map(notification => ({
      id: notification.id,
      source: 'expiration' as const,
      item_id: notification.item_id,
      notification_type: 'expiration_threshold',
      detail: `Expires ${notification.expiration_date}, ${notification.threshold_days}-day reminder`,
      recipient: notification.recipient,
      status: notification.status,
      error: notification.error,
      sent_at: notification.sent_at,
    }))
    const renewalNotifications = (renewalData ?? []).map(notification => {
      const label = String(notification.notification_type).replace(/_/g, ' ')
      return {
        id: notification.id,
        source: 'renewal' as const,
        item_id: notification.item_id,
        notification_type: notification.notification_type,
        detail: label.charAt(0).toUpperCase() + label.slice(1),
        recipient: notification.recipient,
        status: notification.status,
        error: notification.error,
        sent_at: notification.sent_at,
      }
    })
    setNotifications([...expirationNotifications, ...renewalNotifications]
      .sort((a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime())
      .slice(0, 500) as ExpirationNotification[])
    setLoadingNotifications(false)
  }

  const queueNotificationRetry = async (notification: ExpirationNotification) => {
    const functionName = notification.source === 'renewal'
      ? 'queue_cmdb_renewal_notification_retry'
      : 'queue_cmdb_notification_retry'
    const { error } = await supabase.rpc(functionName, {
      p_notification_id: notification.id,
    })
    if (error) {
      setDataError(`Could not queue the resend: ${error.message}`)
      return
    }
    setNotifications(current => current.filter(candidate =>
      candidate.id !== notification.id || candidate.source !== notification.source,
    ))
  }

  const openAlertSettings = async () => {
    setAlertSettingsMessage('')
    const { data, error } = await supabase.from('cmdb_alert_settings').select('*').eq('id', true).single()
    if (error) {
      setAlertSettingsMessage(error.message)
    } else if (data) {
      setAlertSettings({
        enabled: data.enabled,
        thresholds: (data.thresholds ?? []).join(', '),
        recipients: (data.recipients ?? []).join('\n'),
        escalation_recipients: (data.escalation_recipients ?? []).join('\n'),
        from_email: data.from_email ?? '',
      })
    }
    setAlertSettingsModal(true)
  }

  const saveAlertSettings = async () => {
    const thresholds = [...new Set(
      alertSettings.thresholds.split(',').map(value => Number.parseInt(value.trim(), 10)).filter(Number.isFinite),
    )].sort((a, b) => b - a)
    const recipients = [...new Set(
      alertSettings.recipients.split(/[\n,;]/).map(value => value.trim().toLowerCase()).filter(Boolean),
    )]
    const escalationRecipients = [...new Set(
      alertSettings.escalation_recipients.split(/[\n,;]/).map(value => value.trim().toLowerCase()).filter(Boolean),
    )]
    if (thresholds.length === 0) {
      setAlertSettingsMessage('Add at least one reminder day, for example 30.')
      return
    }
    if (alertSettings.enabled && (!alertSettings.from_email.trim() || recipients.length === 0)) {
      setAlertSettingsMessage('Add a sender and at least one recipient to send scheduled emails.')
      return
    }
    setSavingAlertSettings(true)
    setAlertSettingsMessage('')
    const { error } = await supabase.from('cmdb_alert_settings').update({
      enabled: alertSettings.enabled,
      thresholds,
      recipients,
      escalation_recipients: escalationRecipients,
      from_email: alertSettings.from_email.trim(),
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    }).eq('id', true)
    setAlertSettingsMessage(error ? error.message : 'Settings saved.')
    setSavingAlertSettings(false)
  }

  const sendAlertsNow = async () => {
    if (sendingAlertsNow) return
    setSendingAlertsNow(true)
    setAlertSettingsMessage('')
    const { data, error } = await supabase.functions.invoke('send-expiration-alerts', {
      body: { source: 'manual' },
    })
    if (error) {
      setAlertSettingsMessage(`Could not send alerts: ${error.message}`)
    } else {
      const result = data as { sent?: number; failed?: number } | null
      const sent = result?.sent ?? 0
      const failed = result?.failed ?? 0
      setAlertSettingsMessage(
        sent === 0 && failed === 0
          ? 'No new notifications to send.'
          : `Send complete: ${sent} sent${failed ? `, ${failed} failed` : ''}.`,
      )
    }
    setSendingAlertsNow(false)
  }

  const runRoleAction = async (email: string, action: () => Promise<void>, fallback: string) => {
    setRoleError('')
    setSavingRoleEmail(email)
    try {
      await action()
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : fallback)
    } finally {
      setSavingRoleEmail(null)
    }
  }

  const addRole = async () => {
    const email = newRoleEmail.trim()
    if (!email) return
    await runRoleAction(email, async () => {
      await upsertRole(email, newRoleValue)
      setNewRoleEmail('')
    }, 'Could not add the user')
  }

  const confirmRoleAction = async () => {
    if (!pendingRoleAction) return
    const action = pendingRoleAction
    setPendingRoleAction(null)
    if (action.type === 'change') {
      await runRoleAction(action.email, () => upsertRole(action.email, action.role), 'Could not change the role')
    } else {
      await runRoleAction(action.email, () => removeRole(action.email), 'Could not remove access')
    }
  }

  const allClientSectionsOpen = Boolean(
    currentClient?.sections.length &&
    currentClient.sections.every(section => openSections.has(section.title)),
  )

  const toggleAllClientSections = () => {
    if (!currentClient) return
    setOpenSections(previous => {
      const next = new Set(previous)
      for (const section of currentClient.sections) {
        if (allClientSectionsOpen) next.delete(section.title)
        else next.add(section.title)
      }
      return next
    })
  }

  const visibleQualityIssues = useMemo(() => {
    const rulesByCode = new Map(qualityRules.map(rule => [rule.issue_code, rule]))
    return qualityIssues
      .filter(issue => rulesByCode.get(issue.issue_code)?.enabled !== false)
      .map(issue => {
        const configuredSeverity = rulesByCode.get(issue.issue_code)?.severity
        return configuredSeverity && configuredSeverity !== issue.severity
          ? { ...issue, severity: configuredSeverity }
          : issue
      })
  }, [qualityIssues, qualityRules])

  const statsModalItems = useMemo(() => {
    const status = (item: CmdbItem) => getItemStatus(item.expiration_date, item.expiration_not_required)
    switch (statsModal) {
      case 'total': return [...allItems].sort((a, b) => a.name.localeCompare(b.name))
      case 'expiring': return allItems.filter(item => status(item) === 'Expiring').sort(byExpiration)
      case 'critical': return allItems.filter(item => status(item) === 'Expired').sort(byExpiration)
      case 'alerts': return expiringItems
      default: return []
    }
  }, [statsModal, allItems, expiringItems])

  const handleDelete = async (id: string) => {
    try {
      await deleteItem(id)
    } catch (error) {
      setDataError(`Could not delete the record: ${errorMessage(error)}`)
    }
    setDeleteConfirm(null)
  }

  const handleSaveClientName = async () => {
    if (!editClientId || !editClientName.trim()) return
    setSavingClient(true)
    try {
      await updateClient(editClientId, editClientName.trim())
    } catch (error) {
      setDataError(`Could not rename the client: ${errorMessage(error)}`)
    }
    setSavingClient(false)
    closeEditClient()
  }

  const handleDeleteClient = async (clientId: string) => {
    try {
      await deleteClient(clientId)
    } catch (error) {
      setDataError(`Could not delete the client: ${errorMessage(error)}`)
      setDeleteConfirm(null)
      return
    }
    setDeleteConfirm(null)
    if (selectedClientId === clientId) {
      setSelectedClientId(null)
    }
  }

  const handleItemSaved = async (savedItem: { id: string; client_id: string; category: string }) => {
    closeEditModal()
    await fetchData(false)
    highlightSavedItem(savedItem)
  }

  useEffect(() => {
    if (!loading) void fetchQualityIssues()
  }, [loading, fetchQualityIssues])

  // Crossfade the first-load splash out once data (or an error) arrives; never shown again after that.
  useEffect(() => {
    if (loading || !splashVisible || splashFading) return
    setSplashFading(true)
    const timer = setTimeout(() => setSplashVisible(false), 500)
    return () => clearTimeout(timer)
  }, [loading, splashVisible, splashFading])

  const menuActions: HeaderMenuAction[] = [
    ...(hasPermission('alerts.configure') ? [{ key: 'alerts', label: 'Email alerts', icon: <Mail size={15} />, onSelect: () => void openAlertSettings() }] : []),
    ...(hasPermission('roles.manage') ? [{ key: 'access', label: hasPermission('permissions.manage') ? 'Access control' : 'User roles', icon: <Users size={15} />, onSelect: () => void fetchRoles() }] : []),
    ...(hasPermission('audit.view') ? [{ key: 'audit', label: 'Audit log', icon: <ClipboardList size={15} />, onSelect: () => void fetchAuditLogs() }] : []),
    ...(hasPermission('data.transfer') ? [{ key: 'data', label: 'Import and export', icon: <ArrowUpDown size={15} />, onSelect: () => setDataTransferModal(true) }] : []),
    { key: 'passkeys', label: 'Passkeys', icon: <Fingerprint size={15} />, onSelect: () => setPasskeysModal(true) },
  ]

  // A failed first load must not look like an empty, healthy CMDB.
  const loadFailed = !loading && Boolean(dataError) && clients.length === 0

  const deletingClient = deleteConfirm?.startsWith('client:')
    ? clients.find(client => `client:${client.id}` === deleteConfirm)
    : undefined
  const deletingItem = deleteConfirm && !deletingClient ? allItems.find(item => item.id === deleteConfirm) : undefined

  return (
    <div className="min-h-screen w-full min-w-0 text-fg">
      {splashVisible && <CmdbSplash fadingOut={splashFading} />}
      <a href="#main" className="sr-only z-50 rounded-control bg-accent px-3 py-2 text-sm font-medium text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <AppHeader
        logoSrc={logoImg}
        userId={user?.id}
        userEmail={user?.email}
        search={search}
        onSearchChange={setSearch}
        clientResults={matchingClientResults}
        itemResults={searchResults}
        onSelectClient={clientId => selectClient(clientId)}
        onSelectItem={openItem}
        canCreate={hasPermission('records.create')}
        onNewRecord={() => openNewItem(currentClient ? { clientId: currentClient.id, category: '' } : null)}
        onRefresh={() => void fetchData(false)}
        refreshing={loading || refreshing}
        menuActions={menuActions}
        onSignOut={() => void signOut()}
        onOpenRail={() => setRailOpen(true)}
      />

      {(refreshing || (dataError && !loadFailed)) && (
        <div className="pointer-events-none fixed left-1/2 top-[112px] z-40 flex -translate-x-1/2 flex-col items-center gap-2 sm:top-[68px]">
          {refreshing && (
            <div role="status" className="flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-muted shadow-overlay">
              <RefreshCw size={12} className="animate-spin" />
              Updating
            </div>
          )}
          {dataError && !loadFailed && (
            <div role="alert" className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-control border border-danger/50 bg-surface px-3 py-2 text-xs text-danger shadow-overlay">
              <span>{dataError}</span>
              <button type="button" onClick={() => void fetchData(false)} className="font-medium text-accent hover:underline">Retry</button>
              <button type="button" onClick={() => setDataError('')} aria-label="Dismiss" className="rounded-control p-1 text-muted hover:text-fg">
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="lg:pl-[272px]">
        <ClientRail
          clients={filteredClients}
          totalClients={clients.length}
          selectedClientId={currentClient?.id ?? null}
          onSelectClient={clientId => selectClient(clientId)}
          onShowOverview={() => selectClient(null)}
          categories={allCategories}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          loading={loading}
          open={railOpen}
          onClose={() => setRailOpen(false)}
        />

        <main id="main" tabIndex={-1} className="mx-auto min-w-0 max-w-[1440px] px-4 py-5 outline-none md:px-6">
          {loadFailed ? (
            <div role="alert" className="panel mx-auto mt-10 max-w-md px-6 py-10 text-center">
              <AlertTriangle size={24} className="mx-auto mb-3 text-danger" />
              <h1 className="text-base font-semibold text-fg">The dashboard couldn't load its data</h1>
              <p className="mt-1 text-sm text-muted">{dataError || 'Check your connection and try again.'}</p>
              <button type="button" onClick={() => void fetchData()} className="btn btn-primary mt-5">
                <RefreshCw size={14} />
                Try again
              </button>
            </div>
          ) : currentClient ? (
            <ClientView
              client={currentClient}
              openSections={openSections}
              onSectionOpenChange={(category, sectionOpen) => {
                setOpenSections(previous => {
                  const next = new Set(previous)
                  if (sectionOpen) next.add(category)
                  else next.delete(category)
                  return next
                })
              }}
              onToggleAllSections={toggleAllClientSections}
              allSectionsOpen={allClientSectionsOpen}
              highlightedItemId={highlightedItemId}
              can={{
                create: hasPermission('records.create'),
                edit: hasPermission('records.edit'),
                delete: hasPermission('records.delete'),
                viewCredentials: hasPermission('credentials.view'),
                editCredentials: hasPermission('credentials.edit'),
                viewHistory: hasPermission('history.view'),
              }}
              onAddItem={category => openNewItem({ clientId: currentClient.id, category })}
              onEditItem={item => {
                setOpenSections(previous => new Set([...previous, item.category]))
                openEditModal(item)
              }}
              onDeleteItem={id => setDeleteConfirm(id)}
              onDuplicateItem={duplicateItem}
              onItemHistory={fetchHistory}
              onBulkReplaceCredentials={category => setBulkCredentialScope({ clientId: currentClient.id, clientName: currentClient.name, category })}
              onBulkReplaceItems={category => setBulkItemScope({ clientId: currentClient.id, clientName: currentClient.name, category })}
              onBulkDeleteItems={(category, items) => setBulkDeleteScope({ clientId: currentClient.id, clientName: currentClient.name, category, items })}
              onEditClient={() => openEditClientModal(currentClient.id, currentClient.name)}
              onDeleteClient={() => setDeleteConfirm(`client:${currentClient.id}`)}
            />
          ) : (
            <OverviewView
              clients={clients}
              allItems={allItems}
              stats={globalStats}
              qualityIssueCount={visibleQualityIssues.length}
              canViewQuality={hasPermission('quality.view')}
              canViewAlerts={hasPermission('alerts.view')}
              canViewHealth={hasPermission('quality.view') || hasPermission('alerts.view') || userRole === 'superuser'}
              expiringItems={expiringItems}
              alertThreshold={alertThreshold}
              onAlertThresholdChange={setAlertThreshold}
              alertStatus={alertStatus}
              onAlertStatusChange={setAlertStatus}
              onOpenStats={openStatsModal}
              onOpenQuality={() => void fetchQualityIssues(true)}
              onOpenHealth={() => setHealthOverviewModal(true)}
              onSelectClient={clientId => selectClient(clientId)}
              onSelectCategory={category => {
                setCategoryFilter(category)
                // On wide screens the filtered rail is already visible.
                if (window.matchMedia('(max-width: 1023px)').matches) setRailOpen(true)
              }}
              onNavigateToItem={openItem}
              loading={loading}
            />
          )}
        </main>
      </div>

      {modalOpen && (
        <ItemModal
          item={editItem}
          clients={clients}
          categories={categories}
          licenseTypes={licenseTypes}
          canEditCredentials={hasPermission('credentials.edit')}
          defaultClientId={newItemDefaults?.clientId}
          defaultCategory={newItemDefaults?.category}
          onClose={closeEditModal}
          onSaved={handleItemSaved}
        />
      )}

      {passkeysModal && <PasskeysModal onClose={() => setPasskeysModal(false)} />}

      {dataTransferModal && (
        <Suspense fallback={null}>
          <DataTransferModal
            clients={clients}
            items={allItems}
            canImport={hasPermission('records.create')}
            onClose={() => setDataTransferModal(false)}
            onImported={fetchData}
          />
        </Suspense>
      )}

      {bulkCredentialScope && (
        <BulkCredentialReplaceModal
          {...bulkCredentialScope}
          onClose={() => setBulkCredentialScope(null)}
          onCompleted={async () => { await fetchData(false) }}
        />
      )}

      {bulkItemScope && (
        <BulkItemReplaceModal
          {...bulkItemScope}
          onClose={() => setBulkItemScope(null)}
          onCompleted={async () => { await fetchData(false) }}
        />
      )}

      {bulkDeleteScope && (
        <BulkDeleteItemsModal
          {...bulkDeleteScope}
          onClose={() => setBulkDeleteScope(null)}
          onCompleted={async () => { await fetchData(false) }}
        />
      )}

      {deleteConfirm && (
        <ConfirmDialog
          title={deletingClient ? 'Delete client' : 'Delete record'}
          message={deletingClient
            ? `Delete ${deletingClient.name} and all ${deletingClient.items.length} of its records?`
            : `Delete ${deletingItem?.name ?? 'this record'}?`}
          detail="This can't be undone."
          confirmLabel={deletingClient ? 'Delete client' : 'Delete record'}
          onConfirm={() => deletingClient
            ? handleDeleteClient(deletingClient.id)
            : handleDelete(deleteConfirm)}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}

      {editClientId && (
        <EditClientModal
          name={editClientName}
          onNameChange={setEditClientName}
          saving={savingClient}
          onSave={handleSaveClientName}
          onClose={closeEditClient}
        />
      )}

      {historyItem && (
        <HistoryModal
          item={historyItem}
          history={history}
          loading={loadingHistory}
          onClose={() => setHistoryItem(null)}
        />
      )}

      {alertSettingsModal && (
        <AlertSettingsModal
          settings={alertSettings}
          onChange={update => setAlertSettings(current => ({ ...current, ...update }))}
          message={alertSettingsMessage}
          saving={savingAlertSettings}
          sending={sendingAlertsNow}
          onSave={saveAlertSettings}
          onSendNow={sendAlertsNow}
          onShowHistory={fetchNotificationHistory}
          onClose={() => setAlertSettingsModal(false)}
        />
      )}

      {notificationHistoryModal && (
        <NotificationHistoryModal
          notifications={notifications}
          loading={loadingNotifications}
          items={allItems}
          clients={clients}
          canRetry={hasPermission('alerts.configure')}
          onRetry={queueNotificationRetry}
          onClose={() => setNotificationHistoryModal(false)}
        />
      )}

      {healthOverviewModal && (
        <HealthOverviewModal
          allItems={allItems}
          clients={clients}
          qualityIssues={visibleQualityIssues}
          onClose={() => setHealthOverviewModal(false)}
          onSelectClient={clientId => selectClient(clientId)}
        />
      )}

      {qualityIssuesModal && (
        <QualityIssuesModal
          issues={visibleQualityIssues}
          rules={qualityRules}
          canConfigure={hasPermission('quality.configure')}
          savingRule={savingQualityRule}
          ruleError={qualityRuleError}
          onToggleRule={toggleQualityRule}
          items={allItems}
          clients={clients}
          onOpenItem={item => { setQualityIssuesModal(false); openItem(item) }}
          onClose={() => setQualityIssuesModal(false)}
        />
      )}

      {auditLogsModal && (
        <AuditLogsModal
          logs={auditLogs}
          loading={loadingAuditLogs}
          error={auditLogsError}
          onRefresh={fetchAuditLogs}
          onClose={() => setAuditLogsModal(false)}
        />
      )}

      {rolesModal && (
        <AccessControlModal
          roles={allRoles}
          currentUserEmail={user?.email}
          currentUserRole={userRole}
          canManagePermissions={hasPermission('permissions.manage')}
          newRoleEmail={newRoleEmail}
          onNewRoleEmailChange={setNewRoleEmail}
          newRoleValue={newRoleValue}
          onNewRoleValueChange={setNewRoleValue}
          onAddRole={addRole}
          onUserSaved={fetchRoles}
          savingRoleEmail={savingRoleEmail}
          roleError={roleError}
          rolePermissions={rolePermissions}
          roleCategoryAccess={roleCategoryAccess}
          categories={categories}
          onTogglePermission={toggleRolePermission}
          onApplyTemplate={applyPermissionTemplate}
          onToggleCategoryAccess={toggleCategoryAccess}
          pendingAction={pendingRoleAction}
          onRequestAction={setPendingRoleAction}
          onConfirmAction={confirmRoleAction}
          onCancelAction={() => setPendingRoleAction(null)}
          onClose={() => setRolesModal(false)}
        />
      )}

      {statsModal && (
        <StatsListModal
          kind={statsModal}
          clients={clients}
          items={statsModalItems}
          search={modalSearch}
          onSearchChange={setModalSearch}
          onSelectClient={clientId => selectClient(clientId)}
          onOpenItem={openItem}
          onClose={closeStatsModal}
        />
      )}
    </div>
  )
}
