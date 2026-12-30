import { useState, useEffect, useId, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Save, Loader2, Lock, ChevronDown, Plus } from 'lucide-react'
import {
  supabase,
  CmdbClient,
  CmdbItem,
  getItemStatus,
  hasCredentials,
  revealCredentials,
  saveCredentials,
} from '../lib/supabase'
import Modal, { Notice } from './dashboard/Modal'
import { formatDate } from '../lib/format'
import { ConfirmDialog } from './dashboard/modals/SimpleModals'
import { categoryLabel } from './dashboard/categoryIcons'
import { RENEWAL_PROCESS_STEPS, renewalStepLabel } from './dashboard/renewalSteps'
import StatusPill from './dashboard/StatusPill'

const CATEGORIES = ['Servers', 'NAS/Storage', 'Remote Access', 'OA Devices', 'Managed services', 'Licenses', 'Services', 'Firewall', 'VPN', 'Antivirus', 'Backup', 'Red', 'Other']
const ITEM_TYPES: Record<string, string[]> = {
  'Servers': ['Virtual', 'Host', 'Physical'],
  'NAS/Storage': ['Physical', 'NAS', 'SAN'],
  'Remote Access': ['TeamViewer', 'AnyDesk', 'iDRAC', 'VPN', 'RDP'],
  'OA Devices': ['Printer', 'Scanner', 'Label printer', 'Copier'],
  'Managed services': ['vCenter console', 'Backup', 'Antivirus', 'Monitoring', 'RMM'],
  'Licenses': ['Antivirus', 'Office', 'VMware', 'Backup', 'OS'],
  'Services': ['Domain', 'DNS', 'Hosting', 'Email', 'SSL', 'CDN'],
  'Firewall': ['Fortinet', 'Cisco', 'Palo Alto', 'Sophos'],
  'VPN': ['Cisco', 'OpenVPN', 'WireGuard', 'Fortinet'],
  'Antivirus': ['ESET', 'TrendMicro', 'Kaspersky', 'Sophos', 'Defender'],
  'Backup': ['Veeam', 'Acronis', 'Veritas', 'Arcserve'],
}

type Props = {
  item: CmdbItem | null
  clients: CmdbClient[]
  categories: string[]
  licenseTypes: string[]
  canEditCredentials: boolean
  defaultClientId?: string
  defaultCategory?: string
  onClose: () => void
  onSaved: (savedItem: { id: string; client_id: string; category: string }) => Promise<void>
}

type FormData = {
  client_id: string
  category: string
  item_type: string
  name: string
  domain_version: string
  role_use: string
  vendor: string
  branch: string
  qty: string
  ip: string
  serial: string
  email: string
  expiration_date: string
  expiration_not_required: boolean
  notes: string
  status: string
  process: string
  process_updated_at: string | null
  process_stale_days: string
  cred_user: string
  cred_password: string
  cred_user_alt: string
  cred_password_alt: string
  cred_notes: string
}

const EMPTY: FormData = {
  client_id: '', category: '', item_type: '', name: '',
  domain_version: '', role_use: '', vendor: '', branch: '', qty: '1', ip: '', serial: '', email: '', expiration_date: '', expiration_not_required: false, notes: '',
  status: 'No date', process: '', process_updated_at: null, process_stale_days: '5',
  cred_user: '', cred_password: '', cred_user_alt: '', cred_password_alt: '', cred_notes: '',
}

function CreatableCombobox({
  label,
  value,
  options,
  onChange,
  placeholder,
  helper,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
  placeholder: string
  helper: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const query = value.trim().toLowerCase()
  const hasExactMatch = options.some(option => option.toLowerCase() === query)
  const filterQuery = hasExactMatch ? '' : query
  const filteredOptions = options
    .filter(option => !filterQuery || option.toLowerCase().includes(filterQuery))
    .slice(0, 10)
  const isNewValue = value.trim() && !hasExactMatch
  const listId = `${id}-list`

  return (
    <div className="relative">
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          value={value}
          onChange={event => {
            onChange(event.target.value)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
              const last = filteredOptions.length - 1
              setActiveIndex(index => event.key === 'ArrowDown' ? Math.min(index + 1, last) : Math.max(index - 1, 0))
            } else if (event.key === 'Escape' && open) {
              event.stopPropagation()
              setOpen(false)
            } else if (event.key === 'Enter' && open) {
              event.preventDefault()
              if (activeIndex >= 0 && filteredOptions[activeIndex]) onChange(filteredOptions[activeIndex])
              setOpen(false)
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          aria-describedby={`${id}-help`}
          className="field pr-9"
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={event => event.preventDefault()}
          onClick={() => setOpen(current => !current)}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted hover:text-fg"
          aria-label={`Show ${label.toLowerCase()} options`}
        >
          <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div id={listId} role="listbox" aria-label={label} className="menu absolute z-40 mt-1 max-h-52 w-full overflow-y-auto">
            {filteredOptions.map((option, index) => (
              <div
                key={option}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option === value}
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  onChange(option)
                  setOpen(false)
                }}
                className={`menu-item cursor-pointer ${index === activeIndex ? 'bg-raised' : ''} ${option === value ? 'font-medium' : ''}`}
              >
                {categoryLabel(option)}
              </div>
            ))}
            {isNewValue && (
              <p className="flex items-center gap-2 px-2.5 py-2 text-xs text-muted">
                <Plus size={13} />
                “{value.trim()}” will be added as a new value.
              </p>
            )}
            {filteredOptions.length === 0 && !isNewValue && (
              <p className="px-3 py-3 text-center text-xs text-muted">No suggestions</p>
            )}
          </div>
        )}
      </div>
      <p id={`${id}-help`} className="mt-1 text-xs text-muted">{helper}</p>
    </div>
  )
}

// Keeps browsers and password managers from filling the technician's own login
// into a client's stored credentials (or saving a client password as theirs).
const NO_AUTOFILL = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true } as const

function Field({
  label, value, onChange, placeholder, type = 'text', mono, disabled = false, min, max, required, error, inputRef, secret,
}: {
  label: string; value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  placeholder?: string; type?: string; mono?: boolean; disabled?: boolean; min?: number; max?: number; required?: boolean
  error?: string
  inputRef?: React.Ref<HTMLInputElement>
  /** Client credential field: never autofilled or saved by the browser. */
  secret?: 'user' | 'password'
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <input
        id={id}
        ref={inputRef}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        min={min}
        max={max}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete={secret === 'password' ? 'new-password' : secret === 'user' ? 'off' : undefined}
        {...(secret ? NO_AUTOFILL : {})}
        className={`field disabled:cursor-not-allowed disabled:opacity-50 ${mono ? 'font-mono' : ''} ${error ? 'border-danger' : ''}`}
      />
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  )
}

function Disclosure({ title, icon, open, onToggle, children }: {
  title: string
  icon: React.ReactNode
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <section className="border-t border-line pt-4">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between rounded-control py-1 text-left">
        <span className="flex items-center gap-2 text-sm font-semibold text-fg">
          <span className="text-muted">{icon}</span>
          {title}
        </span>
        <ChevronDown size={16} className={`text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  )
}

export default function ItemModal({ item, clients, categories, licenseTypes, canEditCredentials, defaultClientId, defaultCategory, onClose, onSaved }: Props) {
  const { user } = useAuth()
  const formId = useId()
  const [form, setForm] = useState<FormData>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [newClient, setNewClient] = useState('')
  const [addingClient, setAddingClient] = useState(false)
  const [showCreds, setShowCreds] = useState(false)
  const [loadingCredentials, setLoadingCredentials] = useState(false)
  // Stored credentials are only written back when they loaded correctly or the user typed new ones,
  // so a failed load can never overwrite them with empty values.
  const [credentialsLoadFailed, setCredentialsLoadFailed] = useState(false)
  const [credentialsTouched, setCredentialsTouched] = useState(false)
  const [initialForm, setInitialForm] = useState<FormData>(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<{ client?: string; name?: string }>({})
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [addedClients, setAddedClients] = useState<CmdbClient[]>([])
  const [clientNotice, setClientNotice] = useState('')
  const clientSelectRef = useRef<HTMLSelectElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)

  const allCategories = [...new Set([...CATEGORIES, ...categories])].sort()
  const clientOptions = [...clients, ...addedClients.filter(added => !clients.some(client => client.id === added.id))]

  const credentialKeys: Array<keyof FormData> = ['cred_user', 'cred_password', 'cred_user_alt', 'cred_password_alt', 'cred_notes']
  const isDirty = credentialsTouched || (Object.keys(form) as Array<keyof FormData>)
    .some(key => !credentialKeys.includes(key) && key !== 'status' && String(form[key] ?? '') !== String(initialForm[key] ?? ''))

  const requestClose = () => {
    if (saving) return
    if (isDirty) setConfirmDiscard(true)
    else onClose()
  }

  useEffect(() => {
    setCredentialsLoadFailed(false)
    setCredentialsTouched(false)
    if (item) {
      const loaded: FormData = {
        client_id: item.client_id ?? '',
        category: item.category ?? '',
        item_type: item.item_type ?? '',
        name: item.name ?? '',
        domain_version: item.domain_version ?? '',
        role_use: item.role_use ?? '',
        vendor: item.vendor ?? '',
        branch: item.branch ?? '',
        qty: String(item.qty ?? 1),
        ip: item.ip ?? '',
        serial: item.serial ?? '',
        email: item.email ?? '',
        expiration_date: item.expiration_date ?? '',
        expiration_not_required: item.expiration_not_required ?? false,
        notes: item.notes ?? '',
        status: getItemStatus(item.expiration_date, item.expiration_not_required),
        process: item.process ?? '',
        process_updated_at: item.process_updated_at ?? null,
        process_stale_days: String(item.process_stale_days ?? 5),
        cred_user: '',
        cred_password: '',
        cred_user_alt: '',
        cred_password_alt: '',
        cred_notes: '',
      }
      setForm(loaded)
      setInitialForm(loaded)
      if (canEditCredentials && hasCredentials(item)) {
        setLoadingCredentials(true)
        revealCredentials(item.id)
          .then(credentials => {
            setForm(current => ({
              ...current,
              cred_user: credentials.user,
              cred_password: credentials.password,
              cred_user_alt: credentials.user_alt,
              cred_password_alt: credentials.password_alt,
              cred_notes: credentials.notes,
            }))
          })
          .catch(() => {
            setCredentialsLoadFailed(true)
          })
          .finally(() => setLoadingCredentials(false))
      }
    } else {
      const blank = {
        ...EMPTY,
        client_id: defaultClientId ?? '',
        category: defaultCategory ?? '',
      }
      setForm(blank)
      setInitialForm(blank)
    }
  }, [item, canEditCredentials, defaultClientId, defaultCategory])

  const set = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    if (credentialKeys.includes(k)) setCredentialsTouched(true)
    if (k === 'client_id' || k === 'name') setFieldErrors(current => ({ ...current, [k === 'client_id' ? 'client' : 'name']: undefined }))
    setForm(f => {
      const updated = { ...f, [k]: e.target.value }
      if (k === 'expiration_date') {
        updated.status = getItemStatus(e.target.value || null)
      }
      if (k === 'process') {
        updated.process_updated_at = new Date().toISOString()
      }
      return updated
    })
  }

  const setExpirationNotRequired = (checked: boolean) => {
    setForm(current => ({
      ...current,
      expiration_not_required: checked,
      expiration_date: checked ? '' : current.expiration_date,
      status: checked ? 'Not required' : getItemStatus(current.expiration_date || null),
    }))
  }

  const handleAddClient = async () => {
    if (!newClient.trim()) return
    setAddingClient(true)
    const { data, error: clientError } = await supabase
      .from('cmdb_clients')
      .insert({ name: newClient.trim() })
      .select()
      .single()
    if (clientError) setError(`Could not add the client: ${clientError.message}`)
    if (data) {
      setAddedClients(current => [...current, data as CmdbClient])
      setForm(f => ({ ...f, client_id: data.id }))
      setFieldErrors(current => ({ ...current, client: undefined }))
      setClientNotice(`Client “${data.name}” added and selected.`)
      setNewClient('')
    }
    setAddingClient(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errors = {
      client: form.client_id ? undefined : 'Choose a client for this record.',
      name: form.name.trim() ? undefined : 'Enter a name for this record.',
    }
    setFieldErrors(errors)
    if (errors.client || errors.name) {
      // The submit button lives in the footer, so bring the first problem into view.
      const target = errors.client ? clientSelectRef.current : nameInputRef.current
      target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      target?.focus({ preventScroll: true })
      return
    }
    setError('')
    setSaving(true)
    try {
      const {
        cred_user,
        cred_password,
        cred_user_alt,
        cred_password_alt,
        cred_notes,
        ...itemFields
      } = form
      const payload = {
        ...itemFields,
        type: form.category,
        qty: Math.max(0, Number.parseInt(form.qty, 10) || 0),
        process_stale_days: Math.min(365, Math.max(1, Number.parseInt(form.process_stale_days, 10) || 5)),
        expiration_date: form.expiration_date || null,
        status: getItemStatus(form.expiration_date || null, form.expiration_not_required),
        updated_at: new Date().toISOString(),
      }
      if (item) {
        // Build diff for history
        const changes: Record<string, { from: unknown; to: unknown }> = {}
        const trackFields: Array<keyof typeof itemFields> = ['name','category','item_type','domain_version','role_use','vendor','branch','qty','ip','serial','email','expiration_date','expiration_not_required','status','process','process_updated_at','process_stale_days','notes']
        trackFields.forEach(field => {
          const oldVal = item[field] ?? ''
          const newVal = payload[field] ?? ''
          if (String(oldVal) !== String(newVal)) {
            changes[field] = { from: oldVal, to: newVal }
          }
        })
        const { error: itemError } = await supabase.from('cmdb_items').update({ ...payload, updated_by: user?.email ?? '' }).eq('id', item.id)
        if (itemError) throw itemError
        if (canEditCredentials && (credentialsTouched || !credentialsLoadFailed)) await saveCredentials(item.id, {
          user: cred_user,
          password: cred_password,
          user_alt: cred_user_alt,
          password_alt: cred_password_alt,
          notes: cred_notes,
        })
        if (Object.keys(changes).length > 0) {
          const { error: historyError } = await supabase.from('cmdb_item_history').insert({
            item_id: item.id,
            user_email: user?.email ?? 'unknown',
            changes,
          })
          // The record itself is already saved; a missing history row must not block the user.
          if (historyError) console.error('Error saving item history:', historyError)
        }
        await onSaved({ id: item.id, client_id: form.client_id, category: form.category })
      } else {
        const { data: newItem, error: itemError } = await supabase
          .from('cmdb_items')
          .insert({ ...payload, updated_by: user?.email ?? '' })
          .select('id')
          .single()
        if (itemError) throw itemError
        if (canEditCredentials && (credentialsTouched || !credentialsLoadFailed)) await saveCredentials(newItem.id, {
          user: cred_user,
          password: cred_password,
          user_alt: cred_user_alt,
          password_alt: cred_password_alt,
          notes: cred_notes,
        })
        await onSaved({ id: newItem.id, client_id: form.client_id, category: form.category })
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save the record')
    } finally {
      setSaving(false)
    }
  }

  const itemTypes = form.category ? (ITEM_TYPES[form.category] ?? []) : []
  const isLicense = form.category === 'Licenses'
  const isWarranty = form.category === 'Warranty'
  const availableLicenseTypes = [...new Set([
    ...(ITEM_TYPES.Licenses ?? []),
    ...licenseTypes,
    ...(form.item_type ? [form.item_type] : []),
  ])].sort()

  // The "doesn't expire" checkbox sits right under the date it disables.
  const expirationDateField = (
    <div>
      <Field label="Expiration date" value={form.expiration_date} onChange={set('expiration_date')} type="date" disabled={form.expiration_not_required} mono />
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-fg">
        <input
          type="checkbox"
          checked={form.expiration_not_required}
          onChange={event => setExpirationNotRequired(event.target.checked)}
          className="h-4 w-4"
        />
        This record doesn't expire
      </label>
    </div>
  )

  const renewalFields = (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_1fr]">
      <div>
        <span className="field-label">Expiration status</span>
        <div className="flex h-9 items-center" aria-live="polite"><StatusPill status={form.status} /></div>
      </div>
      <div>
        <label htmlFor={`${formId}-process`} className="field-label">Renewal process</label>
        <select id={`${formId}-process`} value={form.process} onChange={set('process')} className="field cursor-pointer">
          <option value="">Not started</option>
          {RENEWAL_PROCESS_STEPS.map(step => <option key={step} value={step}>{renewalStepLabel(step)}</option>)}
        </select>
        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
          <span>
            {form.process_updated_at
              ? `Last follow-up ${formatDate(form.process_updated_at)}`
              : 'No follow-up yet'}
          </span>
          <button
            type="button"
            disabled={!form.process}
            onClick={() => setForm(current => ({ ...current, process_updated_at: new Date().toISOString() }))}
            className="flex-shrink-0 font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline"
          >
            Log follow-up
          </button>
        </div>
      </div>
      <Field
        label="Flag as stalled after (days)"
        value={form.process_stale_days}
        onChange={set('process_stale_days')}
        type="number"
        min={1}
        max={365}
      />
    </div>
  )

  const notesField = (placeholder: string) => (
    <div>
      <label htmlFor={`${formId}-notes`} className="field-label">Notes</label>
      <textarea
        id={`${formId}-notes`}
        value={form.notes}
        onChange={set('notes')}
        rows={2}
        placeholder={placeholder}
        className="field resize-none"
      />
    </div>
  )

  return (
    <>
    <Modal
      title={item ? 'Edit record' : 'New record'}
      subtitle={item ? item.name : undefined}
      size="lg"
      closeOnBackdrop={false}
      onClose={requestClose}
      footer={
        <>
          <button type="button" onClick={requestClose} disabled={saving} className="btn">Cancel</button>
          <button type="submit" form={formId} disabled={saving || loadingCredentials} className="btn btn-primary">
            {saving || loadingCredentials ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {loadingCredentials ? 'Loading credentials…' : saving ? 'Saving…' : item ? 'Save changes' : 'Create record'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-xs text-muted"><span className="text-danger" aria-hidden="true">*</span> Required</p>
        {error && <Notice tone="danger">{error}</Notice>}

        <div>
          <label htmlFor={`${formId}-client`} className="field-label">
            Client<span className="text-danger" aria-hidden="true"> *</span>
          </label>
          <select
            id={`${formId}-client`}
            ref={clientSelectRef}
            value={form.client_id}
            onChange={set('client_id')}
            required
            aria-invalid={fieldErrors.client ? true : undefined}
            aria-describedby={fieldErrors.client ? `${formId}-client-error` : undefined}
            className={`field cursor-pointer ${fieldErrors.client ? 'border-danger' : ''}`}
          >
            <option value="">Choose a client</option>
            {clientOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {fieldErrors.client && <p id={`${formId}-client-error`} className="mt-1 text-xs text-danger">{fieldErrors.client}</p>}
          <div className="mt-2 flex gap-2">
            <label htmlFor={`${formId}-new-client`} className="sr-only">New client name</label>
            <input
              id={`${formId}-new-client`}
              type="text"
              value={newClient}
              onChange={e => { setNewClient(e.target.value); setClientNotice('') }}
              placeholder="Client not listed? Type its name"
              className="field flex-1"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void handleAddClient() } }}
            />
            <button
              type="button"
              onClick={() => void handleAddClient()}
              disabled={!newClient.trim() || addingClient}
              className="btn h-9"
            >
              {addingClient ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Add client
            </button>
          </div>
          {clientNotice && <div className="mt-2"><Notice tone="ok">{clientNotice}</Notice></div>}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <CreatableCombobox
            label="Category"
            value={form.category}
            options={allCategories}
            onChange={category => setForm(current => ({
              ...current,
              category,
              item_type: category === current.category ? current.item_type : '',
            }))}
            placeholder="Choose or type a category"
            helper="A new category becomes available for future records."
          />
          <CreatableCombobox
            label="Type"
            value={form.item_type}
            options={isLicense ? availableLicenseTypes : itemTypes}
            onChange={itemType => setForm(current => ({ ...current, item_type: itemType }))}
            placeholder={isLicense ? 'Choose or type a license type' : 'Virtual, Host, Printer'}
            helper={isLicense
              ? 'A new license type becomes available for future licenses.'
              : 'Pick a suggestion or type your own.'}
          />
        </div>

        <Field label="Name" required value={form.name} onChange={set('name')} placeholder="DC-01, FortiGate 100F" error={fieldErrors.name} inputRef={nameInputRef} />

        {isLicense ? (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Vendor" value={form.vendor} onChange={set('vendor')} placeholder="Microsoft, VMware" />
              <Field label="Branch" value={form.branch} onChange={set('branch')} placeholder="HQ, Monterrey" />
            </div>
            <section className="space-y-4 border-t border-line pt-4">
              <h3 className="text-sm font-semibold text-fg">License renewal</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Serial / license" value={form.serial} onChange={set('serial')} placeholder="XXXX-XXXX-XXXX" mono />
                <Field label="Quantity" value={form.qty} onChange={set('qty')} placeholder="1" type="number" min={0} />
                {expirationDateField}
              </div>
              {renewalFields}
              {notesField('Anything useful about this license')}
            </section>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Domain / version" value={form.domain_version} onChange={set('domain_version')} placeholder="corp.example.com, 10.0" mono />
              <Field label="Role / usage" value={form.role_use} onChange={set('role_use')} placeholder="PDC, ADP, DNS" />
            </div>
            {/* Warranty brands are stored in `branch`, the same field the Warranty table reads. */}
            <div className={`grid grid-cols-1 gap-4 ${isWarranty ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
              {isWarranty && <Field label="Brand" value={form.branch} onChange={set('branch')} placeholder="Dell EMC, HPE" />}
              <Field label={/team\s*viewer/i.test(form.item_type) ? 'TeamViewer ID' : 'IP / identifier'} value={form.ip} onChange={set('ip')} placeholder={/team\s*viewer/i.test(form.item_type) ? '123 456 789' : '192.168.0.10'} mono />
              <Field label={isWarranty ? 'Serial number' : 'Serial / license'} value={form.serial} onChange={set('serial')} placeholder="XXXX-XXXX-XXXX" mono />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Contact email" value={form.email} onChange={set('email')} placeholder="admin@company.com" type="email" />
              {expirationDateField}
            </div>
            {renewalFields}
            {notesField('Anything useful about this record')}
          </>
        )}

        {canEditCredentials && (
          <Disclosure title="Access credentials" icon={<Lock size={15} />} open={showCreds} onToggle={() => setShowCreds(v => !v)}>
            {credentialsLoadFailed && (
              <Notice tone="warn">
                The stored credentials couldn't be loaded, so they won't be changed. Type new values only if you want to replace them.
              </Notice>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="User" value={form.cred_user} onChange={set('cred_user')} placeholder="admin@company.com" mono secret="user" />
              <Field label="Password" value={form.cred_password} onChange={set('cred_password')} type="password" mono secret="password" />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Alternate user" value={form.cred_user_alt} onChange={set('cred_user_alt')} placeholder="support@company.com" mono secret="user" />
              <Field label="Alternate password" value={form.cred_password_alt} onChange={set('cred_password_alt')} type="password" mono secret="password" />
            </div>
            <Field label="Credential notes" value={form.cred_notes} onChange={set('cred_notes')} placeholder="MFA enabled, rotate every 90 days" />
          </Disclosure>
        )}
      </form>
    </Modal>
    {confirmDiscard && (
      <ConfirmDialog
        layer="top"
        title="Discard changes?"
        message="This record has changes that haven't been saved."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={onClose}
        onCancel={() => setConfirmDiscard(false)}
      />
    )}
    </>
  )
}