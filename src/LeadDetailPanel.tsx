'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { CalendarClock, Check, MessageSquare, Pencil, Phone, RefreshCw, X } from 'lucide-react'
import AttachmentSection from './AttachmentSection'

type LeadSummary = { dbId: string; business: string; classification: 'Hot' | 'Cold'; stage: string; owner: string; division: string }
type Activity = { id: string; type: string; body: string; metadata?: { outcome?: string } | null; createdAt: string; user?: { name?: string | null; username?: string | null } | null }
type MessageTemplate = { id: string; name: string; channel: string; body: string; active: boolean }
type FollowUp = { id: string; scheduledAt: string; status: string; note: string | null }
type LeadDetail = LeadSummary & { version: number; phone: string | null; email: string | null; leadLink: string | null; source: string | null; serviceInterest: string | null; estimatedValue: number | null; nextFollowUpAt: string | null; archivedAt: string | null; activities: Activity[]; followUps: FollowUp[] }

export default function LeadDetailPanel({ lead, onClose, notify, isAdmin = false, contactOutcomes = [] }: { lead: LeadSummary; onClose: () => void; notify: (message: string) => void; isAdmin?: boolean; contactOutcomes?: string[] }) {
  const [detail, setDetail] = useState<LeadDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activityType, setActivityType] = useState('COMMENT')
  const [activityOutcome, setActivityOutcome] = useState('')
  const [activityBody, setActivityBody] = useState('')
  const [templates, setTemplates] = useState<MessageTemplate[]>([])
  const [templateId, setTemplateId] = useState('')
  const [editingDetails, setEditingDetails] = useState(false)
  const [businessName, setBusinessName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [leadLink, setLeadLink] = useState('')
  const [source, setSource] = useState('')
  const [serviceInterest, setServiceInterest] = useState('')
  const [estimatedValue, setEstimatedValue] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [followUpTime, setFollowUpTime] = useState('09:00')
  const [followUpNote, setFollowUpNote] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const response = await fetch(`/api/leads/${lead.dbId}`)
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) setError(payload.error ?? 'Unable to load lead')
    else setDetail(mapDetail(payload.lead))
    setLoading(false)
  }, [lead.dbId])
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  useEffect(() => {
    fetch('/api/message-templates')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Unable to load message templates')))
      .then(payload => setTemplates((payload.templates ?? []).filter((template: MessageTemplate) => template.active)))
      .catch(() => setTemplates([]))
  }, [])

  function applyTemplate(id: string) {
    setTemplateId(id)
    const template = templates.find(item => item.id === id)
    if (!template) return
    setActivityType(template.channel)
    setActivityBody(template.body.replaceAll('{{businessName}}', lead.business).replaceAll('{{phone}}', detail?.phone ?? '').replaceAll('{{email}}', detail?.email ?? ''))
  }

  function beginEdit() {
    if (!detail) return
    setBusinessName(lead.business)
    setPhone(detail.phone ?? '')
    setEmail(detail.email ?? '')
    setLeadLink(detail.leadLink ?? '')
    setSource(detail.source ?? '')
    setServiceInterest(detail.serviceInterest ?? '')
    setEstimatedValue(detail.estimatedValue == null ? '' : String(detail.estimatedValue))
    setEditingDetails(true)
  }

  async function saveDetails(event: FormEvent) {
    event.preventDefault()
    await updateLead({ businessName: businessName.trim(), phone: phone.trim() || null, email: email.trim() || null, leadLink: leadLink.trim() || null, source: source.trim() || null, serviceInterest: serviceInterest.trim() || null, estimatedValue: estimatedValue.trim() ? Number(estimatedValue) : null })
    setEditingDetails(false)
  }

  async function addActivity(event: FormEvent) {
    event.preventDefault(); if (!activityBody.trim()) return; setSaving(true)
    const response = await fetch(`/api/leads/${lead.dbId}/activities`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: activityType, body: activityBody, outcome: activityOutcome || undefined }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setError(payload.error ?? 'Unable to record activity'); return }
    setActivityBody(''); setActivityOutcome(''); notify('Lead activity recorded'); await load()
  }

  async function scheduleFollowUp(event: FormEvent) {
    event.preventDefault(); if (!followUpDate) return; setSaving(true)
    const response = await fetch(`/api/leads/${lead.dbId}/follow-ups`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scheduledAt: new Date(`${followUpDate}T${followUpTime || '09:00'}:00`).toISOString(), note: followUpNote }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setError(payload.error ?? 'Unable to schedule follow-up'); return }
    setFollowUpDate(''); setFollowUpTime('09:00'); setFollowUpNote(''); notify('Follow-up scheduled'); await load()
  }

  async function updateFollowUp(id: string, status: 'COMPLETED' | 'CANCELLED', rescheduleAt?: string) {
    setSaving(true)
    const response = await fetch(`/api/follow-ups/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, ...(rescheduleAt ? { rescheduleAt } : {}) }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setError(payload.error ?? 'Unable to update follow-up'); return }
    notify(rescheduleAt ? 'Follow-up rescheduled' : status === 'COMPLETED' ? 'Follow-up completed' : 'Follow-up cancelled'); await load()
  }

  async function rescheduleFollowUp(id: string, scheduledAt: string) {
    const value = window.prompt('Enter the new date and time (YYYY-MM-DDTHH:MM)', scheduledAt.slice(0, 16))
    if (!value) return
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) { notify('Enter a valid date and time'); return }
    await updateFollowUp(id, 'CANCELLED', parsed.toISOString())
  }

  async function updateLead(patch: Record<string, unknown>) {
    if (!detail) return; setSaving(true)
    const response = await fetch(`/api/leads/${lead.dbId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...patch, expectedVersion: detail.version }) })
    const payload = await response.json().catch(() => ({})); setSaving(false)
    if (!response.ok) { setError(payload.error ?? 'Unable to update lead'); return }
    notify('Lead updated'); await load()
  }

  async function changeStage(stage: string) {
    const patch: Record<string, unknown> = { stage }
    if (stage === 'LOST') {
      const reason = window.prompt('Reason for marking this lead lost')
      if (!reason?.trim()) return
      patch.lostReason = reason.trim()
    }
    if (stage === 'CONVERTED') {
      const value = window.prompt('Converted deal value (optional)')
      if (value === null) return
      if (value.trim()) patch.convertedValue = Number(value)
    }
    await updateLead(patch)
  }

  return <div className="modal-backdrop" onClick={onClose}><section className="modal lead-detail-modal" onClick={event => event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">Lead detail</div><h2>{lead.business}</h2><p>{lead.division} · {lead.owner} · {lead.stage}</p></div><button className="icon-btn" onClick={onClose} aria-label="Close lead detail"><X size={19} /></button></div>
    {loading ? <div className="empty">Loading lead history…</div> : error ? <div className="form-error" role="alert">{error}</div> : detail && <>
      <div className="detail-summary"><span className={`division-pill ${detail.classification === 'Hot' ? 'studio' : 'edtech'}`}>{detail.classification}</span><select value={detail.stage.replaceAll(' ', '_').toUpperCase()} onChange={event => void changeStage(event.target.value)} disabled={saving} aria-label="Pipeline stage"><option value="NEW_LEAD">New Lead</option><option value="CONTACTED">Contacted</option><option value="FOLLOW_UP">Follow-up</option><option value="INTERESTED">Interested</option><option value="PROPOSAL_SENT">Proposal Sent</option><option value="NEGOTIATION">Negotiation</option><option value="CONVERTED">Converted</option><option value="LOST">Lost</option></select><button className="button secondary" onClick={beginEdit} disabled={saving}><Pencil size={15} /> Edit details</button><button className="button secondary" onClick={() => void updateLead({ classification: detail.classification === 'Hot' ? 'COLD' : 'HOT' })} disabled={saving}>{detail.classification === 'Hot' ? 'Mark cold' : 'Mark hot'}</button>{isAdmin && <button className="button secondary" onClick={() => void updateLead({ archived: !detail.archivedAt })} disabled={saving}>{detail.archivedAt ? 'Restore lead' : 'Archive lead'}</button>}</div>
      {editingDetails ? <form className="detail-form" onSubmit={saveDetails}><h3>Edit lead details</h3><div className="form-grid"><label>Business name<input value={businessName} onChange={event => setBusinessName(event.target.value)} required /></label><label>Phone<input value={phone} onChange={event => setPhone(event.target.value)} /></label><label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label><label>Lead link<input type="url" value={leadLink} onChange={event => setLeadLink(event.target.value)} /></label><label>Lead source<input value={source} onChange={event => setSource(event.target.value)} /></label><label>Service interest<input value={serviceInterest} onChange={event => setServiceInterest(event.target.value)} /></label><label>Estimated value<input type="number" min="0" step="0.01" value={estimatedValue} onChange={event => setEstimatedValue(event.target.value)} /></label></div><div className="heading-actions"><button type="button" className="button secondary" onClick={() => setEditingDetails(false)}>Cancel</button><button type="submit" className="button primary" disabled={saving}><Check size={16} /> Save details</button></div></form> : <div className="detail-grid"><section><h3>Contact</h3><p>{detail.phone || 'No phone recorded'}</p><p>{detail.email || 'No email recorded'}</p>{detail.leadLink && <p><a href={detail.leadLink} target="_blank" rel="noreferrer">Open lead link</a></p>}</section><section><h3>Lead information</h3><p>{detail.source || 'No source recorded'} · {detail.serviceInterest || 'No service interest recorded'}</p><p>{detail.estimatedValue == null ? 'No estimated value' : `Estimated ₹${detail.estimatedValue.toLocaleString('en-IN')}`}</p><p>Next follow-up: {detail.nextFollowUpAt ? new Date(detail.nextFollowUpAt).toLocaleString('en-IN') : 'Not scheduled'}</p></section></div>}
      {(() => { const next = detail.followUps.filter(followUp => followUp.status === 'PENDING').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0]; return <section className="detail-form"><div className="panel-header"><div><h3>Next follow-up</h3><p>{next ? `${new Date(next.scheduledAt).toLocaleString('en-IN')} · ${next.note || 'No note added'}` : 'No pending follow-up scheduled'}</p></div>{next && <div className="heading-actions"><button type="button" className="icon-btn" onClick={() => void updateFollowUp(next.id, 'COMPLETED')} disabled={saving} aria-label="Complete next follow-up" title="Complete"><Check size={16} /></button><button type="button" className="icon-btn" onClick={() => void rescheduleFollowUp(next.id, next.scheduledAt)} disabled={saving} aria-label="Reschedule next follow-up" title="Reschedule"><RefreshCw size={16} /></button><button type="button" className="icon-btn" onClick={() => void updateFollowUp(next.id, 'CANCELLED')} disabled={saving} aria-label="Cancel next follow-up" title="Cancel"><X size={16} /></button></div>}</div></section> })()}
      <form className="detail-form" onSubmit={addActivity}><h3>Record interaction</h3><div className="form-grid"><label>Type<select value={activityType} onChange={event => { setActivityType(event.target.value); setTemplateId('') }}><option value="COMMENT">Comment</option><option value="CALL">Call</option><option value="WHATSAPP">WhatsApp</option><option value="INSTAGRAM">Instagram</option><option value="EMAIL">Email</option></select></label>{activityType !== 'COMMENT' && <label>Outcome<select value={activityOutcome} onChange={event => setActivityOutcome(event.target.value)}><option value="">Select outcome</option>{contactOutcomes.map(outcome => <option key={outcome} value={outcome}>{outcome}</option>)}</select></label>}{activityType !== 'COMMENT' && templates.some(template => template.channel === activityType) && <label>Use template<select value={templateId} onChange={event => applyTemplate(event.target.value)}><option value="">Start from template</option>{templates.filter(template => template.channel === activityType).map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>}<label className="wide">Notes<textarea value={activityBody} onChange={event => setActivityBody(event.target.value)} required rows={2} placeholder="What happened?" /></label></div><button className="button primary" disabled={saving}><MessageSquare size={16} /> Record activity</button></form>
      <form className="detail-form" onSubmit={scheduleFollowUp}><h3>Schedule follow-up</h3><div className="form-grid"><label>Date<input type="date" value={followUpDate} min={new Date().toISOString().slice(0, 10)} onChange={event => setFollowUpDate(event.target.value)} required /></label><label>Time<input type="time" value={followUpTime} onChange={event => setFollowUpTime(event.target.value)} required /></label><label>Note<input value={followUpNote} onChange={event => setFollowUpNote(event.target.value)} placeholder="Call back with proposal" /></label></div><button className="button secondary" disabled={saving}><CalendarClock size={16} /> Schedule</button></form>
      <section className="activity-history"><div className="panel-header"><h3>Activity history</h3><button className="icon-btn" onClick={() => void load()} aria-label="Refresh history"><RefreshCw size={16} /></button></div>{detail.activities.length === 0 ? <div className="empty">No activity recorded yet.</div> : detail.activities.map(activity => <article className="activity-item" key={activity.id}><div className="activity-icon"><Phone size={14} /></div><div><strong>{activity.type.replaceAll('_', ' ')}{activity.metadata?.outcome ? ` · ${activity.metadata.outcome}` : ''}</strong><p>{activity.body}</p><small>{activity.user?.name || activity.user?.username || 'Workspace user'} · {new Date(activity.createdAt).toLocaleString('en-IN')}</small></div></article>)}</section><AttachmentSection leadId={lead.dbId} notify={notify} />
    </>}
  </section></div>
}

function mapDetail(value: Record<string, unknown>): LeadDetail {
  const division = value.division as { name?: string } | undefined; const owner = value.owner as { name?: string } | undefined
  return { dbId: String(value.id), business: String(value.businessName), classification: value.classification === 'HOT' ? 'Hot' : 'Cold', stage: String(value.stage).replaceAll('_', ' ').replace(/\b\w/g, character => character.toUpperCase()), owner: owner?.name || 'Unassigned', division: division?.name || 'Unknown', version: Number(value.version), phone: (value.phone as string | null) ?? null, email: (value.email as string | null) ?? null, leadLink: (value.leadLink as string | null) ?? null, source: (value.source as string | null) ?? null, serviceInterest: (value.serviceInterest as string | null) ?? null, estimatedValue: value.estimatedValue == null ? null : Number(value.estimatedValue), nextFollowUpAt: (value.nextFollowUpAt as string | null) ?? null, archivedAt: (value.archivedAt as string | null) ?? null, activities: (value.activities as Activity[] | undefined) ?? [], followUps: (value.followUps as FollowUp[] | undefined) ?? [] }
}
