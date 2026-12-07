'use client'
// components/suppliers/supplier-form-modal.tsx
// Modale réutilisable de création / modification de fournisseur
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Truck, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  createSupplierSchema,
  type SupplierInput,
} from '@/lib/validations/purchases-expenses'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Supplier } from '@/types/database'

interface SupplierFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  supplier: Supplier | null
  onSaved: (saved: Supplier, isEdit: boolean) => void
}

export function SupplierFormModal({
  open,
  onClose,
  storeId,
  supplier,
  onSaved,
}: SupplierFormModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createSupplierSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      address: '',
      tax_number: '',
      notes: '',
      is_active: true,
    },
  })

  useEffect(() => {
    if (!open) return
    if (supplier) {
      reset({
        name: supplier.name,
        phone: supplier.phone ?? '',
        email: supplier.email ?? '',
        address: supplier.address ?? '',
        tax_number: supplier.tax_number ?? '',
        notes: supplier.notes ?? '',
        is_active: supplier.is_active,
      })
    } else {
      reset({
        name: '',
        phone: '',
        email: '',
        address: '',
        tax_number: '',
        notes: '',
        is_active: true,
      })
    }
  }, [open, supplier, reset])

  function handleClose() {
    setServerError(null)
    onClose()
  }

  if (!open) return null

  async function onSubmit(data: SupplierInput) {
    setServerError(null)
    try {
      const payload = {
        name: data.name.trim(),
        phone: data.phone?.trim() || null,
        email: data.email?.trim() || null,
        address: data.address?.trim() || null,
        tax_number: data.tax_number?.trim() || null,
        notes: data.notes?.trim() || null,
        is_active: data.is_active,
      }

      if (supplier) {
        const { data: updated, error } = await supabase
          .from('suppliers')
          .update(payload)
          .eq('id', supplier.id)
          .eq('store_id', storeId)
          .select('*')
          .single()

        if (error) {
          setServerError(error.message)
          return
        }
        onSaved(updated as Supplier, true)
      } else {
        const { data: created, error } = await supabase
          .from('suppliers')
          .insert({
            store_id: storeId,
            ...payload,
          })
          .select('*')
          .single()

        if (error) {
          setServerError(error.message)
          return
        }
        onSaved(created as Supplier, false)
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
              <Truck size={18} />
            </div>
            <h2 className="text-base font-bold text-gray-900">
              {supplier ? t('suppliers.edit_title') : t('suppliers.create_title')}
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

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('suppliers.field.name')} *
            </label>
            <input
              type="text"
              {...register('name')}
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.name ? 'border-rose-300' : 'border-gray-200'
              )}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('suppliers.field.phone')}
              </label>
              <input
                type="text"
                dir="ltr"
                {...register('phone')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('suppliers.field.tax_number')}
              </label>
              <input
                type="text"
                dir="ltr"
                {...register('tax_number')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('suppliers.field.email')}
            </label>
            <input
              type="email"
              dir="ltr"
              {...register('email')}
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.email ? 'border-rose-300' : 'border-gray-200'
              )}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('suppliers.field.address')}
            </label>
            <input
              type="text"
              {...register('address')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {t('suppliers.field.notes')}
            </label>
            <textarea
              rows={2}
              {...register('notes')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              {...register('is_active')}
              className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{t('suppliers.field.is_active')}</span>
          </label>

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
