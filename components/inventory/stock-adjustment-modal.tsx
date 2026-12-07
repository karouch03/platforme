'use client'
// components/inventory/stock-adjustment-modal.tsx
// Modale d'ajustement manuel du stock via RPC atomique adjust_stock_manual
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, Loader2, ArrowUpCircle, ArrowDownCircle, SlidersHorizontal } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  createStockAdjustmentSchema,
  type StockAdjustmentInput,
} from '@/lib/validations/inventory'
import { getLocalizedProductName } from '@/lib/utils/product-helpers'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Product, StockMovement } from '@/types/database'

interface StockAdjustmentModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  products: Product[]
  initialProductId?: string | null
  onAdjusted: (updatedProduct: Product, newMovement: StockMovement | null) => void
}

export function StockAdjustmentModal({
  open,
  onClose,
  storeId,
  products,
  initialProductId,
  onAdjusted,
}: StockAdjustmentModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createStockAdjustmentSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<StockAdjustmentInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      product_id: initialProductId ?? '',
      direction: 'in',
      quantity: 1,
      note: '',
    },
  })

  useEffect(() => {
    if (!open) return
    setServerError(null)
    reset({
      product_id: initialProductId ?? '',
      direction: 'in',
      quantity: 1,
      note: '',
    })
  }, [open, initialProductId, reset])

  const selectedProductId = watch('product_id')
  const direction = watch('direction')
  const qty = watch('quantity')

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  )

  const currentQty = selectedProduct ? Number(selectedProduct.quantity) : 0
  const numericQty = Number.isFinite(qty) && qty > 0 ? Number(qty) : 0
  const delta = direction === 'in' ? numericQty : -numericQty
  const projectedQty = currentQty + delta

  if (!open) return null

  async function onSubmit(data: StockAdjustmentInput) {
    setServerError(null)
    const signedQuantity =
      data.direction === 'in' ? Number(data.quantity) : -Number(data.quantity)

    try {
      const { error: rpcError } = await supabase.rpc('adjust_stock_manual', {
        p_store_id: storeId,
        p_product_id: data.product_id,
        p_quantity: signedQuantity,
        p_note: data.note.trim(),
      })

      if (rpcError) {
        setServerError(rpcError.message)
        return
      }

      const [{ data: updatedProd }, { data: latestMvt }] = await Promise.all([
        supabase
          .from('products')
          .select('*')
          .eq('id', data.product_id)
          .eq('store_id', storeId)
          .single(),
        supabase
          .from('stock_movements')
          .select('*')
          .eq('store_id', storeId)
          .eq('product_id', data.product_id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      if (updatedProd) {
        onAdjusted(updatedProd, latestMvt ?? null)
      }
      onClose()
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
              <SlidersHorizontal size={18} />
            </div>
            <h2 className="text-lg font-bold text-gray-900">{t('inventory.adjust.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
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
          className="p-6 space-y-5"
        >
          {/* Produit */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('inventory.adjust.product')} <span className="text-red-500">*</span>
            </label>
            <select
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.product_id ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('product_id')}
            >
              <option value="">{t('inventory.adjust.select_product')}</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {getLocalizedProductName(p, lang)} ({Number(p.quantity)} {p.unit})
                </option>
              ))}
            </select>
            {errors.product_id && (
              <p className="mt-1 text-xs text-red-600">{errors.product_id.message}</p>
            )}
          </div>

          {/* Direction */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('inventory.adjust.direction')}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setValue('direction', 'in')}
                className={cn(
                  'flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-2 text-sm font-medium transition-all',
                  direction === 'in'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                )}
              >
                <ArrowUpCircle size={16} />
                <span>{t('inventory.adjust.in')}</span>
              </button>

              <button
                type="button"
                onClick={() => setValue('direction', 'out')}
                className={cn(
                  'flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-2 text-sm font-medium transition-all',
                  direction === 'out'
                    ? 'border-red-500 bg-red-50 text-red-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                )}
              >
                <ArrowDownCircle size={16} />
                <span>{t('inventory.adjust.out')}</span>
              </button>
            </div>
          </div>

          {/* Quantité */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('inventory.adjust.quantity')} <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              dir="ltr"
              className={cn(
                'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.quantity ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('quantity', { valueAsNumber: true })}
            />
            {errors.quantity && (
              <p className="mt-1 text-xs text-red-600">{errors.quantity.message}</p>
            )}
          </div>

          {/* Aperçu avant / après */}
          {selectedProduct && (
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-gray-50 border border-gray-100 text-sm">
              <span className="text-gray-500">{t('inventory.adjust.preview')}</span>
              <div className="font-semibold flex items-center gap-2">
                <span className="text-gray-600">
                  {currentQty} {selectedProduct.unit}
                </span>
                <span className="text-gray-400">→</span>
                <span className={projectedQty < 0 ? 'text-red-600' : 'text-indigo-600'}>
                  {projectedQty} {selectedProduct.unit}
                </span>
              </div>
            </div>
          )}

          {/* Motif */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('inventory.adjust.note')} <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              placeholder={t('inventory.adjust.note_placeholder')}
              className={cn(
                'w-full px-3.5 py-2 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.note ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('note')}
            />
            {errors.note && <p className="mt-1 text-xs text-red-600">{errors.note.message}</p>}
          </div>

          {serverError && (
            <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
              {serverError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (Boolean(selectedProduct) && projectedQty < 0)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50"
            >
              {isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>{t('inventory.adjust.submit')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
