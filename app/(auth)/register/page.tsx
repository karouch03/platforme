// app/(auth)/register/page.tsx
import { RegisterForm } from '@/components/auth/register-form'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'PIXORA — Créer un compte' }

export default function RegisterPage() {
  return <RegisterForm />
}
