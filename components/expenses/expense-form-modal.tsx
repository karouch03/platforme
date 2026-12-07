'use client'
// components/expenses/expense-form-modal.tsx
// Modale d'ajout / modification d'une dépense (en TND)
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CreditCard, Loader2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  createExpenseSchema,
  type ExpenseInput,
} from '@/lib/validations/purchases-expenses'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Expense, ExpenseCategory, PaymentMethod } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface ExpenseFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  userId: string
  expense: Expense | null
  categories: ExpenseCategory[]
  onSaved: (saved: Expense, isEdit: boolean) => void
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'check', 'other']

export function ExpenseFormModal({
  open,
  onClose,
  storeId,
  userId,
  expense,
  categories,
  onSaved,
}: ExpenseFormModalProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createExpenseSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      category_id: '',
      description: '',
      description_ar: '',
      amount: 0,
      expense_date: new Date().toISOString().slice(0, 10),
      payment_method: 'cash',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    if (expense) {
      reset({
        category_id: expense.category_id ?? '',
        description: expense.description,
        description_ar: expense.description_ar ?? '',
        amount: Number(expense.amount),
        expense_date: expense.expense_date.slice(0, 10),
        payment_method: expense.payment_method,
        notes: expense.notes ?? '',
      })
    } else {
      reset({
        category_id: '',
        description: '',
        description_ar: '',
        amount: 0,
        expense_date: new Date().toISOString().slice(0, 10),
        payment_method: 'cash',
        notes: '',
      })
    }
  }, [open, expense, reset])

  function handleClose() {
    setServerError(null)
    onClose()
  }

  if (!open) return null

  async function onSubmit(data: ExpenseInput) {
    setServerError(null)
    try {
      const payload = {
        category_id: data.category_id || null,
        description: data.description.trim(),
        description_ar: data.description_ar?.trim() || null,
        amount: Number(data.amount.toFixed(3)),
        expense_date: data.expense_date,
        payment_method: data.payment_method,
        notes: data.notes?.trim() || null,
      }

      if (expense) {
        const { data: updated, error } = await supabase
          .from('expenses')
          .update(payload)
          .eq('id', expense.id)
          .eq('store_id', storeId)
          .select('*')
          .single()

        if (error) {
          setServerError(error.message)
          return
        }
        onSaved(updated as Expense, true)
      } else {
        const { data: created, error } = await supabase
          .from('expenses')
          .insert({
            store_id: storeId,
            created_by: userId,
            ...payload,
          })
          .select('*')
          .single()

        if (error) {
          setServerError(error.message)
          return
        }
        onSaved(created as Expense, false)
      }

      handleClose()
    } catch {
      setServerError(t('common.error'))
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
              <CreditCard size={18} />
            </div>
            <h2 className="text-base font-bold text-gray-900">
              {expense ? t('expenses.edit_title') : t('expenses.create_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {serverError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('expenses.field.category')}
              </label>
              <select
                {...register('category_id')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">{t('expenses.field.no_category')}</option>
                {categories
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {isRTL ? c.name_ar || c.name : c.name_fr || c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('expenses.field.date')} *
              </label>
              <input
                type="date"
                {...register('expense_date')}
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20',
                  errors.expense_date ? 'border-rose-300' : 'border-gray-200'
                )}
              />
              {errors.expense_date && (
                <p className="mt-1 text-xs text-rose-600">{errors.expense_date.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('expenses.field.description')} *
            </label>
            <input
              type="text"
              {...register('description')}
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20',
                errors.description ? 'border-rose-300' : 'border-gray-200'
              )}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('expenses.field.description_ar')}
            </label>
            <input
              type="text"
              dir="rtl"
              {...register('description_ar')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('expenses.field.amount')} *
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                {...register('amount', { valueAsNumber: true })}
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl border text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20',
                  errors.amount ? 'border-rose-300' : 'border-gray-200'
                )}
              />
              {errors.amount && (
                <p className="mt-1 text-xs text-rose-600">{errors.amount.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('expenses.field.method')}
              </label>
              <select
                {...register('payment_method')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`payment.method.${m}` as TranslationKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('expenses.field.notes')}
            </label>
            <textarea
              rows={2}
              {...register('notes')}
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
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>{t('common.save')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
