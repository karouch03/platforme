'use client'
// components/suppliers/supplier-details-modal.tsx
// Fiche fournisseur : solde TND, factures d'achat, paiements et règlement rapide
import { useCallback, useEffect, useState } from 'react'
import { CreditCard, FileText, Loader2, Mail, MapPin, Phone, Truck, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type {
  PaymentMethod,
  PaymentStatus,
  PurchaseInvoice,
  Supplier,
  SupplierPayment,
} from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface SupplierDetailsModalProps {
  supplier: Supplier | null
  storeId: string
  canWrite: boolean
  onClose: () => void
  onPaymentRecorded: (updatedSupplier: Supplier) => void
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'check', 'card', 'other']

export function SupplierDetailsModal({
  supplier,
  storeId,
  canWrite,
  onClose,
  onPaymentRecorded,
}: SupplierDetailsModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [loaded, setLoaded] = useState<{
    supplierId: string
    invoices: PurchaseInvoice[]
    payments: SupplierPayment[]
    error: string | null
  } | null>(null)

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash')
  const [payRef, setPayRef] = useState('')
  const [paySubmitting, setPaySubmitting] = useState(false)
  const [payFeedback, setPayFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const fetchSupplierHistory = useCallback(
    async (supplierId: string) => {
      const [{ data: invData, error: invErr }, { data: payData, error: payErr }] =
        await Promise.all([
          supabase
            .from('purchase_invoices')
            .select('*')
            .eq('store_id', storeId)
            .eq('supplier_id', supplierId)
            .order('invoice_date', { ascending: false })
            .limit(50),
          supabase
            .from('supplier_payments')
            .select('*')
            .eq('store_id', storeId)
            .eq('supplier_id', supplierId)
            .order('payment_date', { ascending: false })
            .limit(50),
        ])

      return {
        supplierId,
        invoices: (invData ?? []) as PurchaseInvoice[],
        payments: (payData ?? []) as SupplierPayment[],
        error: invErr?.message || payErr?.message || null,
      }
    },
    [storeId, supabase]
  )

  useEffect(() => {
    if (!supplier) return
    let cancelled = false
    const targetId = supplier.id

    void fetchSupplierHistory(targetId).then((res) => {
      if (!cancelled) setLoaded(res)
    })

    return () => {
      cancelled = true
    }
  }, [supplier, fetchSupplierHistory])

  function handleClose() {
    setPayAmount('')
    setPayRef('')
    setPayFeedback(null)
    onClose()
  }

  if (!supplier) return null

  const isLoading = !loaded || loaded.supplierId !== supplier.id
  const invoices = loaded && loaded.supplierId === supplier.id ? loaded.invoices : []
  const payments = loaded && loaded.supplierId === supplier.id ? loaded.payments : []
  const loadError = loaded && loaded.supplierId === supplier.id ? loaded.error : null
  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault()
    if (!supplier || !canWrite) return
    const amountNum = Number(payAmount)
    if (!Number.isFinite(amountNum) || amountNum <= 0) return

    setPaySubmitting(true)
    setPayFeedback(null)

    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('record_supplier_payment', {
        p_store_id: storeId,
        p_supplier_id: supplier.id,
        p_amount: amountNum,
        p_method: payMethod,
        p_date: new Date().toISOString().slice(0, 10),
        p_reference: payRef.trim() || null,
        p_invoice_ids: null,
      })

      if (rpcErr) {
        setPayFeedback({ type: 'err', text: rpcErr.message })
        return
      }

      const parsed = rpcRes as { success?: boolean; error?: string } | null
      if (!parsed?.success) {
        setPayFeedback({ type: 'err', text: parsed?.error || t('common.error') })
        return
      }

      const [{ data: updatedSupplier }, history] = await Promise.all([
        supabase
          .from('suppliers')
          .select('*')
          .eq('id', supplier.id)
          .eq('store_id', storeId)
          .single(),
        fetchSupplierHistory(supplier.id),
      ])

      setLoaded(history)
      setPayAmount('')
      setPayRef('')
      setPayFeedback({ type: 'ok', text: t('suppliers.payment_saved') })

      if (updatedSupplier) {
        onPaymentRecorded(updatedSupplier as Supplier)
      }
    } finally {
      setPaySubmitting(false)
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
              <Truck size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {t('suppliers.details_title')} — {supplier.name}
              </h2>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5 flex-wrap">
                {supplier.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone size={12} />
                    {supplier.phone}
                  </span>
                )}
                {supplier.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail size={12} />
                    {supplier.email}
                  </span>
                )}
                {supplier.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} />
                    {supplier.address}
                  </span>
                )}
                {supplier.tax_number && (
                  <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">
                    MF: {supplier.tax_number}
                  </span>
                )}
              </div>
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

        {/* Corps */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Soldes fournisseur */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-gray-50 p-3.5">
              <p className="text-xs text-gray-500">{t('suppliers.col.purchases')}</p>
              <p className="mt-1 text-base font-bold text-gray-900 tabular-nums">
                {formatTND(Number(supplier.total_purchases), lang)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3.5">
              <p className="text-xs text-emerald-700">{t('suppliers.col.paid')}</p>
              <p className="mt-1 text-base font-bold text-emerald-800 tabular-nums">
                {formatTND(Number(supplier.total_paid), lang)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-3.5">
              <p className="text-xs text-rose-700">{t('suppliers.col.balance')}</p>
              <p className="mt-1 text-base font-bold text-rose-700 tabular-nums">
                {formatTND(Number(supplier.balance_due), lang)}
              </p>
            </div>
          </div>

          {/* Enregistrement rapide d'un paiement fournisseur */}
          {canWrite && Number(supplier.balance_due) > 0 && (
            <form
              onSubmit={handleRecordPayment}
              className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-800">
                <CreditCard size={15} />
                <span>{t('suppliers.record_payment')}</span>
              </div>

              {payFeedback && (
                <div
                  className={cn(
                    'rounded-lg px-3 py-2 text-xs',
                    payFeedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  )}
                >
                  {payFeedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={t('suppliers.payment_amount')}
                  className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                  className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="submit"
                  disabled={paySubmitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {paySubmitting && <Loader2 size={14} className="animate-spin" />}
                  <span>{t('common.save')}</span>
                </button>
              </div>
            </form>
          )}

          {loadError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {loadError}
            </div>
          )}

          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin text-indigo-600" />
              <span>{t('common.loading')}</span>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Factures d'achat */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                  <FileText size={14} />
                  <span>
                    {t('suppliers.invoices_title')} ({invoices.length})
                  </span>
                </h3>
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        <th className="px-3.5 py-2.5 text-start font-semibold">
                          {t('purchases.col.number')}
                        </th>
                        <th className="px-3.5 py-2.5 text-start font-semibold">
                          {t('purchases.col.date')}
                        </th>
                        <th className="px-3.5 py-2.5 text-end font-semibold">
                          {t('purchases.col.total')}
                        </th>
                        <th className="px-3.5 py-2.5 text-end font-semibold">
                          {t('purchases.col.due')}
                        </th>
                        <th className="px-3.5 py-2.5 text-center font-semibold">
                          {t('purchases.col.status')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {invoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-xs text-gray-400">
                            {t('suppliers.no_invoices')}
                          </td>
                        </tr>
                      ) : (
                        invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-gray-900">
                              {inv.invoice_number || inv.id.slice(0, 8)}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-gray-600">
                              {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                                new Date(inv.invoice_date)
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-end font-semibold tabular-nums text-gray-900">
                              {formatTND(Number(inv.total_amount), lang)}
                            </td>
                            <td className="px-3.5 py-2.5 text-end tabular-nums text-rose-600">
                              {formatTND(Number(inv.amount_due), lang)}
                            </td>
                            <td className="px-3.5 py-2.5 text-center">
                              <span
                                className={cn(
                                  'inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border',
                                  STATUS_STYLES[inv.payment_status]
                                )}
                              >
                                {t(`payment.status.${inv.payment_status}` as TranslationKey)}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Paiements enregistrés */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  {t('suppliers.payments_title')} ({payments.length})
                </h3>
                {payments.length === 0 ? (
                  <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-3">
                    {t('suppliers.no_payments')}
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
                            {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                              new Date(p.payment_date)
                            )}
                          </span>
                          {p.reference && (
                            <span className="text-gray-500 ms-2 font-mono">({p.reference})</span>
                          )}
                        </div>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {formatTND(Number(p.amount), lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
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
