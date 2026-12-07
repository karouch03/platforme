// app/auth/reset-password/page.tsx
import AuthLayout from '@/app/(auth)/layout'
import { ResetPasswordForm } from '@/components/auth/reset-password-form'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'PIXORA — Nouveau mot de passe' }

export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <ResetPasswordForm />
    </AuthLayout>
  )
}
