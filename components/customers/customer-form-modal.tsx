'use client'
// components/customers/customer-form-modal.tsx
// Modale réutilisable de création / modification de client (utilisée dans /customers et /pos)
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, Loader2, UserPlus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createCustomerSchema, type CustomerInput } from '@/lib/validations/sales'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Customer } from '@/types/database'

interface CustomerFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  customer: Customer | null
  onSaved: (saved: Customer, isEdit: boolean) => void
}

export function CustomerFormModal({
  open,
  onClose,
  storeId,
  customer,
  onSaved,
}: CustomerFormModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createCustomerSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      address: '',
      notes: '',
      is_active: true,
    },
  })

  useEffect(() => {
    if (!open) return
    if (customer) {
      reset({
        name: customer.name,
        phone: customer.phone ?? '',
        email: customer.email ?? '',
        address: customer.address ?? '',
        notes: customer.notes ?? '',
        is_active: customer.is_active,
      })
    } else {
      reset({
        name: '',
        phone: '',
        email: '',
        address: '',
        notes: '',
        is_active: true,
      })
    }
  }, [open, customer, reset])

  function handleClose() {
    setServerError(null)
    onClose()
  }

  if (!open) return null

  async function onSubmit(data: CustomerInput) {
    setServerError(null)
    try {
      const payload = {
        name: data.name.trim(),
        phone: data.phone?.trim() || null,
        email: data.email?.trim() || null,
        address: data.address?.trim() || null,
        notes: data.notes?.trim() || null,
        is_active: data.is_active,
      }

      if (customer) {
        const { data: updated, error } = await supabase
          .from('customers')
          .update(payload)
          .eq('id', customer.id)
          .eq('store_id', storeId)
          .select('*')
          .single()

        if (error || !updated) {
          setServerError(error?.message ?? t('common.error'))
          return
        }
        onSaved(updated, true)
      } else {
        const { data: created, error } = await supabase
          .from('customers')
          .insert({
            store_id: storeId,
            ...payload,
          })
          .select('*')
          .single()

        if (error || !created) {
          setServerError(error?.message ?? t('common.error'))
          return
        }
        onSaved(created, false)
      }
      handleClose()
    } catch {
      setServerError(t('common.error'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" dir={dir}>
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <UserPlus size={18} />
            </div>
            <h2 className="text-lg font-bold text-gray-900">
              {customer ? t('customers.edit_title') : t('customers.create_title')}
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

        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault()
            void handleSubmit(onSubmit)(e)
          }}
          noValidate
          className="p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              {t('customers.field.name')} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.name ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('name')}
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('customers.field.phone')}
              </label>
              <input
                type="tel"
                dir="ltr"
                placeholder="+216 XX XXX XXX"
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start',
                  errors.phone ? 'border-red-400 bg-red-50' : 'border-gray-200'
                )}
                {...register('phone')}
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('customers.field.email')}
              </label>
              <input
                type="email"
                dir="ltr"
                placeholder="client@exemple.com"
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start',
                  errors.email ? 'border-red-400 bg-red-50' : 'border-gray-200'
                )}
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              {t('customers.field.address')}
            </label>
            <input
              type="text"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              {...register('address')}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              {t('customers.field.notes')}
            </label>
            <textarea
              rows={2}
              className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              {...register('notes')}
            />
          </div>

          {customer && (
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                {...register('is_active')}
              />
              <span>{t('customers.field.is_active')}</span>
            </label>
          )}

          {serverError && (
            <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
              {serverError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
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
