// lib/auth/get-store-context.ts
// Helper serveur pour récupérer l'utilisateur, son profil et sa boutique active
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { AppLang, MemberRole, Store } from '@/types/database'

export interface StoreContext {
  user: {
    id: string
    email: string
  }
  profile: {
    full_name: string | null
    avatar_url: string | null
    phone: string | null
    preferred_lang: AppLang
    is_super_admin: boolean
  }
  store: Pick<
    Store,
    'id' | 'name' | 'name_ar' | 'slug' | 'logo_url' | 'phone' | 'address' | 'city' | 'currency' | 'preferred_lang'
  >
  role: MemberRole
}

export type StoreContextResolution =
  | { status: 'ok'; context: StoreContext }
  | { status: 'unauthenticated' }
  | { status: 'no_store' }

export async function resolveStoreContext(): Promise<StoreContextResolution> {
  await connection()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { status: 'unauthenticated' }
  }

  const [{ data: membership }, { data: profile }] = await Promise.all([
    supabase
      .from('store_members')
      .select(
        'store_id, role, stores(id, name, name_ar, slug, logo_url, phone, address, city, currency, preferred_lang)'
      )
      .eq('user_id', user.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('full_name, avatar_url, phone, preferred_lang, is_super_admin')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  const store = (membership?.stores ?? null) as StoreContext['store'] | null

  if (!membership || !store) {
    return { status: 'no_store' }
  }

  return {
    status: 'ok',
    context: {
      user: {
        id: user.id,
        email: user.email ?? '',
      },
      profile: {
        full_name: profile?.full_name ?? null,
        avatar_url: profile?.avatar_url ?? null,
        phone: profile?.phone ?? null,
        preferred_lang: profile?.preferred_lang ?? store.preferred_lang ?? 'fr',
        is_super_admin: profile?.is_super_admin ?? false,
      },
      store,
      role: membership.role,
    },
  }
}

export async function getOptionalStoreContext(): Promise<StoreContext | null> {
  const result = await resolveStoreContext()
  return result.status === 'ok' ? result.context : null
}

export async function getStoreContext(): Promise<StoreContext> {
  const result = await resolveStoreContext()

  if (result.status === 'unauthenticated') {
    redirect('/login')
  }

  if (result.status === 'no_store') {
    redirect('/onboarding')
  }

  return result.context
}
