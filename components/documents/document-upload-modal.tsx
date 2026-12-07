'use client'
// components/documents/document-upload-modal.tsx
// Modale d'importation de document vers Supabase Storage (store-documents) + table documents
import { useState } from 'react'
import { FileUp, Loader2, UploadCloud, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import type { DocumentRecord, DocumentType } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface DocumentUploadModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  userId: string
  onUploaded: (doc: DocumentRecord) => void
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

const ACCEPTED_TYPES =
  '.pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv,.docx,.doc,application/pdf,image/*,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword'

export function DocumentUploadModal({
  open,
  onClose,
  storeId,
  userId,
  onUploaded,
}: DocumentUploadModalProps) {
  const supabase = createClient()
  const { t, dir } = useLang()

  const [title, setTitle] = useState('')
  const [docType, setDocType] = useState<DocumentType>('purchase_invoice')
  const [file, setFile] = useState<File | null>(null)
  const [tagsRaw, setTagsRaw] = useState('')
  const [notes, setNotes] = useState('')
  const [uploading, setUploading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  function handleClose() {
    setTitle('')
    setDocType('purchase_invoice')
    setFile(null)
    setTagsRaw('')
    setNotes('')
    setErrorMsg(null)
    onClose()
  }

  if (!open) return null

  function handleFilePick(selected: File | null) {
    setFile(selected)
    if (selected && !title.trim()) {
      const base = selected.name.replace(/\.[^.]+$/, '')
      setTitle(base)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file || !title.trim()) {
      setErrorMsg(t('common.required'))
      return
    }

    setUploading(true)
    setErrorMsg(null)

    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${storeId}/${Date.now()}-${safeName}`

      const { error: uploadErr } = await supabase.storage
        .from('store-documents')
        .upload(storagePath, file, {
          contentType: file.type || undefined,
          upsert: false,
        })

      if (uploadErr) {
        setErrorMsg(uploadErr.message)
        return
      }

      const tags = tagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const { data: created, error: dbErr } = await supabase
        .from('documents')
        .insert({
          store_id: storeId,
          document_type: docType,
          title: title.trim(),
          storage_bucket: 'store-documents',
          storage_path: storagePath,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type || null,
          tags: tags.length > 0 ? tags : null,
          notes: notes.trim() || null,
          uploaded_by: userId,
        })
        .select('*')
        .single()

      if (dbErr || !created) {
        await supabase.storage.from('store-documents').remove([storagePath])
        setErrorMsg(dbErr?.message || t('common.error'))
        return
      }

      onUploaded(created as DocumentRecord)
      handleClose()
    } finally {
      setUploading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileUp size={18} />
            </div>
            <h2 className="text-base font-bold text-gray-900">{t('documents.upload_title')}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('documents.field.file')} *
            </label>
            <label className="flex flex-col items-center justify-center gap-2 px-4 py-6 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/60 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer transition-colors text-center">
              <UploadCloud size={26} className="text-indigo-500" />
              <span className="text-xs font-semibold text-gray-700">
                {file ? file.name : t('documents.choose_file')}
              </span>
              {file && (
                <span className="text-[11px] text-gray-400">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              )}
              <input
                type="file"
                accept={ACCEPTED_TYPES}
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('documents.field.title')} *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('documents.field.type')}
            </label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {DOC_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {t(`documents.type.${dt}` as TranslationKey)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('documents.field.tags')}
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="2026, STEG, fournisseur…"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('documents.field.notes')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={uploading || !file}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {uploading && <Loader2 size={15} className="animate-spin" />}
              <span>{uploading ? t('documents.uploading') : t('documents.upload_btn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
