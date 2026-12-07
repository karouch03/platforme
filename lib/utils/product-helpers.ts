// lib/utils/product-helpers.ts
// Helpers partagés pour l'affichage bilingue et l'état du stock des produits
import type { Lang } from '@/lib/i18n/translations'
import type { Category, Product } from '@/types/database'

export function getLocalizedProductName(
  product: Pick<Product, 'name' | 'name_ar' | 'name_fr'>,
  lang: Lang
): string {
  if (lang === 'ar') {
    return product.name_ar?.trim() || product.name
  }
  return product.name_fr?.trim() || product.name
}

export function getLocalizedCategoryName(
  category: Pick<Category, 'name' | 'name_ar' | 'name_fr'>,
  lang: Lang
): string {
  if (lang === 'ar') {
    return category.name_ar?.trim() || category.name
  }
  return category.name_fr?.trim() || category.name
}

export type StockHealth = 'ok' | 'low' | 'out'

export function getStockHealth(quantity: number, lowStockAlert: number): StockHealth {
  if (quantity <= 0) return 'out'
  if (quantity <= lowStockAlert) return 'low'
  return 'ok'
}
