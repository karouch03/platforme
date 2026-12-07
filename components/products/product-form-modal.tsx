'use client'
// components/products/product-form-modal.tsx
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, Loader2, Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createProductSchema, type ProductInput } from '@/lib/validations/inventory'
import { getLocalizedCategoryName } from '@/lib/utils/product-helpers'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Category, Product } from '@/types/database'

const UNITS = ['pcs', 'kg', 'g', 'l', 'ml', 'm', 'box', 'pack']

interface ProductFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  categories: Category[]
  product: Product | null
  onSaved: (saved: Product, isEdit: boolean) => void
}

export function ProductFormModal({
  open,
  onClose,
  storeId,
  categories,
  product,
  onSaved,
}: ProductFormModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createProductSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      name_fr: '',
      name_ar: '',
      category_id: '',
      sku: '',
      barcode: '',
      purchase_price: 0,
      selling_price: 0,
      quantity: 0,
      low_stock_alert: 5,
      unit: 'pcs',
      description: '',
      description_ar: '',
      is_available: true,
      is_active: true,
    },
  })

  useEffect(() => {
    if (!open) return
    if (product) {
      reset({
        name: product.name,
        name_fr: product.name_fr ?? '',
        name_ar: product.name_ar ?? '',
        category_id: product.category_id ?? '',
        sku: product.sku ?? '',
        barcode: product.barcode ?? '',
        purchase_price: Number(product.purchase_price ?? 0),
        selling_price: Number(product.selling_price ?? 0),
        quantity: Number(product.quantity ?? 0),
        low_stock_alert: Number(product.low_stock_alert ?? 5),
        unit: product.unit || 'pcs',
        description: product.description ?? '',
        description_ar: product.description_ar ?? '',
        is_available: product.is_available,
        is_active: product.is_active,
      })
    } else {
      reset({
        name: '',
        name_fr: '',
        name_ar: '',
        category_id: '',
        sku: '',
        barcode: '',
        purchase_price: 0,
        selling_price: 0,
        quantity: 0,
        low_stock_alert: 5,
        unit: 'pcs',
        description: '',
        description_ar: '',
        is_available: true,
        is_active: true,
      })
    }
  }, [open, product, reset])

  function handleClose() {
    setServerError(null)
    onClose()
  }

  if (!open) return null

  async function onSubmit(data: ProductInput) {
    setServerError(null)
    try {
      const payload = {
        name: data.name.trim(),
        name_fr: data.name_fr?.trim() || null,
        name_ar: data.name_ar?.trim() || null,
        category_id: data.category_id || null,
        sku: data.sku?.trim() || null,
        barcode: data.barcode?.trim() || null,
        purchase_price: Number(data.purchase_price),
        selling_price: Number(data.selling_price),
        low_stock_alert: Number(data.low_stock_alert),
        unit: data.unit.trim() || 'pcs',
        description: data.description?.trim() || null,
        description_ar: data.description_ar?.trim() || null,
        is_available: data.is_available,
        is_active: data.is_active,
      }

      if (product) {
        const { data: updated, error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', product.id)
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
          .from('products')
          .insert({
            store_id: storeId,
            quantity: Number(data.quantity),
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
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Package size={18} />
            </div>
            <h2 className="text-lg font-bold text-gray-900">
              {product ? t('products.edit_title') : t('products.create_title')}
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
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          {/* Libellés bilingues */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name')} <span className="text-red-500">*</span>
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

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name_fr')}
              </label>
              <input
                type="text"
                dir="ltr"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('name_fr')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name_ar')}
              </label>
              <input
                type="text"
                dir="rtl"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('name_ar')}
              />
            </div>
          </div>

          {/* Catégorie + Barcode + SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.category')}
              </label>
              <select
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('category_id')}
              >
                <option value="">{t('products.field.no_category')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedCategoryName(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.barcode')}
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="619..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('barcode')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.sku')}
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="PRD-001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('sku')}
              />
            </div>
          </div>

          {/* Prix TND + Stock + Seuil + Unité */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.purchase_price')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('purchase_price', { valueAsNumber: true })}
              />
              {errors.purchase_price && (
                <p className="mt-1 text-xs text-red-600">{errors.purchase_price.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.selling_price')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('selling_price', { valueAsNumber: true })}
              />
              {errors.selling_price && (
                <p className="mt-1 text-xs text-red-600">{errors.selling_price.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {product ? t('products.field.current_qty') : t('products.field.quantity')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                disabled={Boolean(product)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none disabled:bg-gray-100 disabled:text-gray-500"
                {...register('quantity', { valueAsNumber: true })}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.low_stock_alert')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('low_stock_alert', { valueAsNumber: true })}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.unit')}
              </label>
              <select
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('unit')}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {product && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-2">
              {t('products.qty_edit_hint')}
            </p>
          )}

          {/* Descriptions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.description')}
              </label>
              <textarea
                rows={2}
                dir="ltr"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('description')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.description_ar')}
              </label>
              <textarea
                rows={2}
                dir="rtl"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('description_ar')}
              />
            </div>
          </div>

          {/* Options */}
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                {...register('is_available')}
              />
              <span>{t('products.field.is_available')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                {...register('is_active')}
              />
              <span>{t('products.field.is_active')}</span>
            </label>
          </div>

          {serverError && (
            <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
              {serverError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {isSubmitting && <Loader2 size={16} className="animate-spin" />}
              <span>{t('common.save')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
