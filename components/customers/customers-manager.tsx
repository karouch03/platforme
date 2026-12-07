'use client'
// components/customers/customers-manager.tsx
// Gestion des clients : KPIs, recherche, filtres, CRUD et historique d'achats
import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  History,
  Mail,
  MapPin,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { CustomerFormModal } from '@/components/customers/customer-form-modal'
import {
  CustomerHistoryModal,
  type CustomerSaleSummary,
} from '@/components/customers/customer-history-modal'
import type { Customer, MemberRole } from '@/types/database'

interface CustomersManagerProps {
  storeId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialCustomers: Customer[]
  initialSales: CustomerSaleSummary[]
}

type CustomerFilter = 'all' | 'with_credit' | 'active' | 'inactive'

export function CustomersManager({
  storeId,
  userRole,
  isSuperAdmin,
  initialCustomers,
  initialSales,
}: CustomersManagerProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const canWrite =
    isSuperAdmin || userRole === 'owner' || userRole === 'manager' || userRole === 'cashier'
  const canDelete = isSuperAdmin || userRole === 'owner' || userRole === 'manager'

  const [customers, setCustomers] = useState<Customer[]>(initialCustomers)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<CustomerFilter>('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const kpis = useMemo(() => {
    let purchases = 0
    let paid = 0
    let credit = 0
    for (const c of customers) {
      purchases += Number(c.total_purchases)
      paid += Number(c.total_paid)
      credit += Number(c.credit_balance)
    }
    return {
      total: customers.length,
      purchases,
      paid,
      credit,
    }
  }, [customers])

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase()

    return customers.filter((c) => {
      if (filter === 'with_credit' && Number(c.credit_balance) <= 0) return false
      if (filter === 'active' && !c.is_active) return false
      if (filter === 'inactive' && c.is_active) return false

      if (q) {
        const fields = [c.name, c.phone ?? '', c.email ?? '', c.address ?? '']
        if (!fields.some((f) => f.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [customers, filter, search])

  const historySales = useMemo(() => {
    if (!historyCustomer) return []
    return initialSales.filter((s) => s.customer_id === historyCustomer.id)
  }, [historyCustomer, initialSales])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  function handleOpenCreate() {
    setEditingCustomer(null)
    setFormOpen(true)
  }

  function handleOpenEdit(customer: Customer) {
    setEditingCustomer(customer)
    setFormOpen(true)
  }

  function handleSaved(saved: Customer, isEdit: boolean) {
    setCustomers((prev) => {
      const next = isEdit
        ? prev.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev]
      return [...next].sort((a, b) => a.name.localeCompare(b.name))
    })
    setFeedback({ type: 'success', text: t('customers.saved') })
  }

  async function handleDelete(customer: Customer) {
    if (!canDelete) return
    if (!window.confirm(t('customers.delete_confirm'))) return

    setBusyId(customer.id)
    setFeedback(null)

    try {
      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', customer.id)
        .eq('store_id', storeId)

      if (error) {
        if (error.code === '23503') {
          const { data: updated, error: updErr } = await supabase
            .from('customers')
            .update({ is_active: false })
            .eq('id', customer.id)
            .eq('store_id', storeId)
            .select('*')
            .single()

          if (updErr) {
            setFeedback({ type: 'error', text: updErr.message })
          } else if (updated) {
            setCustomers((prev) =>
              prev.map((c) => (c.id === customer.id ? (updated as Customer) : c))
            )
            setFeedback({ type: 'success', text: t('customers.delete_fk_hint') })
          }
        } else {
          setFeedback({ type: 'error', text: error.message })
        }
        return
      }

      setCustomers((prev) => prev.filter((c) => c.id !== customer.id))
      setFeedback({ type: 'success', text: t('customers.deleted') })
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
            <h1 className="text-2xl font-bold text-gray-900">{t('customers.title')}</h1>
            {!canWrite && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('customers.subtitle')}</p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
          >
            <UserPlus size={17} />
            <span>{t('customers.add_btn')}</span>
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
            <span className="text-xs font-medium text-gray-500">{t('customers.kpi.total')}</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Users size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.total}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('customers.kpi.purchases')}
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
            <span className="text-xs font-medium text-gray-500">{t('customers.kpi.paid')}</span>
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
            <span className="text-xs font-medium text-gray-500">{t('customers.kpi.credit')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 tabular-nums">
            {formatTND(kpis.credit, lang)}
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
            placeholder={t('customers.search_placeholder')}
            className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as CustomerFilter)}
          className="sm:w-56 px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        >
          <option value="all">{t('customers.filter.all')}</option>
          <option value="with_credit">{t('customers.filter.with_credit')}</option>
          <option value="active">{t('customers.filter.active')}</option>
          <option value="inactive">{t('customers.filter.inactive')}</option>
        </select>
      </div>

      {/* Tableau des clients */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('customers.col.name')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('customers.col.contact')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('customers.col.purchases')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('customers.col.paid')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('customers.col.credit')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('customers.col.last_tx')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-gray-400">
                    {t('customers.empty')}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => {
                  const creditVal = Number(customer.credit_balance)

                  return (
                    <tr
                      key={customer.id}
                      className={cn(
                        'hover:bg-gray-50/70 transition-colors',
                        !customer.is_active && 'opacity-60'
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-900">{customer.name}</span>
                          {!customer.is_active && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                              {t('customers.filter.inactive')}
                            </span>
                          )}
                        </div>
                        {customer.address && (
                          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                            <MapPin size={11} />
                            <span className="truncate max-w-56">{customer.address}</span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        <div className="space-y-0.5">
                          {customer.phone && (
                            <div className="flex items-center gap-1.5 font-mono">
                              <Phone size={12} className="text-gray-400" />
                              <span>{customer.phone}</span>
                            </div>
                          )}
                          {customer.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail size={12} className="text-gray-400" />
                              <span>{customer.email}</span>
                            </div>
                          )}
                          {!customer.phone && !customer.email && (
                            <span className="text-gray-300">—</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-end font-medium text-gray-900 tabular-nums whitespace-nowrap">
                        {formatTND(Number(customer.total_purchases), lang)}
                      </td>

                      <td className="px-4 py-3 text-end text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(customer.total_paid), lang)}
                      </td>

                      <td className="px-4 py-3 text-end tabular-nums whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            creditVal > 0 ? 'text-rose-600' : 'text-gray-400'
                          )}
                        >
                          {formatTND(creditVal, lang)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                        {customer.last_transaction_at
                          ? new Intl.DateTimeFormat(locale, {
                              dateStyle: 'short',
                            }).format(new Date(customer.last_transaction_at))
                          : '—'}
                      </td>

                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryCustomer(customer)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                            title={t('customers.history_btn')}
                          >
                            <History size={14} />
                            <span>{t('customers.history_btn')}</span>
                          </button>

                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(customer)}
                              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
                              title={t('common.edit')}
                            >
                              <Edit3 size={15} />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={busyId === customer.id}
                              onClick={() => handleDelete(customer)}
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

      {/* Modale ajout / modification client */}
      <CustomerFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        storeId={storeId}
        customer={editingCustomer}
        onSaved={handleSaved}
      />

      {/* Modale historique d'achats du client */}
      <CustomerHistoryModal
        customer={historyCustomer}
        sales={historySales}
        onClose={() => setHistoryCustomer(null)}
      />
    </div>
  )
}
