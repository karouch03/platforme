'use client'
// components/layout/app-shell.tsx
import { useState } from 'react'
import { Sidebar } from '@/components/layout/sidebar'
import { Header } from '@/components/layout/header'
import { LangSync } from '@/components/layout/lang-sync'
import { useLang } from '@/lib/i18n/use-lang'
import type { AppLang, MemberRole } from '@/types/database'

interface AppShellProps {
  store: {
    id: string
    name: string
    name_ar: string | null
    logo_url: string | null
    currency: string
    preferred_lang: AppLang
  }
  user: {
    id: string
    email: string
    full_name: string | null
    avatar_url: string | null
    preferred_lang: AppLang
  }
  userRole: MemberRole
  isAdmin: boolean
  children: React.ReactNode
}

export function AppShell({
  store,
  user,
  userRole,
  isAdmin,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { dir } = useLang()

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden" dir={dir}>
      <LangSync initialLang={user.preferred_lang || store.preferred_lang} />
      <Sidebar
        store={store}
        userRole={userRole}
        isAdmin={isAdmin}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          user={user}
          store={store}
          userRole={userRole}
          isAdmin={isAdmin}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
