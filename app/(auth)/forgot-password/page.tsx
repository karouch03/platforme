// app/(auth)/forgot-password/page.tsx
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'PIXORA — Mot de passe oublié' }

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
