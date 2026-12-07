'use client'
// components/expenses/expenses-manager.tsx
// Gestion des dépenses : KPIs (mois, jour, top catégorie), filtres et CRUD
import { useMemo, useState } from 'react'
import {
  Calendar,
  CreditCard,
  Edit3,
  Filter,
  Flame,
  Plus,
  Receipt,
  Search,
  Tags,
  Trash2,
  Wallet,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import { ExpenseFormModal } from '@/components/expenses/expense-form-modal'
import { ExpenseCategoriesModal } from '@/components/expenses/expense-categories-modal'
import type { Expense, ExpenseCategory, MemberRole, PaymentMethod } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface ExpensesManagerProps {
  storeId: string
  userId: string
  userRole: MemberRole
  isSuperAdmin: boolean
  initialExpenses: Expense[]
  initialCategories: ExpenseCategory[]
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'check', 'credit', 'other']

export function ExpensesManager({
  storeId,
  userId,
  userRole,
  isSuperAdmin,
  initialExpenses,
  initialCategories,
}: ExpensesManagerProps) {
  const supabase = createClient()
  const { t, lang, isRTL, dir } = useLang()

  const canWrite =
    isSuperAdmin ||
    userRole === 'owner' ||
    userRole === 'manager' ||
    userRole === 'accountant'
  const canDelete = isSuperAdmin || userRole === 'owner' || userRole === 'manager'
  const canManageCategories = isSuperAdmin || userRole === 'owner' || userRole === 'manager'
  const canDeleteCategories = isSuperAdmin || userRole === 'owner'

  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses)
  const [categories, setCategories] = useState<ExpenseCategory[]>(initialCategories)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const categoryMap = useMemo(() => {
    const map = new Map<string, ExpenseCategory>()
    for (const c of categories) {
      map.set(c.id, c)
    }
    return map
  }, [categories])

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase()

    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category_id !== categoryFilter) return false
      if (methodFilter !== 'all' && exp.payment_method !== methodFilter) return false

      const day = exp.expense_date.slice(0, 10)
      if (dateFrom && day < dateFrom) return false
      if (dateTo && day > dateTo) return false

      if (q) {
        const fields = [exp.description, exp.description_ar ?? '', exp.notes ?? '']
        if (!fields.some((f) => f.toLowerCase().includes(q))) return false
      }

      return true
    })
  }, [expenses, categoryFilter, methodFilter, dateFrom, dateTo, search])

  const kpis = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10)
    const monthPrefix = todayStr.slice(0, 7)

    let monthTotal = 0
    let todayTotal = 0
    const byCatMonth = new Map<string, number>()
    const byCatAll = new Map<string, number>()

    for (const exp of expenses) {
      const amt = Number(exp.amount)
      const day = exp.expense_date.slice(0, 10)
      const catKey = exp.category_id ?? '__none__'

      byCatAll.set(catKey, (byCatAll.get(catKey) ?? 0) + amt)

      if (day.startsWith(monthPrefix)) {
        monthTotal += amt
        byCatMonth.set(catKey, (byCatMonth.get(catKey) ?? 0) + amt)
      }
      if (day === todayStr) {
        todayTotal += amt
      }
    }

    const sourceMap = byCatMonth.size > 0 ? byCatMonth : byCatAll
    let topCatId: string | null = null
    let topCatAmount = 0
    for (const [key, val] of sourceMap.entries()) {
      if (val > topCatAmount) {
        topCatAmount = val
        topCatId = key
      }
    }

    let topCategoryLabel = '—'
    if (topCatId && topCatId !== '__none__') {
      const cat = categoryMap.get(topCatId)
      if (cat) {
        topCategoryLabel = isRTL ? cat.name_ar || cat.name : cat.name_fr || cat.name
      }
    } else if (topCatId === '__none__') {
      topCategoryLabel = t('expenses.field.no_category')
    }

    return {
      monthTotal,
      todayTotal,
      topCategoryLabel,
      topCatAmount,
      count: filteredExpenses.length,
    }
  }, [expenses, filteredExpenses.length, categoryMap, isRTL, t])

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  function handleOpenCreate() {
    setEditingExpense(null)
    setFormOpen(true)
  }

  function handleOpenEdit(exp: Expense) {
    setEditingExpense(exp)
    setFormOpen(true)
  }

  function handleSaved(saved: Expense, isEdit: boolean) {
    setExpenses((prev) => {
      const next = isEdit
        ? prev.map((e) => (e.id === saved.id ? saved : e))
        : [saved, ...prev]
      return [...next].sort((a, b) => b.expense_date.localeCompare(a.expense_date))
    })
    setFeedback({ type: 'success', text: t('expenses.saved') })
  }

  async function handleDelete(exp: Expense) {
    if (!canDelete) return
    if (!window.confirm(t('expenses.delete_confirm'))) return

    setBusyId(exp.id)
    setFeedback(null)

    try {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', exp.id)
        .eq('store_id', storeId)

      if (error) {
        setFeedback({ type: 'error', text: error.message })
        return
      }

      setExpenses((prev) => prev.filter((e) => e.id !== exp.id))
      setFeedback({ type: 'success', text: t('expenses.deleted') })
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
            <h1 className="text-2xl font-bold text-gray-900">{t('expenses.title')}</h1>
            {!canWrite && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {t('common.read_only')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{t('expenses.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
          >
            <Tags size={16} />
            <span>{t('expenses.categories_btn')}</span>
          </button>

          {canWrite && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Plus size={17} />
              <span>{t('expenses.add_btn')}</span>
            </button>
          )}
        </div>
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
            <span className="text-xs font-medium text-gray-500">{t('expenses.kpi.month')}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.monthTotal, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('expenses.kpi.today')}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">
            {formatTND(kpis.todayTotal, lang)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              {t('expenses.kpi.top_category')}
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Flame size={16} />
            </div>
          </div>
          <p className="mt-2 text-base font-bold text-gray-900 truncate">
            {kpis.topCategoryLabel}
          </p>
          {kpis.topCatAmount > 0 && (
            <p className="text-xs text-indigo-600 font-semibold tabular-nums">
              {formatTND(kpis.topCatAmount, lang)}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">{t('expenses.kpi.count')}</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 tabular-nums">{kpis.count}</p>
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
              placeholder={t('expenses.search_placeholder')}
              className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="relative">
            <Filter
              size={15}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">{t('expenses.filter.all_categories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {isRTL ? c.name_ar || c.name : c.name_fr || c.name}
                </option>
              ))}
            </select>
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">{t('expenses.filter.all_methods')}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {t(`payment.method.${m}` as TranslationKey)}
              </option>
            ))}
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

      {/* Tableau des dépenses */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{t('expenses.col.date')}</th>
                <th className="px-4 py-3 text-start font-semibold">{t('expenses.col.category')}</th>
                <th className="px-4 py-3 text-start font-semibold">
                  {t('expenses.col.description')}
                </th>
                <th className="px-4 py-3 text-start font-semibold">{t('expenses.col.method')}</th>
                <th className="px-4 py-3 text-end font-semibold">{t('expenses.col.amount')}</th>
                {(canWrite || canDelete) && (
                  <th className="px-4 py-3 text-end font-semibold">{t('common.actions')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite || canDelete ? 6 : 5}
                    className="px-4 py-12 text-center text-sm text-gray-400"
                  >
                    {t('expenses.empty')}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => {
                  const cat = exp.category_id ? categoryMap.get(exp.category_id) : null
                  const catLabel = cat
                    ? isRTL
                      ? cat.name_ar || cat.name
                      : cat.name_fr || cat.name
                    : t('expenses.field.no_category')
                  const desc = isRTL
                    ? exp.description_ar || exp.description
                    : exp.description

                  return (
                    <tr key={exp.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                        {new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(
                          new Date(exp.expense_date)
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                          {catLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{desc}</p>
                        {exp.notes && (
                          <p className="text-xs text-gray-400 mt-0.5 truncate max-w-xs">
                            {exp.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-xs font-medium">
                          {t(`payment.method.${exp.payment_method}` as TranslationKey)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end font-bold text-rose-600 tabular-nums whitespace-nowrap">
                        {formatTND(Number(exp.amount), lang)}
                      </td>
                      {(canWrite || canDelete) && (
                        <td className="px-4 py-3 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(exp)}
                                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                                title={t('common.edit')}
                              >
                                <Edit3 size={15} />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                disabled={busyId === exp.id}
                                onClick={() => handleDelete(exp)}
                                className="p-1.5 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                                title={t('common.delete')}
                              >
                                <Trash2 size={15} />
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

      {/* Modale ajout / modification dépense */}
      <ExpenseFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        storeId={storeId}
        userId={userId}
        expense={editingExpense}
        categories={categories}
        onSaved={handleSaved}
      />

      {/* Modale catégories de dépenses */}
      <ExpenseCategoriesModal
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
        storeId={storeId}
        categories={categories}
        canAdd={canManageCategories}
        canDelete={canDeleteCategories}
        onCategoriesChange={setCategories}
      />
    </div>
  )
}
