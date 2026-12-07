// app/(dashboard)/sales/page.tsx
// Module 7 : Historique des ventes et détails des factures
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { SalesManager } from '@/components/sales/sales-manager'
import type { PaymentMethod, Sale } from '@/types/database'

async function SalesContent() {
  const ctx = await getStoreContext()
  const supabase = await createClient()

  const [{ data: salesData }, { data: customersData }, { data: storeDetails }] =
    await Promise.all([
      supabase
        .from('sales')
        .select('*')
        .eq('store_id', ctx.store.id)
        .order('sale_date', { ascending: false })
        .limit(200),
      supabase
        .from('customers')
        .select('id, name, phone')
        .eq('store_id', ctx.store.id)
        .order('name', { ascending: true }),
      supabase
        .from('stores')
        .select(
          'name, name_ar, phone, address, address_ar, city, tax_number, invoice_footer, invoice_footer_ar'
        )
        .eq('id', ctx.store.id)
        .single(),
    ])

  const sales = (salesData ?? []) as Sale[]
  const saleIds = sales.map((s) => s.id)
  const cashierIds = Array.from(
    new Set(sales.map((s) => s.created_by).filter((id): id is string => Boolean(id)))
  )

  const [{ data: paymentsData }, { data: cashiersData }] = await Promise.all([
    saleIds.length > 0
      ? supabase
          .from('sale_payments')
          .select('sale_id, payment_method, amount')
          .eq('store_id', ctx.store.id)
          .in('sale_id', saleIds)
      : Promise.resolve({ data: [] }),
    cashierIds.length > 0
      ? supabase.from('profiles').select('id, full_name').in('id', cashierIds)
      : Promise.resolve({ data: [] }),
  ])

  const canUsePos =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'cashier'

  return (
    <SalesManager
      storeId={ctx.store.id}
      store={
        storeDetails ?? {
          name: ctx.store.name,
          name_ar: ctx.store.name_ar,
          phone: ctx.store.phone,
          address: ctx.store.address,
          address_ar: null,
          city: ctx.store.city,
          tax_number: null,
          invoice_footer: null,
          invoice_footer_ar: null,
        }
      }
      initialSales={sales}
      customers={customersData ?? []}
      payments={
        (paymentsData ?? []) as {
          sale_id: string
          payment_method: PaymentMethod
          amount: number
        }[]
      }
      cashiers={cashiersData ?? []}
      canUsePos={canUsePos}
    />
  )
}

export default function SalesPage() {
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
      <SalesContent />
    </Suspense>
  )
}
