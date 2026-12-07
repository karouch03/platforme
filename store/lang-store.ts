// store/lang-store.ts
// Store Zustand pour la langue active (AR/FR) et synchronisation RTL/LTR
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '@/lib/i18n/translations'

interface LangStore {
  lang: Lang
  setLang: (lang: Lang) => void
}

export const useLangStore = create<LangStore>()(
  persist(
    (set) => ({
      lang: 'fr',
      setLang: (lang) => {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = lang
          document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
          document.cookie = `pixora_lang=${lang}; path=/; max-age=31536000; SameSite=Lax`
        }
        set({ lang })
      },
    }),
    { name: 'pixora-lang' }
  )
)
