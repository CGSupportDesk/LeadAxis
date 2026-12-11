'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { ArrowRightLeft, KeyRound, Pencil, Plus, RefreshCw, UserCheck, UserX, X } from 'lucide-react'

type Division = { id: string; name: string }
type ManagedUser = { id: string; employeeId: string; name: string; username: string; email: string | null; phone: string | null; joiningDate: string | null; role: 'ADMIN' | 'SALES_EXECUTIVE'; status: 'ACTIVE' | 'INACTIVE'; forcePasswordChange: boolean; lastLoginAt: string | null; division: { id: string; name: string }; _count: { ownedLeads: number; followUps: number } }

export default function AdminUsers({ notify }: { notify: (message: string) => void }) {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [divisions, setDivisions] = useState<Division[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [joiningDate, setJoiningDate] = useState('')
  const [password, setPassword] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [role, setRole] = useState<'ADMIN' | 'SALES_EXECUTIVE'>('SALES_EXECUTIVE')
  const [leadTarget, setLeadTarget] = useState('')
  const [conversionTarget, setConversionTarget] = useState('')
  const [revenueTarget, setRevenueTarget] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [usersResponse, divisionsResponse] = await Promise.all([fetch('/api/users'), fetch('/api/divisions')])
      const usersPayload = await usersResponse.json().catch(() => ({})); const divisionsPayload = await divisionsResponse.json().catch(() => ({}))
      if (!usersResponse.ok) throw new Error(usersPayload.error ?? 'Unable to load users')
      if (!divisionsResponse.ok) throw new Error(divisionsPayload.error ?? 'Unable to load divisions')
      setUsers(usersPayload.users ?? []); setDivisions((divisionsPayload.divisions ?? []).map((division: Division) => ({ id: division.id, name: division.name })))
      if (divisionsPayload.divisions?.[0]) setDivisionId(current => current || divisionsPayload.divisions[0].id)
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load users') } finally { setLoading(false) }
  }, [])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  function generatePassword() { setPassword(`LeadAxis${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}!`) }
  function resetForm(user?: ManagedUser) { setEditingUser(user ?? null); setName(user?.name ?? ''); setUsername(user?.username ?? ''); setEmail(user?.email ?? ''); setPhone(user?.phone ?? ''); setJoiningDate(user?.joiningDate?.slice(0, 10) ?? ''); setPassword(''); setRole(user?.role ?? 'SALES_EXECUTIVE'); setDivisionId(user?.division.id ?? divisionId); setLeadTarget(''); setConversionTarget(''); setRevenueTarget(''); setFormError('') }
  function closeForm() { setShowForm(false); resetForm() }

  async function createUser(event: FormEvent) {
    event.preventDefault(); setSaving(true); setFormError('')
    const response = await fetch(editingUser ? `/api/users/${editingUser.id}` : '/api/users', { method: editingUser ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editingUser ? { name, email: email || null, phone: phone || null, joiningDate: joiningDate || null, divisionId, role } : { name, username, email, phone, joiningDate: joiningDate || undefined, password, divisionId, role, status: 'ACTIVE', leadTarget: leadTarget ? Number(leadTarget) : undefined, conversionTarget: conversionTarget ? Number(conversionTarget) : undefined, revenueTarget: revenueTarget ? Number(revenueTarget) : undefined }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setFormError(payload.error ?? 'Unable to create user'); return }
    closeForm(); notify(editingUser ? `User ${username} updated` : `User ${username} created with the selected password`); await load()
  }

  async function changeStatus(user: ManagedUser) {
    const status = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    const response = await fetch(`/api/users/${user.id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
    const payload = await response.json().catch(() => ({})); if (!response.ok) { notify(payload.error ?? 'Unable to update account'); return }
    notify(`${user.username} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}`); await load()
  }

  async function resetPassword(user: ManagedUser) {
    const nextPassword = window.prompt(`Enter a new temporary password for ${user.username}. Any non-empty value is accepted.`)
    if (!nextPassword) return
    const response = await fetch(`/api/users/${user.id}/password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: nextPassword }) })
    const payload = await response.json().catch(() => ({})); if (!response.ok) { notify(payload.error ?? 'Unable to reset password'); return }
    notify(`Password reset for ${user.username}; active sessions were revoked`)
  }

  async function transferLeads(user: ManagedUser) {
    if (!user._count.ownedLeads) { notify(`${user.username} has no active leads to transfer`); return }
    const candidates = users.filter(candidate => candidate.id !== user.id && candidate.status === 'ACTIVE' && candidate.division.name === user.division.name)
    if (!candidates.length) { notify('No active same-division employee can receive these leads'); return }
    const choice = window.prompt(`Transfer ${user._count.ownedLeads} active leads from ${user.username}. Enter the target employee ID or username:\n${candidates.map(candidate => `${candidate.employeeId} / ${candidate.username}`).join('\n')}`)
    if (!choice?.trim()) return
    const target = candidates.find(candidate => candidate.employeeId.toLowerCase() === choice.trim().toLowerCase() || candidate.username.toLowerCase() === choice.trim().toLowerCase())
    if (!target) { notify('Target employee was not found in the same division'); return }
    const response = await fetch(`/api/users/${user.id}/transfer-leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetOwnerId: target.id }) })
    const payload = await response.json().catch(() => ({})); if (!response.ok) { notify(payload.error ?? 'Unable to transfer leads'); return }
    notify(`${payload.transferred} leads transferred to ${target.username}`); await load()
  }

  return <section className="panel admin-users-panel">
    <div className="panel-header"><div><div className="eyebrow">Administration</div><h2>User management</h2><p>Create accounts, assign divisions and control access without bypassing server authorization.</p></div><div className="heading-actions"><button className="button secondary" onClick={() => void load()}><RefreshCw size={16} /> Refresh</button><button className="button primary" onClick={() => { resetForm(); setShowForm(true) }}><Plus size={16} /> Add user</button></div></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="table-wrap">{loading ? <div className="empty">Loading users…</div> : users.length === 0 ? <div className="empty">No users found. Create the first employee account.</div> : <table><thead><tr><th>Employee</th><th>Division</th><th>Role</th><th>Leads</th><th>Follow-ups</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map(user => <tr key={user.id}><td><div className="lead-name"><div className="avatar avatar-blue">{user.name.slice(0, 2).toUpperCase()}</div><div><strong>{user.name}</strong><span>{user.employeeId} · @{user.username}</span></div></div></td><td>{user.division.name}</td><td>{user.role === 'ADMIN' ? 'Administrator' : 'Sales executive'}</td><td>{user._count.ownedLeads}</td><td>{user._count.followUps}</td><td><span className={`division-pill ${user.status === 'ACTIVE' ? 'edtech' : 'studio'}`}>{user.status}</span></td><td><div className="heading-actions"><button className="row-more" onClick={() => { resetForm(user); setShowForm(true) }} aria-label={`Edit ${user.username}`} title="Edit employee"><Pencil size={16} /></button><button className="row-more" onClick={() => void transferLeads(user)} aria-label={`Transfer leads from ${user.username}`} title="Transfer active leads"><ArrowRightLeft size={16} /></button><button className="row-more" onClick={() => void resetPassword(user)} aria-label={`Reset password for ${user.username}`} title="Reset password"><KeyRound size={16} /></button><button className="row-more" onClick={() => void changeStatus(user)} aria-label={`${user.status === 'ACTIVE' ? 'Deactivate' : 'Activate'} ${user.username}`} title={user.status === 'ACTIVE' ? 'Deactivate account' : 'Activate account'}>{user.status === 'ACTIVE' ? <UserX size={16} /> : <UserCheck size={16} />}</button></div></td></tr>)}</tbody></table>}</div>
    {showForm && <div className="modal-backdrop" onClick={closeForm}><form className="modal" onSubmit={createUser} onClick={event => event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">Administrator action</div><h2>{editingUser ? 'Edit employee' : 'Create user'}</h2><p>{editingUser ? 'Division changes require active leads to be transferred first.' : 'The administrator-selected password works immediately. Users can change it later from Settings.'}</p></div><button type="button" className="icon-btn" onClick={closeForm} aria-label="Close"><X size={19} /></button></div><div className="form-grid"><label>Employee name<input value={name} onChange={event => setName(event.target.value)} required /></label><label>Username<input value={username} onChange={event => setUsername(event.target.value)} required minLength={3} disabled={Boolean(editingUser)} /></label><label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label><label>Phone<input value={phone} onChange={event => setPhone(event.target.value)} /></label><label>Joining date<input type="date" value={joiningDate} onChange={event => setJoiningDate(event.target.value)} /></label>{!editingUser && <label>Password<div className="password-field"><input type="text" value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" onClick={generatePassword}>Generate</button></div></label>}<label>Division<select value={divisionId} onChange={event => setDivisionId(event.target.value)} required><option value="">Select division</option>{divisions.map(division => <option key={division.id} value={division.id}>{division.name}</option>)}</select></label><label>Role<select value={role} onChange={event => setRole(event.target.value as 'ADMIN' | 'SALES_EXECUTIVE')}><option value="SALES_EXECUTIVE">Sales executive</option><option value="ADMIN">Administrator</option></select></label>{!editingUser && <><label>Monthly lead target<input type="number" min="0" value={leadTarget} onChange={event => setLeadTarget(event.target.value)} placeholder="Optional" /></label><label>Monthly conversion target<input type="number" min="0" value={conversionTarget} onChange={event => setConversionTarget(event.target.value)} placeholder="Optional" /></label><label>Monthly revenue target<input type="number" min="0" step="0.01" value={revenueTarget} onChange={event => setRevenueTarget(event.target.value)} placeholder="Optional" /></label></>}</div>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-foot"><button type="button" className="button secondary" onClick={closeForm}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create user'}</button></div></form></div>}
  </section>
}
