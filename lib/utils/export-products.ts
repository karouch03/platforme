// lib/utils/export-products.ts
// Exporte les produits actuels de la boutique vers un fichier .xlsx bilingue (AR/FR)
import * as XLSX from 'xlsx'
import { translations, type Lang } from '@/lib/i18n/translations'
import { getLocalizedCategoryName, getStockHealth } from '@/lib/utils/product-helpers'
import type { Category, Product } from '@/types/database'

export function exportProductsToExcel(
  products: Product[],
  categories: Category[],
  lang: Lang
): number {
  if (products.length === 0) return 0

  const categoryMap = new Map(categories.map((c) => [c.id, c]))
  const dict = translations[lang]

  const getStatusLabel = (p: Product): string => {
    if (!p.is_active) return dict['products.filter.inactive']
    const health = getStockHealth(Number(p.quantity), Number(p.low_stock_alert))
    return dict[`inventory.status.${health}`]
  }

  const rows = products.map((p) => {
    const cat = p.category_id ? categoryMap.get(p.category_id) : undefined
    const categoryLabel = cat ? getLocalizedCategoryName(cat, lang) : ''
    const purchasePrice = Number(Number(p.purchase_price ?? 0).toFixed(3))
    const sellingPrice = Number(Number(p.selling_price ?? 0).toFixed(3))
    const qty = Number(p.quantity ?? 0)
    const alert = Number(p.low_stock_alert ?? 0)
    const status = getStatusLabel(p)

    if (lang === 'ar') {
      return {
        'الاسم': p.name,
        'الاسم بالعربية': p.name_ar ?? '',
        'الاسم بالفرنسية': p.name_fr ?? '',
        'الفئة': categoryLabel,
        'الباركود': p.barcode ?? '',
        'الرمز (SKU)': p.sku ?? '',
        'سعر الشراء (TND)': purchasePrice,
        'سعر البيع (TND)': sellingPrice,
        'الكمية الحالية': qty,
        'الوحدة': p.unit || 'pcs',
        'حد التنبيه': alert,
        'الحالة': status,
      }
    }

    return {
      'Nom': p.name,
      'Nom (AR)': p.name_ar ?? '',
      'Nom (FR)': p.name_fr ?? '',
      'Catégorie': categoryLabel,
      'Code-barres': p.barcode ?? '',
      'SKU': p.sku ?? '',
      "Prix d'achat (TND)": purchasePrice,
      'Prix de vente (TND)': sellingPrice,
      'Quantité': qty,
      'Unité': p.unit || 'pcs',
      "Seuil d'alerte": alert,
      'État': status,
    }
  })

  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = [
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, lang === 'ar' ? 'المنتجات' : 'Produits')
  XLSX.writeFile(wb, 'pixora-products-export.xlsx')

  return rows.length
}
