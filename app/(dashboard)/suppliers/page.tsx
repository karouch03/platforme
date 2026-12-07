// app/(dashboard)/suppliers/page.tsx
// Module 9 : Gestion des fournisseurs, soldes et règlements
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { SuppliersManager } from '@/components/suppliers/suppliers-manager'
import type { Supplier } from '@/types/database'

async function SuppliersContent() {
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
  const { data: suppliersData } = await supabase
    .from('suppliers')
    .select('*')
    .eq('store_id', ctx.store.id)
    .order('name', { ascending: true })

  return (
    <SuppliersManager
      storeId={ctx.store.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialSuppliers={(suppliersData ?? []) as Supplier[]}
    />
  )
}

export default function SuppliersPage() {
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
      <SuppliersContent />
    </Suspense>
  )
}
