// lib/validations/auth.ts
// Schémas Zod bilingues (AR/FR) pour l'authentification, l'onboarding et la gestion des membres
import { z } from 'zod'
import type { Lang } from '@/lib/i18n/translations'

const validationMessages = {
  fr: {
    emailRequired: 'Adresse e-mail requise',
    emailInvalid: 'Adresse e-mail invalide',
    passwordRequired: 'Mot de passe requis',
    passwordMin6: 'Minimum 6 caractères',
    passwordMin8: 'Minimum 8 caractères',
    passwordUppercase: 'Doit contenir au moins une majuscule',
    passwordNumber: 'Doit contenir au moins un chiffre',
    passwordConfirmRequired: 'Confirmation du mot de passe requise',
    passwordMismatch: 'Les mots de passe ne correspondent pas',
    fullNameRequired: 'Nom complet requis',
    fullNameMin2: 'Minimum 2 caractères',
    storeNameMin2: 'Le nom de la boutique doit contenir au moins 2 caractères',
    storeNameMax100: 'Maximum 100 caractères',
    businessTypeRequired: "Type d'activité requis",
    phoneInvalid: 'Numéro de téléphone invalide',
    addressMax255: 'Maximum 255 caractères',
    cityMax100: 'Maximum 100 caractères',
    uuidInvalid: 'Identifiant utilisateur (UUID) invalide',
  },
  ar: {
    emailRequired: 'البريد الإلكتروني مطلوب',
    emailInvalid: 'البريد الإلكتروني غير صالح',
    passwordRequired: 'كلمة المرور مطلوبة',
    passwordMin6: '6 أحرف على الأقل',
    passwordMin8: '8 أحرف على الأقل',
    passwordUppercase: 'يجب أن تحتوي على حرف كبير واحد على الأقل',
    passwordNumber: 'يجب أن تحتوي على رقم واحد على الأقل',
    passwordConfirmRequired: 'تأكيد كلمة المرور مطلوب',
    passwordMismatch: 'كلمتا المرور غير متطابقتين',
    fullNameRequired: 'الاسم الكامل مطلوب',
    fullNameMin2: 'حرفان على الأقل',
    storeNameMin2: 'اسم المتجر يجب أن يحتوي على حرفين على الأقل',
    storeNameMax100: 'الحد الأقصى 100 حرف',
    businessTypeRequired: 'نوع النشاط مطلوب',
    phoneInvalid: 'رقم الهاتف غير صالح',
    addressMax255: 'الحد الأقصى 255 حرفاً',
    cityMax100: 'الحد الأقصى 100 حرف',
    uuidInvalid: 'معرّف المستخدم (UUID) غير صالح',
  },
} as const

export function createLoginSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z.object({
    email: z.string().min(1, m.emailRequired).email(m.emailInvalid),
    password: z.string().min(1, m.passwordRequired).min(6, m.passwordMin6),
  })
}

export function createRegisterSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z
    .object({
      full_name: z.string().min(1, m.fullNameRequired).min(2, m.fullNameMin2),
      email: z.string().min(1, m.emailRequired).email(m.emailInvalid),
      password: z
        .string()
        .min(8, m.passwordMin8)
        .regex(/[A-Z]/, m.passwordUppercase)
        .regex(/[0-9]/, m.passwordNumber),
      password_confirm: z.string().min(1, m.passwordConfirmRequired),
      preferred_lang: z.enum(['fr', 'ar']),
    })
    .refine((data) => data.password === data.password_confirm, {
      message: m.passwordMismatch,
      path: ['password_confirm'],
    })
}

export function createForgotPasswordSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z.object({
    email: z.string().min(1, m.emailRequired).email(m.emailInvalid),
  })
}

export function createResetPasswordSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z
    .object({
      password: z
        .string()
        .min(8, m.passwordMin8)
        .regex(/[A-Z]/, m.passwordUppercase)
        .regex(/[0-9]/, m.passwordNumber),
      password_confirm: z.string().min(1, m.passwordConfirmRequired),
    })
    .refine((data) => data.password === data.password_confirm, {
      message: m.passwordMismatch,
      path: ['password_confirm'],
    })
}

export function createOnboardingSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z.object({
    store_name: z.string().min(2, m.storeNameMin2).max(100, m.storeNameMax100),
    store_name_ar: z.string().max(100, m.storeNameMax100).optional(),
    business_type: z.string().min(1, m.businessTypeRequired),
    phone: z
      .string()
      .regex(/^[+\d\s()-]{8,20}$/, m.phoneInvalid)
      .optional()
      .or(z.literal('')),
    address: z.string().max(255, m.addressMax255).optional(),
    city: z.string().max(100, m.cityMax100).optional(),
    currency: z.literal('TND'),
    preferred_lang: z.enum(['fr', 'ar']),
  })
}

export function createAddMemberSchema(lang: Lang = 'fr') {
  const m = validationMessages[lang]
  return z.object({
    user_id: z.string().uuid(m.uuidInvalid),
    role: z.enum(['manager', 'cashier', 'accountant', 'viewer']),
  })
}

export const loginSchema = createLoginSchema('fr')
export const registerSchema = createRegisterSchema('fr')
export const forgotPasswordSchema = createForgotPasswordSchema('fr')
export const resetPasswordSchema = createResetPasswordSchema('fr')
export const onboardingSchema = createOnboardingSchema('fr')
export const addMemberSchema = createAddMemberSchema('fr')

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type OnboardingInput = z.infer<typeof onboardingSchema>
export type AddMemberInput = z.infer<typeof addMemberSchema>
