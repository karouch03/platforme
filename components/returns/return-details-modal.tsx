'use client'
// components/returns/return-details-modal.tsx
// Reçu / Avoir de retour imprimable
import { useEffect, useState } from 'react'
import { Loader2, Printer, RotateCcw, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND } from '@/lib/utils'
import type { ReceiptStoreInfo } from '@/components/pos/pos-receipt-modal'
import type { SaleReturn } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface ReturnItemDisplay {
  id: string
  product_name: string
  quantity: number
  unit_price: number
  subtotal: number
}

interface ReturnDetailsModalProps {
  saleReturn: SaleReturn | null
  storeId: string
  store: ReceiptStoreInfo
  saleNumber: string
  customerName: string | null
  onClose: () => void
}

export function ReturnDetailsModal({
  saleReturn,
  storeId,
  store,
  saleNumber,
  customerName,
  onClose,
}: ReturnDetailsModalProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()

  const [loaded, setLoaded] = useState<{
    returnId: string
    items: ReturnItemDisplay[]
    error: string | null
  } | null>(null)

  useEffect(() => {
    if (!saleReturn) return
    let cancelled = false
    const targetReturnId = saleReturn.id

    async function loadItems() {
      const { data, error } = await supabase
        .from('sale_return_items')
        .select('id, quantity, unit_price, subtotal, products(name, name_ar, name_fr)')
        .eq('store_id', storeId)
        .eq('return_id', targetReturnId)

      if (cancelled) return

      const mapped: ReturnItemDisplay[] = (data ?? []).map((row) => {
        const prod = row.products as unknown as {
          name: string
          name_ar: string | null
          name_fr: string | null
        } | null
        const prodName = prod
          ? isRTL
            ? prod.name_ar || prod.name
            : prod.name_fr || prod.name
          : '—'
        return {
          id: row.id,
          product_name: prodName,
          quantity: Number(row.quantity),
          unit_price: Number(row.unit_price),
          subtotal: Number(row.subtotal),
        }
      })

      setLoaded({
        returnId: targetReturnId,
        items: mapped,
        error: error?.message || null,
      })
    }

    void loadItems()
    return () => {
      cancelled = true
    }
  }, [saleReturn, storeId, supabase, isRTL])

  if (!saleReturn) return null

  const isLoading = !loaded || loaded.returnId !== saleReturn.id
  const items = loaded && loaded.returnId === saleReturn.id ? loaded.items : []
  const loadError = loaded && loaded.returnId === saleReturn.id ? loaded.error : null

  const storeName = isRTL ? store.name_ar || store.name : store.name
  const storeAddress = isRTL ? store.address_ar || store.address : store.address
  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs print:bg-white print:p-0"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden print:shadow-none print:border-0 print:max-w-full">
        {/* En-tête (masquée à l'impression) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 print:hidden">
          <div className="flex items-center gap-2 text-amber-700">
            <RotateCcw size={19} />
            <span className="font-bold text-sm">{t('returns.details_title')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Zone imprimable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="text-center border-b border-dashed border-gray-300 pb-4">
            <h3 className="text-lg font-bold text-gray-900">{storeName}</h3>
            {storeAddress && (
              <p className="text-xs text-gray-500 mt-0.5">
                {storeAddress}
                {store.city ? ` - ${store.city}` : ''}
              </p>
            )}
            {store.phone && (
              <p className="text-xs text-gray-500 font-mono" dir="ltr">
                {store.phone}
              </p>
            )}
            {store.tax_number && (
              <p className="text-[11px] text-gray-400 font-mono">MF: {store.tax_number}</p>
            )}
            <p className="mt-2 inline-block px-3 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200">
              {t('returns.details_title')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-gray-400">{t('returns.col.number')}: </span>
              <span className="font-mono font-semibold text-gray-900">
                {saleReturn.return_number}
              </span>
            </div>
            <div className="text-end">
              <span className="text-gray-400">{t('returns.col.date')}: </span>
              <span className="text-gray-800">
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(saleReturn.created_at))}
              </span>
            </div>
            <div>
              <span className="text-gray-400">{t('returns.col.sale_number')}: </span>
              <span className="font-mono font-semibold text-gray-800">{saleNumber}</span>
            </div>
            <div className="text-end">
              <span className="text-gray-400">{t('returns.col.customer')}: </span>
              <span className="font-medium text-gray-800">
                {customerName || t('pos.customer.walk_in')}
              </span>
            </div>
            {saleReturn.reason && (
              <div className="col-span-2">
                <span className="text-gray-400">{t('returns.col.reason')}: </span>
                <span className="text-gray-800">{saleReturn.reason}</span>
              </div>
            )}
          </div>

          {loadError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {loadError}
            </div>
          )}

          {isLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 size={16} className="animate-spin text-indigo-600" />
              <span>{t('common.loading')}</span>
            </div>
          ) : (
            <div className="border-t border-b border-dashed border-gray-300 py-3">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100">
                    <th className="py-1.5 text-start font-semibold">
                      {t('products.col.product')}
                    </th>
                    <th className="py-1.5 text-center font-semibold">{t('sales.col.qty')}</th>
                    <th className="py-1.5 text-end font-semibold">
                      {t('sales.col.unit_price')}
                    </th>
                    <th className="py-1.5 text-end font-semibold">
                      {t('sales.col.line_total')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 font-medium text-gray-900">{item.product_name}</td>
                      <td className="py-2 text-center tabular-nums text-gray-700">
                        {item.quantity}
                      </td>
                      <td className="py-2 text-end tabular-nums text-gray-700">
                        {formatTND(item.unit_price, lang)}
                      </td>
                      <td className="py-2 text-end font-semibold tabular-nums text-gray-900">
                        {formatTND(item.subtotal, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between font-bold text-base text-gray-900">
              <span>{t('returns.col.total')}</span>
              <span className="tabular-nums text-amber-700">
                {formatTND(Number(saleReturn.total_amount), lang)}
              </span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>{t('returns.col.refund_method')}</span>
              <span className="font-semibold">
                {t(`payment.method.${saleReturn.refund_method}` as TranslationKey)}
              </span>
            </div>
            {saleReturn.notes && (
              <p className="text-gray-500 pt-1 border-t border-gray-100">{saleReturn.notes}</p>
            )}
          </div>
        </div>

        {/* Pied */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-gray-100 bg-gray-50/70 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50"
          >
            {t('common.close')}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
          >
            <Printer size={16} />
            <span>{t('returns.print_receipt')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
