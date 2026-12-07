'use client'
// components/layout/notifications-bell.tsx
// Cloche de notifications connectée à public.notifications + génération alertes stock bas (RPC)
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Notification, NotificationType } from '@/types/database'

interface NotificationsBellProps {
  storeId: string
}

function getNotifIcon(type: NotificationType) {
  switch (type) {
    case 'out_of_stock':
      return <AlertOctagon size={16} className="text-rose-600 shrink-0" />
    case 'low_stock':
      return <AlertTriangle size={16} className="text-amber-600 shrink-0" />
    case 'payment_received':
      return <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
    case 'invoice_due':
      return <AlertTriangle size={16} className="text-orange-600 shrink-0" />
    default:
      return <Info size={16} className="text-indigo-600 shrink-0" />
  }
}

export function NotificationsBell({ storeId }: NotificationsBellProps) {
  const supabase = createClient()
  const router = useRouter()
  const { t, lang, isRTL, dir } = useLang()

  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [refreshing, setRefreshing] = useState(false)

  const syncNotifications = useCallback(
    async (runStockCheck: boolean) => {
      if (runStockCheck) {
        await supabase.rpc('check_low_stock_alerts', { p_store_id: storeId })
      }
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(25)

      return (data ?? []) as Notification[]
    },
    [storeId, supabase]
  )

  useEffect(() => {
    let cancelled = false

    void syncNotifications(true).then((rows) => {
      if (!cancelled) setNotifications(rows)
    })

    return () => {
      cancelled = true
    }
  }, [syncNotifications])

  const unreadCount = notifications.filter((n) => !n.is_read).length

  async function handleRefreshAlerts() {
    setRefreshing(true)
    try {
      const rows = await syncNotifications(true)
      setNotifications(rows)
    } finally {
      setRefreshing(false)
    }
  }

  async function handleMarkRead(notif: Notification) {
    if (!notif.is_read) {
      const now = new Date().toISOString()
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true, read_at: now } : n))
      )
      await supabase
        .from('notifications')
        .update({ is_read: true, read_at: now })
        .eq('id', notif.id)
        .eq('store_id', storeId)
    }

    if (notif.reference_type === 'product') {
      setOpen(false)
      router.push('/inventory')
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return
    const now = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: now })))
    await supabase
      .from('notifications')
      .update({ is_read: true, read_at: now })
      .eq('store_id', storeId)
      .eq('is_read', false)
  }

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  return (
    <div className="relative" dir={dir}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors text-gray-500"
        aria-label={t('notif.title')}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-2 end-0 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-gray-100 z-30 overflow-hidden">
            {/* En-tête */}
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2 bg-gray-50/70">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-900">{t('notif.title')}</span>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                    {unreadCount} {t('notif.unread')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={handleRefreshAlerts}
                  title={t('notif.refresh_alerts')}
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 hover:text-gray-800 disabled:opacity-50"
                >
                  {refreshing ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    title={t('notif.mark_all')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50"
                  >
                    <CheckCheck size={13} />
                    <span>{t('notif.mark_all')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Liste */}
            <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
              {notifications.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-gray-400">
                  {t('notif.empty')}
                </div>
              ) : (
                notifications.map((n) => {
                  const title = isRTL ? n.title_ar || n.title : n.title
                  const message = isRTL ? n.message_ar || n.message : n.message

                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkRead(n)}
                      className={cn(
                        'w-full text-start px-4 py-3 flex items-start gap-3 hover:bg-gray-50 transition-colors',
                        !n.is_read && 'bg-indigo-50/40'
                      )}
                    >
                      <div className="mt-0.5">{getNotifIcon(n.type)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={cn(
                              'text-xs text-gray-900 truncate',
                              !n.is_read ? 'font-bold' : 'font-medium'
                            )}
                          >
                            {title}
                          </p>
                          {!n.is_read && (
                            <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                          )}
                        </div>
                        {message && (
                          <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{message}</p>
                        )}
                        <p className="text-[11px] text-gray-400 mt-1">
                          {new Intl.DateTimeFormat(locale, {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          }).format(new Date(n.created_at))}
                        </p>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
