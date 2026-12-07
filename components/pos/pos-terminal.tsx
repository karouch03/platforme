'use client'
// components/pos/pos-terminal.tsx
// Terminal de caisse (POS) bilingue AR/FR, devise TND, connecté à process_sale RPC
import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CreditCard,
  Banknote,
  Building2,
  FileCheck2,
  Clock,
  Package,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND, cn } from '@/lib/utils'
import { getLocalizedProductName, getLocalizedCategoryName } from '@/lib/utils/product-helpers'
import { CustomerFormModal } from '@/components/customers/customer-form-modal'
import {
  PosReceiptModal,
  type PosReceiptData,
  type ReceiptStoreInfo,
} from '@/components/pos/pos-receipt-modal'
import type { Category, Customer, PaymentMethod, PaymentStatus, Product } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface CartItem {
  product: Product
  quantity: number
}

interface PosTerminalProps {
  storeId: string
  cashierName: string
  storeInfo: ReceiptStoreInfo
  taxEnabled: boolean
  taxRate: number
  initialProducts: Product[]
  initialCategories: Category[]
  initialCustomers: Customer[]
}

const CASH_METHODS: { value: PaymentMethod; icon: React.ReactNode }[] = [
  { value: 'cash', icon: <Banknote size={15} /> },
  { value: 'card', icon: <CreditCard size={15} /> },
  { value: 'bank_transfer', icon: <Building2 size={15} /> },
  { value: 'check', icon: <FileCheck2 size={15} /> },
]

export function PosTerminal({
  storeId,
  cashierName,
  storeInfo,
  taxEnabled,
  taxRate,
  initialProducts,
  initialCategories,
  initialCustomers,
}: PosTerminalProps) {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [products, setProducts] = useState<Product[]>(initialProducts)
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers)
  const [cart, setCart] = useState<CartItem[]>([])

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  const [customerId, setCustomerId] = useState<string>('')
  const [discountInput, setDiscountInput] = useState<string>('0')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [partialPaidInput, setPartialPaidInput] = useState<string>('')
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('')
  const [notes, setNotes] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false)
  const [receipt, setReceipt] = useState<PosReceiptData | null>(null)

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_ar?.toLowerCase().includes(q) ?? false) ||
        (p.name_fr?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [products, search, categoryFilter])

  const cartMap = useMemo(
    () => new Map(cart.map((c) => [c.product.id, c.quantity])),
    [cart]
  )

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + item.quantity * Number(item.product.selling_price),
        0
      ),
    [cart]
  )

  const discount = Math.max(0, Math.min(subtotal, Number(discountInput) || 0))
  const taxableBase = Math.max(0, subtotal - discount)
  const tax = taxEnabled && taxRate > 0 ? Number(((taxableBase * taxRate) / 100).toFixed(3)) : 0
  const total = Number((taxableBase + tax).toFixed(3))

  const partialPaid =
    paymentStatus === 'partial'
      ? Math.max(0, Math.min(total, Number(partialPaidInput) || 0))
      : paymentStatus === 'paid'
      ? total
      : 0

  const amountDue = Number(Math.max(0, total - partialPaid).toFixed(3))
  const cashReceived = Number(cashReceivedInput) || 0
  const changeDue =
    paymentStatus === 'paid' && paymentMethod === 'cash' && cashReceived > total
      ? Number((cashReceived - total).toFixed(3))
      : 0

  function addToCart(product: Product) {
    setErrorMsg(null)
    const available = Number(product.quantity)
    if (available <= 0) return

    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id)
      if (existing) {
        if (existing.quantity + 1 > available) {
          setErrorMsg(`${getLocalizedProductName(product, lang)} — ${t('pos.stock_limit')}`)
          return prev
        }
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        )
      }
      return [...prev, { product, quantity: 1 }]
    })
  }

  function updateItemQuantity(productId: string, nextQty: number) {
    setErrorMsg(null)
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId))
      return
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item
        const maxQty = Number(item.product.quantity)
        if (nextQty > maxQty) {
          setErrorMsg(`${getLocalizedProductName(item.product, lang)} — ${t('pos.stock_limit')}`)
          return { ...item, quantity: maxQty }
        }
        return { ...item, quantity: nextQty }
      })
    )
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    const q = search.trim().toLowerCase()
    if (!q) return

    const exactMatch = products.find(
      (p) =>
        p.barcode?.toLowerCase() === q ||
        p.sku?.toLowerCase() === q
    )
    if (exactMatch) {
      e.preventDefault()
      addToCart(exactMatch)
      setSearch('')
    } else if (filteredProducts.length === 1) {
      e.preventDefault()
      addToCart(filteredProducts[0])
      setSearch('')
    }
  }

  async function handleCheckout() {
    if (cart.length === 0 || submitting) return
    setErrorMsg(null)

    if ((paymentStatus === 'partial' || paymentStatus === 'unpaid') && !customerId) {
      setErrorMsg(t('pos.customer.required_credit'))
      return
    }

    if (paymentStatus === 'partial' && (partialPaid <= 0 || partialPaid >= total)) {
      setErrorMsg(t('pos.customer.required_credit'))
      return
    }

    setSubmitting(true)
    try {
      const pLines = cart.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
        unit_price: Number(item.product.selling_price),
        unit_cost: Number(item.product.purchase_price),
        discount_rate: 0,
      }))

      const pPayments =
        paymentStatus === 'paid'
          ? [{ payment_method: paymentMethod, amount: total }]
          : paymentStatus === 'partial'
          ? [
              { payment_method: paymentMethod, amount: partialPaid },
              { payment_method: 'credit' as PaymentMethod, amount: amountDue },
            ]
          : [{ payment_method: 'credit' as PaymentMethod, amount: total }]

      const { data: rpcRes, error: rpcErr } = await supabase.rpc('process_sale', {
        p_store_id: storeId,
        p_customer_id: customerId || null,
        p_lines: pLines,
        p_payments: pPayments,
        p_discount: discount,
        p_tax: tax,
        p_notes: notes.trim() || null,
      })

      if (rpcErr) {
        setErrorMsg(rpcErr.message)
        return
      }

      const result = rpcRes as {
        success?: boolean
        error?: string
        sale_id?: string
        sale_number?: string
        total?: number
        amount_paid?: number
        amount_due?: number
      } | null

      if (!result || result.success === false) {
        setErrorMsg(result?.error ?? t('common.error'))
        return
      }

      const selectedCustomer = customers.find((c) => c.id === customerId) ?? null

      // Préparer le ticket récapitulatif
      setReceipt({
        saleId: result.sale_id ?? '',
        saleNumber: result.sale_number ?? '—',
        saleDate: new Date().toISOString(),
        customerName: selectedCustomer?.name ?? null,
        cashierName,
        items: cart.map((i) => ({
          name: getLocalizedProductName(i.product, lang),
          quantity: i.quantity,
          unit: i.product.unit,
          unitPrice: Number(i.product.selling_price),
          lineTotal: i.quantity * Number(i.product.selling_price),
        })),
        subtotal,
        discount,
        tax,
        total: Number(result.total ?? total),
        amountPaid: Number(result.amount_paid ?? partialPaid),
        amountDue: Number(result.amount_due ?? amountDue),
        changeDue,
        paymentMethod: paymentStatus === 'unpaid' ? 'credit' : paymentMethod,
      })

      // Déduire localement les quantités pour enchaîner immédiatement la vente suivante
      const soldMap = new Map(cart.map((c) => [c.product.id, c.quantity]))
      setProducts((prev) =>
        prev.map((p) => {
          const sold = soldMap.get(p.id)
          return sold ? { ...p, quantity: Math.max(0, Number(p.quantity) - sold) } : p
        })
      )

      // Réinitialiser le panier
      setCart([])
      setDiscountInput('0')
      setPartialPaidInput('')
      setCashReceivedInput('')
      setNotes('')
      setPaymentStatus('paid')
      setPaymentMethod('cash')
      setCustomerId('')

      router.refresh()
    } catch {
      setErrorMsg(t('common.error'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div dir={dir} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* ─── Catalogue Produits (gauche/start) ─── */}
      <div className="xl:col-span-7 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('pos.title')}</h1>
        </div>

        {/* Recherche + Filtre catégories */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search size={17} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('pos.search_placeholder')}
              autoFocus
              className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                categoryFilter === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              {t('pos.all_categories')}
            </button>
            {initialCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                  categoryFilter === cat.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                )}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: cat.color || '#6366f1' }}
                />
                <span>{getLocalizedCategoryName(cat, lang)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Grille Produits */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-400">
            {t('pos.no_products')}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredProducts.map((p) => {
              const stock = Number(p.quantity)
              const inCart = cartMap.get(p.id) ?? 0
              const out = stock <= 0
              const maxed = inCart >= stock

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={out || maxed}
                  onClick={() => addToCart(p)}
                  className={cn(
                    'text-start bg-white rounded-2xl border p-3 shadow-xs transition-all flex flex-col justify-between gap-2.5',
                    out || maxed
                      ? 'opacity-50 cursor-not-allowed border-gray-100'
                      : 'border-gray-100 hover:border-indigo-400 hover:shadow-sm active:scale-[0.98]'
                  )}
                >
                  <div className="space-y-2">
                    <div className="relative h-28 w-full rounded-xl overflow-hidden bg-gray-50 border border-gray-100 flex items-center justify-center">
                      {p.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.image_url}
                          alt={getLocalizedProductName(p, lang)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package size={28} className="text-gray-300" />
                      )}
                      {inCart > 0 && (
                        <span className="absolute top-1.5 end-1.5 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shadow-xs">
                          {inCart}
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="font-semibold text-sm text-gray-900 line-clamp-2">
                        {getLocalizedProductName(p, lang)}
                      </p>
                      {(p.barcode || p.sku) && (
                        <p className="text-[11px] text-gray-400 font-mono mt-0.5 truncate" dir="ltr">
                          {p.barcode || p.sku}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-1 pt-1 border-t border-gray-50">
                    <span className="font-bold text-indigo-600 text-sm">
                      {formatTND(Number(p.selling_price), lang)}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] font-medium px-2 py-0.5 rounded-full',
                        out
                          ? 'bg-red-100 text-red-700'
                          : stock <= Number(p.low_stock_alert)
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      )}
                    >
                      {out ? t('pos.out_of_stock') : `${stock} ${p.unit}`}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ─── Panier & Encaissement (droite/end) ─── */}
      <div className="xl:col-span-5 bg-white rounded-2xl border border-gray-100 shadow-xs p-5 space-y-4 xl:sticky xl:top-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag size={19} className="text-indigo-600" />
            <h2 className="font-bold text-gray-900">{t('pos.cart.title')}</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-medium">
              {cart.reduce((s, c) => s + c.quantity, 0)} {t('pos.cart.items')}
            </span>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs text-red-600 hover:underline font-medium"
            >
              {t('pos.cart.clear')}
            </button>
          )}
        </div>

        {/* Client */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-gray-700">{t('pos.customer.label')}</label>
            <button
              type="button"
              onClick={() => setQuickCustomerOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
            >
              <UserPlus size={13} />
              <span>{t('pos.customer.quick_add')}</span>
            </button>
          </div>
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">{t('pos.customer.walk_in')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Liste des articles du panier */}
        <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-xl">
          {cart.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-400">{t('pos.cart.empty')}</p>
          ) : (
            cart.map((item) => {
              const unitPrice = Number(item.product.selling_price)
              const lineTotal = item.quantity * unitPrice
              return (
                <div key={item.product.id} className="p-3 flex items-center justify-between gap-2.5">
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-50 border border-gray-100 shrink-0 flex items-center justify-center">
                    {item.product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.product.image_url}
                        alt={getLocalizedProductName(item.product, lang)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package size={16} className="text-gray-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {getLocalizedProductName(item.product, lang)}
                    </p>
                    <p className="text-xs text-gray-400">{formatTND(unitPrice, lang)}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateItemQuantity(item.product.id, item.quantity - 1)}
                      className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100"
                    >
                      <Minus size={13} />
                    </button>
                    <input
                      type="number"
                      min="0.001"
                      step="1"
                      dir="ltr"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItemQuantity(item.product.id, Number(e.target.value) || 0)
                      }
                      className="w-14 text-center py-1 rounded-lg border border-gray-200 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => updateItemQuantity(item.product.id, item.quantity + 1)}
                      className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100"
                    >
                      <Plus size={13} />
                    </button>
                  </div>

                  <div className="text-end min-w-[82px]">
                    <p className="text-xs font-bold text-gray-900">
                      {formatTND(lineTotal, lang)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateItemQuantity(item.product.id, 0)}
                    className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )
            })
          )}
        </div>

        {/* Remise + Totaux */}
        <div className="space-y-2 bg-gray-50 rounded-xl p-3.5 text-sm">
          <div className="flex justify-between text-gray-600">
            <span>{t('pos.subtotal')}</span>
            <span className="font-medium">{formatTND(subtotal, lang)}</span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="text-gray-600">{t('pos.discount')}</label>
            <input
              type="number"
              min="0"
              step="0.001"
              dir="ltr"
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              className="w-28 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-end text-sm"
            />
          </div>

          {tax > 0 && (
            <div className="flex justify-between text-gray-600">
              <span>
                {t('pos.tax')} ({taxRate}%)
              </span>
              <span>{formatTND(tax, lang)}</span>
            </div>
          )}

          <div className="flex justify-between text-lg font-bold text-gray-900 pt-2 border-t border-gray-200">
            <span>{t('pos.total')}</span>
            <span className="text-indigo-600">{formatTND(total, lang)}</span>
          </div>
        </div>

        {/* Statut règlement */}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1.5">
            {t('pos.payment_type')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['paid', 'partial', 'unpaid'] as PaymentStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPaymentStatus(st)}
                className={cn(
                  'py-2 px-2 rounded-xl border text-xs font-semibold transition-all',
                  paymentStatus === st
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                )}
              >
                {t(`payment.status.${st}` as TranslationKey)}
              </button>
            ))}
          </div>
        </div>

        {/* Mode de paiement (si paid ou partial) */}
        {paymentStatus !== 'unpaid' ? (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('pos.payment_method')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CASH_METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setPaymentMethod(m.value)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium transition-all',
                    paymentMethod === m.value
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  )}
                >
                  {m.icon}
                  <span className="truncate">{t(`payment.method.${m.value}` as TranslationKey)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <Clock size={15} />
            <span>
              {t('pos.payment_method')}: {t('payment.method.credit')} ({formatTND(total, lang)})
            </span>
          </div>
        )}

        {/* Montant partiel ou espèces reçues */}
        {paymentStatus === 'partial' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('pos.amount_paid')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                max={total}
                dir="ltr"
                value={partialPaidInput}
                onChange={(e) => setPartialPaidInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('pos.amount_due')}
              </label>
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-sm font-semibold text-red-700">
                {formatTND(amountDue, lang)}
              </div>
            </div>
          </div>
        )}

        {paymentStatus === 'paid' && paymentMethod === 'cash' && cart.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('pos.cash_received')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                placeholder={total.toFixed(3)}
                value={cashReceivedInput}
                onChange={(e) => setCashReceivedInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('pos.change_due')}
              </label>
              <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-100 text-sm font-semibold text-emerald-700">
                {formatTND(changeDue, lang)}
              </div>
            </div>
          </div>
        )}

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('pos.notes')}
          className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs bg-gray-50 focus:bg-white outline-none"
        />

        {errorMsg && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 text-xs rounded-xl px-3.5 py-2.5 border border-red-100">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={cart.length === 0 || submitting}
          onClick={handleCheckout}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
        >
          {submitting ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
          <span>{submitting ? t('pos.processing') : t('pos.checkout_btn')}</span>
        </button>
      </div>

      {/* Modales */}
      <CustomerFormModal
        open={quickCustomerOpen}
        onClose={() => setQuickCustomerOpen(false)}
        storeId={storeId}
        customer={null}
        onSaved={(created) => {
          setCustomers((prev) => [created, ...prev])
          setCustomerId(created.id)
        }}
      />

      <PosReceiptModal
        receipt={receipt}
        store={storeInfo}
        onClose={() => setReceipt(null)}
      />
    </div>
  )
}
