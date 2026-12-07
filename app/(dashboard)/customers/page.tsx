// app/(dashboard)/customers/page.tsx
// Module 8 : Gestion des clients, soldes et historique d'achats
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { CustomersManager } from '@/components/customers/customers-manager'
import type { CustomerSaleSummary } from '@/components/customers/customer-history-modal'
import type { Customer } from '@/types/database'

async function CustomersContent() {
  const ctx = await getStoreContext()
  const supabase = await createClient()

  const [{ data: customersData }, { data: salesData }] = await Promise.all([
    supabase
      .from('customers')
      .select('*')
      .eq('store_id', ctx.store.id)
      .order('name', { ascending: true }),
    supabase
      .from('sales')
      .select('id, customer_id, sale_number, sale_date, total_amount, amount_paid, amount_due, payment_status')
      .eq('store_id', ctx.store.id)
      .not('customer_id', 'is', null)
      .order('sale_date', { ascending: false })
      .limit(500),
  ])

  return (
    <CustomersManager
      storeId={ctx.store.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialCustomers={(customersData ?? []) as Customer[]}
      initialSales={(salesData ?? []) as CustomerSaleSummary[]}
    />
  )
}

export default function CustomersPage() {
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
      <CustomersContent />
    </Suspense>
  )
}
