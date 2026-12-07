'use client'
// components/suppliers/suppliers-manager.tsx
// Gestion des fournisseurs : KPIs, recherche, filtres, CRUD et fiche détails
import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { SupplierFormModal } from '@/components/suppliers/supplier-form-modal'
import { SupplierDetailsModal } from '@/components/suppliers/supplier-details-modal'
import type { MemberRole, Supplier } from '@/types/database'

interface SuppliersManagerProps {
  storeId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialSuppliers: Supplier[]
}

type SupplierFilter = 'all' | 'with_balance' | 'active' | 'inactive'

export function SuppliersManager({
  storeId,
  userRole,
  isSuperAdmin,
  initialSuppliers,
}: SuppliersManagerProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const canWrite = isSuperAdmin || userRole === 'owner' || userRole === 'manager'
  const canDelete = isSuperAdmin || userRole === 'owner'

  const [suppliers, setSuppliers] = useState<Supplier[]>(initialSuppliers)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SupplierFilter>('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [detailsSupplier, setDetailsSupplier] = useState<Supplier | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const kpis = useMemo(() => {
    let purchases = 0
    let paid = 0
    let balance = 0
    for (const s of suppliers) {
      purchases += Number(s.total_purchases)
      paid += Number(s.total_paid)
      balance += Number(s.balance_due)
    }
    return {
      total: suppliers.length,
      purchases,
      paid,
      balance,
    }
  }, [suppliers])

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase()

    return suppliers.filter((s) => {
      if (filter === 'with_balance' && Number(s.balance_due) <= 0) return false
      if (filter === 'active' && !s.is_active) return false
      if (filter === 'inactive' && s.is_active) return false

      if (q) {
        const fields = [s.name, s.phone ?? '', s.email ?? '', s.tax_number ?? '', s.address ?? '']
        if (!fields.some((f) => f.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [suppliers, filter, search])

  function handleOpenCreate() {
    setEditingSupplier(null)
    setFormOpen(true)
  }

  function handleOpenEdit(supplier: Supplier) {
    setEditingSupplier(supplier)
    setFormOpen(true)
  }

  function handleSaved(saved: Supplier, isEdit: boolean) {
    setSuppliers((prev) => {
      const next = isEdit
        ? prev.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...prev]
      return [...next].sort((a, b) => a.name.localeCompare(b.name))
    })
    setFeedback({ type: 'success', text: t('suppliers.saved') })
  }

  function handlePaymentRecorded(updatedSupplier: Supplier) {
    setSuppliers((prev) =>
      prev.map((s) => (s.id === updatedSupplier.id ? updatedSupplier : s))
    )
    setDetailsSupplier(updatedSupplier)
  }

  async function handleDelete(supplier: Supplier) {
    if (!canDelete) return
    if (!window.confirm(t('suppliers.delete_confirm'))) return

    setBusyId(supplier.id)
    setFeedback(null)

    try {
      const { error } = await supabase
        .from('suppliers')
        .delete()
        .eq('id', supplier.id)
        .eq('store_id', storeId)

      if (error) {
        if (error.code === '23503') {
          const { data: updated, error: updErr } = await supabase
            .from('suppliers')
            .update({ is_active: false })
            .eq('id', supplier.id)
            .eq('store_id', storeId)
            .select('*')
            .single()

          if (updErr) {
            setFeedback({ type: 'error', text: updErr.message })
          } else if (updated) {
            setSuppliers((prev) =>
              prev.map((s) => (s.id === supplier.id ? (updated as Supplier) : s))
            )
            setFeedback({ type: 'success', text: t('suppliers.delete_fk_hint') })
          }
        } else {
          setFeedback({ type: 'error', text: error.message })
        }
        return
      }

      setSuppliers((prev) => prev.filter((s) => s.id !== supplier.id))
      setFeedback({ type: 'success', text: t('suppliers.deleted') })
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
            <h1 className="text-2xl font-bold text-gray-900">{t('suppliers.title')}</h1>
            {!canWrite && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('suppliers.subtitle')}</p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <Plus size={17} />
            <span>{t('suppliers.add_btn')}</span>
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
            <span className="text-xs font-medium text-gray-500">{t('suppliers.kpi.total')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Truck size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.total}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('suppliers.kpi.purchases')}
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.purchases, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('suppliers.kpi.paid')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-emerald-700 tabular-nums">
            {formatTND(kpis.paid, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('suppliers.kpi.balance')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
            {formatTND(kpis.balance, lang)}
          </p>
        </div>
      </div>

      {/* Recherche & Filtres */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('suppliers.search_placeholder')}
            className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as SupplierFilter)}
          className="sm:w-56 px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        >
          <option value="all">{t('suppliers.filter.all')}</option>
          <option value="with_balance">{t('suppliers.filter.with_balance')}</option>
          <option value="active">{t('suppliers.filter.active')}</option>
          <option value="inactive">{t('suppliers.filter.inactive')}</option>
        </select>
      </div>

      {/* Tableau des fournisseurs */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('suppliers.col.name')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('suppliers.col.contact')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('suppliers.col.tax_number')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('suppliers.col.purchases')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('suppliers.col.paid')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('suppliers.col.balance')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('suppliers.empty')}
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((supplier) => {
                  const balanceVal = Number(supplier.balance_due)

                  return (
                    <tr
                      key={supplier.id}
                      className={cn(
                        'hover:bg-gray-50/70 transition-colors',
                        !supplier.is_active && 'opacity-60'
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-900">{supplier.name}</span>
                          {!supplier.is_active && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                              {t('suppliers.filter.inactive')}
                            </span>
                          )}
                        </div>
                        {supplier.address && (
                          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                            <MapPin size={11} />
                            <span className="truncate max-w-56">{supplier.address}</span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        <div className="space-y-0.5">
                          {supplier.phone && (
                            <div className="flex items-center gap-1.5 font-mono">
                              <Phone size={12} className="text-gray-400" />
                              <span>{supplier.phone}</span>
                            </div>
                          )}
                          {supplier.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail size={12} className="text-gray-400" />
                              <span>{supplier.email}</span>
                            </div>
                          )}
                          {!supplier.phone && !supplier.email && (
                            <span className="text-gray-300">—</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-gray-600">
                        {supplier.tax_number || '—'}
                      </td>

                      <td className="px-4 py-3 text-end font-medium text-gray-900 tabular-nums whitespace-nowrap">
                        {formatTND(Number(supplier.total_purchases), lang)}
                      </td>

                      <td className="px-4 py-3 text-end text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(supplier.total_paid), lang)}
                      </td>

                      <td className="px-4 py-3 text-end tabular-nums whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            balanceVal > 0 ? 'text-rose-600' : 'text-gray-400'
                          )}
                        >
                          {formatTND(balanceVal, lang)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailsSupplier(supplier)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                          >
                            <Eye size={14} />
                            <span>{t('suppliers.details_btn')}</span>
                          </button>

                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(supplier)}
                              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
                              title={t('common.edit')}
                            >
                              <Edit3 size={15} />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={busyId === supplier.id}
                              onClick={() => handleDelete(supplier)}
                              className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 transition-colors"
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

      {/* Modale ajout / modification fournisseur */}
      <SupplierFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        storeId={storeId}
        supplier={editingSupplier}
        onSaved={handleSaved}
      />

      {/* Modale fiche fournisseur & règlements */}
      <SupplierDetailsModal
        supplier={detailsSupplier}
        storeId={storeId}
        canWrite={canWrite}
        onClose={() => setDetailsSupplier(null)}
        onPaymentRecorded={handlePaymentRecorded}
      />
    </div>
  )
}
