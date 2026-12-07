'use client'
// app/(auth)/layout.tsx
// Layout bilingue RTL/LTR pour les pages d'authentification
import { useLang } from '@/lib/i18n/use-lang'
import { LanguageToggle } from '@/components/layout/language-toggle'

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { t, dir } = useLang()

  return (
    <div className="min-h-screen flex" dir={dir}>
      {/* ─ Panneau branding (masqué sur mobile) ─── */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-indigo-600 via-purple-600 to-indigo-800 flex-col items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-white/5 rounded-full" />
        <div className="absolute -bottom-32 -right-20 w-80 h-80 bg-white/5 rounded-full" />

        <div className="relative z-10 text-center max-w-md">
          <div className="mb-8 inline-flex items-center justify-center w-20 h-20 bg-white/10 rounded-2xl backdrop-blur-sm border border-white/15">
            <span className="text-white font-bold text-3xl">P</span>
          </div>

          <h1 className="text-4xl font-bold text-white mb-4">PIXORA</h1>
          <p className="text-indigo-100 text-lg leading-relaxed">
            {t('brand.tagline')}
          </p>

          <div className="mt-12 grid grid-cols-2 gap-4">
            {[
              { label: t('brand.stat.stores'), value: '500+' },
              { label: t('brand.stat.sales'), value: '50K+' },
              { label: t('brand.stat.products'), value: '1M+' },
              { label: t('brand.stat.currency'), value: 'TND' },
            ].map((s) => (
              <div key={s.label} className="bg-white/10 rounded-xl p-4 text-center backdrop-blur-xs">
                <div className="text-2xl font-bold text-white">{s.value}</div>
                <div className="text-indigo-100 text-xs mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─ Panneau formulaire ─────────────────────── */}
      <div className="flex-1 flex flex-col bg-gray-50">
        <div className="flex items-center justify-between p-6">
          <div className="lg:hidden flex items-center gap-2">
            <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center">
              <span className="text-white font-bold text-lg">P</span>
            </div>
            <span className="text-xl font-bold text-gray-900">PIXORA</span>
          </div>
          <div className="hidden lg:block" />
          <LanguageToggle />
        </div>

        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  )
}
