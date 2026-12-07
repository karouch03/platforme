'use client'
// components/purchases/purchase-form-modal.tsx
// Modale de création d'une facture d'achat avec réception stock (RPC validate_purchase_invoice)
import { useMemo, useState } from 'react'
import { Loader2, Plus, Receipt, Search, Trash2, UserPlus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { SupplierFormModal } from '@/components/suppliers/supplier-form-modal'
import type {
  PaymentMethod,
  PaymentStatus,
  Product,
  PurchaseInvoice,
  Supplier,
} from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface PurchaseDraftLine {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  discountRate: number
  updateProductCost: boolean
}

interface PurchaseFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  userId: string
  suppliers: Supplier[]
  products: Product[]
  onSupplierCreated: (supplier: Supplier) => void
  onCreated: (invoice: PurchaseInvoice, wasValidated: boolean) => void
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'check', 'card', 'other']

export function PurchaseFormModal({
  open,
  onClose,
  storeId,
  userId,
  suppliers,
  products,
  onSupplierCreated,
  onCreated,
}: PurchaseFormModalProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()

  const [supplierId, setSupplierId] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState('')
  const [discountAmount, setDiscountAmount] = useState(0)
  const [taxAmount, setTaxAmount] = useState(0)
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [partialPaid, setPartialPaid] = useState('')
  const [validateNow, setValidateNow] = useState(true)
  const [notes, setNotes] = useState('')

  const [productQuery, setProductQuery] = useState('')
  const [lines, setLines] = useState<PurchaseDraftLine[]>([])
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase()
    const list = products.filter((p) => {
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_ar?.toLowerCase().includes(q) ?? false) ||
        (p.name_fr?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      )
    })
    return list.slice(0, 8)
  }, [products, productQuery])

  const subtotal = useMemo(() => {
    return lines.reduce((sum, l) => {
      const lineTotal = l.quantity * l.unitPrice * (1 - l.discountRate / 100)
      return sum + Math.max(lineTotal, 0)
    }, 0)
  }, [lines])

  const totalAmount = useMemo(() => {
    return Math.max(subtotal - Number(discountAmount || 0) + Number(taxAmount || 0), 0)
  }, [subtotal, discountAmount, taxAmount])

  const computedPaidAmount = useMemo(() => {
    if (paymentStatus === 'paid') return totalAmount
    if (paymentStatus === 'unpaid') return 0
    const parsed = Number(partialPaid)
    if (!Number.isFinite(parsed) || parsed <= 0) return 0
    return Math.min(parsed, totalAmount)
  }, [paymentStatus, totalAmount, partialPaid])

  function resetForm() {
    setSupplierId('')
    setInvoiceNumber('')
    setInvoiceDate(new Date().toISOString().slice(0, 10))
    setDueDate('')
    setDiscountAmount(0)
    setTaxAmount(0)
    setPaymentStatus('paid')
    setPaymentMethod('cash')
    setPartialPaid('')
    setValidateNow(true)
    setNotes('')
    setProductQuery('')
    setLines([])
    setErrorMsg(null)
  }

  function handleClose() {
    resetForm()
    onClose()
  }

  function addProductLine(product: Product) {
    const displayName = isRTL ? product.name_ar || product.name : product.name_fr || product.name
    setLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.productId === product.id)
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: l.quantity + 1 } : l
        )
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: displayName,
          quantity: 1,
          unitPrice: Number(product.purchase_price) || 0,
          discountRate: 0,
          updateProductCost: true,
        },
      ]
    })
    setProductQuery('')
  }

  function updateLine(index: number, patch: Partial<PurchaseDraftLine>) {
    setLines((prev) => prev.map((l, idx) => (idx === index ? { ...l, ...patch } : l)))
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (lines.length === 0) {
      setErrorMsg(t('purchases.lines_empty'))
      return
    }

    setSubmitting(true)
    setErrorMsg(null)

    try {
      const hasSupplier = Boolean(supplierId)
      // Si validation immédiate avec fournisseur, on valide à 0 puis on passe par record_supplier_payment
      // pour tracer exactement la méthode de paiement choisie (cash/card/bank_transfer/check).
      const initialPaidOnRow =
        validateNow && hasSupplier ? 0 : Number(computedPaidAmount.toFixed(3))
      const initialStatusOnRow: PaymentStatus =
        initialPaidOnRow >= totalAmount && totalAmount > 0
          ? 'paid'
          : initialPaidOnRow > 0
            ? 'partial'
            : 'unpaid'

      const { data: createdInvoice, error: invErr } = await supabase
        .from('purchase_invoices')
        .insert({
          store_id: storeId,
          supplier_id: supplierId || null,
          invoice_number: invoiceNumber.trim() || null,
          invoice_date: invoiceDate,
          due_date: dueDate || null,
          subtotal: Number(subtotal.toFixed(3)),
          discount_amount: Number((discountAmount || 0).toFixed(3)),
          tax_amount: Number((taxAmount || 0).toFixed(3)),
          total_amount: Number(totalAmount.toFixed(3)),
          amount_paid: initialPaidOnRow,
          payment_status: initialStatusOnRow,
          source: 'manual',
          notes: notes.trim() || null,
          created_by: userId,
        })
        .select('*')
        .single()

      if (invErr || !createdInvoice) {
        setErrorMsg(invErr?.message || t('common.error'))
        return
      }

      const linePayloads = lines.map((l, idx) => ({
        purchase_invoice_id: createdInvoice.id,
        store_id: storeId,
        product_id: l.productId,
        description: l.productName,
        quantity: Number(l.quantity),
        unit_price: Number(l.unitPrice),
        discount_rate: Number(l.discountRate || 0),
        update_product_cost: l.updateProductCost,
        sort_order: idx,
      }))

      const { error: linesErr } = await supabase
        .from('purchase_invoice_lines')
        .insert(linePayloads)

      if (linesErr) {
        setErrorMsg(linesErr.message)
        return
      }

      if (validateNow) {
        const { data: valRes, error: valErr } = await supabase.rpc(
          'validate_purchase_invoice',
          { p_invoice_id: createdInvoice.id }
        )

        if (valErr) {
          setErrorMsg(valErr.message)
          return
        }

        const parsedVal = valRes as { success?: boolean; error?: string } | null
        if (!parsedVal?.success) {
          setErrorMsg(parsedVal?.error || t('common.error'))
          return
        }

        if (hasSupplier && computedPaidAmount > 0) {
          const { data: payRes, error: payErr } = await supabase.rpc(
            'record_supplier_payment',
            {
              p_store_id: storeId,
              p_supplier_id: supplierId,
              p_amount: Number(computedPaidAmount.toFixed(3)),
              p_method: paymentMethod,
              p_date: invoiceDate,
              p_reference: invoiceNumber.trim() || null,
              p_invoice_ids: [createdInvoice.id],
            }
          )

          if (payErr) {
            setErrorMsg(payErr.message)
            return
          }
          const parsedPay = payRes as { success?: boolean; error?: string } | null
          if (!parsedPay?.success) {
            setErrorMsg(parsedPay?.error || t('common.error'))
            return
          }
        }
      }

      const { data: finalInvoice } = await supabase
        .from('purchase_invoices')
        .select('*')
        .eq('id', createdInvoice.id)
        .single()

      onCreated((finalInvoice ?? createdInvoice) as PurchaseInvoice, validateNow)
      handleClose()
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
        dir={dir}
      >
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Receipt size={18} />
              </div>
              <h2 className="text-base font-bold text-gray-900">
                {t('purchases.create_title')}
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

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {errorMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {errorMsg}
              </div>
            )}

            {/* Informations générales */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {t('purchases.field.supplier')}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">{t('purchases.field.no_supplier')}</option>
                    {suppliers
                      .filter((s) => s.is_active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setQuickSupplierOpen(true)}
                    className="p-2.5 rounded-xl border border-gray-200 text-indigo-600 hover:bg-indigo-50 transition-colors"
                    title={t('suppliers.add_btn')}
                  >
                    <UserPlus size={17} />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {t('purchases.field.invoice_number')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="BL-2026-001"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {t('purchases.field.invoice_date')}
                </label>
                <input
                  type="date"
                  required
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {/* Recherche & ajout de produits */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-700">
                {t('purchases.field.add_product')}
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder={t('products.search_placeholder')}
                  className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />

                {productQuery.trim().length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-gray-200 shadow-lg max-h-60 overflow-y-auto divide-y divide-gray-100">
                    {filteredProducts.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-gray-400">
                        {t('products.empty')}
                      </div>
                    ) : (
                      filteredProducts.map((p) => {
                        const label = isRTL ? p.name_ar || p.name : p.name_fr || p.name
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => addProductLine(p)}
                            className="w-full px-4 py-2.5 text-start hover:bg-indigo-50/70 flex items-center justify-between gap-3 text-sm"
                          >
                            <div>
                              <p className="font-semibold text-gray-900">{label}</p>
                              <p className="text-xs text-gray-400">
                                {p.barcode || p.sku || '—'} · {t('products.col.stock')}:{' '}
                                {Number(p.quantity)}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                              <Plus size={14} />
                              {formatTND(Number(p.purchase_price), lang)}
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Tableau des lignes d'achat */}
            <div className="rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2.5 text-start font-semibold">
                      {t('products.col.product')}
                    </th>
                    <th className="px-3 py-2.5 text-center font-semibold w-24">
                      {t('purchases.field.qty')}
                    </th>
                    <th className="px-3 py-2.5 text-end font-semibold w-32">
                      {t('purchases.field.unit_cost')}
                    </th>
                    <th className="px-3 py-2.5 text-center font-semibold w-24">
                      {t('purchases.field.discount_rate')}
                    </th>
                    <th className="px-3 py-2.5 text-center font-semibold">
                      {t('purchases.field.update_cost')}
                    </th>
                    <th className="px-3 py-2.5 text-end font-semibold">
                      {t('sales.col.line_total')}
                    </th>
                    <th className="px-2 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-gray-400">
                        {t('purchases.lines_empty')}
                      </td>
                    </tr>
                  ) : (
                    lines.map((line, idx) => {
                      const lineTotal =
                        line.quantity * line.unitPrice * (1 - line.discountRate / 100)
                      return (
                        <tr key={line.productId}>
                          <td className="px-3 py-2 font-medium text-gray-900">
                            {line.productName}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              value={line.quantity}
                              onChange={(e) =>
                                updateLine(idx, {
                                  quantity: Math.max(0.001, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-center text-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={line.unitPrice}
                              onChange={(e) =>
                                updateLine(idx, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-end text-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={line.discountRate}
                              onChange={(e) =>
                                updateLine(idx, {
                                  discountRate: Math.min(
                                    100,
                                    Math.max(0, Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-center text-sm tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={line.updateProductCost}
                              onChange={(e) =>
                                updateLine(idx, { updateProductCost: e.target.checked })
                              }
                              className="w-4 h-4 rounded border-gray-300 text-indigo-600"
                            />
                          </td>
                          <td className="px-3 py-2 text-end font-semibold tabular-nums text-gray-900 whitespace-nowrap">
                            {formatTND(Math.max(lineTotal, 0), lang)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Totaux & Règlement */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3 rounded-xl bg-gray-50 p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {t('purchases.field.payment_status')}
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                    >
                      <option value="paid">{t('payment.status.paid')}</option>
                      <option value="partial">{t('payment.status.partial')}</option>
                      <option value="unpaid">{t('payment.status.unpaid')}</option>
                    </select>
                  </div>

                  {paymentStatus !== 'unpaid' && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        {t('purchases.field.payment_method')}
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {t(`payment.method.${m}` as TranslationKey)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {paymentStatus === 'partial' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {t('purchases.field.amount_paid')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      max={totalAmount}
                      value={partialPaid}
                      onChange={(e) => setPartialPaid(e.target.value)}
                      placeholder="0.000"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {t('purchases.field.due_date')}
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {t('purchases.field.notes')}
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={validateNow}
                    onChange={(e) => setValidateNow(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-indigo-600"
                  />
                  <span className="text-xs font-semibold text-indigo-800">
                    {t('purchases.field.validate_now')}
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-gray-200 p-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>{t('pos.subtotal')}</span>
                  <span className="tabular-nums font-medium">{formatTND(subtotal, lang)}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="text-gray-600 text-xs">{t('purchases.field.discount')}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-32 px-2.5 py-1 rounded-lg border border-gray-200 text-end text-sm tabular-nums"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="text-gray-600 text-xs">{t('purchases.field.tax')}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-32 px-2.5 py-1 rounded-lg border border-gray-200 text-end text-sm tabular-nums"
                  />
                </div>

                <div className="flex justify-between font-bold text-base text-gray-900 pt-2.5 border-t border-gray-100">
                  <span>{t('purchases.col.total')}</span>
                  <span className="tabular-nums text-indigo-700">
                    {formatTND(totalAmount, lang)}
                  </span>
                </div>

                <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                  <span>{t('purchases.col.paid')}</span>
                  <span className="tabular-nums">{formatTND(computedPaidAmount, lang)}</span>
                </div>

                <div className="flex justify-between text-xs text-rose-600 font-semibold">
                  <span>{t('purchases.col.due')}</span>
                  <span className="tabular-nums">
                    {formatTND(Math.max(totalAmount - computedPaidAmount, 0), lang)}
                  </span>
                </div>
              </div>
            </div>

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
                disabled={submitting || lines.length === 0}
                className={cn(
                  'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50',
                  validateNow
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                )}
              >
                {submitting && <Loader2 size={15} className="animate-spin" />}
                <span>
                  {validateNow ? t('purchases.submit_validate') : t('purchases.submit_draft')}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <SupplierFormModal
        open={quickSupplierOpen}
        onClose={() => setQuickSupplierOpen(false)}
        storeId={storeId}
        supplier={null}
        onSaved={(created) => {
          onSupplierCreated(created)
          setSupplierId(created.id)
        }}
      />
    </>
  )
}
