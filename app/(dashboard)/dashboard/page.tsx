// app/(dashboard)/dashboard/page.tsx
// Tableau de bord principal — protégé par (dashboard)/layout.tsx + Suspense
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import {
  DashboardOverview,
  type DashboardLowStockRow,
  type DashboardSaleRow,
  type DashboardTopProductRow,
} from '@/components/dashboard/dashboard-overview'

async function DashboardContent() {
  const ctx = await getStoreContext()
  const supabase = await createClient()
  const storeId = ctx.store.id

  const now = new Date()
  const today = now.toISOString().split('T')[0]
  const monthStart = `${today.slice(0, 7)}-01`
  const thirtyDaysAgoDate = new Date(now)
  thirtyDaysAgoDate.setDate(now.getDate() - 30)
  const thirtyDaysAgo = thirtyDaysAgoDate.toISOString().split('T')[0]
  const minSalesDate = monthStart < thirtyDaysAgo ? monthStart : thirtyDaysAgo

  const [salesRes, expensesRes, productsRes, customersRes] = await Promise.all([
    supabase
      .from('sales')
      .select('id, sale_number, sale_date, customer_id, total_amount, payment_status')
      .eq('store_id', storeId)
      .gte('sale_date', minSalesDate)
      .order('sale_date', { ascending: false })
      .limit(500),
    supabase
      .from('expenses')
      .select('amount, expense_date')
      .eq('store_id', storeId)
      .gte('expense_date', monthStart),
    supabase
      .from('products')
      .select('id, name, name_ar, name_fr, quantity, low_stock_alert, unit')
      .eq('store_id', storeId)
      .eq('is_active', true)
      .order('quantity', { ascending: true }),
    supabase.from('customers').select('id, name').eq('store_id', storeId),
  ])

  const sales = salesRes.data ?? []
  const expenses = expensesRes.data ?? []
  const products = productsRes.data ?? []
  const customers = customersRes.data ?? []

  const customerMap = new Map<string, string>()
  for (const c of customers) customerMap.set(c.id, c.name)

  const productMap = new Map<
    string,
    { id: string; name: string; name_ar: string | null; name_fr: string | null; quantity: number }
  >()
  for (const p of products) {
    productMap.set(p.id, {
      id: p.id,
      name: p.name,
      name_ar: p.name_ar,
      name_fr: p.name_fr,
      quantity: Number(p.quantity),
    })
  }

  let todaySales = 0
  let monthSales = 0
  const last30SaleIds: string[] = []
  for (const s of sales) {
    const day = s.sale_date.slice(0, 10)
    const total = Number(s.total_amount ?? 0)
    if (day === today) todaySales += total
    if (day >= monthStart) monthSales += total
    if (day >= thirtyDaysAgo) last30SaleIds.push(s.id)
  }

  let todayExpenses = 0
  let monthExpenses = 0
  for (const e of expenses) {
    const amt = Number(e.amount ?? 0)
    monthExpenses += amt
    if (e.expense_date.slice(0, 10) === today) todayExpenses += amt
  }

  const recentSales: DashboardSaleRow[] = sales.slice(0, 6).map((s) => ({
    id: s.id,
    sale_number: s.sale_number,
    sale_date: s.sale_date,
    customer_name: s.customer_id ? (customerMap.get(s.customer_id) ?? null) : null,
    total_amount: Number(s.total_amount ?? 0),
    payment_status: s.payment_status,
  }))

  const lowStockProducts: DashboardLowStockRow[] = products
    .filter((p) => Number(p.quantity) <= Number(p.low_stock_alert))
    .map((p) => ({
      id: p.id,
      name: p.name,
      name_ar: p.name_ar,
      name_fr: p.name_fr,
      quantity: Number(p.quantity),
      low_stock_alert: Number(p.low_stock_alert),
      unit: p.unit,
    }))

  const { data: linesData } =
    last30SaleIds.length > 0
      ? await supabase
          .from('sale_lines')
          .select('product_id, description, quantity, line_total')
          .eq('store_id', storeId)
          .in('sale_id', last30SaleIds)
      : { data: [] }

  const prodAgg = new Map<string, DashboardTopProductRow>()
  for (const line of linesData ?? []) {
    const key = line.product_id ?? (line.description || 'other')
    const prod = line.product_id ? productMap.get(line.product_id) : undefined
    const existing = prodAgg.get(key) ?? {
      id: key,
      name: prod?.name ?? line.description ?? '—',
      name_ar: prod?.name_ar ?? null,
      name_fr: prod?.name_fr ?? null,
      qty_sold: 0,
      revenue: 0,
      stock_qty: prod?.quantity ?? 0,
    }
    existing.qty_sold += Number(line.quantity)
    existing.revenue += Number(line.line_total)
    prodAgg.set(key, existing)
  }

  const topProducts = Array.from(prodAgg.values())
    .sort((a, b) => b.qty_sold - a.qty_sold)
    .slice(0, 5)

  return (
    <DashboardOverview
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      todaySales={todaySales}
      monthSales={monthSales}
      todayExpenses={todayExpenses}
      monthExpenses={monthExpenses}
      lowStockProducts={lowStockProducts}
      recentSales={recentSales}
      topProducts={topProducts}
    />
  )
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 animate-pulse">
          <div className="h-8 w-48 bg-gray-200 rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-white rounded-2xl border border-gray-100" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-72 bg-white rounded-2xl border border-gray-100" />
            <div className="h-72 bg-white rounded-2xl border border-gray-100" />
          </div>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  )
}
