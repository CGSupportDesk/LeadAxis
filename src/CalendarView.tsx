'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react'

type FollowUp = { id: string; scheduledAt: string; note: string | null; lead: { reference: string; businessName: string; classification: 'HOT' | 'COLD'; stage: string; ownerName: string | null; division: { name: string } } }
type CalendarMode = 'month' | 'week' | 'agenda'

export default function CalendarView({ notify, onOpenLead }: { notify: (message: string) => void; onOpenLead?: (reference: string) => void }) {
  const [followUps, setFollowUps] = useState<FollowUp[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [busyId, setBusyId] = useState('')
  const [viewMode, setViewMode] = useState<CalendarMode>('month')
  const [viewMonth, setViewMonth] = useState(() => { const date = new Date(); return new Date(date.getFullYear(), date.getMonth(), 1) })

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const response = await fetch('/api/follow-ups')
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) setError(payload.error ?? 'Unable to load follow-ups')
    else setFollowUps(payload.followUps ?? [])
    setLoading(false)
  }, [])
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const selected = useMemo(() => viewMode === 'agenda' ? [...followUps].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)) : followUps.filter(followUp => followUp.scheduledAt.slice(0, 10) === selectedDate), [followUps, selectedDate, viewMode])
  const due = useMemo(() => followUps.filter(followUp => new Date(followUp.scheduledAt) <= new Date()).length, [followUps])
  const upcomingDates = useMemo(() => [...new Set(followUps.map(followUp => followUp.scheduledAt.slice(0, 10)))].sort(), [followUps])
  const monthDays = useMemo(() => { const firstDay = viewMonth.getDay(); const count = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate(); return [...Array(firstDay).fill(null), ...Array.from({ length: count }, (_, index) => new Date(viewMonth.getFullYear(), viewMonth.getMonth(), index + 1))] }, [viewMonth])
  const weekDays = useMemo(() => { const date = new Date(`${selectedDate}T12:00:00`); const day = date.getDay(); return Array.from({ length: 7 }, (_, index) => { const value = new Date(date); value.setDate(date.getDate() - day + index); return value }) }, [selectedDate])
  function formatDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
  function selectDate(value: string) { setSelectedDate(value); const date = new Date(`${value}T12:00:00`); setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1)) }

  async function update(followUp: FollowUp, status: 'COMPLETED' | 'CANCELLED', rescheduleAt?: string) {
    setBusyId(followUp.id)
    const response = await fetch(`/api/follow-ups/${followUp.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, ...(rescheduleAt ? { rescheduleAt } : {}) }) })
    const payload = await response.json().catch(() => ({})); setBusyId('')
    if (!response.ok) { notify(payload.error ?? 'Unable to update follow-up'); return }
    notify(rescheduleAt ? 'Follow-up rescheduled' : status === 'COMPLETED' ? 'Follow-up completed' : 'Follow-up cancelled'); await load()
  }

  async function reschedule(followUp: FollowUp) {
    const value = window.prompt('Enter the new date and time (YYYY-MM-DDTHH:MM)', followUp.scheduledAt.slice(0, 16))
    if (!value) return
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) { notify('Enter a valid date and time'); return }
    await update(followUp, 'CANCELLED', parsed.toISOString())
  }

  return <section className="panel calendar-panel"><div className="panel-header"><div><div className="eyebrow">Action centre</div><h2>Follow-up calendar</h2><p>{due} due now · {followUps.length} pending follow-ups in your permitted scope.</p></div><button className="button secondary" onClick={() => void load()}><RefreshCw size={16} /> Refresh</button></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="calendar-toolbar"><label>Choose date<input type="date" value={selectedDate} onChange={event => selectDate(event.target.value)} /></label><button className="button secondary" onClick={() => selectDate(formatDate(new Date()))}><CalendarDays size={16} /> Today</button><div className="heading-actions" role="group" aria-label="Calendar view"><button className={`button ${viewMode === 'month' ? 'primary' : 'secondary'}`} aria-pressed={viewMode === 'month'} onClick={() => setViewMode('month')}>Month</button><button className={`button ${viewMode === 'week' ? 'primary' : 'secondary'}`} aria-pressed={viewMode === 'week'} onClick={() => setViewMode('week')}>Week</button><button className={`button ${viewMode === 'agenda' ? 'primary' : 'secondary'}`} aria-pressed={viewMode === 'agenda'} onClick={() => setViewMode('agenda')}>Agenda</button></div></div>
    {viewMode === 'month' && <div className="calendar-month"><div className="calendar-month-head"><button className="icon-btn" onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={17} /></button><strong>{viewMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong><button className="icon-btn" onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight size={17} /></button></div><div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div><div className="calendar-grid">{monthDays.map((date, index) => { if (!date) return <span className="calendar-cell empty-cell" key={`empty-${index}`} />; const key = formatDate(date); const count = followUps.filter(followUp => followUp.scheduledAt.slice(0, 10) === key).length; return <button key={key} className={`calendar-cell ${key === selectedDate ? 'selected' : ''} ${count ? 'has-tasks' : ''}`} onClick={() => selectDate(key)}><strong>{date.getDate()}</strong>{count > 0 && <small>{count}</small>}</button> })}</div></div>}
    {viewMode === 'week' && <div className="calendar-date-strip">{weekDays.map(date => { const key = formatDate(date); const count = followUps.filter(followUp => followUp.scheduledAt.slice(0, 10) === key).length; return <button key={key} className={key === selectedDate ? 'calendar-date selected' : 'calendar-date'} onClick={() => selectDate(key)}><strong>{date.toLocaleDateString('en-IN', { weekday: 'short' })}</strong><span>{date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span><small>{count} tasks</small></button> })}</div>}
    {viewMode === 'month' && <div className="calendar-date-strip">{upcomingDates.slice(0, 14).map(date => <button key={date} className={date === selectedDate ? 'calendar-date selected' : 'calendar-date'} onClick={() => selectDate(date)}><strong>{new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}</strong><span>{new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span><small>{followUps.filter(followUp => followUp.scheduledAt.slice(0, 10) === date).length} tasks</small></button>)}{upcomingDates.length === 0 && <div className="empty">No pending follow-ups scheduled.</div>}</div>}
    <div className="calendar-list">{loading ? <div className="empty">Loading follow-ups…</div> : selected.length === 0 ? <div className="empty">No follow-ups {viewMode === 'agenda' ? 'scheduled' : `for ${new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-IN')}`}.</div> : selected.map(followUp => <article className="follow-up-card" key={followUp.id}><div className="follow-up-time"><strong>{new Date(followUp.scheduledAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</strong><span>{new Date(followUp.scheduledAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span></div><div className="follow-up-content"><strong>{followUp.lead.businessName}</strong><span>{followUp.lead.reference} · {followUp.lead.division.name} · {followUp.lead.ownerName || 'Unassigned'}</span><p>{followUp.note || 'No note added'}</p>{onOpenLead && <button type="button" className="text-button" onClick={() => onOpenLead(followUp.lead.reference)}>Open lead</button>}</div><div className="follow-up-actions"><button type="button" className="icon-btn" onClick={() => void update(followUp, 'COMPLETED')} disabled={busyId === followUp.id} aria-label="Complete follow-up" title="Complete"><Check size={16} /></button><button type="button" className="icon-btn" onClick={() => void reschedule(followUp)} disabled={busyId === followUp.id} aria-label="Reschedule follow-up" title="Reschedule"><RefreshCw size={16} /></button><button type="button" className="icon-btn" onClick={() => void update(followUp, 'CANCELLED')} disabled={busyId === followUp.id} aria-label="Cancel follow-up" title="Cancel"><X size={16} /></button></div></article>)}</div>
  </section>
}
