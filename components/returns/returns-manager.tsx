'use client'
// components/returns/returns-manager.tsx
// Gestion des retours et avoirs clients : KPIs TND, recherche, filtres, création et impression
import { useMemo, useState } from 'react'
import {
  Banknote,
  Calendar,
  CreditCard,
  Eye,
  Filter,
  Plus,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import {
  ReturnFormModal,
  type ReturnableSaleOption,
} from '@/components/returns/return-form-modal'
import { ReturnDetailsModal } from '@/components/returns/return-details-modal'
import type { ReceiptStoreInfo } from '@/components/pos/pos-receipt-modal'
import type { PaymentMethod, SaleReturn } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface ReturnsManagerProps {
  storeId: string
  store: ReceiptStoreInfo
  canCreate: boolean
  initialReturns: SaleReturn[]
  availableSales: ReturnableSaleOption[]
  customers: { id: string; name: string }[]
}

const REFUND_METHODS: PaymentMethod[] = [
  'cash',
  'credit',
  'card',
  'bank_transfer',
  'check',
  'other',
]

export function ReturnsManager({
  storeId,
  store,
  canCreate,
  initialReturns,
  availableSales,
  customers,
}: ReturnsManagerProps) {
  const { t, lang, dir } = useLang()

  const [returns, setReturns] = useState<SaleReturn[]>(initialReturns)
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [selectedReturn, setSelectedReturn] = useState<SaleReturn | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const customerMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of customers) map.set(c.id, c.name)
    return map
  }, [customers])

  const saleNumberMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of availableSales) map.set(s.id, s.sale_number)
    return map
  }, [availableSales])

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase()

    return returns.filter((ret) => {
      if (methodFilter !== 'all' && ret.refund_method !== methodFilter) return false

      const day = ret.created_at.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false

      if (q) {
        const saleNum = saleNumberMap.get(ret.sale_id) ?? ''
        const custName = ret.customer_id ? (customerMap.get(ret.customer_id) ?? '') : ''
        const fields = [
          ret.return_number,
          saleNum,
          custName,
          ret.reason ?? '',
          ret.notes ?? '',
        ]
        if (!fields.some((f) => f.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [returns, methodFilter, dateFrom, dateTo, search, saleNumberMap, customerMap])

  const kpis = useMemo(() => {
    let total = 0
    let direct = 0
    let credit = 0

    for (const r of filteredReturns) {
      const amt = Number(r.total_amount)
      total += amt
      if (r.refund_method === 'credit') credit += amt
      else direct += amt
    }

    return {
      total,
      count: filteredReturns.length,
      direct,
      credit,
    }
  }, [filteredReturns])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  return (
    <div className="space-y-6" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">{t('returns.title')}</h1>
            {!canCreate && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('returns.subtitle')}</p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 transition-colors shadow-xs"
          >
            <Plus size={17} />
            <span>{t('returns.add_btn')}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl px-4 py-3 text-sm border bg-emerald-50 border-emerald-200 text-emerald-800">
          {feedback}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('returns.kpi.total')}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Banknote size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-amber-700 tabular-nums">
            {formatTND(kpis.total, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('returns.kpi.count')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <RotateCcw size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.count}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('returns.kpi.cash_refunds')}
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.direct, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('returns.kpi.credit_refunds')}
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.credit, lang)}
          </p>
        </div>
      </div>

      {/* Filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative lg:col-span-2">
            <Search
              size={16}
              className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('returns.search_placeholder')}
              className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="relative">
            <Filter
              size={15}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">{t('returns.filter.all_methods')}</option>
              {REFUND_METHODS.map((m) => (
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
                className="w-full ps-8 pe-2 py-2 rounded-xl border border-gray-200 text-xs bg-white"
              />
            </div>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title={t('inventory.mvt.to')}
              className="flex-1 px-2 py-2 rounded-xl border border-gray-200 text-xs bg-white"
            />
          </div>
        </div>
      </div>

      {/* Tableau des retours */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('returns.col.number')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('returns.col.date')}</th>
                <th className="px-4 py-3 text-start font-semibold">
                  {t('returns.col.sale_number')}
                </th>
                <th className="px-4 py-3 text-start font-semibold">{t('returns.col.customer')}</th>
                <th className="px-4 py-3 text-start font-semibold">
                  {t('returns.col.refund_method')}
                </th>
                <th className="px-4 py-3 text-start font-semibold">{t('returns.col.reason')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('returns.col.total')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredReturns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('returns.empty')}
                  </td>
                </tr>
              ) : (
                filteredReturns.map((ret) => {
                  const saleNum = saleNumberMap.get(ret.sale_id) ?? ret.sale_id.slice(0, 8)
                  const custName = ret.customer_id
                    ? (customerMap.get(ret.customer_id) ?? null)
                    : null

                  return (
                    <tr
                      key={ret.id}
                      onClick={() => setSelectedReturn(ret)}
                      className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-800 whitespace-nowrap">
                        {ret.return_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                        {new Intl.DateTimeFormat(locale, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(new Date(ret.created_at))}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-700 whitespace-nowrap">
                        {saleNum}
                      </td>
                      <td className="px-4 py-3 text-gray-800">
                        {custName || (
                          <span className="text-xs text-gray-400">{t('pos.customer.walk_in')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium',
                            ret.refund_method === 'credit'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-gray-100 text-gray-700'
                          )}
                        >
                          {t(`payment.method.${ret.refund_method}` as TranslationKey)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 max-w-xs truncate">
                        {ret.reason || '—'}
                      </td>
                      <td className="px-4 py-3 text-end font-bold text-amber-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(ret.total_amount), lang)}
                      </td>
                      <td
                        className="px-4 py-3 text-end whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedReturn(ret)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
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

      {/* Modale création retour */}
      <ReturnFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        storeId={storeId}
        initialSale={null}
        availableSales={availableSales}
        onCreated={(created) => {
          setReturns((prev) => [created, ...prev])
          setFeedback(t('returns.created_ok'))
          setSelectedReturn(created)
        }}
      />

      {/* Modale reçu d'avoir / impression */}
      <ReturnDetailsModal
        saleReturn={selectedReturn}
        storeId={storeId}
        store={store}
        saleNumber={
          selectedReturn
            ? (saleNumberMap.get(selectedReturn.sale_id) ?? selectedReturn.sale_id.slice(0, 8))
            : ''
        }
        customerName={
          selectedReturn?.customer_id
            ? (customerMap.get(selectedReturn.customer_id) ?? null)
            : null
        }
        onClose={() => setSelectedReturn(null)}
      />
    </div>
  )
}
