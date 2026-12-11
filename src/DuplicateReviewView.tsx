'use client'

import { useCallback, useEffect, useState } from 'react'
import { Copy, RefreshCw } from 'lucide-react'

type DuplicateLead = { id: string; reference: string; businessName: string; email: string | null; phone: string | null; division: { name: string }; owner: { name: string }; stage: string; classification: string; estimatedValue: string | number | null; createdAt: string }
type DuplicateGroup = { key: string; leads: DuplicateLead[] }

export default function DuplicateReviewView({ notify }: { notify: (message: string) => void }) {
  const [groups, setGroups] = useState<DuplicateGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const response = await fetch('/api/leads/duplicates')
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) setError(payload.error ?? 'Unable to load duplicate leads')
    else setGroups(payload.groups ?? [])
    setLoading(false)
  }, [])
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function merge(primary: DuplicateLead, duplicate: DuplicateLead) {
    if (!window.confirm(`Keep ${primary.businessName} and merge ${duplicate.businessName} into it? The duplicate will be archived and its history preserved.`)) return
    setBusy(`${primary.id}:${duplicate.id}`)
    const response = await fetch('/api/leads/duplicates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ primaryId: primary.id, duplicateId: duplicate.id }) })
    const payload = await response.json().catch(() => ({})); setBusy('')
    if (!response.ok) { notify(payload.error ?? 'Unable to merge leads'); return }
    notify(`Merged ${duplicate.businessName} into ${primary.businessName}`); await load()
  }

  return <section className="panel"><div className="panel-header"><div><div className="eyebrow">Data quality</div><h2>Duplicate review</h2><p>Review active leads sharing a business name, email, or normalized phone number.</p></div><button className="button secondary" onClick={() => void load()}><RefreshCw size={16} /> Refresh</button></div>{error && <div className="form-error" role="alert">{error}</div>}{loading ? <div className="empty">Checking permitted leads…</div> : groups.length === 0 ? <div className="empty"><Copy size={20} /> No active duplicate groups found.</div> : <div className="duplicate-groups">{groups.map(group => <article className="duplicate-group" key={group.key}><div className="panel-header"><div><strong>Match: {group.key.replace(/^[^:]+:/, '')}</strong><p>{group.leads.length} active records · choose the lead to retain</p></div></div><div className="duplicate-cards">{group.leads.map(primary => <div className="duplicate-card" key={primary.id}><div><strong>{primary.businessName}</strong><span>{primary.reference} · {primary.division.name} · {primary.owner.name}</span><small>{primary.email || 'No email'} · {primary.phone || 'No phone'} · {primary.stage.replaceAll('_', ' ')}</small></div><div className="heading-actions">{group.leads.filter(duplicate => duplicate.id !== primary.id).map(duplicate => <button className="button secondary" key={duplicate.id} onClick={() => void merge(primary, duplicate)} disabled={busy === `${primary.id}:${duplicate.id}`}>{busy === `${primary.id}:${duplicate.id}` ? 'Merging…' : `Keep this · merge ${duplicate.businessName}`}</button>)}</div></div>)}</div></article>)}</div>}</section>
}
