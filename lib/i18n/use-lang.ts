// lib/i18n/use-lang.ts
// Hook léger de traduction — sans bibliothèque externe
'use client'

import { useCallback } from 'react'
import { translations, type TranslationKey, type Lang } from './translations'
import { useLangStore } from '@/store/lang-store'

export function useLang() {
  const { lang } = useLangStore()

  const t = useCallback(
    (key: TranslationKey): string => {
      return translations[lang][key] ?? translations['fr'][key] ?? key
    },
    [lang]
  )

  const isRTL = lang === 'ar'
  const dir   = isRTL ? 'rtl' : 'ltr'

  return { t, lang, isRTL, dir }
}
