// lib/validations/sales.ts
// Schémas Zod bilingues (AR/FR) pour Clients et Ventes
import { z } from 'zod'
import type { Lang } from '@/lib/i18n/translations'

const messages = {
  fr: {
    nameRequired: 'Le nom du client est requis',
    nameMax: 'Maximum 150 caractères',
    phoneInvalid: 'Numéro de téléphone invalide',
    emailInvalid: 'Adresse e-mail invalide',
    max500: 'Maximum 500 caractères',
  },
  ar: {
    nameRequired: 'اسم العميل مطلوب',
    nameMax: 'الحد الأقصى 150 حرفاً',
    phoneInvalid: 'رقم الهاتف غير صالح',
    emailInvalid: 'البريد الإلكتروني غير صالح',
    max500: 'الحد الأقصى 500 حرف',
  },
} as const

export function createCustomerSchema(lang: Lang = 'fr') {
  const m = messages[lang]
  return z.object({
    name: z.string().trim().min(1, m.nameRequired).max(150, m.nameMax),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{6,20}$/, m.phoneInvalid)
      .optional()
      .or(z.literal('')),
    email: z.string().trim().email(m.emailInvalid).optional().or(z.literal('')),
    address: z.string().trim().max(255).optional(),
    notes: z.string().trim().max(500, m.max500).optional(),
    is_active: z.boolean(),
  })
}

export type CustomerInput = z.infer<ReturnType<typeof createCustomerSchema>>
