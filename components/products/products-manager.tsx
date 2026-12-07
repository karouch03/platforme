'use client'
// components/products/products-manager.tsx
// Interface principale de gestion des produits, catégories et import Excel/CSV
import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Package,
  Plus,
  Search,
  Tag,
  FileSpreadsheet,
  Download,
  Pencil,
  Trash2,
  AlertTriangle,
  TrendingUp,
  Coins,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND, cn } from '@/lib/utils'
import {
  getLocalizedProductName,
  getLocalizedCategoryName,
  getStockHealth,
} from '@/lib/utils/product-helpers'
import { exportProductsToExcel } from '@/lib/utils/export-products'
import { ProductFormModal } from '@/components/products/product-form-modal'
import { CategoriesModal } from '@/components/products/categories-modal'
import { ImportProductsModal } from '@/components/products/import-products-modal'
import type { Category, MemberRole, Product } from '@/types/database'

interface ProductsManagerProps {
  storeId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialProducts: Product[]
  initialCategories: Category[]
}

export function ProductsManager({
  storeId,
  userRole,
  isSuperAdmin,
  initialProducts,
  initialCategories,
}: ProductsManagerProps) {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [products, setProducts] = useState<Product[]>(initialProducts)
  const [categories, setCategories] = useState<Category[]>(initialCategories)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null)

  const canManage = isSuperAdmin || userRole === 'owner' || userRole === 'manager'
  const canDelete = isSuperAdmin || userRole === 'owner'

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  )

  // KPIs calculés sur les produits actifs
  const kpis = useMemo(() => {
    const activeProducts = products.filter((p) => p.is_active)
    const stockCostValue = activeProducts.reduce(
      (sum, p) => sum + Number(p.quantity) * Number(p.purchase_price),
      0
    )
    const retailValue = activeProducts.reduce(
      (sum, p) => sum + Number(p.quantity) * Number(p.selling_price),
      0
    )
    const lowStockCount = activeProducts.filter(
      (p) => Number(p.quantity) <= Number(p.low_stock_alert)
    ).length

    return {
      activeCount: activeProducts.length,
      stockCostValue,
      retailValue,
      lowStockCount,
    }
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) {
        return false
      }

      const health = getStockHealth(Number(p.quantity), Number(p.low_stock_alert))
      if (statusFilter === 'in_stock' && (!p.is_active || health !== 'ok')) return false
      if (statusFilter === 'low_stock' && (!p.is_active || health !== 'low')) return false
      if (statusFilter === 'out_of_stock' && (!p.is_active || health !== 'out')) return false
      if (statusFilter === 'inactive' && p.is_active) return false

      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_ar?.toLowerCase().includes(q) ?? false) ||
        (p.name_fr?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [products, search, categoryFilter, statusFilter])

  function handleSavedProduct(saved: Product, isEdit: boolean) {
    if (isEdit) {
      setProducts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))
    } else {
      setProducts((prev) => [saved, ...prev])
    }
    setFeedback({ type: 'success', text: t('products.saved') })
    router.refresh()
  }

  function handleImported(newProducts: Product[], updatedCategories: Category[]) {
    setCategories(updatedCategories)
    if (newProducts.length > 0) {
      setProducts((prev) => [...newProducts, ...prev])
      router.refresh()
    }
  }

  async function handleDelete(product: Product) {
    if (!canDelete) return
    if (!window.confirm(t('products.delete_confirm'))) return

    setBusyDeleteId(product.id)
    setFeedback(null)

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', product.id)
      .eq('store_id', storeId)

    if (!error) {
      if (product.image_url) {
        const marker = '/product-images/'
        const idx = product.image_url.indexOf(marker)
        if (idx !== -1) {
          const path = decodeURIComponent(product.image_url.slice(idx + marker.length).split('?')[0])
          await supabase.storage.from('product-images').remove([path])
        }
      }
      setBusyDeleteId(null)
      setProducts((prev) => prev.filter((p) => p.id !== product.id))
      setFeedback({ type: 'success', text: t('products.deleted') })
      router.refresh()
      return
    }

    // Si lié à des mouvements ou ventes (FK 23503), désactiver proprement à la place
    if (error.code === '23503') {
      const { data: deactivated, error: updateErr } = await supabase
        .from('products')
        .update({ is_active: false, is_available: false })
        .eq('id', product.id)
        .eq('store_id', storeId)
        .select('*')
        .single()

      setBusyDeleteId(null)
      if (!updateErr && deactivated) {
        setProducts((prev) => prev.map((p) => (p.id === product.id ? deactivated : p)))
        setFeedback({ type: 'success', text: t('products.delete_fk_hint') })
        router.refresh()
        return
      }
    }

    setBusyDeleteId(null)
    setFeedback({ type: 'error', text: error.message })
  }

  function handleExportExcel() {
    if (products.length === 0) {
      setFeedback({ type: 'warning', text: t('products.export_empty') })
      return
    }
    const count = exportProductsToExcel(products, categories, lang)
    setFeedback({ type: 'success', text: `${count} ${t('products.export_done')}` })
  }

  return (
    <div dir={dir} className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('products.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">{t('products.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Tag size={16} />
            <span>{t('products.categories_btn')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Download size={16} className="text-indigo-600" />
            <span>{t('products.export_btn')}</span>
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <FileSpreadsheet size={16} className="text-emerald-600" />
                <span>{t('products.import_btn')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null)
                  setFormOpen(true)
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
              >
                <Plus size={16} />
                <span>{t('products.add_btn')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('products.kpi.active')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">{kpis.activeCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Package size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('products.kpi.stock_value')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">
              {formatTND(kpis.stockCostValue, lang)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Coins size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('products.kpi.retail_value')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">
              {formatTND(kpis.retailValue, lang)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <TrendingUp size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{t('products.kpi.low_stock')}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1.5">{kpis.lowStockCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle size={20} />
          </div>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={cn(
            'flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm border',
            feedback.type === 'success'
              ? 'bg-green-50 text-green-700 border-green-200'
              : feedback.type === 'warning'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-red-50 text-red-700 border-red-200'
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={16} />
          ) : feedback.type === 'warning' ? (
            <AlertTriangle size={16} />
          ) : (
            <AlertCircle size={16} />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-col sm:flex-row gap-3">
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

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        >
          <option value="all">{t('products.filter.all_categories')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {getLocalizedCategoryName(c, lang)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        >
          <option value="all">{t('products.filter.all_status')}</option>
          <option value="in_stock">{t('products.filter.in_stock')}</option>
          <option value="low_stock">{t('products.filter.low_stock')}</option>
          <option value="out_of_stock">{t('products.filter.out_of_stock')}</option>
          <option value="inactive">{t('products.filter.inactive')}</option>
        </select>
      </div>

      {/* Tableau des produits */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/70 text-gray-500 text-xs uppercase">
                <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.product')}</th>
                <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.category')}</th>
                <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.codes')}</th>
                <th className="text-end py-3.5 px-4 font-semibold">{t('products.col.purchase')}</th>
                <th className="text-end py-3.5 px-4 font-semibold">{t('products.col.selling')}</th>
                <th className="text-end py-3.5 px-4 font-semibold">{t('products.col.stock')}</th>
                <th className="text-start py-3.5 px-4 font-semibold">{t('products.col.status')}</th>
                {canManage && (
                  <th className="text-end py-3.5 px-4 font-semibold">{t('common.actions')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="py-12 text-center text-gray-400">
                    {t('products.empty')}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const cat = p.category_id ? categoryMap.get(p.category_id) : undefined
                  const qty = Number(p.quantity)
                  const alert = Number(p.low_stock_alert)
                  const health = getStockHealth(qty, alert)

                  return (
                    <tr
                      key={p.id}
                      className={cn(
                        'hover:bg-gray-50/70 transition-colors',
                        !p.is_active && 'opacity-55 bg-gray-50/40'
                      )}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-100 border border-gray-200/80 shrink-0 flex items-center justify-center">
                            {p.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.image_url}
                                alt={getLocalizedProductName(p, lang)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package size={18} className="text-gray-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900">
                              {getLocalizedProductName(p, lang)}
                            </p>
                            {(p.name_ar || p.name_fr) && (
                              <p className="text-xs text-gray-400">
                                {lang === 'ar' ? p.name_fr || p.name : p.name_ar || ''}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: cat.color || '#6366f1' }}
                            />
                            {getLocalizedCategoryName(cat, lang)}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-gray-500" dir="ltr">
                        <div>{p.barcode || '—'}</div>
                        {p.sku && <div className="text-[11px] text-gray-400">{p.sku}</div>}
                      </td>

                      <td className="py-3.5 px-4 text-end text-gray-600 whitespace-nowrap">
                        {formatTND(Number(p.purchase_price), lang)}
                      </td>

                      <td className="py-3.5 px-4 text-end font-semibold text-gray-900 whitespace-nowrap">
                        {formatTND(Number(p.selling_price), lang)}
                      </td>

                      <td className="py-3.5 px-4 text-end whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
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

                      <td className="py-3.5 px-4">
                        {!p.is_active ? (
                          <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                            {t('products.filter.inactive')}
                          </span>
                        ) : health === 'out' ? (
                          <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                            {t('inventory.status.out')}
                          </span>
                        ) : health === 'low' ? (
                          <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                            {t('inventory.status.low')}
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                            {t('inventory.status.ok')}
                          </span>
                        )}
                      </td>

                      {canManage && (
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(p)
                                setFormOpen(true)
                              }}
                              className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-indigo-600"
                              title={t('common.edit')}
                            >
                              <Pencil size={15} />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={busyDeleteId === p.id}
                                onClick={() => handleDelete(p)}
                                className="p-2 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                title={t('common.delete')}
                              >
                                {busyDeleteId === p.id ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <Trash2 size={15} />
                                )}
                              </button>
                            )}
                          </div>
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

      {/* Modales */}
      <ProductFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        storeId={storeId}
        categories={categories}
        product={editingProduct}
        onSaved={handleSavedProduct}
      />

      <CategoriesModal
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
        storeId={storeId}
        categories={categories}
        canManage={canManage}
        canDelete={canDelete}
        onChanged={(cats) => {
          setCategories(cats)
          router.refresh()
        }}
      />

      <ImportProductsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        storeId={storeId}
        products={products}
        categories={categories}
        onImported={handleImported}
      />
    </div>
  )
}
