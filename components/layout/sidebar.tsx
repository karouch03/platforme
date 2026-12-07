'use client'
// components/layout/sidebar.tsx
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Package,
  Warehouse,
  ShoppingCart,
  Receipt,
  Users,
  Truck,
  CreditCard,
  Archive,
  BarChart3,
  Settings,
  UserCog,
  Zap,
  ChevronRight,
  X,
  RotateCcw,
} from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { MemberRole } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

interface SidebarStore {
  id: string
  name: string
  name_ar: string | null
  logo_url: string | null
  currency: string
}

interface NavItem {
  href: string
  labelKey: TranslationKey
  icon: React.ReactNode
  roles: MemberRole[]
}

const navItems: NavItem[] = [
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: <LayoutDashboard size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'viewer', 'super_admin'] },
  { href: '/pos', labelKey: 'nav.pos', icon: <Zap size={18} />, roles: ['owner', 'manager', 'cashier', 'super_admin'] },
  { href: '/products', labelKey: 'nav.products', icon: <Package size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'viewer', 'super_admin'] },
  { href: '/inventory', labelKey: 'nav.inventory', icon: <Warehouse size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'viewer', 'super_admin'] },
  { href: '/sales', labelKey: 'nav.sales', icon: <ShoppingCart size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'viewer', 'super_admin'] },
  { href: '/returns', labelKey: 'nav.returns', icon: <RotateCcw size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'super_admin'] },
  { href: '/purchases', labelKey: 'nav.purchases', icon: <Receipt size={18} />, roles: ['owner', 'manager', 'accountant', 'viewer', 'super_admin'] },
  { href: '/customers', labelKey: 'nav.customers', icon: <Users size={18} />, roles: ['owner', 'manager', 'cashier', 'accountant', 'viewer', 'super_admin'] },
  { href: '/suppliers', labelKey: 'nav.suppliers', icon: <Truck size={18} />, roles: ['owner', 'manager', 'accountant', 'viewer', 'super_admin'] },
  { href: '/expenses', labelKey: 'nav.expenses', icon: <CreditCard size={18} />, roles: ['owner', 'manager', 'accountant', 'viewer', 'super_admin'] },
  { href: '/documents', labelKey: 'nav.documents', icon: <Archive size={18} />, roles: ['owner', 'manager', 'accountant', 'viewer', 'super_admin'] },
  { href: '/reports', labelKey: 'nav.reports', icon: <BarChart3 size={18} />, roles: ['owner', 'manager', 'accountant', 'super_admin'] },
  { href: '/settings/members', labelKey: 'nav.members', icon: <UserCog size={18} />, roles: ['owner', 'manager', 'super_admin'] },
  { href: '/settings', labelKey: 'nav.settings', icon: <Settings size={18} />, roles: ['owner', 'manager', 'super_admin'] },
]

export function Sidebar({
  store,
  userRole,
  isAdmin,
  mobileOpen,
  onCloseMobile,
}: {
  store: SidebarStore
  userRole: MemberRole
  isAdmin: boolean
  mobileOpen?: boolean
  onCloseMobile?: () => void
}) {
  const pathname = usePathname()
  const { t, isRTL, dir } = useLang()

  const visibleItems = navItems.filter(
    (item) => isAdmin || item.roles.includes(userRole)
  )

  const storeTitle = isRTL ? store.name_ar || store.name : store.name

  const content = (
    <aside
      dir={dir}
      className={cn(
        'w-64 bg-white border-e border-gray-100 flex flex-col h-full shrink-0'
      )}
    >
      {/* En-tête boutique */}
      <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {store.logo_url ? (
            <img
              src={store.logo_url}
              alt={store.name}
              className="w-10 h-10 rounded-xl object-cover shrink-0"
            />
          ) : (
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shrink-0">
              <span className="text-white font-bold text-lg">
                {storeTitle.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 text-sm truncate">{storeTitle}</p>
            <p className="text-xs text-gray-400 mt-0.5">
              PIXORA · {store.currency}
            </p>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
        {visibleItems.map((item) => {
          const isActive =
            item.href === '/dashboard' || item.href === '/settings'
              ? pathname === item.href
              : pathname.startsWith(item.href)

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <span
                className={cn(
                  isActive ? 'text-indigo-600' : 'text-gray-400 group-hover:text-gray-600'
                )}
              >
                {item.icon}
              </span>
              <span className="flex-1 truncate">{t(item.labelKey)}</span>
              {isActive && (
                <ChevronRight
                  size={14}
                  className={cn('text-indigo-400 shrink-0', isRTL && 'rotate-180')}
                />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Pied de sidebar */}
      <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
        <span>PIXORA v1.0</span>
        <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium">
          {t(`role.${userRole}` as TranslationKey)}
        </span>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden lg:block h-full">{content}</div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" dir={dir}>
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  )
}
