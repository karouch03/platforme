// lib/validations/inventory.ts
// Schémas Zod bilingues (AR/FR) pour Produits, Catégories et Ajustements de Stock
import { z } from 'zod'
import type { Lang } from '@/lib/i18n/translations'

const messages = {
  fr: {
    nameRequired: 'Le nom est requis',
    nameMax: 'Maximum 150 caractères',
    priceMin: 'Le prix doit être supérieur ou égal à 0',
    qtyMin: 'La quantité doit être supérieure ou égale à 0',
    qtyPositive: 'La quantité doit être strictement supérieure à 0',
    productRequired: 'Veuillez sélectionner un produit',
    noteRequired: 'Veuillez indiquer le motif de l’ajustement',
  },
  ar: {
    nameRequired: 'الاسم مطلوب',
    nameMax: 'الحد الأقصى 150 حرفاً',
    priceMin: 'يجب أن يكون السعر أكبر من أو يساوي 0',
    qtyMin: 'يجب أن تكون الكمية أكبر من أو تساوي 0',
    qtyPositive: 'يجب أن تكون الكمية أكبر تماماً من 0',
    productRequired: 'يرجى اختيار المنتج',
    noteRequired: 'يرجى توضيح سبب التعديل',
  },
} as const

export function createCategorySchema(lang: Lang = 'fr') {
  const m = messages[lang]
  return z.object({
    name: z.string().trim().min(1, m.nameRequired).max(150, m.nameMax),
    name_ar: z.string().trim().max(150, m.nameMax).optional(),
    name_fr: z.string().trim().max(150, m.nameMax).optional(),
    color: z.string().trim().max(20).optional(),
    is_active: z.boolean(),
  })
}

export function createProductSchema(lang: Lang = 'fr') {
  const m = messages[lang]
  return z.object({
    name: z.string().trim().min(1, m.nameRequired).max(150, m.nameMax),
    name_ar: z.string().trim().max(150, m.nameMax).optional(),
    name_fr: z.string().trim().max(150, m.nameMax).optional(),
    category_id: z.string().optional(),
    sku: z.string().trim().max(80).optional(),
    barcode: z.string().trim().max(80).optional(),
    purchase_price: z.number().min(0, m.priceMin),
    selling_price: z.number().min(0, m.priceMin),
    quantity: z.number().min(0, m.qtyMin),
    low_stock_alert: z.number().min(0, m.qtyMin),
    unit: z.string().trim().min(1).max(20),
    description: z.string().trim().max(1000).optional(),
    description_ar: z.string().trim().max(1000).optional(),
    is_available: z.boolean(),
    is_active: z.boolean(),
  })
}

export function createStockAdjustmentSchema(lang: Lang = 'fr') {
  const m = messages[lang]
  return z.object({
    product_id: z.string().min(1, m.productRequired),
    direction: z.enum(['in', 'out']),
    quantity: z.number().positive(m.qtyPositive),
    note: z.string().trim().min(2, m.noteRequired).max(500),
  })
}

export type CategoryInput = z.infer<ReturnType<typeof createCategorySchema>>
export type ProductInput = z.infer<ReturnType<typeof createProductSchema>>
export type StockAdjustmentInput = z.infer<ReturnType<typeof createStockAdjustmentSchema>>
