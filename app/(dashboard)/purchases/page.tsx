// app/(dashboard)/purchases/page.tsx
// Module 10 : Achats et factures fournisseurs
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { PurchasesManager } from '@/components/purchases/purchases-manager'
import type { Product, PurchaseInvoice, Supplier } from '@/types/database'

async function PurchasesContent() {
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

  const [{ data: invoicesData }, { data: suppliersData }, { data: productsData }] =
    await Promise.all([
      supabase
        .from('purchase_invoices')
        .select('*')
        .eq('store_id', ctx.store.id)
        .order('invoice_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('suppliers')
        .select('*')
        .eq('store_id', ctx.store.id)
        .order('name', { ascending: true }),
      supabase
        .from('products')
        .select('*')
        .eq('store_id', ctx.store.id)
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ])

  return (
    <PurchasesManager
      storeId={ctx.store.id}
      userId={ctx.user.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialInvoices={(invoicesData ?? []) as PurchaseInvoice[]}
      initialSuppliers={(suppliersData ?? []) as Supplier[]}
      products={(productsData ?? []) as Product[]}
    />
  )
}

export default function PurchasesPage() {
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
      <PurchasesContent />
    </Suspense>
  )
}
