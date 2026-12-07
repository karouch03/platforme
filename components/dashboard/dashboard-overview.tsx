'use client'
// components/dashboard/dashboard-overview.tsx
// Tableau de bord temps réel : KPIs TND, raccourcis rapides, dernières ventes, top produits et alertes stock
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowUpRight,
  CreditCard,
  Package,
  Plus,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type { MemberRole, PaymentStatus } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface DashboardSaleRow {
  id: string
  sale_number: string
  sale_date: string
  customer_name: string | null
  total_amount: number
  payment_status: PaymentStatus
}

export interface DashboardTopProductRow {
  id: string
  name: string
  name_ar: string | null
  name_fr: string | null
  qty_sold: number
  revenue: number
  stock_qty: number
}

export interface DashboardLowStockRow {
  id: string
  name: string
  name_ar: string | null
  name_fr: string | null
  quantity: number
  low_stock_alert: number
  unit: string
}

interface DashboardOverviewProps {
  userRole: MemberRole
  isSuperAdmin: boolean
  todaySales: number
  monthSales: number
  todayReturns: number
  monthReturns: number
  todayExpenses: number
  monthExpenses: number
  lowStockProducts: DashboardLowStockRow[]
  recentSales: DashboardSaleRow[]
  topProducts: DashboardTopProductRow[]
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

export function DashboardOverview({
  userRole,
  isSuperAdmin,
  todaySales,
  monthSales,
  todayReturns,
  monthReturns,
  todayExpenses,
  monthExpenses,
  lowStockProducts,
  recentSales,
  topProducts,
}: DashboardOverviewProps) {
  const { t, lang, isRTL, dir } = useLang()

  const canUsePos = isSuperAdmin || ['owner', 'manager', 'cashier'].includes(userRole)
  const canManageCatalog = isSuperAdmin || ['owner', 'manager'].includes(userRole)

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-TN'
  const dateLabel = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  return (
    <div dir={dir} className="space-y-6">
      {/* En-tête + Raccourcis rapides */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('dashboard.title')}</h1>
          <p className="text-gray-500 text-sm mt-1">{dateLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canUsePos && (
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Zap size={16} />
              <span>{t('dashboard.quick.pos')}</span>
            </Link>
          )}
          {canManageCatalog && (
            <>
              <Link
                href="/products"
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
              >
                <Plus size={16} />
                <span>{t('dashboard.quick.product')}</span>
              </Link>
              <Link
                href="/purchases"
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
              >
                <Receipt size={16} />
                <span>{t('dashboard.quick.purchase')}</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* 4 KPIs principaux */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">{t('dashboard.kpi.today_sales')}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1.5 tabular-nums">
                {formatTND(todaySales, lang)}
              </p>
              {todayReturns > 0 && (
                <p className="text-xs text-amber-700 mt-1 tabular-nums">
                  {t('dashboard.kpi.returns')}: -{formatTND(todayReturns, lang)}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-emerald-600 bg-emerald-50">
              <TrendingUp size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">{t('dashboard.kpi.month_sales')}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1.5 tabular-nums">
                {formatTND(monthSales, lang)}
              </p>
              {monthReturns > 0 && (
                <p className="text-xs text-amber-700 mt-1 tabular-nums">
                  {t('dashboard.kpi.returns')}: -{formatTND(monthReturns, lang)}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-indigo-600 bg-indigo-50">
              <ShoppingCart size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">
                {t('dashboard.kpi.month_expenses')}
              </p>
              <p className="text-2xl font-bold text-rose-600 mt-1.5 tabular-nums">
                {formatTND(monthExpenses, lang)}
              </p>
              <p className="text-xs text-gray-400 mt-1 tabular-nums">
                {t('dashboard.kpi.today_expenses')}: {formatTND(todayExpenses, lang)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-orange-600 bg-orange-50">
              <CreditCard size={20} />
            </div>
          </div>
        </div>

        <Link
          href="/inventory"
          className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs hover:border-amber-200 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">{t('dashboard.kpi.low_stock')}</p>
              <p
                className={cn(
                  'text-2xl font-bold mt-1.5 tabular-nums',
                  lowStockProducts.length > 0 ? 'text-rose-600' : 'text-gray-900'
                )}
              >
                {lowStockProducts.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-rose-600 bg-rose-50">
              <AlertTriangle size={20} />
            </div>
          </div>
        </Link>
      </div>

      {/* Dernières ventes + Top produits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dernières ventes */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart size={17} className="text-indigo-600" />
              <h2 className="text-sm font-bold text-gray-900">{t('dashboard.recent_sales')}</h2>
            </div>
            <Link
              href="/sales"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <span>{t('dashboard.view_all')}</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>

          {recentSales.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-gray-400">
              {t('dashboard.no_sales_yet')}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentSales.map((s) => (
                <div
                  key={s.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-gray-900">
                        {s.sale_number}
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-semibold px-2 py-0.5 rounded-full border',
                          STATUS_STYLES[s.payment_status]
                        )}
                      >
                        {t(`payment.status.${s.payment_status}` as TranslationKey)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 truncate">
                      {s.customer_name || t('pos.customer.walk_in')}
                      {' · '}
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }).format(new Date(s.sale_date))}
                    </p>
                  </div>
                  <span className="font-bold text-sm text-gray-900 tabular-nums whitespace-nowrap">
                    {formatTND(s.total_amount, lang)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top produits */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package size={17} className="text-emerald-600" />
              <h2 className="text-sm font-bold text-gray-900">{t('dashboard.top_products')}</h2>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <span>{t('dashboard.view_all')}</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>

          {topProducts.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-gray-400">
              {t('dashboard.no_sales_yet')}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {topProducts.map((p) => {
                const label = isRTL ? p.name_ar || p.name : p.name_fr || p.name
                return (
                  <div
                    key={p.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{label}</p>
                      <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                        {t('reports.col.qty_sold')}: {p.qty_sold} · {t('products.col.stock')}:{' '}
                        {p.stock_qty}
                      </p>
                    </div>
                    <span className="font-bold text-sm text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatTND(p.revenue, lang)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Alertes stock bas */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={17} className="text-rose-600" />
            <h2 className="text-sm font-bold text-gray-900">
              {t('dashboard.low_stock_list')} ({lowStockProducts.length})
            </h2>
          </div>
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <span>{t('dashboard.view_all')}</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>

        {lowStockProducts.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-emerald-700 bg-emerald-50/40">
            {t('dashboard.all_stock_ok')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {lowStockProducts.slice(0, 6).map((p) => {
              const label = isRTL ? p.name_ar || p.name : p.name_fr || p.name
              const isOut = p.quantity <= 0
              return (
                <div
                  key={p.id}
                  className={cn(
                    'rounded-xl border p-3.5 flex items-center justify-between gap-2',
                    isOut ? 'bg-rose-50/60 border-rose-200' : 'bg-amber-50/50 border-amber-200'
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 truncate">{label}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {t('products.field.low_stock_alert')}: {p.low_stock_alert} {p.unit}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'text-xs font-bold px-2.5 py-1 rounded-lg tabular-nums shrink-0',
                      isOut ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                    )}
                  >
                    {p.quantity} {p.unit}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
