'use client'
// components/layout/language-toggle.tsx
// Bouton de bascule AR (RTL) / FR (LTR) avec sauvegarde optionnelle dans Supabase
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Languages, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'

interface LanguageToggleProps {
  persistToSupabase?: boolean
  userId?: string
  storeId?: string
  canUpdateStore?: boolean
  className?: string
}

export function LanguageToggle({
  persistToSupabase = false,
  userId,
  storeId,
  canUpdateStore = false,
  className,
}: LanguageToggleProps) {
  const router = useRouter()
  const { lang, setLang } = useLang()
  const [saving, setSaving] = useState(false)

  async function handleToggle() {
    const nextLang = lang === 'fr' ? 'ar' : 'fr'
    setLang(nextLang)

    if (!persistToSupabase || !userId) return

    setSaving(true)
    try {
      const supabase = createClient()
      await supabase
        .from('profiles')
        .update({ preferred_lang: nextLang })
        .eq('id', userId)

      if (canUpdateStore && storeId) {
        await supabase
          .from('stores')
          .update({ preferred_lang: nextLang })
          .eq('id', storeId)
      }

      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={saving}
      title={lang === 'fr' ? 'التبديل إلى العربية' : 'Passer en français'}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors border border-gray-200 shadow-xs disabled:opacity-60',
        className
      )}
    >
      {saving ? <Loader2 size={14} className="animate-spin" /> : <Languages size={14} />}
      <span>{lang === 'fr' ? 'العربية' : 'Français'}</span>
    </button>
  )
}
