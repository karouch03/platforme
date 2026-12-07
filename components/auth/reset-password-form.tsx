'use client'
// components/auth/reset-password-form.tsx
import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { Eye, EyeOff, KeyRound, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createResetPasswordSchema, type ResetPasswordInput } from '@/lib/validations/auth'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'

export function ResetPasswordForm() {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [hasSession, setHasSession] = useState<boolean | null>(null)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createResetPasswordSchema(lang), [lang])

  useEffect(() => {
    let active = true

    async function checkSession() {
      const { data } = await supabase.auth.getUser()
      if (active) setHasSession(Boolean(data.user))
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        if (active) setHasSession(true)
      }
    })

    checkSession()

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [supabase])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: ResetPasswordInput) {
    setServerError(null)
    try {
      const { error } = await supabase.auth.updateUser({
        password: data.password,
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

  if (hasSession === null) {
    return (
      <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 flex items-center justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={24} />
      </div>
    )
  }

  if (!hasSession && !success) {
    return (
      <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 rounded-full mb-4">
          <AlertCircle className="text-amber-600" size={28} />
        </div>
        <p className="text-gray-700 text-sm mb-6">{t('auth.reset.invalid_session')}</p>
        <Link
          href="/forgot-password"
          className="inline-flex items-center justify-center bg-indigo-600 text-white font-medium py-2.5 px-5 rounded-xl text-sm hover:bg-indigo-700 transition-colors"
        >
          {t('auth.forgot.title')}
        </Link>
      </div>
    )
  }

  if (success) {
    return (
      <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <CheckCircle2 className="text-green-600" size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">{t('auth.reset.success_title')}</h2>
        <p className="text-gray-500 text-sm mb-6">{t('auth.reset.success_desc')}</p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center bg-indigo-600 text-white font-medium py-2.5 px-6 rounded-xl text-sm hover:bg-indigo-700 transition-colors"
        >
          {t('auth.reset.go_dashboard')}
        </Link>
      </div>
    )
  }

  return (
    <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
      <div className="mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-indigo-100 rounded-xl mb-4">
          <KeyRound className="text-indigo-600" size={22} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">{t('auth.reset.title')}</h1>
        <p className="text-gray-500 mt-1 text-sm">{t('auth.reset.subtitle')}</p>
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
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.reset.password')}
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
          {errors.password && (
            <p className="mt-1.5 text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="password_confirm" className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('auth.reset.confirm')}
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
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-xl transition-colors text-sm"
        >
          {isSubmitting && <Loader2 size={16} className="animate-spin" />}
          {isSubmitting ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </button>
      </form>
    </div>
  )
}
