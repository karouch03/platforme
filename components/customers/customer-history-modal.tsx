'use client'
// components/customers/customer-history-modal.tsx
// Modale d'historique des achats et du solde d'un client
import { History, Mail, Phone, X } from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { cn, formatTND } from '@/lib/utils'
import type { Customer, PaymentStatus } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface CustomerSaleSummary {
  id: string
  customer_id: string | null
  sale_number: string
  sale_date: string
  total_amount: number
  amount_paid: number
  amount_due: number
  payment_status: PaymentStatus
}

interface CustomerHistoryModalProps {
  customer: Customer | null
  sales: CustomerSaleSummary[]
  onClose: () => void
}

const STATUS_STYLES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
}

export function CustomerHistoryModal({
  customer,
  sales,
  onClose,
}: CustomerHistoryModalProps) {
  const { t, lang, dir } = useLang()

  if (!customer) return null

  const locale = lang === 'ar' ? 'ar-TN' : 'fr-FR'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <History size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {t('customers.history_title')} — {customer.name}
              </h2>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5 flex-wrap">
                {customer.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone size={12} />
                    {customer.phone}
                  </span>
                )}
                {customer.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail size={12} />
                    {customer.email}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Corps */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Synthèse solde client */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-gray-50 p-3.5">
              <p className="text-xs text-gray-500">{t('customers.col.purchases')}</p>
              <p className="mt-1 text-base font-bold text-gray-900 tabular-nums">
                {formatTND(Number(customer.total_purchases), lang)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3.5">
              <p className="text-xs text-emerald-700">{t('customers.col.paid')}</p>
              <p className="mt-1 text-base font-bold text-emerald-800 tabular-nums">
                {formatTND(Number(customer.total_paid), lang)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-3.5">
              <p className="text-xs text-rose-700">{t('customers.col.credit')}</p>
              <p className="mt-1 text-base font-bold text-rose-700 tabular-nums">
                {formatTND(Number(customer.credit_balance), lang)}
              </p>
            </div>
          </div>

          {/* Tableau des achats */}
          <div className="rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-3.5 py-2.5 text-start font-semibold">
                    {t('sales.col.number')}
                  </th>
                  <th className="px-3.5 py-2.5 text-start font-semibold">
                    {t('sales.col.date')}
                  </th>
                  <th className="px-3.5 py-2.5 text-end font-semibold">
                    {t('sales.col.total')}
                  </th>
                  <th className="px-3.5 py-2.5 text-end font-semibold">
                    {t('sales.col.paid')}
                  </th>
                  <th className="px-3.5 py-2.5 text-end font-semibold">
                    {t('sales.col.due')}
                  </th>
                  <th className="px-3.5 py-2.5 text-center font-semibold">
                    {t('sales.col.status')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-gray-400">
                      {t('customers.history_empty')}
                    </td>
                  </tr>
                ) : (
                  sales.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50/60">
                      <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-gray-900">
                        {s.sale_number}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-gray-600 whitespace-nowrap">
                        {new Intl.DateTimeFormat(locale, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(new Date(s.sale_date))}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                        {formatTND(Number(s.total_amount), lang)}
                      </td>
                      <td className="px-3.5 py-2.5 text-end text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatTND(Number(s.amount_paid), lang)}
                      </td>
                      <td className="px-3.5 py-2.5 text-end text-rose-600 tabular-nums whitespace-nowrap">
                        {formatTND(Number(s.amount_due), lang)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border',
                            STATUS_STYLES[s.payment_status]
                          )}
                        >
                          {t(`payment.status.${s.payment_status}` as TranslationKey)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pied de modale */}
        <div className="flex justify-end px-6 py-4 border-t border-gray-100 bg-gray-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
