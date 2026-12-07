'use client'
// components/layout/lang-sync.tsx
// Synchronise la langue serveur initiale (sans écraser les changements locaux) et met à jour <html dir/lang>
import { useEffect, useRef } from 'react'
import { useLangStore } from '@/store/lang-store'
import type { Lang } from '@/lib/i18n/translations'

export function LangSync({ initialLang }: { initialLang?: Lang }) {
  const { lang, setLang } = useLangStore()
  const lastInitialLang = useRef<Lang | undefined>(undefined)

  useEffect(() => {
    if (initialLang && initialLang !== lastInitialLang.current) {
      lastInitialLang.current = initialLang
      if (initialLang !== lang) {
        setLang(initialLang)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLang, setLang])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.cookie = `pixora_lang=${lang}; path=/; max-age=31536000; SameSite=Lax`
  }, [lang])

  return null
}
