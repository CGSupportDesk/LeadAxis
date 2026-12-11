import { NextResponse, type NextRequest } from 'next/server'
import { del, put } from '@vercel/blob'
import { getCurrentUser } from '../../../../../src/server/auth'
import { prisma } from '../../../../../src/server/prisma'
import { assertLeadAccess } from '../../../../../src/lib/authz'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'])

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  const lead = await prisma.lead.findUnique({ where: { id } })
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  try { assertLeadAccess(user, lead) } catch { return NextResponse.json({ error: 'Lead not found' }, { status: 404 }) }
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Attachment file is required' }, { status: 422 })
  if (file.size > MAX_FILE_SIZE || !ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: 'Attachment must be an allowed image, PDF, or text file up to 10 MB' }, { status: 422 })
  const token = process.env.BLOB_READ_WRITE_TOKEN ?? process.env.VERCEL_BLOB_READ_WRITE_TOKEN
  if (!token) return NextResponse.json({ error: 'Private attachment storage is not configured' }, { status: 503 })
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120)
  const pathname = `leadaxis/${lead.id}/${crypto.randomUUID()}-${safeName}`
  let blob: { pathname: string } | null = null
  try {
    blob = await put(pathname, file, { access: 'private', token, addRandomSuffix: false, contentType: file.type })
    const attachment = await prisma.$transaction(async tx => {
      const created = await tx.attachment.create({ data: { pathname: blob!.pathname, fileName: file.name, contentType: file.type, size: file.size, leadId: lead.id, createdById: user.id } })
      await tx.auditLog.create({ data: { action: 'ATTACHMENT_ADDED', entityType: 'Lead', entityId: lead.id, after: { attachmentId: created.id, fileName: created.fileName }, userId: user.id } })
      return created
    })
    return NextResponse.json({ attachment }, { status: 201 })
  } catch {
    if (blob) await del(blob.pathname, { token }).catch(() => undefined)
    return NextResponse.json({ error: 'Unable to store attachment' }, { status: 502 })
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  const lead = await prisma.lead.findUnique({ where: { id } })
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  try { assertLeadAccess(user, lead) } catch { return NextResponse.json({ error: 'Lead not found' }, { status: 404 }) }
  const attachments = await prisma.attachment.findMany({ where: { leadId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, fileName: true, contentType: true, size: true, createdAt: true } })
  return NextResponse.json({ attachments }, { headers: { 'Cache-Control': 'private, no-store' } })
}
