'use client'
// components/purchases/purchases-manager.tsx
// Gestion des achats : KPIs, filtres, création, réception stock (RPC) et paiements
import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Plus,
  Receipt,
  Search,
  Trash2,
  WalletCards,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { PurchaseFormModal } from '@/components/purchases/purchase-form-modal'
import { PurchaseDetailsModal } from '@/components/purchases/purchase-details-modal'
import type {
  MemberRole,
  PaymentStatus,
  Product,
  PurchaseInvoice,
  Supplier,
} from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface PurchasesManagerProps {
  storeId: string
  userId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialInvoices: PurchaseInvoice[]
  initialSuppliers: Supplier[]
  products: Product[]
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

export function PurchasesManager({
  storeId,
  userId,
  userRole,
  isSuperAdmin,
  initialInvoices,
  initialSuppliers,
  products,
}: PurchasesManagerProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const canManage = isSuperAdmin || userRole === 'owner' || userRole === 'manager'
  const canDeleteDraft = isSuperAdmin || userRole === 'owner'

  const [invoices, setInvoices] = useState<PurchaseInvoice[]>(initialInvoices)
  const [suppliers, setSuppliers] = useState<Supplier[]>(initialSuppliers)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all')
  const [validationFilter, setValidationFilter] = useState<'all' | 'validated' | 'draft'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const supplierMap = useMemo(() => {
    const map = new Map<string, Supplier>()
    for (const s of suppliers) {
      map.set(s.id, s)
    }
    return map
  }, [suppliers])

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase()

    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.payment_status !== statusFilter) return false
      if (validationFilter === 'validated' && !inv.is_validated) return false
      if (validationFilter === 'draft' && inv.is_validated) return false

      const day = inv.invoice_date.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false

      if (q) {
        const sup = inv.supplier_id ? supplierMap.get(inv.supplier_id) : undefined
        const haystacks = [
          inv.invoice_number ?? '',
          sup?.name ?? '',
          inv.notes ?? '',
        ]
        if (!haystacks.some((h) => h.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [invoices, statusFilter, validationFilter, dateFrom, dateTo, search, supplierMap])

  const kpis = useMemo(() => {
    let total = 0
    let due = 0
    let unpaidCount = 0

    for (const inv of filteredInvoices) {
      total += Number(inv.total_amount)
      due += Number(inv.amount_due)
      if (inv.payment_status === 'unpaid' || inv.payment_status === 'partial') {
        unpaidCount += 1
      }
    }

    return {
      total,
      count: filteredInvoices.length,
      unpaidCount,
      due,
    }
  }, [filteredInvoices])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  function handleCreated(created: PurchaseInvoice, wasValidated: boolean) {
    setInvoices((prev) => [created, ...prev])
    setFeedback({
      type: 'success',
      text: wasValidated ? t('purchases.validated_ok') : t('purchases.created_ok'),
    })
  }

  function handleUpdated(updated: PurchaseInvoice, message: string) {
    setInvoices((prev) => prev.map((inv) => (inv.id === updated.id ? updated : inv)))
    setSelectedInvoice(updated)
    setFeedback({ type: 'success', text: message })
  }

  async function handleDeleteDraft(invoice: PurchaseInvoice) {
    if (!canDeleteDraft || invoice.is_validated) return
    if (!window.confirm(t('purchases.delete_confirm'))) return

    setBusyId(invoice.id)
    setFeedback(null)

    try {
      const { error } = await supabase
        .from('purchase_invoices')
        .delete()
        .eq('id', invoice.id)
        .eq('store_id', storeId)

      if (error) {
        setFeedback({ type: 'error', text: error.message })
        return
      }

      setInvoices((prev) => prev.filter((i) => i.id !== invoice.id))
      setFeedback({ type: 'success', text: t('purchases.deleted') })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">{t('purchases.title')}</h1>
            {!canManage && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('purchases.subtitle')}</p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <Plus size={17} />
            <span>{t('purchases.add_btn')}</span>
          </button>
        )}
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={cn(
            'rounded-xl px-4 py-3 text-sm border',
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('purchases.kpi.total')}</span>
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
            <span className="text-xs font-medium text-gray-500">{t('purchases.kpi.count')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.count}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('purchases.kpi.unpaid_count')}
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertCircle size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-amber-700 tabular-nums">{kpis.unpaidCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('purchases.kpi.due')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <WalletCards size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
            {formatTND(kpis.due, lang)}
          </p>
        </div>
      </div>

      {/* Filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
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
              placeholder={t('purchases.search_placeholder')}
              className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">{t('purchases.filter.all_statuses')}</option>
              <option value="paid">{t('payment.status.paid')}</option>
              <option value="partial">{t('payment.status.partial')}</option>
              <option value="unpaid">{t('payment.status.unpaid')}</option>
            </select>
          </div>

          <select
            value={validationFilter}
            onChange={(e) =>
              setValidationFilter(e.target.value as 'all' | 'validated' | 'draft')
            }
            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">{t('purchases.filter.all_validation')}</option>
            <option value="validated">{t('purchases.filter.validated')}</option>
            <option value="draft">{t('purchases.filter.draft')}</option>
          </select>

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

      {/* Tableau des factures d'achat */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('purchases.col.number')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('purchases.col.date')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('purchases.col.supplier')}</th>
                <th className="px-4 py-3 text-center font-semibold">
                  {t('purchases.col.stock_status')}
                </th>
                <th className="px-4 py-3 text-end font-semibold">{t('purchases.col.total')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('purchases.col.paid')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('purchases.col.due')}</th>
                <th className="px-4 py-3 text-center font-semibold">{t('purchases.col.status')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('purchases.empty')}
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const sup = inv.supplier_id ? supplierMap.get(inv.supplier_id) : null

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedInvoice(inv)}
                      className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-900 whitespace-nowrap">
                        {inv.invoice_number || inv.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                        {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                          new Date(inv.invoice_date)
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {sup ? (
                          <span className="font-medium text-gray-900">{sup.name}</span>
                        ) : (
                          <span className="text-xs text-gray-400">
                            {t('purchases.field.no_supplier')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border',
                            inv.is_validated
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-gray-100 text-gray-600 border-gray-200'
                          )}
                        >
                          {inv.is_validated ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          {inv.is_validated
                            ? t('purchases.status.validated')
                            : t('purchases.status.draft')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                        {formatTND(Number(inv.total_amount), lang)}
                      </td>
                      <td className="px-4 py-3 text-end text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(inv.amount_paid), lang)}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums whitespace-nowrap">
                        <span
                          className={cn(
                            Number(inv.amount_due) > 0
                              ? 'text-rose-600 font-semibold'
                              : 'text-gray-400'
                          )}
                        >
                          {formatTND(Number(inv.amount_due), lang)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border',
                            STATUS_STYLES[inv.payment_status]
                          )}
                        >
                          {t(`payment.status.${inv.payment_status}` as TranslationKey)}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 text-end whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                          >
                            <Eye size={14} />
                            <span>{t('sales.details')}</span>
                          </button>
                          {canDeleteDraft && !inv.is_validated && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleDeleteDraft(inv)}
                              className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              title={t('common.delete')}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modale nouvelle facture d'achat */}
      <PurchaseFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        storeId={storeId}
        userId={userId}
        suppliers={suppliers}
        products={products}
        onSupplierCreated={(created) =>
          setSuppliers((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
          )
        }
        onCreated={handleCreated}
      />

      {/* Modale détails facture d'achat */}
      <PurchaseDetailsModal
        invoice={selectedInvoice}
        storeId={storeId}
        supplierName={
          selectedInvoice?.supplier_id
            ? (supplierMap.get(selectedInvoice.supplier_id)?.name ?? null)
            : null
        }
        canManage={canManage}
        onClose={() => setSelectedInvoice(null)}
        onUpdated={handleUpdated}
      />
    </div>
  )
}
