// lib/utils.ts
// Utilitaires communs PIXORA
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Fusion de classes Tailwind sans conflits */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Formate un montant en TND (3 décimales) */
export function formatTND(amount: number, lang: 'fr' | 'ar' = 'fr'): string {
  const formatted = new Intl.NumberFormat(lang === 'ar' ? 'ar-TN' : 'fr-TN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(amount)
  return lang === 'ar' ? `${formatted} د.ت` : `${formatted} TND`
}

/** Génère un slug depuis un nom */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Tronque un texte */
export function truncate(text: string, maxLength: number): string {
  return text.length > maxLength ? text.slice(0, maxLength) + '…' : text
}
