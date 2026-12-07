'use client'
// components/auth/onboarding-form.tsx
// Configuration initiale de la boutique (Onboarding) — bilingue AR/FR, devise TND
import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import { Loader2, Store, Globe2, LogOut, Briefcase, MapPin, Coins } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createOnboardingSchema, type OnboardingInput } from '@/lib/validations/auth'
import { BUSINESS_TYPES } from '@/lib/i18n/translations'
import { useLang } from '@/lib/i18n/use-lang'
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated'
import { LanguageToggle } from '@/components/layout/language-toggle'
import { slugify, cn } from '@/lib/utils'

export function OnboardingForm({ userId }: { userId: string }) {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, setLang, dir } = useLang()
  const isHydrated = useIsHydrated()
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createOnboardingSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      preferred_lang: lang,
      currency: 'TND',
      business_type: 'grocery',
    },
  })

  useEffect(() => {
    setValue('preferred_lang', lang)
  }, [lang, setValue])

  const selectedLang = watch('preferred_lang')
  const storeName = watch('store_name', '')

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  async function onSubmit(data: OnboardingInput) {
    setServerError(null)

    const baseSlug = slugify(data.store_name) || 'store'
    const slug = `${baseSlug}-${Date.now().toString(36)}`

    try {
      // 1. Tenter d'abord la RPC atomique SECURITY DEFINER si elle est installée dans Supabase
      const { data: rpcResult, error: rpcError } = await supabase.rpc('create_store_onboarding', {
        p_name: data.store_name.trim(),
        p_name_ar: data.store_name_ar?.trim() || null,
        p_slug: slug,
        p_phone: data.phone?.trim() || null,
        p_address: data.address?.trim() || null,
        p_city: data.city?.trim() || null,
        p_preferred_lang: data.preferred_lang,
        p_business_type: data.business_type,
      })

      if (!rpcError) {
        const res = rpcResult as { success?: boolean; error?: string } | null
        if (res && res.success === false) {
          setServerError(res.error ?? t('common.error'))
          return
        }
        setLang(data.preferred_lang)
        router.replace('/dashboard')
        router.refresh()
        return
      }

      // 2. Fallback si la RPC n'est pas encore déployée (insertion directe si RLS autorisée)
      const isMissingRpc =
        rpcError.code === 'PGRST202' ||
        rpcError.code === '42883' ||
        rpcError.message.toLowerCase().includes('could not find the function')

      if (!isMissingRpc) {
        setServerError(rpcError.message)
        return
      }

      const { data: store, error: storeError } = await supabase
        .from('stores')
        .insert({
          name: data.store_name.trim(),
          name_ar: data.store_name_ar?.trim() || null,
          slug,
          phone: data.phone?.trim() || null,
          address: data.address?.trim() || null,
          city: data.city?.trim() || null,
          country: 'TN',
          currency: 'TND',
          preferred_lang: data.preferred_lang,
        })
        .select('id')
        .single()

      if (storeError || !store) {
        const msg = storeError?.message ?? ''
        const isSchemaMissing =
          storeError?.code === 'PGRST205' ||
          storeError?.code === '42P01' ||
          msg.toLowerCase().includes('schema cache') ||
          msg.toLowerCase().includes('does not exist')

        if (isSchemaMissing) {
          setServerError(`${t('onboarding.err_schema_cache')} (${msg})`)
        } else if (storeError?.code === '42501') {
          setServerError(`${t('onboarding.err_rls')} (${msg})`)
        } else {
          setServerError(msg || t('common.error'))
        }
        return
      }

      const { error: memberError } = await supabase.from('store_members').insert({
        store_id: store.id,
        user_id: userId,
        role: 'owner',
        is_active: true,
        joined_at: new Date().toISOString(),
      })

      if (memberError) {
        setServerError(memberError.message)
        return
      }

      const { error: settingsError } = await supabase.from('store_settings').insert({
        store_id: store.id,
        extra: { business_type: data.business_type },
      })

      if (settingsError) {
        setServerError(settingsError.message)
        return
      }

      await supabase
        .from('profiles')
        .upsert(
          {
            id: userId,
            preferred_lang: data.preferred_lang,
          },
          { onConflict: 'id' }
        )

      setLang(data.preferred_lang)
      router.replace('/dashboard')
      router.refresh()
    } catch {
      setServerError(t('common.error'))
    }
  }

  return (
    <div
      dir={dir}
      className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col p-6"
    >
      {/* Barre supérieure */}
      <div className="max-w-xl w-full mx-auto flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center">
            <span className="text-white font-bold text-lg">P</span>
          </div>
          <span className="text-lg font-bold text-gray-900">PIXORA</span>
        </div>

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <LogOut size={14} />
            <span>{t('onboarding.logout')}</span>
          </button>
        </div>
      </div>

      {/* Formulaire */}
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-xl">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-600 rounded-2xl mb-4 shadow-lg shadow-indigo-200">
              <Store className="text-white" size={28} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">{t('onboarding.title')}</h1>
            <p className="text-gray-500 mt-2 text-sm">{t('onboarding.subtitle')}</p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
            <form
              method="post"
              onSubmit={(e) => {
                e.preventDefault()
                void handleSubmit(onSubmit)(e)
              }}
              noValidate
              className="space-y-5"
            >
              {/* Langue principale */}
              <div>
                <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
                  <Globe2 size={14} className="text-gray-400" />
                  <span>{t('onboarding.lang')}</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(['fr', 'ar'] as const).map((itemLang) => (
                    <button
                      key={itemLang}
                      type="button"
                      onClick={() => {
                        setValue('preferred_lang', itemLang)
                        setLang(itemLang)
                      }}
                      className={cn(
                        'flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 text-sm font-medium transition-all',
                        selectedLang === itemLang
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      )}
                      dir={itemLang === 'ar' ? 'rtl' : 'ltr'}
                    >
                      <span>{itemLang === 'fr' ? 'Français (LTR)' : 'العربية (RTL)'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Nom de la boutique + Nom arabe */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="store_name" className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('onboarding.store_name')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="store_name"
                    type="text"
                    placeholder={lang === 'ar' ? 'متجر النور' : 'Magasin El Nour'}
                    className={cn(
                      'w-full px-4 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                      errors.store_name ? 'border-red-400 bg-red-50' : 'border-gray-200'
                    )}
                    {...register('store_name')}
                  />
                  {storeName && (
                    <p className="mt-1 text-xs text-gray-400" dir="ltr">
                      pixora.tn/<span className="font-mono">{slugify(storeName) || 'store'}</span>
                    </p>
                  )}
                  {errors.store_name && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.store_name.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="store_name_ar" className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('onboarding.store_name_ar')}
                  </label>
                  <input
                    id="store_name_ar"
                    type="text"
                    placeholder="اسم المتجر"
                    dir="rtl"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    {...register('store_name_ar')}
                  />
                </div>
              </div>

              {/* Type d'activité + Devise */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="business_type" className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                    <Briefcase size={14} className="text-gray-400" />
                    <span>{t('onboarding.business_type')}</span>
                  </label>
                  <select
                    id="business_type"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    {...register('business_type')}
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt.value} value={bt.value}>
                        {lang === 'ar' ? bt.labelAr : bt.labelFr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                    <Coins size={14} className="text-gray-400" />
                    <span>{t('onboarding.currency')}</span>
                  </label>
                  <input type="hidden" {...register('currency')} value="TND" />
                  <div className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-100 text-gray-700 font-medium">
                    {t('onboarding.currency_label')}
                  </div>
                </div>
              </div>

              {/* Téléphone + Ville */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('onboarding.phone')}
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    dir="ltr"
                    placeholder="+216 XX XXX XXX"
                    className={cn(
                      'w-full px-4 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start',
                      errors.phone ? 'border-red-400 bg-red-50' : 'border-gray-200'
                    )}
                    {...register('phone')}
                  />
                  {errors.phone && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.phone.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="city" className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('onboarding.city')}
                  </label>
                  <input
                    id="city"
                    type="text"
                    placeholder={lang === 'ar' ? 'تونس' : 'Tunis'}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    {...register('city')}
                  />
                </div>
              </div>

              {/* Adresse */}
              <div>
                <label htmlFor="address" className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                  <MapPin size={14} className="text-gray-400" />
                  <span>{t('onboarding.address')}</span>
                </label>
                <input
                  id="address"
                  type="text"
                  placeholder={lang === 'ar' ? 'شارع الحبيب بورقيبة...' : 'Avenue Habib Bourguiba...'}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  {...register('address')}
                />
              </div>

              {serverError && (
                <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
                  {serverError}
                </div>
              )}

              <button
                type="submit"
                disabled={!isHydrated || isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium py-3 rounded-xl transition-colors"
              >
                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                {isSubmitting ? t('onboarding.submitting') : t('onboarding.submit')}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
