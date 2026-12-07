'use client'
// components/auth/forgot-password-form.tsx
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Loader2, Mail, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createForgotPasswordSchema, type ForgotPasswordInput } from '@/lib/validations/auth'
import { useLang } from '@/lib/i18n/use-lang'
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated'
import { cn } from '@/lib/utils'

export function ForgotPasswordForm() {
  const supabase = createClient()
  const { t, lang, dir, isRTL } = useLang()
  const isHydrated = useIsHydrated()
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createForgotPasswordSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: ForgotPasswordInput) {
    setServerError(null)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(data.email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
      })
      if (error) {
        setServerError(error.message)
        return
      }
      setSuccess(true)
    } catch {
      setServerError(t('common.error'))
    }
  }

  const BackArrow = isRTL ? ArrowRight : ArrowLeft

  if (success) {
    return (
      <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-full mb-4">
          <CheckCircle2 className="text-indigo-600" size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('auth.forgot.success_title')}</h2>
        <p className="text-gray-500 text-sm mb-1">{t('auth.forgot.success_desc')}</p>
        <p className="text-indigo-600 font-medium text-sm mb-6">{getValues('email')}</p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
        >
          <BackArrow size={14} />
          {t('auth.forgot.back')}
        </Link>
      </div>
    )
  }

  return (
    <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
      <div className="mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-indigo-100 rounded-xl mb-4">
          <Mail className="text-indigo-600" size={22} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">{t('auth.forgot.title')}</h1>
        <p className="text-gray-500 mt-1 text-sm">{t('auth.forgot.subtitle')}</p>
      </div>

      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault()
          void handleSubmit(onSubmit)(e)
        }}
        noValidate
        className="space-y-5"
      >
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.login.email')}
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
          {isSubmitting && <Loader2 size={16} className="animate-spin" />}
          {isSubmitting ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
        </button>
      </form>

      <div className="mt-6 text-center">
        <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
          <BackArrow size={14} />
          {t('auth.forgot.back')}
        </Link>
      </div>
    </div>
  )
}
