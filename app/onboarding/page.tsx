// app/onboarding/page.tsx
// Page d'onboarding — accessible uniquement après connexion, sans boutique active
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { OnboardingForm } from '@/components/auth/onboarding-form'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'PIXORA — Configuration boutique' }

async function OnboardingGuard() {
  await connection()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: membership } = await supabase
    .from('store_members')
    .select('store_id')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()

  if (membership) redirect('/dashboard')

  return <OnboardingForm userId={user.id} />
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <OnboardingGuard />
    </Suspense>
  )
}
