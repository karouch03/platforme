// app/(dashboard)/expenses/page.tsx
// Module 11 : Gestion des dépenses et catégories
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { ExpensesManager } from '@/components/expenses/expenses-manager'
import type { Expense, ExpenseCategory } from '@/types/database'

async function ExpensesContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'accountant' ||
    ctx.role === 'viewer'

  if (!allowed) {
    redirect('/dashboard')
  }

  const supabase = await createClient()

  const [{ data: expensesData }, { data: categoriesData }] = await Promise.all([
    supabase
      .from('expenses')
      .select('*')
      .eq('store_id', ctx.store.id)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('expense_categories')
      .select('*')
      .or(`store_id.is.null,store_id.eq.${ctx.store.id}`)
      .order('is_system', { ascending: false })
      .order('name', { ascending: true }),
  ])

  return (
    <ExpensesManager
      storeId={ctx.store.id}
      userId={ctx.user.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialExpenses={(expensesData ?? []) as Expense[]}
      initialCategories={(categoriesData ?? []) as ExpenseCategory[]}
    />
  )
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-56 bg-gray-200 rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white rounded-2xl border border-gray-100" />
            ))}
          </div>
          <div className="h-80 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <ExpensesContent />
    </Suspense>
  )
}
