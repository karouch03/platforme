'use client'
// components/auth/register-form.tsx
import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Loader2, UserPlus, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createRegisterSchema, type RegisterInput } from '@/lib/validations/auth'
import { useLang } from '@/lib/i18n/use-lang'
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated'
import { cn } from '@/lib/utils'

export function RegisterForm() {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, setLang, dir } = useLang()
  const isHydrated = useIsHydrated()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createRegisterSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(schema),
    defaultValues: { preferred_lang: lang },
  })

  useEffect(() => {
    setValue('preferred_lang', lang)
  }, [lang, setValue])

  const password = watch('password', '')
  const selectedLang = watch('preferred_lang')

  const passwordStrength = (() => {
    if (!password) return 0
    let score = 0
    if (password.length >= 8) score++
    if (/[A-Z]/.test(password)) score++
    if (/[0-9]/.test(password)) score++
    if (/[^A-Za-z0-9]/.test(password)) score++
    return score
  })()

  const strengthLabel =
    lang === 'ar'
      ? ['', 'ضعيفة', 'متوسطة', 'جيدة', 'قوية'][passwordStrength]
      : ['', 'Faible', 'Moyen', 'Bon', 'Fort'][passwordStrength]
  const strengthColor = ['', 'bg-red-400', 'bg-yellow-400', 'bg-blue-400', 'bg-green-500'][
    passwordStrength
  ]

  async function onSubmit(data: RegisterInput) {
    setServerError(null)
    try {
      const { data: signUpData, error } = await supabase.auth.signUp({
        email: data.email.trim(),
        password: data.password,
        options: {
          data: {
            full_name: data.full_name.trim(),
            preferred_lang: data.preferred_lang,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })
      if (error) {
        setServerError(error.message)
        return
      }

      // Si la confirmation e-mail est désactivée dans Supabase, la session est immédiate -> Onboarding
      if (signUpData.session) {
        router.replace('/onboarding')
        router.refresh()
        return
      }

      setSuccess(true)
    } catch {
      setServerError(t('common.error'))
    }
  }

  if (success) {
    return (
      <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <CheckCircle2 className="text-green-600" size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('auth.register.success_title')}</h2>
        <p className="text-gray-500 text-sm mb-6 leading-relaxed">{t('auth.register.success_desc')}</p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 text-white font-medium py-2.5 px-6 rounded-xl text-sm hover:bg-indigo-700 transition-colors"
        >
          {t('auth.register.go_login')}
        </Link>
      </div>
    )
  }

  return (
    <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{t('auth.register.title')}</h1>
        <p className="text-gray-500 mt-1 text-sm">{t('auth.register.subtitle')}</p>
      </div>

      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault()
          void handleSubmit(onSubmit)(e)
        }}
        noValidate
        className="space-y-4"
      >
        {/* Langue préférée */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.register.lang')}
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {(['fr', 'ar'] as const).map((itemLang) => (
              <button
                key={itemLang}
                type="button"
                onClick={() => {
                  setValue('preferred_lang', itemLang)
                  setLang(itemLang)
                }}
                className={cn(
                  'py-2 px-3 rounded-xl border text-sm font-medium transition-all',
                  selectedLang === itemLang
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                )}
              >
                {itemLang === 'fr' ? 'Français (LTR)' : 'العربية (RTL)'}
              </button>
            ))}
          </div>
        </div>

        {/* Nom complet */}
        <div>
          <label htmlFor="full_name" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.register.full_name')}
          </label>
          <input
            id="full_name"
            type="text"
            autoComplete="name"
            placeholder={lang === 'ar' ? 'أحمد بن علي' : 'Ahmed Ben Ali'}
            className={cn(
              'w-full px-4 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
              errors.full_name ? 'border-red-400 bg-red-50' : 'border-gray-200'
            )}
            {...register('full_name')}
          />
          {errors.full_name && (
            <p className="mt-1.5 text-xs text-red-600">{errors.full_name.message}</p>
          )}
        </div>

        {/* Email */}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.register.email')}
          </label>
          <input
            id="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            placeholder="vous@exemple.com"
            className={cn(
              'w-full px-4 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start',
              errors.email ? 'border-red-400 bg-red-50' : 'border-gray-200'
            )}
            {...register('email')}
          />
          {errors.email && (
            <p className="mt-1.5 text-xs text-red-600">{errors.email.message}</p>
          )}
        </div>

        {/* Mot de passe */}
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.register.password')}
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="••••••••"
              className={cn(
                'w-full ps-4 pe-11 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.password ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {password && (
            <div className="mt-2">
              <div className="flex gap-1 mb-1">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors',
                      i <= passwordStrength ? strengthColor : 'bg-gray-200'
                    )}
                  />
                ))}
              </div>
              <p className="text-xs text-gray-500">
                {t('auth.register.strength')} <span className="font-medium">{strengthLabel}</span>
              </p>
            </div>
          )}
          {errors.password && (
            <p className="mt-1.5 text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        {/* Confirmation */}
        <div>
          <label htmlFor="password_confirm" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.register.password_confirm')}
          </label>
          <div className="relative">
            <input
              id="password_confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="••••••••"
              className={cn(
                'w-full ps-4 pe-11 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white transition-colors outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                errors.password_confirm ? 'border-red-400 bg-red-50' : 'border-gray-200'
              )}
              {...register('password_confirm')}
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password_confirm && (
            <p className="mt-1.5 text-xs text-red-600">{errors.password_confirm.message}</p>
          )}
        </div>

        {serverError && (
          <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
            {serverError}
          </div>
        )}

        <button
          type="submit"
          disabled={!isHydrated || isSubmitting}
          className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-xl transition-colors text-sm"
        >
          {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
          {isSubmitting ? t('auth.register.submitting') : t('auth.register.submit')}
        </button>

        <p className="text-xs text-gray-400 text-center leading-relaxed">{t('auth.register.terms')}</p>
      </form>

      <p className="mt-6 text-center text-sm text-gray-500">
        {t('auth.register.has_account')}{' '}
        <Link href="/login" className="text-indigo-600 font-medium hover:underline">
          {t('auth.register.login_link')}
        </Link>
      </p>
    </div>
  )
}
