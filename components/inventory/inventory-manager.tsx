'use client'
// components/inventory/inventory-manager.tsx
// Gestion des niveaux de stock, alertes stock bas/rupture et historique des mouvements
import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Warehouse,
  SlidersHorizontal,
  Search,
  AlertTriangle,
  PackageX,
  History,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND, cn } from '@/lib/utils'
import { getLocalizedProductName, getStockHealth } from '@/lib/utils/product-helpers'
import { StockAdjustmentModal } from '@/components/inventory/stock-adjustment-modal'
import type { MemberRole, Product, StockMovement, StockMovementType } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface InventoryManagerProps {
  storeId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialProducts: Product[]
  initialMovements: StockMovement[]
  performerNames: Record<string, string>
}

const MOVEMENT_BADGE: Record<StockMovementType, { style: string; isPositive: boolean }> = {
  purchase_in: { style: 'bg-emerald-100 text-emerald-700', isPositive: true },
  return_in: { style: 'bg-teal-100 text-teal-700', isPositive: true },
  adjustment_in: { style: 'bg-blue-100 text-blue-700', isPositive: true },
  initial: { style: 'bg-indigo-100 text-indigo-700', isPositive: true },
  sale_out: { style: 'bg-purple-100 text-purple-700', isPositive: false },
  adjustment_out: { style: 'bg-amber-100 text-amber-700', isPositive: false },
  return_out: { style: 'bg-rose-100 text-rose-700', isPositive: false },
}

export function InventoryManager({
  storeId,
  userRole,
  isSuperAdmin,
  initialProducts,
  initialMovements,
  performerNames,
}: InventoryManagerProps) {
  const router = useRouter()
  const { t, lang, dir } = useLang()

  const [products, setProducts] = useState<Product[]>(initialProducts)
  const [movements, setMovements] = useState<StockMovement[]>(initialMovements)
  const [activeTab, setActiveTab] = useState<'levels' | 'movements'>('levels')

  const [search, setSearch] = useState('')
  const [healthFilter, setHealthFilter] = useState<'all' | 'ok' | 'low' | 'out'>('all')
  const [mvtTypeFilter, setMvtTypeFilter] = useState<'all' | StockMovementType>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustProductId, setAdjustProductId] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const canAdjust = isSuperAdmin || userRole === 'owner' || userRole === 'manager'

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  )

  const kpis = useMemo(() => {
    const low = products.filter(
      (p) => getStockHealth(Number(p.quantity), Number(p.low_stock_alert)) === 'low'
    ).length
    const out = products.filter(
      (p) => getStockHealth(Number(p.quantity), Number(p.low_stock_alert)) === 'out'
    ).length
    return {
      totalSkus: products.length,
      low,
      out,
      movementsCount: movements.length,
    }
  }, [products, movements.length])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      const health = getStockHealth(Number(p.quantity), Number(p.low_stock_alert))
      if (healthFilter !== 'all' && health !== healthFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_ar?.toLowerCase().includes(q) ?? false) ||
        (p.name_fr?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [products, search, healthFilter])

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase()
    return movements.filter((m) => {
      if (mvtTypeFilter !== 'all' && m.movement_type !== mvtTypeFilter) return false

      const createdDay = m.created_at.slice(0, 10)
      if (dateFrom && createdDay < dateFrom) return false
      if (dateTo && createdDay > dateTo) return false

      if (!q) return true
      const prod = productMap.get(m.product_id)
      const noteMatch = m.note?.toLowerCase().includes(q) ?? false
      if (!prod) return noteMatch
      return (
        noteMatch ||
        prod.name.toLowerCase().includes(q) ||
        (prod.name_ar?.toLowerCase().includes(q) ?? false) ||
        (prod.name_fr?.toLowerCase().includes(q) ?? false) ||
        (prod.barcode?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [movements, mvtTypeFilter, dateFrom, dateTo, search, productMap])

  function handleAdjusted(updatedProduct: Product, newMovement: StockMovement | null) {
    setProducts((prev) =>
      prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
    )
    if (newMovement) {
      setMovements((prev) => [newMovement, ...prev])
    }
    setSuccessMsg(t('inventory.adjust.success'))
    router.refresh()
  }

  return (
    <div dir={dir} className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('inventory.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">{t('inventory.subtitle')}</p>
        </div>

        {canAdjust && (
          <button
            type="button"
            onClick={() => {
              setAdjustProductId(null)
              setAdjustOpen(true)
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors self-start"
          >
            <SlidersHorizontal size={16} />
            <span>{t('inventory.adjust_btn')}</span>
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('inventory.kpi.total_skus')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">{kpis.totalSkus}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Warehouse size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('inventory.kpi.low_stock')}</p>
            <p className="text-2xl font-bold text-amber-600 mt-1.5">{kpis.low}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('inventory.kpi.out_of_stock')}</p>
            <p className="text-2xl font-bold text-red-600 mt-1.5">{kpis.out}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <PackageX size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('inventory.kpi.movements_count')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">{kpis.movementsCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <History size={20} />
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm bg-green-50 text-green-700 border border-green-200">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Onglets */}
      <div className="flex items-center gap-2 border-b border-gray-200">
        <button
          type="button"
          onClick={() => setActiveTab('levels')}
          className={cn(
            'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors',
            activeTab === 'levels'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          )}
        >
          {t('inventory.tab.levels')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('movements')}
          className={cn(
            'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors',
            activeTab === 'movements'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          )}
        >
          {t('inventory.tab.movements')}
        </button>
      </div>

      {/* Filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('products.search_placeholder')}
            className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {activeTab === 'levels' ? (
          <select
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value as 'all' | 'ok' | 'low' | 'out')}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">{t('products.filter.all_status')}</option>
            <option value="ok">{t('inventory.status.ok')}</option>
            <option value="low">{t('inventory.status.low')}</option>
            <option value="out">{t('inventory.status.out')}</option>
          </select>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={mvtTypeFilter}
              onChange={(e) => setMvtTypeFilter(e.target.value as 'all' | StockMovementType)}
              className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="all">{t('inventory.mvt.all_types')}</option>
              {(Object.keys(MOVEMENT_BADGE) as StockMovementType[]).map((mt) => (
                <option key={mt} value={mt}>
                  {t(`inventory.mvt.${mt}` as TranslationKey)}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label={t('inventory.mvt.from')}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none"
            />
            <input
              type="date"
              aria-label={t('inventory.mvt.to')}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none"
            />
          </div>
        )}
      </div>

      {/* Contenu Onglet 1 : État du stock */}
      {activeTab === 'levels' ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-gray-500 text-xs uppercase">
                  <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.product')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.codes')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('products.col.stock')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('products.field.low_stock_alert')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('products.kpi.stock_value')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.status')}</th>
                  {canAdjust && (
                    <th className="text-end py-3.5 px-4 font-semibold">{t('common.actions')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={canAdjust ? 7 : 6} className="py-12 text-center text-gray-400">
                      {t('products.empty')}
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const qty = Number(p.quantity)
                    const alert = Number(p.low_stock_alert)
                    const health = getStockHealth(qty, alert)
                    const val = qty * Number(p.purchase_price)

                    return (
                      <tr key={p.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-gray-900">
                          {getLocalizedProductName(p, lang)}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-gray-500" dir="ltr">
                          {p.barcode || p.sku || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-end font-semibold">
                          <span
                            className={cn(
                              health === 'out'
                                ? 'text-red-600'
                                : health === 'low'
                                ? 'text-amber-600'
                                : 'text-gray-900'
                            )}
                          >
                            {qty} {p.unit}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-end text-gray-500">
                          {alert} {p.unit}
                        </td>
                        <td className="py-3.5 px-4 text-end text-gray-700 whitespace-nowrap">
                          {formatTND(val, lang)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={cn(
                              'inline-flex px-2.5 py-1 rounded-full text-xs font-medium',
                              health === 'out'
                                ? 'bg-red-100 text-red-700'
                                : health === 'low'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-emerald-100 text-emerald-700'
                            )}
                          >
                            {t(`inventory.status.${health}` as TranslationKey)}
                          </span>
                        </td>
                        {canAdjust && (
                          <td className="py-3.5 px-4 text-end">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustProductId(p.id)
                                setAdjustOpen(true)
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
                            >
                              <SlidersHorizontal size={13} />
                              <span>{t('inventory.adjust_btn')}</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Contenu Onglet 2 : Historique des mouvements */
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-gray-500 text-xs uppercase">
                  <th className="text-start py-3.5 px-4 font-semibold">{t('inventory.mvt.date')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.product')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('inventory.mvt.type')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('inventory.mvt.qty')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('inventory.mvt.before_after')}</th>
                  <th className="text-end py-3.5 px-4 font-semibold">{t('inventory.mvt.cost')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('inventory.mvt.note')}</th>
                  <th className="text-start py-3.5 px-4 font-semibold">{t('inventory.mvt.by')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400">
                      {t('inventory.mvt.empty')}
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((m) => {
                    const prod = productMap.get(m.product_id)
                    const badge = MOVEMENT_BADGE[m.movement_type]
                    const performer = m.performed_by
                      ? performerNames[m.performed_by] || m.performed_by.slice(0, 8)
                      : '—'

                    return (
                      <tr key={m.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3.5 px-4 text-xs text-gray-500 whitespace-nowrap">
                          {new Date(m.created_at).toLocaleString(
                            lang === 'ar' ? 'ar-TN' : 'fr-TN',
                            { dateStyle: 'short', timeStyle: 'short' }
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-gray-900">
                          {prod ? getLocalizedProductName(prod, lang) : m.product_id.slice(0, 8)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium',
                              badge.style
                            )}
                          >
                            {badge.isPositive ? (
                              <ArrowUpRight size={12} />
                            ) : (
                              <ArrowDownRight size={12} />
                            )}
                            {t(`inventory.mvt.${m.movement_type}` as TranslationKey)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-end font-semibold whitespace-nowrap">
                          <span className={badge.isPositive ? 'text-emerald-600' : 'text-red-600'}>
                            {badge.isPositive ? '+' : '-'}
                            {Number(m.quantity)} {prod?.unit ?? ''}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-end text-xs text-gray-500 whitespace-nowrap" dir="ltr">
                          {Number(m.quantity_before)} → {Number(m.quantity_after)}
                        </td>
                        <td className="py-3.5 px-4 text-end text-xs text-gray-600 whitespace-nowrap">
                          {m.unit_cost !== null ? formatTND(Number(m.unit_cost), lang) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-gray-600 max-w-xs truncate">
                          {m.note || m.reference_type || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-gray-500 whitespace-nowrap">
                          {performer}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <StockAdjustmentModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        storeId={storeId}
        products={products}
        initialProductId={adjustProductId}
        onAdjusted={handleAdjusted}
      />
    </div>
  )
}
