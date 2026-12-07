'use client'
// components/products/categories-modal.tsx
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, Plus, Pencil, Trash2, Loader2, Tag } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createCategorySchema, type CategoryInput } from '@/lib/validations/inventory'
import { getLocalizedCategoryName } from '@/lib/utils/product-helpers'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Category } from '@/types/database'

const PRESET_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b']

interface CategoriesModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  categories: Category[]
  canManage: boolean
  canDelete: boolean
  onChanged: (categories: Category[]) => void
}

export function CategoriesModal({
  open,
  onClose,
  storeId,
  categories,
  canManage,
  canDelete,
  onChanged,
}: CategoriesModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [editing, setEditing] = useState<Category | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const schema = useMemo(() => createCategorySchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CategoryInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      name_ar: '',
      name_fr: '',
      color: PRESET_COLORS[0],
      is_active: true,
    },
  })

  const selectedColor = watch('color') || PRESET_COLORS[0]

  if (!open) return null

  function startEdit(cat: Category) {
    setEditing(cat)
    setErrorMsg(null)
    reset({
      name: cat.name,
      name_ar: cat.name_ar ?? '',
      name_fr: cat.name_fr ?? '',
      color: cat.color ?? PRESET_COLORS[0],
      is_active: cat.is_active,
    })
  }

  function cancelEdit() {
    setEditing(null)
    setErrorMsg(null)
    reset({
      name: '',
      name_ar: '',
      name_fr: '',
      color: PRESET_COLORS[0],
      is_active: true,
    })
  }

  async function onSubmit(data: CategoryInput) {
    if (!canManage) return
    setErrorMsg(null)

    try {
      if (editing) {
        const { data: updated, error } = await supabase
          .from('categories')
          .update({
            name: data.name.trim(),
            name_ar: data.name_ar?.trim() || null,
            name_fr: data.name_fr?.trim() || null,
            color: data.color || PRESET_COLORS[0],
            is_active: data.is_active,
          })
          .eq('id', editing.id)
          .eq('store_id', storeId)
          .select('*')
          .single()

        if (error || !updated) {
          setErrorMsg(error?.message ?? t('common.error'))
          return
        }

        onChanged(categories.map((c) => (c.id === updated.id ? updated : c)))
        cancelEdit()
      } else {
        const { data: created, error } = await supabase
          .from('categories')
          .insert({
            store_id: storeId,
            name: data.name.trim(),
            name_ar: data.name_ar?.trim() || null,
            name_fr: data.name_fr?.trim() || null,
            color: data.color || PRESET_COLORS[0],
            sort_order: categories.length,
            is_active: true,
          })
          .select('*')
          .single()

        if (error || !created) {
          setErrorMsg(error?.message ?? t('common.error'))
          return
        }

        onChanged([...categories, created])
        cancelEdit()
      }
    } catch {
      setErrorMsg(t('common.error'))
    }
  }

  async function handleDelete(cat: Category) {
    if (!canDelete) return
    setBusyId(cat.id)
    setErrorMsg(null)

    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', cat.id)
      .eq('store_id', storeId)

    setBusyId(null)

    if (error) {
      setErrorMsg(error.message)
      return
    }

    onChanged(categories.filter((c) => c.id !== cat.id))
    if (editing?.id === cat.id) cancelEdit()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" dir={dir}>
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Tag size={18} />
            </div>
            <h2 className="text-lg font-bold text-gray-900">{t('categories.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {canManage && (
            <form
              method="post"
              onSubmit={(e) => {
                e.preventDefault()
                void handleSubmit(onSubmit)(e)
              }}
              noValidate
              className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {t('categories.name')} *
                  </label>
                  <input
                    type="text"
                    className={cn(
                      'w-full px-3 py-2 rounded-xl border text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                      errors.name ? 'border-red-400' : 'border-gray-200'
                    )}
                    {...register('name')}
                  />
                  {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {t('categories.name_fr')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                    {...register('name_fr')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {t('categories.name_ar')}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    {...register('name_ar')}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-600">{t('categories.color')}:</span>
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setValue('color', c)}
                      className={cn(
                        'w-6 h-6 rounded-full border-2 transition-transform',
                        selectedColor === c ? 'border-gray-900 scale-110' : 'border-transparent'
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {editing && (
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-3 py-2 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-200"
                    >
                      {t('common.cancel')}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-60"
                  >
                    {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    <span>{editing ? t('categories.update') : t('categories.add')}</span>
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                  {errorMsg}
                </div>
              )}
            </form>
          )}

          <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden">
            {categories.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-400">{t('categories.empty')}</div>
            ) : (
              categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50/70">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color || '#6366f1' }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {getLocalizedCategoryName(cat, lang)}
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        {[cat.name_fr, cat.name_ar].filter(Boolean).join(' · ') || cat.name}
                      </p>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-indigo-600"
                        title={t('common.edit')}
                      >
                        <Pencil size={15} />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyId === cat.id}
                          onClick={() => handleDelete(cat)}
                          className="p-2 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          title={t('common.delete')}
                        >
                          {busyId === cat.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
