'use client'
// components/settings/members-manager.tsx
// Gestion et affichage des membres et rôles d'une boutique
import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import {
  Users,
  UserPlus,
  Shield,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createAddMemberSchema, type AddMemberInput } from '@/lib/validations/auth'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { MemberRole } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface StoreMemberItem {
  id: string
  user_id: string
  role: MemberRole
  is_active: boolean
  joined_at: string | null
  created_at: string
  full_name: string | null
  phone: string | null
}

interface MembersManagerProps {
  storeId: string
  currentUserId: string
  currentRole: MemberRole
  isSuperAdmin: boolean
  initialMembers: StoreMemberItem[]
}

const ASSIGNABLE_ROLES: MemberRole[] = ['manager', 'cashier', 'accountant', 'viewer']
const ALL_STORE_ROLES: MemberRole[] = ['owner', 'manager', 'cashier', 'accountant', 'viewer']

const ROLE_BADGE_STYLE: Record<MemberRole, string> = {
  super_admin: 'bg-purple-100 text-purple-700 border-purple-200',
  owner: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  manager: 'bg-blue-100 text-blue-700 border-blue-200',
  cashier: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  accountant: 'bg-amber-100 text-amber-700 border-amber-200',
  viewer: 'bg-gray-100 text-gray-700 border-gray-200',
}

export function MembersManager({
  storeId,
  currentUserId,
  currentRole,
  isSuperAdmin,
  initialMembers,
}: MembersManagerProps) {
  const router = useRouter()
  const supabase = createClient()
  const { t, lang, dir } = useLang()

  const [members, setMembers] = useState<StoreMemberItem[]>(initialMembers)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const canManageMembers =
    isSuperAdmin || currentRole === 'owner' || currentRole === 'manager'
  const isOwnerOrAdmin = isSuperAdmin || currentRole === 'owner'
  const schema = useMemo(() => createAddMemberSchema(lang), [lang])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddMemberInput>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'cashier' },
  })

  async function onAddMember(data: AddMemberInput) {
    setFeedback(null)
    const { data: inserted, error } = await supabase
      .from('store_members')
      .insert({
        store_id: storeId,
        user_id: data.user_id.trim(),
        role: data.role,
        is_active: true,
        invited_by: currentUserId,
        joined_at: new Date().toISOString(),
      })
      .select('id, user_id, role, is_active, joined_at, created_at')
      .single()

    if (error || !inserted) {
      setFeedback({
        type: 'error',
        text: error?.message ?? t('common.error'),
      })
      return
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('full_name, phone')
      .eq('id', inserted.user_id)
      .maybeSingle()

    setMembers((prev) => [
      ...prev,
      {
        ...inserted,
        full_name: profileData?.full_name ?? null,
        phone: profileData?.phone ?? null,
      },
    ])
    reset({ user_id: '', role: 'cashier' })
    setFeedback({ type: 'success', text: t('members.added') })
    router.refresh()
  }

  async function handleRoleChange(member: StoreMemberItem, newRole: MemberRole) {
    if (!isOwnerOrAdmin) return
    setFeedback(null)
    setBusyId(member.id)

    const { error } = await supabase
      .from('store_members')
      .update({ role: newRole })
      .eq('id', member.id)
      .eq('store_id', storeId)

    setBusyId(null)

    if (error) {
      setFeedback({ type: 'error', text: error.message })
      return
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, role: newRole } : m))
    )
    setFeedback({ type: 'success', text: t('members.saved') })
    router.refresh()
  }

  async function handleToggleActive(member: StoreMemberItem) {
    if (!isOwnerOrAdmin || member.user_id === currentUserId) return
    setFeedback(null)
    setBusyId(member.id)

    const nextActive = !member.is_active
    const { error } = await supabase
      .from('store_members')
      .update({ is_active: nextActive })
      .eq('id', member.id)
      .eq('store_id', storeId)

    setBusyId(null)

    if (error) {
      setFeedback({ type: 'error', text: error.message })
      return
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, is_active: nextActive } : m))
    )
    setFeedback({ type: 'success', text: t('members.saved') })
    router.refresh()
  }

  async function handleRemoveMember(member: StoreMemberItem) {
    if (!isOwnerOrAdmin || member.user_id === currentUserId) return
    setFeedback(null)
    setBusyId(member.id)

    const { error } = await supabase
      .from('store_members')
      .delete()
      .eq('id', member.id)
      .eq('store_id', storeId)

    setBusyId(null)

    if (error) {
      setFeedback({ type: 'error', text: error.message })
      return
    }

    setMembers((prev) => prev.filter((m) => m.id !== member.id))
    setFeedback({ type: 'success', text: t('members.removed') })
    router.refresh()
  }

  const activeCount = members.filter((m) => m.is_active).length

  return (
    <div dir={dir} className="space-y-6 max-w-5xl">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('members.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">{t('members.subtitle')}</p>
        </div>
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-sm font-medium self-start">
          <Users size={16} />
          <span>
            {activeCount} {t('members.count')}
          </span>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={cn(
            'flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm border',
            feedback.type === 'success'
              ? 'bg-green-50 text-green-700 border-green-200'
              : 'bg-red-50 text-red-700 border-red-200'
          )}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Liste des membres */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/70 text-gray-500 text-xs uppercase">
                <th className="text-start py-3.5 px-5 font-semibold">{t('auth.register.full_name')}</th>
                <th className="text-start py-3.5 px-5 font-semibold">{t('members.role')}</th>
                <th className="text-start py-3.5 px-5 font-semibold">{t('members.status')}</th>
                <th className="text-start py-3.5 px-5 font-semibold">{t('members.joined_at')}</th>
                {isOwnerOrAdmin && (
                  <th className="text-end py-3.5 px-5 font-semibold">{t('members.actions')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {members.length === 0 ? (
                <tr>
                  <td colSpan={isOwnerOrAdmin ? 5 : 4} className="py-10 text-center text-gray-400">
                    {t('members.empty')}
                  </td>
                </tr>
              ) : (
                members.map((member) => {
                  const isSelf = member.user_id === currentUserId
                  const displayName =
                    member.full_name?.trim() || `${member.user_id.slice(0, 8)}…`
                  const joinedDate = member.joined_at ?? member.created_at

                  return (
                    <tr key={member.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-xs flex items-center justify-center shrink-0">
                            {displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-gray-900 truncate">
                                {displayName}
                              </span>
                              {isSelf && (
                                <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-gray-100 text-gray-600">
                                  {t('members.you')}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-400 font-mono" dir="ltr">
                              {member.phone || member.user_id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5">
                        {isOwnerOrAdmin && !isSelf && member.role !== 'super_admin' ? (
                          <select
                            aria-label={t('members.role')}
                            value={member.role}
                            disabled={busyId === member.id}
                            onChange={(e) =>
                              handleRoleChange(member, e.target.value as MemberRole)
                            }
                            className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          >
                            {ALL_STORE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {t(`role.${r}` as TranslationKey)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={cn(
                              'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border',
                              ROLE_BADGE_STYLE[member.role]
                            )}
                          >
                            {t(`role.${member.role}` as TranslationKey)}
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-5">
                        <button
                          type="button"
                          disabled={!isOwnerOrAdmin || isSelf || busyId === member.id}
                          onClick={() => handleToggleActive(member)}
                          className={cn(
                            'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium transition-opacity',
                            member.is_active
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-500',
                            (!isOwnerOrAdmin || isSelf) && 'cursor-default'
                          )}
                        >
                          {member.is_active ? t('members.active') : t('members.inactive')}
                        </button>
                      </td>

                      <td className="py-4 px-5 text-xs text-gray-500">
                        {new Date(joinedDate).toLocaleDateString(
                          lang === 'ar' ? 'ar-TN' : 'fr-TN'
                        )}
                      </td>

                      {isOwnerOrAdmin && (
                        <td className="py-4 px-5 text-end">
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => handleRemoveMember(member)}
                              title={t('members.remove')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                            >
                              {busyId === member.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Trash2 size={14} />
                              )}
                              <span>{t('members.remove')}</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formulaire d'ajout d'un membre + Guide des rôles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canManageMembers && (
          <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-xs">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <UserPlus size={18} />
              </div>
              <h2 className="text-base font-semibold text-gray-900">
                {t('members.add_title')}
              </h2>
            </div>
            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              {t('members.add_desc')}
            </p>

            <form
              method="post"
              onSubmit={(e) => {
                e.preventDefault()
                void handleSubmit(onAddMember)(e)
              }}
              noValidate
              className="space-y-4"
            >
              <div>
                <label htmlFor="user_id" className="block text-sm font-medium text-gray-700 mb-1.5">
                  {t('members.user_id')}
                </label>
                <input
                  id="user_id"
                  type="text"
                  dir="ltr"
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className={cn(
                    'w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start',
                    errors.user_id ? 'border-red-400 bg-red-50' : 'border-gray-200'
                  )}
                  {...register('user_id')}
                />
                {errors.user_id && (
                  <p className="mt-1 text-xs text-red-600">{errors.user_id.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="role" className="block text-sm font-medium text-gray-700 mb-1.5">
                  {t('members.role')}
                </label>
                <select
                  id="role"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  {...register('role')}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(`role.${r}` as TranslationKey)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium py-2.5 rounded-xl transition-colors"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                <span>{isSubmitting ? t('members.adding') : t('members.add_btn')}</span>
              </button>
            </form>
          </div>
        )}

        {/* Guide des rôles */}
        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Shield size={18} />
            </div>
            <h2 className="text-base font-semibold text-gray-900">
              {t('members.role_guide')}
            </h2>
          </div>

          <div className="space-y-3">
            {ALL_STORE_ROLES.map((r) => (
              <div key={r} className="flex items-start gap-3 p-3 rounded-xl bg-gray-50/70">
                <span
                  className={cn(
                    'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border shrink-0 mt-0.5',
                    ROLE_BADGE_STYLE[r]
                  )}
                >
                  {t(`role.${r}` as TranslationKey)}
                </span>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {t(`role_desc.${r}` as TranslationKey)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
