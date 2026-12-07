// app/(dashboard)/returns/page.tsx
// Module Retours & Avoirs clients
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { ReturnsManager } from '@/components/returns/returns-manager'
import type { ReturnableSaleOption } from '@/components/returns/return-form-modal'
import type { PaymentStatus, SaleReturn } from '@/types/database'

async function ReturnsContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'cashier' ||
    ctx.role === 'accountant'

  if (!allowed) {
    redirect('/dashboard')
  }

  const supabase = await createClient()

  const [{ data: returnsData }, { data: salesData }, { data: customersData }, { data: storeDetails }] =
    await Promise.all([
      supabase
        .from('sale_returns')
        .select('*')
        .eq('store_id', ctx.store.id)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('sales')
        .select('id, sale_number, sale_date, customer_id, total_amount, payment_status')
        .eq('store_id', ctx.store.id)
        .order('sale_date', { ascending: false })
        .limit(200),
      supabase
        .from('customers')
        .select('id, name')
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

  const customerMap = new Map<string, string>()
  for (const c of customersData ?? []) customerMap.set(c.id, c.name)

  const availableSales: ReturnableSaleOption[] = (salesData ?? []).map((s) => ({
    id: s.id,
    sale_number: s.sale_number,
    sale_date: s.sale_date,
    customer_id: s.customer_id,
    customer_name: s.customer_id ? (customerMap.get(s.customer_id) ?? null) : null,
    total_amount: Number(s.total_amount),
    payment_status: s.payment_status as PaymentStatus,
  }))

  const canCreate =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'cashier'

  return (
    <ReturnsManager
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
      canCreate={canCreate}
      initialReturns={(returnsData ?? []) as SaleReturn[]}
      availableSales={availableSales}
      customers={customersData ?? []}
    />
  )
}

export default function ReturnsPage() {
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
      <ReturnsContent />
    </Suspense>
  )
}
