'use client'
// components/settings/store-settings-form.tsx
// Paramètres généraux de la boutique (infos + langue AR/FR + lien membres)
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Save, Loader2, CheckCircle2, AlertCircle, UserCog, ArrowRight, ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { AppLang, MemberRole } from '@/types/database'

interface StoreSettingsFormProps {
  store: {
    id: string
    name: string
    name_ar: string | null
    phone: string | null
    address: string | null
    city: string | null
    currency: string
    preferred_lang: AppLang
  }
  userId: string
  userRole: MemberRole
  isAdmin: boolean
}

export function StoreSettingsForm({
  store,
  userId,
  userRole,
  isAdmin,
}: StoreSettingsFormProps) {
  const router = useRouter()
  const supabase = createClient()
  const { t, setLang, dir, isRTL } = useLang()

  const [name, setName] = useState(store.name)
  const [nameAr, setNameAr] = useState(store.name_ar ?? '')
  const [phone, setPhone] = useState(store.phone ?? '')
  const [address, setAddress] = useState(store.address ?? '')
  const [city, setCity] = useState(store.city ?? '')
  const [preferredLang, setPreferredLang] = useState<AppLang>(store.preferred_lang)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const canEditStore = isAdmin || userRole === 'owner'
  const ForwardArrow = isRTL ? ArrowLeft : ArrowRight

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canEditStore) return
    setSaving(true)
    setStatus(null)

    const { error } = await supabase
      .from('stores')
      .update({
        name: name.trim(),
        name_ar: nameAr.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        preferred_lang: preferredLang,
      })
      .eq('id', store.id)

    await supabase
      .from('profiles')
      .update({ preferred_lang: preferredLang })
      .eq('id', userId)

    setSaving(false)

    if (error) {
      setStatus({ type: 'error', text: error.message })
      return
    }

    setLang(preferredLang)
    setStatus({ type: 'success', text: t('common.success') })
    router.refresh()
  }

  return (
    <div dir={dir} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('settings.title')}</h1>
        <p className="text-sm text-gray-500 mt-1">{t('settings.subtitle')}</p>
      </div>

      {/* Lien rapide Membres & Rôles */}
      <Link
        href="/settings/members"
        className="flex items-center justify-between p-5 bg-white rounded-2xl border border-gray-100 shadow-xs hover:border-indigo-200 transition-colors group"
      >
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <UserCog size={22} />
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">{t('settings.manage_members')}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('settings.manage_members_desc')}</p>
          </div>
        </div>
        <ForwardArrow size={18} className="text-gray-400 group-hover:text-indigo-600 transition-colors" />
      </Link>

      {/* Formulaire boutique */}
      <form
        method="post"
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-gray-100 p-6 shadow-xs space-y-5"
      >
        <h2 className="text-base font-semibold text-gray-900">{t('settings.store_info')}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.store_name')}
            </label>
            <input
              type="text"
              value={name}
              disabled={!canEditStore}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.store_name_ar')}
            </label>
            <input
              type="text"
              dir="rtl"
              value={nameAr}
              disabled={!canEditStore}
              onChange={(e) => setNameAr(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.phone')}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              disabled={!canEditStore}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.city')}
            </label>
            <input
              type="text"
              value={city}
              disabled={!canEditStore}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('onboarding.address')}
          </label>
          <input
            type="text"
            value={address}
            disabled={!canEditStore}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.lang')}
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['fr', 'ar'] as const).map((itemLang) => (
                <button
                  key={itemLang}
                  type="button"
                  disabled={!canEditStore}
                  onClick={() => setPreferredLang(itemLang)}
                  className={cn(
                    'py-2.5 px-3 rounded-xl border text-sm font-medium transition-all disabled:opacity-60',
                    preferredLang === itemLang
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  )}
                >
                  {itemLang === 'fr' ? 'Français (LTR)' : 'العربية (RTL)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              {t('onboarding.currency')}
            </label>
            <div className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-100 text-gray-700 font-medium">
              {store.currency}
            </div>
          </div>
        </div>

        {status && (
          <div
            className={cn(
              'flex items-center gap-2 px-4 py-3 rounded-xl text-sm border',
              status.type === 'success'
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-700 border-red-200'
            )}
          >
            {status.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{status.text}</span>
          </div>
        )}

        {canEditStore && (
          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              <span>{t('common.save')}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  )
}
