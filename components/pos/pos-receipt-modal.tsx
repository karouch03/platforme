'use client'
// components/pos/pos-receipt-modal.tsx
// Ticket / reçu imprimable après validation d'une vente POS
import { CheckCircle2, Printer, X } from 'lucide-react'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND } from '@/lib/utils'
import type { PaymentMethod } from '@/types/database'
import type { TranslationKey } from '@/lib/i18n/translations'

export interface PosReceiptData {
  saleId: string
  saleNumber: string
  saleDate: string
  customerName: string | null
  cashierName: string
  items: {
    name: string
    quantity: number
    unit: string
    unitPrice: number
    lineTotal: number
  }[]
  subtotal: number
  discount: number
  tax: number
  total: number
  amountPaid: number
  amountDue: number
  changeDue: number
  paymentMethod: PaymentMethod
}

export interface ReceiptStoreInfo {
  name: string
  name_ar: string | null
  phone: string | null
  address: string | null
  address_ar: string | null
  city: string | null
  tax_number: string | null
  invoice_footer: string | null
  invoice_footer_ar: string | null
}

interface PosReceiptModalProps {
  receipt: PosReceiptData | null
  store: ReceiptStoreInfo
  onClose: () => void
}

export function PosReceiptModal({ receipt, store, onClose }: PosReceiptModalProps) {
  const { t, lang, isRTL, dir } = useLang()

  if (!receipt) return null

  const storeName = isRTL ? store.name_ar || store.name : store.name
  const storeAddress = isRTL ? store.address_ar || store.address : store.address
  const footerNote = isRTL ? store.invoice_footer_ar || store.invoice_footer : store.invoice_footer

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs print:bg-white print:p-0"
      dir={dir}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden print:shadow-none print:border-0 print:max-w-full">
        {/* En-tête modale (masqué à l'impression) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 print:hidden">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 size={20} />
            <span className="font-bold text-sm">{t('pos.receipt.title')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contenu du ticket */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="text-center border-b border-dashed border-gray-200 pb-4">
            <h3 className="text-lg font-bold text-gray-900">{storeName}</h3>
            {(storeAddress || store.city) && (
              <p className="text-xs text-gray-500 mt-1">
                {[storeAddress, store.city].filter(Boolean).join(', ')}
              </p>
            )}
            {store.phone && (
              <p className="text-xs text-gray-500 mt-0.5" dir="ltr">
                {store.phone}
              </p>
            )}
            {store.tax_number && (
              <p className="text-xs text-gray-400 mt-0.5 font-mono">MF: {store.tax_number}</p>
            )}
          </div>

          <div className="space-y-1 text-xs text-gray-600 border-b border-dashed border-gray-200 pb-3">
            <div className="flex justify-between">
              <span>{t('pos.receipt.number')}:</span>
              <span className="font-mono font-semibold text-gray-900" dir="ltr">
                {receipt.saleNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('pos.receipt.date')}:</span>
              <span>
                {new Date(receipt.saleDate).toLocaleString(lang === 'ar' ? 'ar-TN' : 'fr-TN', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('pos.receipt.cashier')}:</span>
              <span>{receipt.cashierName}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('pos.receipt.customer')}:</span>
              <span>{receipt.customerName || t('pos.customer.walk_in')}</span>
            </div>
          </div>

          {/* Articles */}
          <div className="space-y-2 border-b border-dashed border-gray-200 pb-3">
            {receipt.items.map((item, idx) => (
              <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{item.name}</p>
                  <p className="text-gray-400">
                    {item.quantity} {item.unit} × {formatTND(item.unitPrice, lang)}
                  </p>
                </div>
                <span className="font-semibold text-gray-900 whitespace-nowrap">
                  {formatTND(item.lineTotal, lang)}
                </span>
              </div>
            ))}
          </div>

          {/* Totaux */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>{t('pos.subtotal')}</span>
              <span>{formatTND(receipt.subtotal, lang)}</span>
            </div>
            {receipt.discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>{t('pos.discount')}</span>
                <span>-{formatTND(receipt.discount, lang)}</span>
              </div>
            )}
            {receipt.tax > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>{t('pos.tax')}</span>
                <span>{formatTND(receipt.tax, lang)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-gray-900 pt-1.5 border-t border-gray-100">
              <span>{t('pos.total')}</span>
              <span>{formatTND(receipt.total, lang)}</span>
            </div>
            <div className="flex justify-between text-gray-600 pt-1">
              <span>
                {t('pos.payment_method')} ({t(`payment.method.${receipt.paymentMethod}` as TranslationKey)})
              </span>
              <span className="font-medium text-gray-900">{formatTND(receipt.amountPaid, lang)}</span>
            </div>
            {receipt.amountDue > 0 && (
              <div className="flex justify-between text-red-600 font-semibold">
                <span>{t('pos.amount_due')}</span>
                <span>{formatTND(receipt.amountDue, lang)}</span>
              </div>
            )}
            {receipt.changeDue > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>{t('pos.change_due')}</span>
                <span>{formatTND(receipt.changeDue, lang)}</span>
              </div>
            )}
          </div>

          <p className="text-center text-xs text-gray-400 pt-3 border-t border-dashed border-gray-200">
            {footerNote || t('pos.receipt.thank_you')}
          </p>
        </div>

        {/* Actions (masquées à l'impression) */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-gray-100 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Printer size={16} />
            <span>{t('pos.receipt.print')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
          >
            {t('pos.receipt.new_sale')}
          </button>
        </div>
      </div>
    </div>
  )
}
