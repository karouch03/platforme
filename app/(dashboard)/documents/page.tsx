// app/(dashboard)/documents/page.tsx
// Module 12 : Archive documentaire liée à Supabase Storage (store-documents)
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { DocumentsManager } from '@/components/documents/documents-manager'
import type { DocumentRecord } from '@/types/database'

async function DocumentsContent() {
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
  const { data: docsData } = await supabase
    .from('documents')
    .select('*')
    .eq('store_id', ctx.store.id)
    .order('created_at', { ascending: false })
    .limit(200)

  return (
    <DocumentsManager
      storeId={ctx.store.id}
      userId={ctx.user.id}
      userRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialDocuments={(docsData ?? []) as DocumentRecord[]}
    />
  )
}

export default function DocumentsPage() {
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
      <DocumentsContent />
    </Suspense>
  )
}
