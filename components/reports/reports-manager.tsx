'use client'
// components/reports/reports-manager.tsx
// Module Rapports & Rentabilité : filtres de période, KPIs TND, graphique quotidien, tableaux et export Excel
import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import {
  BarChart3,
  Calendar,
  CreditCard,
  Download,
  Package,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type { PaymentMethod, PaymentStatus } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface ReportSaleRow {
  id: string
  sale_date: string
  total_amount: number
  amount_paid: number
  amount_due: number
  payment_status: PaymentStatus
}

export interface ReportSaleLineRow {
  id: string
  sale_id: string
  product_id: string | null
  description: string | null
  quantity: number
  unit_price: number
  unit_cost: number | null
  line_total: number
}

export interface ReportSaleReturnRow {
  id: string
  sale_id: string
  total_amount: number
  refund_method: PaymentMethod
  created_at: string
}

export interface ReportSaleReturnItemRow {
  return_id: string
  sale_item_id: string
  product_id: string
  quantity: number
  subtotal: number
}

export interface ReportPaymentRow {
  sale_id: string
  payment_method: PaymentMethod
  amount: number
  payment_date: string
}

export interface ReportExpenseRow {
  id: string
  category_id: string | null
  amount: number
  expense_date: string
  payment_method: PaymentMethod
}

export interface ReportExpenseCategoryRow {
  id: string
  name: string
  name_ar: string | null
  name_fr: string | null
}

export interface ReportProductRow {
  id: string
  name: string
  name_ar: string | null
  name_fr: string | null
  purchase_price: number
}

interface ReportsManagerProps {
  sales: ReportSaleRow[]
  saleLines: ReportSaleLineRow[]
  salePayments: ReportPaymentRow[]
  expenses: ReportExpenseRow[]
  expenseCategories: ReportExpenseCategoryRow[]
  products: ReportProductRow[]
  saleReturns: ReportSaleReturnRow[]
  saleReturnItems: ReportSaleReturnItemRow[]
}

type PeriodPreset = 'today' | 'week' | 'month' | 'custom'

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getPresetRange(preset: Exclude<PeriodPreset, 'custom'>): { from: string; to: string } {
  const now = new Date()
  const to = toIsoDate(now)
  if (preset === 'today') {
    return { from: to, to }
  }
  if (preset === 'week') {
    const start = new Date(now)
    start.setDate(now.getDate() - 6)
    return { from: toIsoDate(start), to }
  }
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  return { from: toIsoDate(monthStart), to }
}

export function ReportsManager({
  sales,
  saleLines,
  salePayments,
  expenses,
  expenseCategories,
  products,
  saleReturns,
  saleReturnItems,
}: ReportsManagerProps) {
  const { t, lang, isRTL, dir } = useLang()

  const initialMonth = getPresetRange('month')
  const [preset, setPreset] = useState<PeriodPreset>('month')
  const [dateFrom, setDateFrom] = useState(initialMonth.from)
  const [dateTo, setDateTo] = useState(initialMonth.to)
  const [hoveredDay, setHoveredDay] = useState<string | null>(null)

  function selectPreset(next: PeriodPreset) {
    setPreset(next)
    if (next !== 'custom') {
      const range = getPresetRange(next)
      setDateFrom(range.from)
      setDateTo(range.to)
    }
  }

  const productMap = useMemo(() => {
    const map = new Map<string, ReportProductRow>()
    for (const p of products) map.set(p.id, p)
    return map
  }, [products])

  const expCatMap = useMemo(() => {
    const map = new Map<string, ReportExpenseCategoryRow>()
    for (const c of expenseCategories) map.set(c.id, c)
    return map
  }, [expenseCategories])

  const report = useMemo(() => {
    const matchingSales = sales.filter((s) => {
      const day = s.sale_date.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false
      return true
    })

    const matchingSaleIds = new Set(matchingSales.map((s) => s.id))
    const matchingExpenses = expenses.filter((e) => {
      const day = e.expense_date.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false
      return true
    })

    const matchingReturns = saleReturns.filter((r) => {
      const day = r.created_at.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false
      return true
    })
    const matchingReturnIds = new Set(matchingReturns.map((r) => r.id))

    const grossSales = matchingSales.reduce((acc, s) => acc + Number(s.total_amount), 0)
    const totalReturns = matchingReturns.reduce((acc, r) => acc + Number(r.total_amount), 0)
    const totalSales = Math.max(grossSales - totalReturns, 0)
    const totalExpenses = matchingExpenses.reduce((acc, e) => acc + Number(e.amount), 0)

    // COGS & Top produits (nets des retours)
    let cogs = 0
    const lineUnitCostMap = new Map<string, number>()
    const productAgg = new Map<
      string,
      { name: string; qty: number; revenue: number; cost: number }
    >()

    for (const line of saleLines) {
      const prod = line.product_id ? productMap.get(line.product_id) : undefined
      const unitCost = Number(line.unit_cost ?? prod?.purchase_price ?? 0)
      lineUnitCostMap.set(line.id, unitCost)

      if (!matchingSaleIds.has(line.sale_id)) continue
      const qty = Number(line.quantity)
      const lineCost = unitCost * qty
      const lineRev = Number(line.line_total)
      cogs += lineCost

      const key = line.product_id ?? (line.description || 'other')
      const displayName = prod
        ? isRTL
          ? prod.name_ar || prod.name
          : prod.name_fr || prod.name
        : line.description || '—'

      const existing = productAgg.get(key) ?? {
        name: displayName,
        qty: 0,
        revenue: 0,
        cost: 0,
      }
      existing.qty += qty
      existing.revenue += lineRev
      existing.cost += lineCost
      productAgg.set(key, existing)
    }

    for (const rItem of saleReturnItems) {
      if (!matchingReturnIds.has(rItem.return_id)) continue
      const prod = productMap.get(rItem.product_id)
      const unitCost = Number(
        lineUnitCostMap.get(rItem.sale_item_id) ?? prod?.purchase_price ?? 0
      )
      const retQty = Number(rItem.quantity)
      const retCost = unitCost * retQty
      const retSub = Number(rItem.subtotal)
      cogs = Math.max(cogs - retCost, 0)

      const existing = productAgg.get(rItem.product_id)
      if (existing) {
        existing.qty = Math.max(existing.qty - retQty, 0)
        existing.revenue = Math.max(existing.revenue - retSub, 0)
        existing.cost = Math.max(existing.cost - retCost, 0)
      }
    }

    const topProducts = Array.from(productAgg.values())
      .filter((p) => p.qty > 0 || p.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)

    // Ventes par mode de paiement
    const payAgg = new Map<PaymentMethod, { count: number; total: number }>()
    const salesWithPayRows = new Set<string>()

    for (const p of salePayments) {
      if (!matchingSaleIds.has(p.sale_id)) continue
      salesWithPayRows.add(p.sale_id)
      const entry = payAgg.get(p.payment_method) ?? { count: 0, total: 0 }
      entry.count += 1
      entry.total += Number(p.amount)
      payAgg.set(p.payment_method, entry)
    }

    for (const s of matchingSales) {
      if (Number(s.amount_due) > 0 && !salesWithPayRows.has(s.id)) {
        const entry = payAgg.get('credit') ?? { count: 0, total: 0 }
        entry.count += 1
        entry.total += Number(s.amount_due)
        payAgg.set('credit', entry)
      }
    }

    const totalPaySum = Array.from(payAgg.values()).reduce((a, b) => a + b.total, 0)
    const paymentBreakdown = Array.from(payAgg.entries())
      .map(([method, data]) => ({
        method,
        count: data.count,
        total: data.total,
        share: totalPaySum > 0 ? (data.total / totalPaySum) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total)

    // Dépenses par catégorie
    const expCatAgg = new Map<string, { label: string; count: number; total: number }>()
    for (const e of matchingExpenses) {
      const cat = e.category_id ? expCatMap.get(e.category_id) : undefined
      const key = e.category_id ?? '__none__'
      const label = cat
        ? isRTL
          ? cat.name_ar || cat.name
          : cat.name_fr || cat.name
        : t('expenses.field.no_category')
      const entry = expCatAgg.get(key) ?? { label, count: 0, total: 0 }
      entry.count += 1
      entry.total += Number(e.amount)
      expCatAgg.set(key, entry)
    }

    const expenseBreakdown = Array.from(expCatAgg.values())
      .map((d) => ({
        ...d,
        share: totalExpenses > 0 ? (d.total / totalExpenses) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total)

    // Série quotidienne
    const dailyMap = new Map<string, { sales: number; expenses: number }>()
    for (const s of matchingSales) {
      const day = s.sale_date.slice(0, 10)
      const entry = dailyMap.get(day) ?? { sales: 0, expenses: 0 }
      entry.sales += Number(s.total_amount)
      dailyMap.set(day, entry)
    }
    for (const r of matchingReturns) {
      const day = r.created_at.slice(0, 10)
      const entry = dailyMap.get(day) ?? { sales: 0, expenses: 0 }
      entry.sales = Math.max(entry.sales - Number(r.total_amount), 0)
      dailyMap.set(day, entry)
    }
    for (const e of matchingExpenses) {
      const day = e.expense_date.slice(0, 10)
      const entry = dailyMap.get(day) ?? { sales: 0, expenses: 0 }
      entry.expenses += Number(e.amount)
      dailyMap.set(day, entry)
    }

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-31)
      .map(([day, vals]) => ({
        day,
        sales: vals.sales,
        expenses: vals.expenses,
      }))

    const maxDailyVal = dailySeries.reduce(
      (max, d) => Math.max(max, d.sales, d.expenses),
      0
    )

    return {
      grossSales,
      totalReturns,
      totalSales,
      cogs,
      totalExpenses,
      netProfit: totalSales - cogs - totalExpenses,
      topProducts,
      paymentBreakdown,
      expenseBreakdown,
      dailySeries,
      maxDailyVal,
    }
  }, [sales, saleLines, salePayments, expenses, saleReturns, saleReturnItems, dateFrom, dateTo, productMap, expCatMap, isRTL, t])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  function handleExportExcel() {
    const wb = XLSX.utils.book_new()

    const summaryRows = [
      {
        [t('documents.col.title')]: t('reports.kpi.gross_sales'),
        [t('common.tnd')]: Number(report.grossSales.toFixed(3)),
      },
      {
        [t('documents.col.title')]: t('reports.kpi.returns'),
        [t('common.tnd')]: Number(report.totalReturns.toFixed(3)),
      },
      {
        [t('documents.col.title')]: t('reports.kpi.sales'),
        [t('common.tnd')]: Number(report.totalSales.toFixed(3)),
      },
      {
        [t('documents.col.title')]: t('reports.kpi.cogs'),
        [t('common.tnd')]: Number(report.cogs.toFixed(3)),
      },
      {
        [t('documents.col.title')]: t('reports.kpi.expenses'),
        [t('common.tnd')]: Number(report.totalExpenses.toFixed(3)),
      },
      {
        [t('documents.col.title')]: t('reports.kpi.net_profit'),
        [t('common.tnd')]: Number(report.netProfit.toFixed(3)),
      },
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary')

    const topProductRows = report.topProducts.map((p) => ({
      [t('products.col.product')]: p.name,
      [t('reports.col.qty_sold')]: p.qty,
      [t('reports.col.revenue')]: Number(p.revenue.toFixed(3)),
      [t('reports.col.margin')]: Number((p.revenue - p.cost).toFixed(3)),
    }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topProductRows), 'TopProducts')

    const payRows = report.paymentBreakdown.map((p) => ({
      [t('sales.col.method')]: t(`payment.method.${p.method}` as TranslationKey),
      [t('reports.col.count')]: p.count,
      [t('common.tnd')]: Number(p.total.toFixed(3)),
      [t('reports.col.share')]: `${p.share.toFixed(1)}%`,
    }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(payRows), 'Payments')

    const expRows = report.expenseBreakdown.map((e) => ({
      [t('expenses.col.category')]: e.label,
      [t('reports.col.count')]: e.count,
      [t('common.tnd')]: Number(e.total.toFixed(3)),
      [t('reports.col.share')]: `${e.share.toFixed(1)}%`,
    }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), 'Expenses')

    XLSX.writeFile(wb, `pixora-report-${dateFrom || 'all'}-${dateTo || 'all'}.xlsx`)
  }

  return (
    <div className="space-y-6" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('reports.title')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('reports.subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors shadow-xs"
        >
          <Download size={17} />
          <span>{t('reports.export_excel')}</span>
        </button>
      </div>

      {/* Sélecteur de période */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['today', 'week', 'month', 'custom'] as PeriodPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => selectPreset(p)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors',
                preset === p
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200/70'
              )}
            >
              {t(`reports.period.${p}` as TranslationKey)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Calendar
              size={14}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setPreset('custom')
                setDateFrom(e.target.value)
              }}
              className="ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
            />
          </div>
          <span className="text-xs text-gray-400">—</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPreset('custom')
              setDateTo(e.target.value)
            }}
            className="px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
          />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('reports.kpi.sales')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <TrendingUp size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(report.totalSales, lang)}
          </p>
          {report.totalReturns > 0 && (
            <p className="text-[11px] text-amber-700 mt-1 tabular-nums">
              {t('reports.kpi.returns')}: -{formatTND(report.totalReturns, lang)}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('reports.kpi.cogs')}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Package size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(report.cogs, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('reports.kpi.expenses')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <TrendingDown size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
            {formatTND(report.totalExpenses, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('reports.kpi.net_profit')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <p
            className={cn(
              'mt-2 text-xl font-bold tabular-nums',
              report.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            )}
          >
            {formatTND(report.netProfit, lang)}
          </p>
        </div>
      </div>

      {/* Graphique quotidien interactif */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-indigo-600" />
            <h2 className="text-sm font-bold text-gray-900">{t('reports.chart.daily_title')}</h2>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-gray-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600" />
              {t('reports.chart.sales_label')}
            </span>
            <span className="inline-flex items-center gap-1.5 text-gray-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
              {t('reports.chart.expenses_label')}
            </span>
          </div>
        </div>

        {report.dailySeries.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-400">
            {t('reports.no_data_period')}
          </div>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[520px] flex items-end gap-2 h-52 pt-8 px-2 border-b border-gray-100">
              {report.dailySeries.map((d) => {
                const salesPct =
                  report.maxDailyVal > 0 ? Math.max((d.sales / report.maxDailyVal) * 100, 2) : 2
                const expPct =
                  report.maxDailyVal > 0 ? Math.max((d.expenses / report.maxDailyVal) * 100, 2) : 2
                const isHovered = hoveredDay === d.day

                return (
                  <div
                    key={d.day}
                    onMouseEnter={() => setHoveredDay(d.day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className="relative flex-1 min-w-[26px] h-full flex flex-col items-center justify-end group"
                  >
                    {isHovered && (
                      <div className="absolute -top-2 z-10 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-[11px] whitespace-nowrap shadow-lg pointer-events-none">
                        <p className="font-semibold">
                          {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                            new Date(d.day)
                          )}
                        </p>
                        <p className="text-indigo-300 tabular-nums">
                          {t('reports.chart.sales_label')}: {formatTND(d.sales, lang)}
                        </p>
                        <p className="text-rose-300 tabular-nums">
                          {t('reports.chart.expenses_label')}: {formatTND(d.expenses, lang)}
                        </p>
                      </div>
                    )}

                    <div className="w-full h-40 flex items-end justify-center gap-1">
                      <div
                        style={{ height: `${d.sales > 0 ? salesPct : 0}%` }}
                        className="w-2.5 sm:w-3 rounded-t bg-indigo-600 group-hover:bg-indigo-500 transition-all"
                      />
                      <div
                        style={{ height: `${d.expenses > 0 ? expPct : 0}%` }}
                        className="w-2.5 sm:w-3 rounded-t bg-rose-500 group-hover:bg-rose-400 transition-all"
                      />
                    </div>
                    <span className="mt-1.5 text-[10px] text-gray-400 tabular-nums">
                      {d.day.slice(5)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Tableaux analytiques */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ventes par mode de paiement */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard size={17} className="text-indigo-600" />
            <h2 className="text-sm font-bold text-gray-900">{t('reports.by_payment_title')}</h2>
          </div>

          {report.paymentBreakdown.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-400">{t('reports.no_data_period')}</p>
          ) : (
            <div className="space-y-3">
              {report.paymentBreakdown.map((item) => (
                <div key={item.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-800">
                      {t(`payment.method.${item.method}` as TranslationKey)} ({item.count})
                    </span>
                    <span className="tabular-nums font-bold text-gray-900">
                      {formatTND(item.total, lang)} · {item.share.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.min(item.share, 100)}%` }}
                      className="h-full rounded-full bg-indigo-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Répartition des dépenses par catégorie */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Wallet size={17} className="text-rose-600" />
            <h2 className="text-sm font-bold text-gray-900">
              {t('reports.by_expense_cat_title')}
            </h2>
          </div>

          {report.expenseBreakdown.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-400">{t('reports.no_data_period')}</p>
          ) : (
            <div className="space-y-3">
              {report.expenseBreakdown.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-800">
                      {item.label} ({item.count})
                    </span>
                    <span className="tabular-nums font-bold text-rose-700">
                      {formatTND(item.total, lang)} · {item.share.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.min(item.share, 100)}%` }}
                      className="h-full rounded-full bg-rose-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top produits */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <Package size={17} className="text-indigo-600" />
          <h2 className="text-sm font-bold text-gray-900">{t('reports.top_products_title')}</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('products.col.product')}</th>
                <th className="px-4 py-3 text-center font-semibold">{t('reports.col.qty_sold')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('reports.col.revenue')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('reports.col.margin')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report.topProducts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-xs text-gray-400">
                    {t('reports.no_data_period')}
                  </td>
                </tr>
              ) : (
                report.topProducts.map((item, i) => {
                  const margin = item.revenue - item.cost
                  return (
                    <tr key={`${item.name}-${i}`} className="hover:bg-gray-50/60">
                      <td className="px-4 py-3 font-medium text-gray-900">{item.name}</td>
                      <td className="px-4 py-3 text-center tabular-nums text-gray-700">
                        {item.qty}
                      </td>
                      <td className="px-4 py-3 text-end font-semibold tabular-nums text-gray-900">
                        {formatTND(item.revenue, lang)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-end font-semibold tabular-nums',
                          margin >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        )}
                      >
                        {formatTND(margin, lang)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
