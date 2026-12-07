'use client'
// components/documents/documents-manager.tsx
// Gestion de l'archive documentaire : KPIs, recherche, filtres, aperçu, téléchargement, suppression
import { useMemo, useState } from 'react'
import {
  Archive,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  HardDrive,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import { DocumentUploadModal } from '@/components/documents/document-upload-modal'
import type { DocumentRecord, DocumentType, MemberRole } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface DocumentsManagerProps {
  storeId: string
  userId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialDocuments: DocumentRecord[]
}

const DOC_TYPES: DocumentType[] = [
  'purchase_invoice',
  'sale_receipt',
  'expense_receipt',
  'warranty',
  'maintenance',
  'contract',
  'other',
]

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getFileIcon(mime: string | null) {
  if (!mime) return <FileText size={18} className="text-gray-500" />
  if (mime.startsWith('image/')) return <ImageIcon size={18} className="text-blue-600" />
  if (mime.includes('sheet') || mime.includes('excel') || mime.includes('csv')) {
    return <FileSpreadsheet size={18} className="text-emerald-600" />
  }
  if (mime === 'application/pdf') return <FileText size={18} className="text-rose-600" />
  return <FileText size={18} className="text-indigo-600" />
}

export function DocumentsManager({
  storeId,
  userId,
  userRole,
  isSuperAdmin,
  initialDocuments,
}: DocumentsManagerProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const canUpload =
    isSuperAdmin ||
    userRole === 'owner' ||
    userRole === 'manager' ||
    userRole === 'accountant'
  const canDelete = isSuperAdmin || userRole === 'owner'

  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | DocumentType>('all')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<{
    doc: DocumentRecord
    signedUrl: string
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const kpis = useMemo(() => {
    let totalBytes = 0
    let pdfs = 0
    let images = 0
    for (const d of documents) {
      totalBytes += Number(d.file_size ?? 0)
      if (d.mime_type === 'application/pdf') pdfs += 1
      if (d.mime_type?.startsWith('image/')) images += 1
    }
    return {
      total: documents.length,
      sizeLabel: formatFileSize(totalBytes),
      pdfs,
      images,
    }
  }, [documents])

  const filteredDocuments = useMemo(() => {
    const q = search.trim().toLowerCase()

    return documents.filter((d) => {
      if (typeFilter !== 'all' && d.document_type !== typeFilter) return false

      if (q) {
        const haystacks = [
          d.title,
          d.file_name,
          d.notes ?? '',
          ...(d.tags ?? []),
        ]
        if (!haystacks.some((h) => h.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [documents, typeFilter, search])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  async function handlePreview(doc: DocumentRecord) {
    setBusyId(doc.id)
    setFeedback(null)
    try {
      const { data, error } = await supabase.storage
        .from(doc.storage_bucket)
        .createSignedUrl(doc.storage_path, 3600)

      if (error || !data?.signedUrl) {
        setFeedback({ type: 'error', text: error?.message || t('common.error') })
        return
      }

      const isInlinePreviewable =
        doc.mime_type?.startsWith('image/') || doc.mime_type === 'application/pdf'

      if (isInlinePreviewable) {
        setPreviewDoc({ doc, signedUrl: data.signedUrl })
      } else {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleDownload(doc: DocumentRecord) {
    setBusyId(doc.id)
    setFeedback(null)
    try {
      const { data, error } = await supabase.storage
        .from(doc.storage_bucket)
        .createSignedUrl(doc.storage_path, 3600, {
          download: doc.file_name,
        })

      if (error || !data?.signedUrl) {
        setFeedback({ type: 'error', text: error?.message || t('common.error') })
        return
      }

      const link = document.createElement('a')
      link.href = data.signedUrl
      link.download = doc.file_name
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(doc: DocumentRecord) {
    if (!canDelete) return
    if (!window.confirm(t('documents.delete_confirm'))) return

    setBusyId(doc.id)
    setFeedback(null)
    try {
      const { error: dbErr } = await supabase
        .from('documents')
        .delete()
        .eq('id', doc.id)
        .eq('store_id', storeId)

      if (dbErr) {
        setFeedback({ type: 'error', text: dbErr.message })
        return
      }

      await supabase.storage.from(doc.storage_bucket).remove([doc.storage_path])
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id))
      setFeedback({ type: 'success', text: t('documents.deleted') })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">{t('documents.title')}</h1>
            {!canUpload && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('documents.subtitle')}</p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <Plus size={17} />
            <span>{t('documents.upload_btn')}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={cn(
            'rounded-xl px-4 py-3 text-sm border',
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('documents.kpi.total')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Archive size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.total}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('documents.kpi.size')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <HardDrive size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.sizeLabel}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('documents.kpi.pdfs')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <FileText size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.pdfs}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('documents.kpi.images')}</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ImageIcon size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.images}</p>
        </div>
      </div>

      {/* Recherche & filtre */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('documents.search_placeholder')}
            className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="relative sm:w-64">
          <Filter
            size={15}
            className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | DocumentType)}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">{t('documents.filter.all_types')}</option>
            {DOC_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {t(`documents.type.${dt}` as TranslationKey)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tableau des documents */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('documents.col.title')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('documents.col.type')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('documents.col.size')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('documents.col.date')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('documents.empty')}
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                          {getFileIcon(doc.mime_type)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 truncate">{doc.title}</p>
                          <p className="text-xs text-gray-400 truncate max-w-xs">{doc.file_name}</p>
                          {doc.tags && doc.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {doc.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                        {t(`documents.type.${doc.document_type}` as TranslationKey)}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-xs text-gray-600 tabular-nums whitespace-nowrap">
                      {formatFileSize(doc.file_size)}
                    </td>

                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }).format(new Date(doc.created_at))}
                    </td>

                    <td className="px-4 py-3 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => handlePreview(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-40"
                          title={t('documents.preview')}
                        >
                          <Eye size={14} />
                          <span>{t('documents.preview')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => handleDownload(doc)}
                          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-40"
                          title={t('documents.download')}
                        >
                          <Download size={15} />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={() => handleDelete(doc)}
                            className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            title={t('common.delete')}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modale d'importation */}
      <DocumentUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        storeId={storeId}
        userId={userId}
        onUploaded={(doc) => {
          setDocuments((prev) => [doc, ...prev])
          setFeedback({ type: 'success', text: t('documents.uploaded') })
        }}
      />

      {/* Modale aperçu (Images & PDF) */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          dir={dir}
        >
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
              <div className="min-w-0">
                <p className="font-bold text-sm text-gray-900 truncate">{previewDoc.doc.title}</p>
                <p className="text-xs text-gray-400 truncate">{previewDoc.doc.file_name}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(previewDoc.doc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                >
                  <Download size={14} />
                  <span>{t('documents.download')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-gray-100 overflow-auto flex items-center justify-center p-4">
              {previewDoc.doc.mime_type?.startsWith('image/') ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDoc.signedUrl}
                  alt={previewDoc.doc.title}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
                />
              ) : (
                <iframe
                  src={previewDoc.signedUrl}
                  title={previewDoc.doc.title}
                  className="w-full h-full rounded-lg bg-white border border-gray-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
