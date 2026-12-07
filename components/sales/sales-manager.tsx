'use client'
// components/sales/sales-manager.tsx
// Historique des ventes : KPIs, filtres, tableau, détails et réimpression ticket
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Banknote,
  Calendar,
  Eye,
  Filter,
  Receipt,
  Search,
  ShoppingCart,
  TrendingUp,
  WalletCards,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { SaleDetailsModal } from '@/components/sales/sale-details-modal'
import {
  ReturnFormModal,
  type ReturnableSaleOption,
} from '@/components/returns/return-form-modal'
import {
  PosReceiptModal,
  type PosReceiptData,
  type ReceiptStoreInfo,
} from '@/components/pos/pos-receipt-modal'
import type {
  PaymentMethod,
  PaymentStatus,
  Sale,
  SaleLine,
  SalePayment,
} from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface SalesCustomerRef {
  id: string
  name: string
  phone: string | null
}

interface SalesPaymentRef {
  sale_id: string
  payment_method: PaymentMethod
  amount: number
}

interface SalesCashierRef {
  id: string
  full_name: string | null
}

interface SalesManagerProps {
  storeId: string
  store: ReceiptStoreInfo
  initialSales: Sale[]
  customers: SalesCustomerRef[]
  payments: SalesPaymentRef[]
  cashiers: SalesCashierRef[]
  canUsePos: boolean
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'cash',
  'card',
  'bank_transfer',
  'check',
  'credit',
  'other',
]

export function SalesManager({
  storeId,
  store,
  initialSales,
  customers,
  payments,
  cashiers,
  canUsePos,
}: SalesManagerProps) {
  const router = useRouter()
  const { t, lang, dir } = useLang()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all')
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null)
  const [receiptData, setReceiptData] = useState<PosReceiptData | null>(null)
  const [returnTarget, setReturnTarget] = useState<ReturnableSaleOption | null>(null)
  const [returnFeedback, setReturnFeedback] = useState<string | null>(null)

  const customerMap = useMemo(() => {
    const map = new Map<string, SalesCustomerRef>()
    for (const c of customers) {
      map.set(c.id, c)
    }
    return map
  }, [customers])

  const cashierMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const u of cashiers) {
      if (u.full_name) {
        map.set(u.id, u.full_name)
      }
    }
    return map
  }, [cashiers])

  const methodsBySale = useMemo(() => {
    const map = new Map<string, PaymentMethod[]>()
    for (const p of payments) {
      const existing = map.get(p.sale_id) ?? []
      if (!existing.includes(p.payment_method)) {
        existing.push(p.payment_method)
      }
      map.set(p.sale_id, existing)
    }
    return map
  }, [payments])

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase()

    return initialSales.filter((sale) => {
      if (statusFilter !== 'all' && sale.payment_status !== statusFilter) {
        return false
      }

      const saleMethods =
        methodsBySale.get(sale.id) ??
        (Number(sale.amount_due) > 0 ? (['credit'] as PaymentMethod[]) : [])

      if (methodFilter !== 'all' && !saleMethods.includes(methodFilter)) {
        return false
      }

      const saleDay = sale.sale_date.slice(0, 10)
      if (dateFrom && saleDay < dateFrom) return false
      if (dateTo && saleDay > dateTo) return false

      if (q) {
        const customer = sale.customer_id ? customerMap.get(sale.customer_id) : undefined
        const haystacks = [
          sale.sale_number,
          customer?.name ?? '',
          customer?.phone ?? '',
          sale.notes ?? '',
        ]
        if (!haystacks.some((h) => h.toLowerCase().includes(q))) {
          return false
        }
      }

      return true
    })
  }, [initialSales, statusFilter, methodFilter, dateFrom, dateTo, search, methodsBySale, customerMap])

  const kpis = useMemo(() => {
    let total = 0
    let due = 0
    for (const s of filteredSales) {
      total += Number(s.total_amount)
      due += Number(s.amount_due)
    }
    const count = filteredSales.length
    const average = count > 0 ? total / count : 0
    return { total, count, average, due }
  }, [filteredSales])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  function handlePrintReceipt(sale: Sale, lines: SaleLine[], salePayments: SalePayment[]) {
    const customer = sale.customer_id ? customerMap.get(sale.customer_id) : null
    const cashier = sale.created_by ? (cashierMap.get(sale.created_by) ?? '—') : '—'
    const primaryMethod: PaymentMethod =
      salePayments[0]?.payment_method ??
      (Number(sale.amount_due) > 0 ? 'credit' : 'cash')

    setSelectedSale(null)
    setReceiptData({
      saleId: sale.id,
      saleNumber: sale.sale_number,
      saleDate: sale.sale_date,
      customerName: customer?.name ?? null,
      cashierName: cashier,
      items: lines.map((line) => ({
        name: line.description ?? '—',
        quantity: Number(line.quantity),
        unit: '',
        unitPrice: Number(line.unit_price),
        lineTotal: Number(line.line_total),
      })),
      subtotal: Number(sale.subtotal),
      discount: Number(sale.discount_amount),
      tax: Number(sale.tax_amount),
      total: Number(sale.total_amount),
      amountPaid: Number(sale.amount_paid),
      amountDue: Number(sale.amount_due),
      changeDue: 0,
      paymentMethod: primaryMethod,
    })
  }

  return (
    <div className="space-y-6" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('sales.title')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('sales.subtitle')}</p>
        </div>
        {canUsePos && (
          <Link
            href="/pos"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <ShoppingCart size={17} />
            <span>{t('sales.new_pos_btn')}</span>
          </Link>
        )}
      </div>

      {returnFeedback && (
        <div className="rounded-xl px-4 py-3 text-sm border bg-emerald-50 border-emerald-200 text-emerald-800">
          {returnFeedback}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('sales.kpi.total')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Banknote size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.total, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('sales.kpi.count')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.count}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('sales.kpi.average')}</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.average, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('sales.kpi.due')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <WalletCards size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
            {formatTND(kpis.due, lang)}
          </p>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search
              size={16}
              className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('sales.search_placeholder')}
              className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="relative">
            <Filter
              size={15}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="all">{t('sales.filter.all_statuses')}</option>
              <option value="paid">{t('payment.status.paid')}</option>
              <option value="partial">{t('payment.status.partial')}</option>
              <option value="unpaid">{t('payment.status.unpaid')}</option>
            </select>
          </div>

          <div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="all">{t('sales.filter.all_methods')}</option>
              {ALL_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`payment.method.${m}` as TranslationKey)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Calendar
                size={14}
                className="absolute start-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title={t('inventory.mvt.from')}
                className="w-full ps-8 pe-2 py-2 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title={t('inventory.mvt.to')}
              className="flex-1 px-2 py-2 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Tableau des ventes */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('sales.col.number')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('sales.col.date')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('sales.col.customer')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('sales.col.method')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('sales.col.total')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('sales.col.paid')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('sales.col.due')}</th>
                <th className="px-4 py-3 text-center font-semibold">{t('sales.col.status')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('sales.empty')}
                  </td>
                </tr>
              ) : (
                filteredSales.map((sale) => {
                  const customer = sale.customer_id ? customerMap.get(sale.customer_id) : null
                  const saleMethods =
                    methodsBySale.get(sale.id) ??
                    (Number(sale.amount_due) > 0 ? (['credit'] as PaymentMethod[]) : ['cash'])

                  return (
                    <tr
                      key={sale.id}
                      className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                      onClick={() => setSelectedSale(sale)}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-900 whitespace-nowrap">
                        {sale.sale_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                        {new Intl.DateTimeFormat(locale, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(new Date(sale.sale_date))}
                      </td>
                      <td className="px-4 py-3 text-gray-800">
                        {customer ? (
                          <div>
                            <p className="font-medium text-gray-900">{customer.name}</p>
                            {customer.phone && (
                              <p className="text-xs text-gray-400 font-mono">{customer.phone}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            {t('pos.customer.walk_in')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {saleMethods.map((m) => (
                            <span
                              key={m}
                              className="inline-flex px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-xs font-medium"
                            >
                              {t(`payment.method.${m}` as TranslationKey)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                        {formatTND(Number(sale.total_amount), lang)}
                      </td>
                      <td className="px-4 py-3 text-end text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(sale.amount_paid), lang)}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums whitespace-nowrap">
                        <span
                          className={cn(
                            Number(sale.amount_due) > 0
                              ? 'text-rose-600 font-semibold'
                              : 'text-gray-400'
                          )}
                        >
                          {formatTND(Number(sale.amount_due), lang)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border',
                            STATUS_STYLES[sale.payment_status]
                          )}
                        >
                          {t(`payment.status.${sale.payment_status}` as TranslationKey)}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 text-end whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedSale(sale)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                        >
                          <Eye size={14} />
                          <span>{t('sales.details')}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modale détails de vente */}
      <SaleDetailsModal
        sale={selectedSale}
        storeId={storeId}
        customerName={
          selectedSale?.customer_id
            ? (customerMap.get(selectedSale.customer_id)?.name ?? null)
            : null
        }
        cashierName={
          selectedSale?.created_by
            ? (cashierMap.get(selectedSale.created_by) ?? '—')
            : '—'
        }
        canReturn={canUsePos}
        onClose={() => setSelectedSale(null)}
        onPrintReceipt={handlePrintReceipt}
        onCreateReturn={(sale) => {
          setSelectedSale(null)
          setReturnTarget({
            id: sale.id,
            sale_number: sale.sale_number,
            sale_date: sale.sale_date,
            customer_id: sale.customer_id,
            customer_name: sale.customer_id
              ? (customerMap.get(sale.customer_id)?.name ?? null)
              : null,
            total_amount: Number(sale.total_amount),
            payment_status: sale.payment_status,
          })
        }}
      />

      {/* Modale retour depuis vente */}
      <ReturnFormModal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        storeId={storeId}
        initialSale={returnTarget}
        onCreated={() => {
          setReturnFeedback(t('returns.created_ok'))
          router.refresh()
        }}
      />

      {/* Modale réimpression ticket */}
      <PosReceiptModal
        receipt={receiptData}
        store={store}
        onClose={() => setReceiptData(null)}
      />
    </div>
  )
}
