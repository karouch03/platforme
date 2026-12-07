// app/(dashboard)/reports/page.tsx
// Module 13 : Rapports financiers, rentabilité et export Excel
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import {
  ReportsManager,
  type ReportExpenseCategoryRow,
  type ReportExpenseRow,
  type ReportPaymentRow,
  type ReportProductRow,
  type ReportSaleLineRow,
  type ReportSaleReturnItemRow,
  type ReportSaleReturnRow,
  type ReportSaleRow,
} from '@/components/reports/reports-manager'

async function ReportsContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'accountant'

  if (!allowed) {
    redirect('/dashboard')
  }

  const supabase = await createClient()

  const [
    { data: salesData },
    { data: linesData },
    { data: paymentsData },
    { data: expensesData },
    { data: categoriesData },
    { data: productsData },
    { data: returnsData },
    { data: returnItemsData },
  ] = await Promise.all([
    supabase
      .from('sales')
      .select('id, sale_date, total_amount, amount_paid, amount_due, payment_status')
      .eq('store_id', ctx.store.id)
      .order('sale_date', { ascending: false })
      .limit(2000),
    supabase
      .from('sale_lines')
      .select('id, sale_id, product_id, description, quantity, unit_price, unit_cost, line_total')
      .eq('store_id', ctx.store.id)
      .limit(5000),
    supabase
      .from('sale_payments')
      .select('sale_id, payment_method, amount, payment_date')
      .eq('store_id', ctx.store.id)
      .limit(5000),
    supabase
      .from('expenses')
      .select('id, category_id, amount, expense_date, payment_method')
      .eq('store_id', ctx.store.id)
      .order('expense_date', { ascending: false })
      .limit(2000),
    supabase
      .from('expense_categories')
      .select('id, name, name_ar, name_fr')
      .or(`store_id.is.null,store_id.eq.${ctx.store.id}`),
    supabase
      .from('products')
      .select('id, name, name_ar, name_fr, purchase_price')
      .eq('store_id', ctx.store.id),
    supabase
      .from('sale_returns')
      .select('id, sale_id, total_amount, refund_method, created_at')
      .eq('store_id', ctx.store.id)
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('sale_return_items')
      .select('return_id, sale_item_id, product_id, quantity, subtotal')
      .eq('store_id', ctx.store.id)
      .limit(5000),
  ])

  return (
    <ReportsManager
      sales={(salesData ?? []) as ReportSaleRow[]}
      saleLines={(linesData ?? []) as ReportSaleLineRow[]}
      salePayments={(paymentsData ?? []) as ReportPaymentRow[]}
      expenses={(expensesData ?? []) as ReportExpenseRow[]}
      expenseCategories={(categoriesData ?? []) as ReportExpenseCategoryRow[]}
      products={(productsData ?? []) as ReportProductRow[]}
      saleReturns={(returnsData ?? []) as ReportSaleReturnRow[]}
      saleReturnItems={(returnItemsData ?? []) as ReportSaleReturnItemRow[]}
    />
  )
}

export default function ReportsPage() {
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
          <div className="h-72 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  )
}
