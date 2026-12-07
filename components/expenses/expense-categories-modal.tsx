'use client'
// components/expenses/expense-categories-modal.tsx
// Modale de consultation et gestion des catégories de dépenses (système + boutique)
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Plus, Tags, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  createExpenseCategorySchema,
  type ExpenseCategoryInput,
} from '@/lib/validations/purchases-expenses'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { ExpenseCategory } from '@/types/database'

interface ExpenseCategoriesModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  categories: ExpenseCategory[]
  canAdd: boolean
  canDelete: boolean
  onCategoriesChange: (next: ExpenseCategory[]) => void
}

export function ExpenseCategoriesModal({
  open,
  onClose,
  storeId,
  categories,
  canAdd,
  canDelete,
  onCategoriesChange,
}: ExpenseCategoriesModalProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const schema = useMemo(() => createExpenseCategorySchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseCategoryInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      name_fr: '',
      name_ar: '',
    },
  })

  if (!open) return null

  async function onSubmit(data: ExpenseCategoryInput) {
    if (!canAdd) return
    setErrorMsg(null)
    const { data: created, error } = await supabase
      .from('expense_categories')
      .insert({
        store_id: storeId,
        name: data.name.trim(),
        name_fr: data.name_fr?.trim() || data.name.trim(),
        name_ar: data.name_ar?.trim() || null,
        is_system: false,
        is_active: true,
      })
      .select('*')
      .single()

    if (error) {
      setErrorMsg(error.message)
      return
    }

    onCategoriesChange([...categories, created as ExpenseCategory])
    reset({ name: '', name_fr: '', name_ar: '' })
  }

  async function handleDelete(cat: ExpenseCategory) {
    if (!canDelete || cat.is_system) return
    setBusyId(cat.id)
    setErrorMsg(null)

    try {
      const { error } = await supabase
        .from('expense_categories')
        .delete()
        .eq('id', cat.id)
        .eq('store_id', storeId)

      if (error) {
        setErrorMsg(error.message)
        return
      }

      onCategoriesChange(categories.filter((c) => c.id !== cat.id))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Tags size={18} />
            </div>
            <h2 className="text-base font-bold text-gray-900">{t('expenses.cat.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {canAdd && (
            <form onSubmit={handleSubmit(onSubmit)} className="rounded-xl bg-gray-50 p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('expenses.cat.name')} *
                </label>
                <input
                  type="text"
                  {...register('name')}
                  className={cn(
                    'w-full px-3 py-2 rounded-xl border bg-white text-sm',
                    errors.name ? 'border-rose-300' : 'border-gray-200'
                  )}
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t('expenses.cat.name_fr')}
                  </label>
                  <input
                    type="text"
                    {...register('name_fr')}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t('expenses.cat.name_ar')}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    {...register('name_ar')}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                <span>{t('expenses.cat.add')}</span>
              </button>
            </form>
          )}

          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 overflow-hidden">
            {categories.map((cat) => {
              const label = isRTL ? cat.name_ar || cat.name : cat.name_fr || cat.name
              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between px-4 py-2.5 bg-white text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900">{label}</span>
                    <span
                      className={cn(
                        'text-[11px] font-medium px-2 py-0.5 rounded-full',
                        cat.is_system
                          ? 'bg-gray-100 text-gray-600'
                          : 'bg-indigo-50 text-indigo-700'
                      )}
                    >
                      {cat.is_system ? t('expenses.cat.system') : t('expenses.cat.custom')}
                    </span>
                  </div>

                  {canDelete && !cat.is_system && (
                    <button
                      type="button"
                      disabled={busyId === cat.id}
                      onClick={() => handleDelete(cat)}
                      className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-gray-100 bg-gray-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
