'use client'
// components/returns/return-form-modal.tsx
// Modale de création d'un retour client (RPC atomique process_sale_return)
import { useEffect, useMemo, useState } from 'react'
import { Loader2, RotateCcw, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type { PaymentMethod, PaymentStatus, SaleReturn } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface ReturnableSaleOption {
  id: string
  sale_number: string
  sale_date: string
  customer_id: string | null
  customer_name: string | null
  total_amount: number
  payment_status: PaymentStatus
}

interface ReturnableLineRow {
  sale_item_id: string
  product_id: string
  description: string
  sold_qty: number
  already_returned: number
  returnable_qty: number
  unit_price: number
}

interface ReturnFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  initialSale: ReturnableSaleOption | null
  availableSales?: ReturnableSaleOption[]
  onCreated: (created: SaleReturn) => void
}

const DIRECT_REFUND_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'check', 'other']

export function ReturnFormModal({
  open,
  onClose,
  storeId,
  initialSale,
  availableSales = [],
  onCreated,
}: ReturnFormModalProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()

  const [pickedSaleId, setPickedSaleId] = useState('')
  const [loadedLines, setLoadedLines] = useState<{
    saleId: string
    rows: ReturnableLineRow[]
    error: string | null
  } | null>(null)
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({})
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('cash')
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const activeSaleId = initialSale ? initialSale.id : pickedSaleId
  const activeSale = useMemo(() => {
    if (initialSale) return initialSale
    return availableSales.find((s) => s.id === activeSaleId) ?? null
  }, [initialSale, availableSales, activeSaleId])

  useEffect(() => {
    if (!open || !activeSaleId) return
    let cancelled = false
    const targetSaleId = activeSaleId

    async function loadReturnableLines() {
      const { data: saleLinesData, error: slErr } = await supabase
        .from('sale_lines')
        .select('id, product_id, description, quantity, unit_price, discount_rate, line_total')
        .eq('store_id', storeId)
        .eq('sale_id', targetSaleId)
        .order('sort_order', { ascending: true })

      if (slErr || !saleLinesData) {
        if (!cancelled) {
          setLoadedLines({
            saleId: targetSaleId,
            rows: [],
            error: slErr?.message || t('common.error'),
          })
        }
        return
      }

      const lineIds = saleLinesData.map((l) => l.id)
      const { data: prevReturnsData, error: retErr } =
        lineIds.length > 0
          ? await supabase
              .from('sale_return_items')
              .select('sale_item_id, quantity')
              .eq('store_id', storeId)
              .in('sale_item_id', lineIds)
          : { data: [], error: null }

      if (cancelled) return

      const returnedByLine = new Map<string, number>()
      for (const r of prevReturnsData ?? []) {
        returnedByLine.set(
          r.sale_item_id,
          (returnedByLine.get(r.sale_item_id) ?? 0) + Number(r.quantity)
        )
      }

      const productIds = Array.from(
        new Set(saleLinesData.map((l) => l.product_id).filter((id): id is string => Boolean(id)))
      )
      const { data: prodsData } =
        productIds.length > 0
          ? await supabase
              .from('products')
              .select('id, name, name_ar, name_fr')
              .in('id', productIds)
          : { data: [] }

      if (cancelled) return

      const prodNameMap = new Map<string, string>()
      for (const p of prodsData ?? []) {
        prodNameMap.set(p.id, isRTL ? p.name_ar || p.name : p.name_fr || p.name)
      }

      const rows: ReturnableLineRow[] = saleLinesData
        .filter((l) => Boolean(l.product_id))
        .map((l) => {
          const soldQty = Number(l.quantity)
          const alreadyReturned = returnedByLine.get(l.id) ?? 0
          const returnable = Math.max(Number((soldQty - alreadyReturned).toFixed(3)), 0)
          const effUnitPrice = Number(
            (Number(l.unit_price) * (1 - Number(l.discount_rate ?? 0) / 100)).toFixed(3)
          )

          return {
            sale_item_id: l.id,
            product_id: l.product_id!,
            description:
              (l.product_id ? prodNameMap.get(l.product_id) : undefined) ||
              l.description ||
              '—',
            sold_qty: soldQty,
            already_returned: alreadyReturned,
            returnable_qty: returnable,
            unit_price: effUnitPrice,
          }
        })

      setLoadedLines({
        saleId: targetSaleId,
        rows,
        error: retErr?.message || null,
      })
    }

    void loadReturnableLines()
    return () => {
      cancelled = true
    }
  }, [open, activeSaleId, storeId, supabase, isRTL, t])

  const isLoadingLines = Boolean(
    open && activeSaleId && (!loadedLines || loadedLines.saleId !== activeSaleId)
  )
  const rows = useMemo(
    () => (loadedLines && loadedLines.saleId === activeSaleId ? loadedLines.rows : []),
    [loadedLines, activeSaleId]
  )
  const loadError = loadedLines && loadedLines.saleId === activeSaleId ? loadedLines.error : null

  const totalRefund = useMemo(() => {
    return rows.reduce((sum, r) => {
      const qty = returnQuantities[r.sale_item_id] ?? 0
      return sum + qty * r.unit_price
    }, 0)
  }, [rows, returnQuantities])

  const hasReturnableItems = rows.some((r) => r.returnable_qty > 0)

  const refundMethodOptions: PaymentMethod[] = activeSale?.customer_id
    ? ['cash', 'credit', 'card', 'bank_transfer', 'check', 'other']
    : DIRECT_REFUND_METHODS

  const effectiveRefundMethod =
    refundMethod === 'credit' && !activeSale?.customer_id ? 'cash' : refundMethod

  function handleClose() {
    setPickedSaleId('')
    setReturnQuantities({})
    setRefundMethod('cash')
    setReason('')
    setNotes('')
    setErrorMsg(null)
    onClose()
  }

  function handleSaleChange(nextSaleId: string) {
    setPickedSaleId(nextSaleId)
    setReturnQuantities({})
    setErrorMsg(null)
  }

  function handleQtyChange(line: ReturnableLineRow, raw: number) {
    const clamped = Math.max(0, Math.min(line.returnable_qty, Number.isFinite(raw) ? raw : 0))
    setReturnQuantities((prev) => ({
      ...prev,
      [line.sale_item_id]: clamped,
    }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!activeSaleId) return

    const itemsPayload = rows
      .map((r) => ({
        sale_item_id: r.sale_item_id,
        quantity: Number(returnQuantities[r.sale_item_id] ?? 0),
      }))
      .filter((i) => i.quantity > 0)

    if (itemsPayload.length === 0) {
      setErrorMsg(t('returns.select_at_least_one'))
      return
    }

    setSubmitting(true)
    setErrorMsg(null)

    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('process_sale_return', {
        p_store_id: storeId,
        p_sale_id: activeSaleId,
        p_items: itemsPayload,
        p_refund_method: effectiveRefundMethod,
        p_reason: reason.trim() || null,
        p_notes: notes.trim() || null,
      })

      if (rpcErr) {
        setErrorMsg(rpcErr.message)
        return
      }

      const parsed = rpcRes as {
        success?: boolean
        return_id?: string
        error?: string
      } | null

      if (!parsed?.success || !parsed.return_id) {
        setErrorMsg(parsed?.error || t('common.error'))
        return
      }

      const { data: createdRow, error: fetchErr } = await supabase
        .from('sale_returns')
        .select('*')
        .eq('id', parsed.return_id)
        .single()

      if (fetchErr || !createdRow) {
        setErrorMsg(fetchErr?.message || t('common.error'))
        return
      }

      onCreated(createdRow as SaleReturn)
      handleClose()
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <RotateCcw size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">{t('returns.modal.title')}</h2>
              {activeSale && (
                <p className="text-xs text-gray-500">
                  {activeSale.sale_number} ·{' '}
                  {activeSale.customer_name || t('pos.customer.walk_in')}
                </p>
              )}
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {(errorMsg || loadError) && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {errorMsg || loadError}
            </div>
          )}

          {/* Sélecteur de vente (si ouvert depuis /returns) */}
          {!initialSale && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {t('returns.field.select_sale')} *
              </label>
              <select
                value={pickedSaleId}
                onChange={(e) => handleSaleChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">{t('returns.field.sale_placeholder')}</option>
                {availableSales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sale_number} — {s.customer_name || t('pos.customer.walk_in')} (
                    {formatTND(Number(s.total_amount), lang)}) ·{' '}
                    {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                      new Date(s.sale_date)
                    )}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Articles de la vente */}
          {activeSaleId && (
            <>
              {isLoadingLines ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-500">
                  <Loader2 size={18} className="animate-spin text-indigo-600" />
                  <span>{t('common.loading')}</span>
                </div>
              ) : (
                <>
                  {!hasReturnableItems && rows.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-800">
                      {t('returns.nothing_returnable')}
                    </div>
                  )}

                  <div className="rounded-xl border border-gray-200 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-xs text-gray-500">
                        <tr>
                          <th className="px-3.5 py-2.5 text-start font-semibold">
                            {t('products.col.product')}
                          </th>
                          <th className="px-3 py-2.5 text-center font-semibold">
                            {t('returns.col.sold_qty')}
                          </th>
                          <th className="px-3 py-2.5 text-center font-semibold">
                            {t('returns.col.already_returned')}
                          </th>
                          <th className="px-3 py-2.5 text-center font-semibold">
                            {t('returns.col.returnable')}
                          </th>
                          <th className="px-3 py-2.5 text-center font-semibold w-28">
                            {t('returns.col.return_qty')}
                          </th>
                          <th className="px-3.5 py-2.5 text-end font-semibold">
                            {t('returns.col.refund_line')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {rows.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-xs text-gray-400">
                              {t('common.no_data')}
                            </td>
                          </tr>
                        ) : (
                          rows.map((line) => {
                            const qty = returnQuantities[line.sale_item_id] ?? 0
                            const lineSubtotal = qty * line.unit_price

                            return (
                              <tr
                                key={line.sale_item_id}
                                className={cn(line.returnable_qty === 0 && 'opacity-50 bg-gray-50/60')}
                              >
                                <td className="px-3.5 py-2.5">
                                  <p className="font-medium text-gray-900">{line.description}</p>
                                  <p className="text-xs text-gray-400 tabular-nums">
                                    {formatTND(line.unit_price, lang)}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5 text-center tabular-nums text-gray-700">
                                  {line.sold_qty}
                                </td>
                                <td className="px-3 py-2.5 text-center tabular-nums text-gray-500">
                                  {line.already_returned}
                                </td>
                                <td className="px-3 py-2.5 text-center tabular-nums font-semibold text-indigo-700">
                                  {line.returnable_qty}
                                </td>
                                <td className="px-3 py-2.5 text-center">
                                  <input
                                    type="number"
                                    min="0"
                                    max={line.returnable_qty}
                                    step="any"
                                    disabled={line.returnable_qty <= 0}
                                    value={qty}
                                    onChange={(e) =>
                                      handleQtyChange(line, Number(e.target.value))
                                    }
                                    className="w-24 px-2 py-1.5 rounded-lg border border-gray-200 text-center text-sm tabular-nums disabled:bg-gray-100"
                                  />
                                </td>
                                <td className="px-3.5 py-2.5 text-end font-semibold tabular-nums text-gray-900 whitespace-nowrap">
                                  {formatTND(lineSubtotal, lang)}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mode de remboursement, motif et total */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 rounded-xl p-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        {t('returns.field.refund_method')}
                      </label>
                      <select
                        value={effectiveRefundMethod}
                        onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      >
                        {refundMethodOptions.map((m) => (
                          <option key={m} value={m}>
                            {t(`payment.method.${m}` as TranslationKey)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        {t('returns.field.reason')}
                      </label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={t('returns.field.reason_placeholder')}
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        {t('returns.field.notes')}
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3 rounded-xl border border-amber-200 bg-amber-50/70">
                    <span className="text-sm font-bold text-gray-800">
                      {t('returns.col.total')}
                    </span>
                    <span className="text-lg font-extrabold text-amber-800 tabular-nums">
                      {formatTND(totalRefund, lang)}
                    </span>
                  </div>
                </>
              )}
            </>
          )}

          {/* Pied */}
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
              disabled={submitting || isLoadingLines || totalRefund <= 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50"
            >
              {submitting && <Loader2 size={15} className="animate-spin" />}
              <span>{t('returns.add_btn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
