'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { LockKeyhole, Save, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import type { CurrentUser } from './server/auth'
import MessageTemplatesView from './MessageTemplatesView'

type ImportBatch = { id: string; fileName: string; totalRows: number; createdRows: number; status: string; rolledBackAt: string | null; createdAt: string; createdBy: { name: string; username: string }; _count: { leads: number } }

type WorkspaceSettings = { organisationName: string; timezone: string; currency: 'INR' | 'USD' | 'EUR' | 'GBP'; dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'; workingDays: string[]; reminderIntervals: number[]; browserNotifications: boolean; emailNotifications: boolean; leadSources: string[]; serviceInterests: string[]; contactChannels: string[]; services: string[]; courses: string[]; contactOutcomes: string[]; lostReasons: string[]; tags: string[] }
const defaultSettings: WorkspaceSettings = { organisationName: 'LeadAxis', timezone: 'Asia/Kolkata', currency: 'INR', dateFormat: 'DD/MM/YYYY', workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'], reminderIntervals: [0, 1, 3, 7], browserNotifications: true, emailNotifications: false, leadSources: ['Instagram', 'Facebook', 'LinkedIn', 'Google Search', 'Google Maps', 'Referral', 'Website enquiry', 'WhatsApp enquiry', 'Cold calling', 'Email outreach', 'Paid advertisement', 'Walk-in', 'Existing customer', 'Other'], serviceInterests: ['Branding', 'Website', 'Digital marketing', 'Courses'], contactChannels: ['Call', 'WhatsApp', 'Instagram'], services: ['Branding', 'Website', 'Digital marketing', 'Content production'], courses: ['LeadAxis fundamentals'], contactOutcomes: ['Connected', 'No answer', 'Interested', 'Not interested', 'Call back requested'], lostReasons: ['No response', 'Budget', 'Not a fit', 'Competitor', 'Not interested', 'Other'], tags: ['Priority', 'Warm', 'Partner', 'Referral'] }
const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

export default function SettingsView({ user, notify }: { user: CurrentUser; notify: (message: string) => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [settings, setSettings] = useState<WorkspaceSettings>(defaultSettings)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([])
  const [importHistoryError, setImportHistoryError] = useState('')
  const [rollingBack, setRollingBack] = useState('')

  const loadImportHistory = useCallback(async () => {
    const response = await fetch('/api/leads/import/history'); const payload = await response.json().catch(() => ({}))
    if (!response.ok) { setImportHistoryError(payload.error ?? 'Unable to load import history'); return }
    setImportBatches(payload.batches ?? []); setImportHistoryError('')
  }, [])

  useEffect(() => { void Promise.resolve().then(async () => { const response = await fetch('/api/settings'); const payload = await response.json().catch(() => ({})); if (response.ok) setSettings({ ...defaultSettings, ...payload.settings }); if (user.role === 'ADMIN') await loadImportHistory() }) }, [loadImportHistory, user.role])

  async function rollbackImport(batch: ImportBatch) {
    if (!window.confirm(`Archive ${batch._count.leads} lead${batch._count.leads === 1 ? '' : 's'} from ${batch.fileName}?`)) return
    setRollingBack(batch.id)
    const response = await fetch(`/api/leads/import/${batch.id}/rollback`, { method: 'POST' }); const payload = await response.json().catch(() => ({})); setRollingBack('')
    if (!response.ok) { notify(payload.error ?? 'Unable to roll back import'); return }
    notify(`${payload.archived} imported leads archived`); await loadImportHistory()
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault(); setError('')
    if (newPassword !== confirmPassword) { setError('New passwords do not match'); return }
    setSaving(true)
    const response = await fetch('/api/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newPassword }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setError(payload.error ?? 'Unable to change password'); return }
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); notify('Password changed and active sessions rotated')
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault(); setSettingsError(''); setSettingsSaving(true)
    const response = await fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) })
    const payload = await response.json().catch(() => ({})); setSettingsSaving(false)
    if (!response.ok) { setSettingsError(payload.error ?? 'Unable to save settings'); return }
    notify('Workspace settings saved'); setSettings({ ...defaultSettings, ...payload.settings })
  }

  return <section className="panel settings-panel"><div className="panel-header"><div><div className="eyebrow">Workspace preferences</div><h2>Settings</h2><p>Manage your secure LeadAxis account and review the active workspace configuration.</p></div></div>
    <div className="settings-grid"><section className="settings-card"><div className="settings-card-head"><div className="settings-icon"><LockKeyhole size={18} /></div><div><h3>Change password</h3><p>Choose any non-empty password. Existing sessions are revoked after a successful change.</p></div></div><form className="settings-form" onSubmit={changePassword}><label>Current password<input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></label><label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} required /></label><label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Change password'}</button></form></section>
      <section className="settings-card"><div className="settings-card-head"><div className="settings-icon"><ShieldCheck size={18} /></div><div><h3>Account and workspace</h3><p>These values are controlled by your authenticated account and server-side permissions.</p></div></div><dl className="settings-facts"><div><dt>Account</dt><dd>{user.name} · {user.username}</dd></div><div><dt>Role</dt><dd>{user.role === 'ADMIN' ? 'Administrator' : 'Sales executive'}</dd></div><div><dt>Division</dt><dd>{user.division.name}</dd></div><div><dt>Application</dt><dd>LeadAxis</dd></div><div><dt>Data region</dt><dd>Neon PostgreSQL · private API access</dd></div></dl>{user.role === 'ADMIN' && <button className="button secondary settings-template-button" onClick={() => setShowTemplates(!showTemplates)}>{showTemplates ? 'Hide message templates' : 'Manage message templates'}</button>}</section>{user.role === 'ADMIN' && <section className="settings-card settings-config-card"><div className="settings-card-head"><div className="settings-icon"><SlidersHorizontal size={18} /></div><div><h3>Workspace configuration</h3><p>These preferences are stored server-side and apply across the authenticated workspace.</p></div></div><form className="settings-form" onSubmit={saveSettings}><label>Organisation name<input value={settings.organisationName} onChange={event => setSettings({ ...settings, organisationName: event.target.value })} /></label><label>Timezone<input value={settings.timezone} onChange={event => setSettings({ ...settings, timezone: event.target.value })} /></label><label>Currency<select value={settings.currency} onChange={event => setSettings({ ...settings, currency: event.target.value as WorkspaceSettings['currency'] })}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><label>Date format<select value={settings.dateFormat} onChange={event => setSettings({ ...settings, dateFormat: event.target.value as WorkspaceSettings['dateFormat'] })}><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></label><fieldset className="settings-days"><legend>Working days</legend><div>{days.map(day => <label key={day}><input type="checkbox" checked={settings.workingDays.includes(day)} onChange={() => setSettings({ ...settings, workingDays: settings.workingDays.includes(day) ? settings.workingDays.filter(item => item !== day) : [...settings.workingDays, day] })} />{day}</label>)}</div></fieldset><label>Reminder intervals<input value={settings.reminderIntervals.join(', ')} onChange={event => setSettings({ ...settings, reminderIntervals: event.target.value.split(',').map(value => Number(value.trim())).filter(value => Number.isFinite(value) && value >= 0) })} placeholder="0, 1, 3, 7" /></label><label className="settings-check"><input type="checkbox" checked={settings.browserNotifications} onChange={event => setSettings({ ...settings, browserNotifications: event.target.checked })} />Browser notifications</label><label className="settings-check"><input type="checkbox" checked={settings.emailNotifications} onChange={event => setSettings({ ...settings, emailNotifications: event.target.checked })} />Email notifications</label>{settingsError && <div className="form-error" role="alert">{settingsError}</div>}<button className="button primary" disabled={settingsSaving}><Save size={16} />{settingsSaving ? 'Saving…' : 'Save workspace settings'}</button></form></section>}</div>
    {user.role === 'ADMIN' && <MasterDataFields settings={settings} setSettings={setSettings} />}
    {user.role === 'ADMIN' && <ImportHistory batches={importBatches} error={importHistoryError} rollingBack={rollingBack} onRefresh={loadImportHistory} onRollback={rollbackImport} />}
    {showTemplates && user.role === 'ADMIN' && <div className="settings-templates"><MessageTemplatesView notify={notify} /></div>}
  </section>
}

function ImportHistory({ batches, error, rollingBack, onRefresh, onRollback }: { batches: ImportBatch[]; error: string; rollingBack: string; onRefresh: () => Promise<void>; onRollback: (batch: ImportBatch) => Promise<void> }) {
  return <section className="panel settings-panel" style={{ marginTop: 18 }}><div className="panel-header"><div><div className="eyebrow">Data management</div><h2>Import history</h2><p>Review completed imports and archive their leads if a file needs to be withdrawn.</p></div><button className="button secondary" onClick={() => void onRefresh()}>Refresh</button></div>{error && <div className="form-error" role="alert">{error}</div>}{batches.length === 0 ? <p className="empty-state">No lead imports have been recorded yet.</p> : <div className="table-wrap"><table className="data-table"><thead><tr><th>File</th><th>Rows</th><th>Created by</th><th>Imported</th><th>Status</th><th /></tr></thead><tbody>{batches.map(batch => <tr key={batch.id}><td>{batch.fileName}</td><td>{batch._count.leads} / {batch.totalRows}</td><td>{batch.createdBy.name}</td><td>{new Date(batch.createdAt).toLocaleString()}</td><td>{batch.status === 'ROLLED_BACK' ? 'Rolled back' : 'Completed'}</td><td>{batch.status !== 'ROLLED_BACK' && <button className="button danger compact" disabled={rollingBack === batch.id} onClick={() => void onRollback(batch)}>{rollingBack === batch.id ? 'Archiving…' : 'Rollback'}</button>}</td></tr>)}</tbody></table></div>}</section>
}

function MasterDataFields({ settings, setSettings }: { settings: WorkspaceSettings; setSettings: (settings: WorkspaceSettings) => void }) {
  const field = (key: keyof Pick<WorkspaceSettings, 'leadSources' | 'serviceInterests' | 'contactChannels' | 'services' | 'courses' | 'contactOutcomes' | 'lostReasons' | 'tags'>, label: string, placeholder: string) => <section className="settings-card"><label>{label}<textarea rows={3} value={settings[key].join(', ')} onChange={event => setSettings({ ...settings, [key]: event.target.value.split(',').map(value => value.trim()).filter(Boolean) })} placeholder={placeholder} /></label></section>
  return <section className="panel settings-panel" style={{ marginTop: 18 }}><div className="panel-header"><div><div className="eyebrow">Lead data</div><h2>Master data</h2><p>Comma-separated options appear as suggestions when creating leads and managing pipeline records.</p></div></div><div className="settings-grid">{field('leadSources', 'Lead sources', 'Referral, Website enquiry, Event')}{field('contactChannels', 'Contact channels', 'Call, WhatsApp, Instagram')}{field('services', 'Services', 'Branding, Website, Content production')}{field('courses', 'Courses', 'Course name, Workshop')}{field('serviceInterests', 'Service interests', 'Branding, Website, Courses')}{field('contactOutcomes', 'Contact outcomes', 'Connected, No answer, Interested')}{field('lostReasons', 'Lost lead reasons', 'Budget, Competitor, No response')}{field('tags', 'Lead tags', 'Priority, Warm, Partner')}</div><p className="settings-help">Save workspace settings above to persist changes. Existing lead records are not changed when options are edited.</p></section>
}
