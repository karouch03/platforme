// app/(dashboard)/pos/page.tsx
// Module 6 : Caisse et Point de Vente (POS)
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { PosTerminal } from '@/components/pos/pos-terminal'

async function PosContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin ||
    ctx.role === 'owner' ||
    ctx.role === 'manager' ||
    ctx.role === 'cashier'

  if (!allowed) {
    redirect('/dashboard')
  }

  const supabase = await createClient()

  const [
    { data: productsData },
    { data: categoriesData },
    { data: customersData },
    { data: storeDetails },
    { data: settingsData },
  ] = await Promise.all([
    supabase
      .from('products')
      .select('*')
      .eq('store_id', ctx.store.id)
      .eq('is_active', true)
      .eq('is_available', true)
      .order('name', { ascending: true }),
    supabase
      .from('categories')
      .select('*')
      .eq('store_id', ctx.store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('customers')
      .select('*')
      .eq('store_id', ctx.store.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('stores')
      .select('name, name_ar, phone, address, address_ar, city, tax_number, invoice_footer, invoice_footer_ar')
      .eq('id', ctx.store.id)
      .single(),
    supabase
      .from('store_settings')
      .select('show_tax_on_invoice, tax_rate')
      .eq('store_id', ctx.store.id)
      .maybeSingle(),
  ])

  const cashierName = ctx.profile.full_name || ctx.user.email.split('@')[0]

  return (
    <PosTerminal
      storeId={ctx.store.id}
      cashierName={cashierName}
      storeInfo={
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
      taxEnabled={settingsData?.show_tax_on_invoice ?? false}
      taxRate={Number(settingsData?.tax_rate ?? 0)}
      initialProducts={productsData ?? []}
      initialCategories={categoriesData ?? []}
      initialCustomers={customersData ?? []}
    />
  )
}

export default function PosPage() {
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 animate-pulse">
          <div className="xl:col-span-7 h-96 bg-white rounded-2xl border border-gray-100" />
          <div className="xl:col-span-5 h-96 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <PosContent />
    </Suspense>
  )
}
