// app/(dashboard)/settings/members/page.tsx
// Page de gestion des membres et rôles de la boutique
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getStoreContext } from '@/lib/auth/get-store-context'
import { MembersManager, type StoreMemberItem } from '@/components/settings/members-manager'

async function MembersContent() {
  const ctx = await getStoreContext()
  const allowed =
    ctx.profile.is_super_admin || ctx.role === 'owner' || ctx.role === 'manager'

  if (!allowed) {
    redirect('/dashboard')
  }

  const supabase = await createClient()

  const { data: rawMembers } = await supabase
    .from('store_members')
    .select('id, user_id, role, is_active, joined_at, created_at')
    .eq('store_id', ctx.store.id)
    .order('created_at', { ascending: true })

  const userIds = (rawMembers ?? []).map((m) => m.user_id)
  const { data: profilesData } = userIds.length
    ? await supabase
        .from('profiles')
        .select('id, full_name, phone')
        .in('id', userIds)
    : { data: [] }

  const profileMap = new Map(
    (profilesData ?? []).map((p) => [p.id, { full_name: p.full_name, phone: p.phone }])
  )

  const initialMembers: StoreMemberItem[] = (rawMembers ?? []).map((m) => {
    const prof = profileMap.get(m.user_id)
    return {
      ...m,
      full_name: prof?.full_name ?? null,
      phone: prof?.phone ?? null,
    }
  })

  return (
    <MembersManager
      storeId={ctx.store.id}
      currentUserId={ctx.user.id}
      currentRole={ctx.role}
      isSuperAdmin={ctx.profile.is_super_admin}
      initialMembers={initialMembers}
    />
  )
}

export default function MembersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse max-w-5xl">
          <div className="h-8 w-52 bg-gray-200 rounded-lg" />
          <div className="h-64 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <MembersContent />
    </Suspense>
  )
}
