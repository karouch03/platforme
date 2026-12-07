'use client'
// components/auth/login-form.tsx
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createLoginSchema, type LoginInput } from '@/lib/validations/auth'
import { useLang } from '@/lib/i18n/use-lang'
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated'
import { cn } from '@/lib/utils'

export function LoginForm() {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const isHydrated = useIsHydrated()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const schema = useMemo(() => createLoginSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: LoginInput) {
    setServerError(null)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: data.email.trim(),
        password: data.password,
      })
      if (error) {
        setServerError(t('auth.login.error'))
        return
      }
      router.replace('/dashboard')
      router.refresh()
    } catch {
      setServerError(t('common.error'))
    }
  }

  return (
    <div dir={dir} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">{t('auth.login.title')}</h1>
        <p className="text-gray-500 mt-1 text-sm">{t('auth.login.subtitle')}</p>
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

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              {t('auth.login.password')}
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-indigo-600 hover:text-indigo-700 hover:underline"
            >
              {t('auth.login.forgot')}
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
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
              aria-label={showPassword ? 'Masquer' : 'Afficher'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1.5 text-xs text-red-600">{errors.password.message}</p>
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
          {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}
          {isSubmitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-500">
        {t('auth.login.no_account')}{' '}
        <Link href="/register" className="text-indigo-600 font-medium hover:underline">
          {t('auth.login.register_link')}
        </Link>
      </p>
    </div>
  )
}
