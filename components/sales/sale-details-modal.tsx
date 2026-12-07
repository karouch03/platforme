'use client'
// components/sales/sale-details-modal.tsx
// Modale de consultation des détails d'une vente (lignes vendues, paiements et réimpression ticket)
import { useEffect, useState } from 'react'
import { Loader2, Printer, Receipt, RotateCcw, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type { PaymentStatus, Sale, SaleLine, SalePayment } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface SaleDetailsModalProps {
  sale: Sale | null
  storeId: string
  customerName: string | null
  cashierName: string
  canReturn?: boolean
  onClose: () => void
  onPrintReceipt: (sale: Sale, lines: SaleLine[], payments: SalePayment[]) => void
  onCreateReturn?: (sale: Sale) => void
}

const STATUS_BADGE_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

export function SaleDetailsModal({
  sale,
  storeId,
  customerName,
  cashierName,
  canReturn = false,
  onClose,
  onPrintReceipt,
  onCreateReturn,
}: SaleDetailsModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [loaded, setLoaded] = useState<{
    saleId: string
    lines: SaleLine[]
    payments: SalePayment[]
    error: string | null
  } | null>(null)

  useEffect(() => {
    if (!sale) return
    let cancelled = false
    const targetSaleId = sale.id

    async function loadDetails() {
      const [{ data: linesData, error: linesErr }, { data: paymentsData, error: payErr }] =
        await Promise.all([
          supabase
            .from('sale_lines')
            .select('*')
            .eq('store_id', storeId)
            .eq('sale_id', targetSaleId)
            .order('sort_order', { ascending: true }),
          supabase
            .from('sale_payments')
            .select('*')
            .eq('store_id', storeId)
            .eq('sale_id', targetSaleId)
            .order('payment_date', { ascending: true }),
        ])

      if (cancelled) return

      setLoaded({
        saleId: targetSaleId,
        lines: (linesData ?? []) as SaleLine[],
        payments: (paymentsData ?? []) as SalePayment[],
        error: linesErr?.message || payErr?.message || null,
      })
    }

    void loadDetails()
    return () => {
      cancelled = true
    }
  }, [sale, storeId, supabase])

  if (!sale) return null

  const isLoading = !loaded || loaded.saleId !== sale.id
  const lines = loaded && loaded.saleId === sale.id ? loaded.lines : []
  const payments = loaded && loaded.saleId === sale.id ? loaded.payments : []
  const loadError = loaded && loaded.saleId === sale.id ? loaded.error : null

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'
  const formattedDate = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(sale.sale_date))

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-bold text-gray-900">
                  {t('sales.details_title')}
                </h2>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-800">
                  {sale.sale_number}
                </span>
                <span
                  className={cn(
                    'text-xs font-semibold px-2 py-0.5 rounded-full border',
                    STATUS_BADGE_STYLES[sale.payment_status]
                  )}
                >
                  {t(`payment.status.${sale.payment_status}` as TranslationKey)}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">{formattedDate}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contenu */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Métadonnées client / caissier */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 rounded-xl p-4 text-xs">
            <div>
              <p className="text-gray-500">{t('sales.col.customer')}</p>
              <p className="font-semibold text-gray-900 mt-0.5">
                {customerName || t('pos.customer.walk_in')}
              </p>
            </div>
            <div>
              <p className="text-gray-500">{t('pos.receipt.cashier')}</p>
              <p className="font-semibold text-gray-900 mt-0.5">{cashierName}</p>
            </div>
            {sale.notes && (
              <div className="sm:col-span-2 pt-2 border-t border-gray-200/70">
                <p className="text-gray-500">{t('pos.notes')}</p>
                <p className="text-gray-800 mt-0.5">{sale.notes}</p>
              </div>
            )}
          </div>

          {loadError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {loadError}
            </div>
          )}

          {isLoading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin text-indigo-600" />
              <span>{t('common.loading')}</span>
            </div>
          ) : (
            <>
              {/* Articles vendus */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('sales.lines_title')} ({lines.length})
                </h3>
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        <th className="px-3.5 py-2.5 text-start font-semibold">
                          {t('products.col.product')}
                        </th>
                        <th className="px-3.5 py-2.5 text-center font-semibold">
                          {t('sales.col.qty')}
                        </th>
                        <th className="px-3.5 py-2.5 text-end font-semibold">
                          {t('sales.col.unit_price')}
                        </th>
                        <th className="px-3.5 py-2.5 text-end font-semibold">
                          {t('sales.col.line_total')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {lines.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-6 text-center text-xs text-gray-400">
                            {t('common.no_data')}
                          </td>
                        </tr>
                      ) : (
                        lines.map((line) => (
                          <tr key={line.id}>
                            <td className="px-3.5 py-2.5 font-medium text-gray-900">
                              {line.description}
                            </td>
                            <td className="px-3.5 py-2.5 text-center tabular-nums text-gray-700">
                              {Number(line.quantity)}
                            </td>
                            <td className="px-3.5 py-2.5 text-end tabular-nums text-gray-700">
                              {formatTND(Number(line.unit_price), lang)}
                            </td>
                            <td className="px-3.5 py-2.5 text-end font-semibold tabular-nums text-gray-900">
                              {formatTND(Number(line.line_total), lang)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Récapitulatif financier */}
              <div className="rounded-xl border border-gray-200 p-4 space-y-2 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>{t('pos.subtotal')}</span>
                  <span className="tabular-nums">{formatTND(Number(sale.subtotal), lang)}</span>
                </div>
                {Number(sale.discount_amount) > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>{t('pos.discount')}</span>
                    <span className="tabular-nums">
                      -{formatTND(Number(sale.discount_amount), lang)}
                    </span>
                  </div>
                )}
                {Number(sale.tax_amount) > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>{t('pos.tax')}</span>
                    <span className="tabular-nums">{formatTND(Number(sale.tax_amount), lang)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-base text-gray-900 pt-2 border-t border-gray-100">
                  <span>{t('sales.col.total')}</span>
                  <span className="tabular-nums text-indigo-700">
                    {formatTND(Number(sale.total_amount), lang)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700 text-xs font-semibold">
                  <span>{t('sales.col.paid')}</span>
                  <span className="tabular-nums">{formatTND(Number(sale.amount_paid), lang)}</span>
                </div>
                {Number(sale.amount_due) > 0 && (
                  <div className="flex justify-between text-rose-600 text-xs font-semibold">
                    <span>{t('sales.col.due')}</span>
                    <span className="tabular-nums">{formatTND(Number(sale.amount_due), lang)}</span>
                  </div>
                )}
              </div>

              {/* Règlements */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('sales.payments_title')} ({payments.length})
                </h3>
                {payments.length === 0 ? (
                  <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-3">
                    {t('common.no_data')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-gray-50 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-gray-900">
                            {t(`payment.method.${p.payment_method}` as TranslationKey)}
                          </span>
                          <span className="text-gray-400 ms-2">
                            {new Intl.DateTimeFormat(locale, {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }).format(new Date(p.payment_date))}
                          </span>
                          {p.reference && (
                            <span className="text-gray-500 ms-2 font-mono">({p.reference})</span>
                          )}
                        </div>
                        <span className="font-bold text-gray-900 tabular-nums">
                          {formatTND(Number(p.amount), lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Pied de modale */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-6 py-4 border-t border-gray-100 bg-gray-50/70">
          {canReturn && onCreateReturn && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onCreateReturn(sale)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 me-auto"
            >
              <RotateCcw size={15} />
              <span>{t('returns.create_from_sale')}</span>
            </button>
          )}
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
            onClick={() => onPrintReceipt(sale, lines, payments)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
          >
            <Printer size={16} />
            <span>{t('pos.receipt.print')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
