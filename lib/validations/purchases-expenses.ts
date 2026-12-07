// lib/validations/purchases-expenses.ts
// Schémas Zod bilingues pour Fournisseurs, Achats et Dépenses
import { z } from 'zod'
import type { Lang } from '@/lib/i18n/translations'

export function createSupplierSchema(lang: Lang) {
  const isAr = lang === 'ar'
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, isAr ? 'اسم المزوّد مطلوب (حرفان على الأقل)' : 'Le nom du fournisseur est requis (min. 2 caractères)'),
    phone: z.string().trim().optional().or(z.literal('')),
    email: z
      .string()
      .trim()
      .email(isAr ? 'البريد الإلكتروني غير صالح' : 'Adresse e-mail invalide')
      .optional()
      .or(z.literal('')),
    address: z.string().trim().optional().or(z.literal('')),
    tax_number: z.string().trim().optional().or(z.literal('')),
    notes: z.string().trim().optional().or(z.literal('')),
    is_active: z.boolean(),
  })
}

export type SupplierInput = z.infer<ReturnType<typeof createSupplierSchema>>

export function createExpenseSchema(lang: Lang) {
  const isAr = lang === 'ar'
  return z.object({
    category_id: z.string().optional().or(z.literal('')),
    description: z
      .string()
      .trim()
      .min(2, isAr ? 'وصف المصروف مطلوب' : 'La description est requise'),
    description_ar: z.string().trim().optional().or(z.literal('')),
    amount: z
      .number({
        message: isAr ? 'أدخل مبلغاً صحيحاً' : 'Montant invalide',
      })
      .positive(isAr ? 'المبلغ يجب أن يكون أكبر من 0' : 'Le montant doit être supérieur à 0'),
    expense_date: z
      .string()
      .min(1, isAr ? 'التاريخ مطلوب' : 'La date est requise'),
    payment_method: z.enum([
      'cash',
      'card',
      'bank_transfer',
      'check',
      'credit',
      'other',
    ]),
    notes: z.string().trim().optional().or(z.literal('')),
  })
}

export type ExpenseInput = z.infer<ReturnType<typeof createExpenseSchema>>

export function createExpenseCategorySchema(lang: Lang) {
  const isAr = lang === 'ar'
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, isAr ? 'اسم الفئة مطلوب' : 'Le nom de la catégorie est requis'),
    name_fr: z.string().trim().optional().or(z.literal('')),
    name_ar: z.string().trim().optional().or(z.literal('')),
  })
}

export type ExpenseCategoryInput = z.infer<ReturnType<typeof createExpenseCategorySchema>>
