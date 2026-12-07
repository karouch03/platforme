// app/(dashboard)/products/page.tsx
// Module 7 : Gestion des produits et catégories
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { ProductsManager } from '@/components/products/products-manager'

async function ProductsContent() {
  const ctx = await getStoreContext()
  const supabase = await createClient()

  const [{ data: productsData }, { data: categoriesData }] = await Promise.all([
    supabase
      .from('products')
      .select('*')
      .eq('store_id', ctx.store.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('categories')
      .select('*')
      .eq('store_id', ctx.store.id)
      .order('sort_order', { ascending: true }),
  ])

  return (
    <ProductsManager
      storeId={ctx.store.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialProducts={productsData ?? []}
      initialCategories={categoriesData ?? []}
    />
  )
}

export default function ProductsPage() {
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
      <ProductsContent />
    </Suspense>
  )
}
