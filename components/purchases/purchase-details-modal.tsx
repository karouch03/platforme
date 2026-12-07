'use client'
// components/purchases/purchase-details-modal.tsx
// Détails d'une facture d'achat, validation stock (purchase_in) et mise à jour du paiement
import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, CreditCard, Loader2, PackageCheck, Receipt, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type {
  PaymentMethod,
  PaymentStatus,
  PurchaseInvoice,
  PurchaseInvoiceLine,
} from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface AppliedPaymentRow {
  id: string
  amount_applied: number
  payment_method: PaymentMethod
  payment_date: string
  reference: string | null
}

interface PurchaseDetailsModalProps {
  invoice: PurchaseInvoice | null
  storeId: string
  supplierName: string | null
  canManage: boolean
  onClose: () => void
  onUpdated: (updatedInvoice: PurchaseInvoice, message: string) => void
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'check', 'card', 'other']

export function PurchaseDetailsModal({
  invoice,
  storeId,
  supplierName,
  canManage,
  onClose,
  onUpdated,
}: PurchaseDetailsModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [loaded, setLoaded] = useState<{
    invoiceId: string
    lines: PurchaseInvoiceLine[]
    payments: AppliedPaymentRow[]
    error: string | null
  } | null>(null)

  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash')
  const [payRef, setPayRef] = useState('')

  const loadDetails = useCallback(
    async (invoiceId: string) => {
      const [{ data: linesData, error: linesErr }, { data: payLinesData, error: payErr }] =
        await Promise.all([
          supabase
            .from('purchase_invoice_lines')
            .select('*')
            .eq('store_id', storeId)
            .eq('purchase_invoice_id', invoiceId)
            .order('sort_order', { ascending: true }),
          supabase
            .from('supplier_payment_lines')
            .select(
              'id, amount_applied, supplier_payments!inner(payment_method, payment_date, reference)'
            )
            .eq('purchase_invoice_id', invoiceId),
        ])

      const mappedPayments: AppliedPaymentRow[] = (payLinesData ?? []).map((row) => {
        const sp = row.supplier_payments as unknown as {
          payment_method: PaymentMethod
          payment_date: string
          reference: string | null
        }
        return {
          id: row.id,
          amount_applied: Number(row.amount_applied),
          payment_method: sp?.payment_method ?? 'cash',
          payment_date: sp?.payment_date ?? '',
          reference: sp?.reference ?? null,
        }
      })

      return {
        invoiceId,
        lines: (linesData ?? []) as PurchaseInvoiceLine[],
        payments: mappedPayments,
        error: linesErr?.message || payErr?.message || null,
      }
    },
    [storeId, supabase]
  )

  useEffect(() => {
    if (!invoice) return
    let cancelled = false
    const targetId = invoice.id

    void loadDetails(targetId).then((res) => {
      if (!cancelled) setLoaded(res)
    })

    return () => {
      cancelled = true
    }
  }, [invoice, loadDetails])

  function handleClose() {
    setActionError(null)
    setPayAmount('')
    setPayRef('')
    onClose()
  }

  if (!invoice) return null

  const isLoading = !loaded || loaded.invoiceId !== invoice.id
  const lines = loaded && loaded.invoiceId === invoice.id ? loaded.lines : []
  const payments = loaded && loaded.invoiceId === invoice.id ? loaded.payments : []
  const loadError = loaded && loaded.invoiceId === invoice.id ? loaded.error : null
  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  async function refreshInvoiceAndNotify(message: string) {
    if (!invoice) return
    const [{ data: updated }, details] = await Promise.all([
      supabase.from('purchase_invoices').select('*').eq('id', invoice.id).single(),
      loadDetails(invoice.id),
    ])
    setLoaded(details)
    if (updated) {
      onUpdated(updated as PurchaseInvoice, message)
    }
  }

  async function handleValidateStock() {
    if (!invoice || !canManage || invoice.is_validated) return
    setActionBusy(true)
    setActionError(null)

    try {
      const { data: res, error } = await supabase.rpc('validate_purchase_invoice', {
        p_invoice_id: invoice.id,
      })

      if (error) {
        setActionError(error.message)
        return
      }
      const parsed = res as { success?: boolean; error?: string } | null
      if (!parsed?.success) {
        setActionError(parsed?.error || t('common.error'))
        return
      }

      await refreshInvoiceAndNotify(t('purchases.validated_ok'))
    } finally {
      setActionBusy(false)
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault()
    if (!invoice || !canManage) return

    const amountVal = Number(payAmount || invoice.amount_due)
    if (!Number.isFinite(amountVal) || amountVal <= 0) return

    setActionBusy(true)
    setActionError(null)

    try {
      if (invoice.is_validated) {
        if (!invoice.supplier_id) {
          setActionError(t('purchases.need_supplier_for_payment'))
          return
        }

        const { data: res, error } = await supabase.rpc('record_supplier_payment', {
          p_store_id: storeId,
          p_supplier_id: invoice.supplier_id,
          p_amount: Number(amountVal.toFixed(3)),
          p_method: payMethod,
          p_date: new Date().toISOString().slice(0, 10),
          p_reference: payRef.trim() || invoice.invoice_number || null,
          p_invoice_ids: [invoice.id],
        })

        if (error) {
          setActionError(error.message)
          return
        }
        const parsed = res as { success?: boolean; error?: string } | null
        if (!parsed?.success) {
          setActionError(parsed?.error || t('common.error'))
          return
        }
      } else {
        const nextPaid = Math.min(
          Number(invoice.amount_paid) + amountVal,
          Number(invoice.total_amount)
        )
        const nextStatus: PaymentStatus =
          nextPaid >= Number(invoice.total_amount) && Number(invoice.total_amount) > 0
            ? 'paid'
            : nextPaid > 0
              ? 'partial'
              : 'unpaid'

        const { error } = await supabase
          .from('purchase_invoices')
          .update({
            amount_paid: Number(nextPaid.toFixed(3)),
            payment_status: nextStatus,
          })
          .eq('id', invoice.id)
          .eq('store_id', storeId)

        if (error) {
          setActionError(error.message)
          return
        }
      }

      setPayAmount('')
      setPayRef('')
      await refreshInvoiceAndNotify(t('purchases.payment_updated'))
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-gray-900">
                  {t('purchases.details_title')}
                </h2>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-800">
                  {invoice.invoice_number || invoice.id.slice(0, 8)}
                </span>
                <span
                  className={cn(
                    'text-xs font-semibold px-2 py-0.5 rounded-full border',
                    STATUS_STYLES[invoice.payment_status]
                  )}
                >
                  {t(`payment.status.${invoice.payment_status}` as TranslationKey)}
                </span>
                <span
                  className={cn(
                    'text-xs font-semibold px-2 py-0.5 rounded-full border',
                    invoice.is_validated
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-gray-100 text-gray-600 border-gray-200'
                  )}
                >
                  {invoice.is_validated
                    ? t('purchases.status.validated')
                    : t('purchases.status.draft')}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
                  new Date(invoice.invoice_date)
                )}
                {' · '}
                {supplierName || t('purchases.field.no_supplier')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contenu */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {actionError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {actionError}
            </div>
          )}

          {loadError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {loadError}
            </div>
          )}

          {/* Bouton validation stock si brouillon */}
          {canManage && !invoice.is_validated && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-800">
                <PackageCheck size={18} className="shrink-0" />
                <span>{t('purchases.field.validate_now')}</span>
              </div>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleValidateStock}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 shrink-0"
              >
                {actionBusy ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                <span>{t('purchases.validate_btn')}</span>
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin text-indigo-600" />
              <span>{t('common.loading')}</span>
            </div>
          ) : (
            <>
              {/* Lignes produits */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('purchases.lines_title')} ({lines.length})
                </h3>
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        <th className="px-3.5 py-2.5 text-start font-semibold">
                          {t('products.col.product')}
                        </th>
                        <th className="px-3.5 py-2.5 text-center font-semibold">
                          {t('purchases.field.qty')}
                        </th>
                        <th className="px-3.5 py-2.5 text-end font-semibold">
                          {t('purchases.field.unit_cost')}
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
                              {line.description || '—'}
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
                  <span className="tabular-nums">{formatTND(Number(invoice.subtotal), lang)}</span>
                </div>
                {Number(invoice.discount_amount) > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>{t('purchases.field.discount')}</span>
                    <span className="tabular-nums">
                      -{formatTND(Number(invoice.discount_amount), lang)}
                    </span>
                  </div>
                )}
                {Number(invoice.tax_amount) > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>{t('purchases.field.tax')}</span>
                    <span className="tabular-nums">
                      {formatTND(Number(invoice.tax_amount), lang)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-base text-gray-900 pt-2 border-t border-gray-100">
                  <span>{t('purchases.col.total')}</span>
                  <span className="tabular-nums text-indigo-700">
                    {formatTND(Number(invoice.total_amount), lang)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700 text-xs font-semibold">
                  <span>{t('purchases.col.paid')}</span>
                  <span className="tabular-nums">
                    {formatTND(Number(invoice.amount_paid), lang)}
                  </span>
                </div>
                <div className="flex justify-between text-rose-600 text-xs font-semibold">
                  <span>{t('purchases.col.due')}</span>
                  <span className="tabular-nums">
                    {formatTND(Number(invoice.amount_due), lang)}
                  </span>
                </div>
              </div>

              {/* Formulaire règlement restant */}
              {canManage && Number(invoice.amount_due) > 0 && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-800">
                    <CreditCard size={15} />
                    <span>{t('suppliers.record_payment')}</span>
                  </div>

                  {invoice.is_validated && !invoice.supplier_id ? (
                    <p className="text-xs text-amber-700">
                      {t('purchases.need_supplier_for_payment')}
                    </p>
                  ) : (
                    <form
                      onSubmit={handleRecordPayment}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
                    >
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        max={Number(invoice.amount_due)}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder={Number(invoice.amount_due).toFixed(3)}
                        className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm tabular-nums"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                        className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {t(`payment.method.${m}` as TranslationKey)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder={t('suppliers.payment_ref')}
                        className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      />
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {actionBusy && <Loader2 size={14} className="animate-spin" />}
                        <span>{t('common.save')}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Règlements appliqués */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('purchases.payments_title')} ({payments.length})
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
                          {p.payment_date && (
                            <span className="text-gray-400 ms-2">
                              {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                                new Date(p.payment_date)
                              )}
                            </span>
                          )}
                          {p.reference && (
                            <span className="text-gray-500 ms-2 font-mono">({p.reference})</span>
                          )}
                        </div>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {formatTND(p.amount_applied, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-gray-100 bg-gray-50/70">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
