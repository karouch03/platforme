// app/(dashboard)/settings/page.tsx
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { StoreSettingsForm } from '@/components/settings/store-settings-form'

async function SettingsContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin || ctx.role === 'owner' || ctx.role === 'manager'

  if (!allowed) {
    redirect('/dashboard')
  }

  return (
    <StoreSettingsForm
      store={ctx.store}
      userId={ctx.user.id}
      userRole={ctx.role}
      isAdmin={ctx.profile.is_super_admin}
    />
  )
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse max-w-3xl">
          <div className="h-8 w-48 bg-gray-200 rounded-lg" />
          <div className="h-72 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  )
}
