'use client'
// components/layout/header.tsx
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { LogOut, User, ChevronDown, Menu, UserCog } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { LanguageToggle } from '@/components/layout/language-toggle'
import { NotificationsBell } from '@/components/layout/notifications-bell'
import { cn } from '@/lib/utils'
import type { MemberRole } from '@/types/database'

interface HeaderProps {
  user: {
    id: string
    email: string
    full_name?: string | null
    avatar_url?: string | null
  }
  store: {
    id: string
    name: string
    name_ar: string | null
  }
  userRole: MemberRole
  isAdmin: boolean
  onOpenMobileMenu: () => void
}

export function Header({
  user,
  store,
  userRole,
  isAdmin,
  onOpenMobileMenu,
}: HeaderProps) {
  const router = useRouter()
  const supabase = createClient()
  const { t, dir, isRTL } = useLang()
  const [dropdownOpen, setDropdownOpen] = useState(false)

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const displayName = user.full_name || user.email.split('@')[0]
  const initials = displayName.slice(0, 2).toUpperCase()
  const canUpdateStoreLang = userRole === 'owner' || userRole === 'manager' || isAdmin

  return (
    <header
      dir={dir}
      className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 sm:px-6 shrink-0"
    >
      {/* Bouton menu mobile */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-700"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <span className="text-sm font-medium text-gray-500 hidden sm:inline">
          {isRTL ? store.name_ar || store.name : store.name}
        </span>
      </div>

      {/* Actions droite */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <LanguageToggle
          persistToSupabase
          userId={user.id}
          storeId={store.id}
          canUpdateStore={canUpdateStoreLang}
        />

        <NotificationsBell storeId={store.id} />

        {/* Profil utilisateur */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2.5 ps-2 pe-3 py-1.5 rounded-xl hover:bg-gray-50 transition-colors"
          >
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={displayName}
                className="w-8 h-8 rounded-full object-cover"
              />
            ) : (
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center">
                <span className="text-white text-xs font-bold">{initials}</span>
              </div>
            )}
            <div className="text-start hidden sm:block">
              <p className="text-sm font-medium text-gray-900 leading-none">{displayName}</p>
              <p className="text-xs text-gray-400 mt-0.5">{user.email}</p>
            </div>
            <ChevronDown
              size={14}
              className={cn('text-gray-400 transition-transform', dropdownOpen && 'rotate-180')}
            />
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
              <div
                className={cn(
                  'absolute top-full mt-2 w-52 bg-white rounded-xl shadow-lg border border-gray-100 py-1.5 z-20 end-0'
                )}
              >
                <Link
                  href="/settings"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  <User size={14} className="text-gray-400" />
                  {t('nav.settings')}
                </Link>
                {(userRole === 'owner' || userRole === 'manager' || isAdmin) && (
                  <Link
                    href="/settings/members"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <UserCog size={14} className="text-gray-400" />
                    {t('nav.members')}
                  </Link>
                )}
                <div className="border-t border-gray-100 my-1" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <LogOut size={14} />
                  {t('nav.logout')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
