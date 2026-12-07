// app/(dashboard)/inventory/page.tsx
// Module 8 : Stock et mouvements de produits
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { InventoryManager } from '@/components/inventory/inventory-manager'

async function InventoryContent() {
  const ctx = await getStoreContext()
  const supabase = await createClient()

  const [{ data: productsData }, { data: movementsData }] = await Promise.all([
    supabase
      .from('products')
      .select('*')
      .eq('store_id', ctx.store.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('stock_movements')
      .select('*')
      .eq('store_id', ctx.store.id)
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const performerIds = Array.from(
    new Set(
      (movementsData ?? [])
        .map((m) => m.performed_by)
        .filter((id): id is string => Boolean(id))
    )
  )

  const { data: profilesData } = performerIds.length
    ? await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', performerIds)
    : { data: [] }

  const performerNames: Record<string, string> = {}
  for (const p of profilesData ?? []) {
    if (p.full_name) performerNames[p.id] = p.full_name
  }

  return (
    <InventoryManager
      storeId={ctx.store.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialProducts={productsData ?? []}
      initialMovements={movementsData ?? []}
      performerNames={performerNames}
    />
  )
}

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-56 bg-gray-200 rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white rounded-2xl border border-gray-100" />
            ))}
          </div>
          <div className="h-72 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <InventoryContent />
    </Suspense>
  )
}
