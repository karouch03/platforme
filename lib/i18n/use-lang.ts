// lib/i18n/use-lang.ts
// Hook léger de traduction AR/FR + direction RTL/LTR
'use client'

import { useCallback } from 'react'
import { translations, type TranslationKey } from './translations'
import { useLangStore } from '@/store/lang-store'

export function useLang() {
  const { lang, setLang } = useLangStore()

  const t = useCallback(
    (key: TranslationKey): string => {
      return translations[lang][key] ?? translations['fr'][key] ?? key
    },
    [lang]
  )

  const isRTL = lang === 'ar'
  const dir = isRTL ? 'rtl' : 'ltr'

  return { t, lang, setLang, isRTL, dir }
}
