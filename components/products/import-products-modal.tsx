'use client'
// components/products/import-products-modal.tsx
// Import en lot de produits depuis Excel (.xlsx, .xls) ou CSV avec aperçu et création de catégories
import { useState } from 'react'
import * as XLSX from 'xlsx'
import { X, Upload, Download, FileSpreadsheet, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLang } from '@/lib/i18n/use-lang'
import { formatTND } from '@/lib/utils'
import { exportProductsToExcel } from '@/lib/utils/export-products'
import type { Category, Product } from '@/types/database'

interface ParsedProductRow {
  name: string
  name_ar: string | null
  name_fr: string | null
  sku: string | null
  barcode: string | null
  categoryName: string | null
  purchase_price: number
  selling_price: number
  quantity: number
  low_stock_alert: number
  unit: string
  valid: boolean
}

interface ImportProductsModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  products: Product[]
  categories: Category[]
  onImported: (newProducts: Product[], updatedCategories: Category[]) => void
}

function normalizeHeader(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, '')
}

function getField(row: Record<string, unknown>, candidates: string[]): string {
  for (const [rawKey, val] of Object.entries(row)) {
    const k = normalizeHeader(rawKey)
    if (candidates.includes(k) && val !== null && val !== undefined) {
      return String(val).trim()
    }
  }
  return ''
}

function parseNumber(raw: string, fallback = 0): number {
  if (!raw) return fallback
  const n = Number(raw.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

export function ImportProductsModal({
  open,
  onClose,
  storeId,
  products,
  categories,
  onImported,
}: ImportProductsModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const [rows, setRows] = useState<ParsedProductRow[]>([])
  const [fileName, setFileName] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successCount, setSuccessCount] = useState<number | null>(null)

  if (!open) return null

  function handleDownloadTemplate() {
    const sample = [
      {
        name: 'Huile d’olive 1L',
        name_ar: 'زيت زيتون 1 لتر',
        name_fr: 'Huile d’olive 1L',
        category: 'Épicerie',
        barcode: '6191234567890',
        sku: 'OLV-001',
        purchase_price: 18.5,
        selling_price: 23.0,
        quantity: 25,
        low_stock_alert: 5,
        unit: 'pcs',
      },
    ]
    const ws = XLSX.utils.json_to_sheet(sample)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Products')
    XLSX.writeFile(wb, 'pixora-products-template.xlsx')
  }

  function handleExportCurrentProducts() {
    setErrorMsg(null)
    setSuccessCount(null)
    if (products.length === 0) {
      setErrorMsg(t('products.export_empty'))
      return
    }
    exportProductsToExcel(products, categories, lang)
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null)
    setSuccessCount(null)
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    try {
      const buffer = await file.arrayBuffer()
      const wb = XLSX.read(buffer, { type: 'array' })
      const firstSheet = wb.SheetNames[0]
      if (!firstSheet) {
        setErrorMsg(t('import.empty_file'))
        setRows([])
        return
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      })
      if (rawRows.length === 0) {
        setErrorMsg(t('import.empty_file'))
        setRows([])
        return
      }

      const parsed: ParsedProductRow[] = rawRows.map((r) => {
        const nameAr = getField(r, ['namear', 'nomar', 'الاسمبالعربية', 'الاسمعربي', 'الاسم'])
        const nameFr = getField(r, ['namefr', 'nomfr', 'nom', 'الاسمبالفرنسية'])
        const mainName =
          getField(r, ['name', 'nom', 'product', 'produit', 'الاسم', 'المنتج']) ||
          nameFr ||
          nameAr

        const barcode = getField(r, ['barcode', 'codebarres', 'ean', 'الباركود'])
        const sku = getField(r, ['sku', 'code', 'reference', 'ref', 'الرمز'])
        const cat = getField(r, ['category', 'categorie', 'الفئة'])
        const purchase = parseNumber(
          getField(r, ['purchaseprice', 'prixachat', 'cout', 'cost', 'سعرالشراء']),
          0
        )
        const selling = parseNumber(
          getField(r, ['sellingprice', 'prixvente', 'price', 'prix', 'سعرالبيع']),
          0
        )
        const qty = parseNumber(
          getField(r, ['quantity', 'qty', 'quantite', 'stock', 'الكمية']),
          0
        )
        const alert = parseNumber(
          getField(r, ['lowstockalert', 'seuil', 'alert', 'حدالتنبيه']),
          5
        )
        const unit = getField(r, ['unit', 'unite', 'الوحدة']) || 'pcs'

        return {
          name: mainName,
          name_ar: nameAr || null,
          name_fr: nameFr || null,
          sku: sku || null,
          barcode: barcode || null,
          categoryName: cat || null,
          purchase_price: purchase,
          selling_price: selling,
          quantity: qty,
          low_stock_alert: alert,
          unit,
          valid: mainName.length > 0,
        }
      })

      setRows(parsed)
    } catch {
      setErrorMsg(t('import.empty_file'))
      setRows([])
    }
  }

  async function handleImport() {
    const validRows = rows.filter((r) => r.valid)
    if (validRows.length === 0) return

    setImporting(true)
    setErrorMsg(null)

    try {
      // Créer les catégories manquantes si présentes dans le fichier
      let currentCategories = [...categories]
      const categoryMap = new Map<string, string>()
      for (const c of currentCategories) {
        categoryMap.set(c.name.toLowerCase(), c.id)
        if (c.name_ar) categoryMap.set(c.name_ar.toLowerCase(), c.id)
        if (c.name_fr) categoryMap.set(c.name_fr.toLowerCase(), c.id)
      }

      const missingCatNames = Array.from(
        new Set(
          validRows
            .map((r) => r.categoryName)
            .filter((name): name is string => Boolean(name && !categoryMap.has(name.toLowerCase())))
        )
      )

      if (missingCatNames.length > 0) {
        const { data: newCats, error: catErr } = await supabase
          .from('categories')
          .insert(
            missingCatNames.map((name, idx) => ({
              store_id: storeId,
              name,
              sort_order: currentCategories.length + idx,
              is_active: true,
            }))
          )
          .select('*')

        if (!catErr && newCats) {
          currentCategories = [...currentCategories, ...newCats]
          for (const c of newCats) {
            categoryMap.set(c.name.toLowerCase(), c.id)
          }
        }
      }

      const payload = validRows.map((r) => ({
        store_id: storeId,
        category_id: r.categoryName ? categoryMap.get(r.categoryName.toLowerCase()) ?? null : null,
        name: r.name,
        name_ar: r.name_ar,
        name_fr: r.name_fr,
        sku: r.sku,
        barcode: r.barcode,
        purchase_price: r.purchase_price,
        selling_price: r.selling_price,
        quantity: r.quantity,
        low_stock_alert: r.low_stock_alert,
        unit: r.unit,
        is_available: true,
        is_active: true,
      }))

      const { data: inserted, error } = await supabase
        .from('products')
        .insert(payload)
        .select('*')

      if (error) {
        setErrorMsg(error.message)
        return
      }

      const importedList = inserted ?? []
      setSuccessCount(importedList.length)
      onImported(importedList, currentCategories)
      setRows([])
      setFileName(null)
    } catch {
      setErrorMsg(t('common.error'))
    } finally {
      setImporting(false)
    }
  }

  const validCount = rows.filter((r) => r.valid).length
  const invalidCount = rows.length - validCount

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" dir={dir}>
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">{t('import.title')}</h2>
              <p className="text-xs text-gray-500">{t('import.subtitle')}</p>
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download size={15} />
                <span>{t('import.download_template')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCurrentProducts}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50/60 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
              >
                <Download size={15} />
                <span>{t('products.export_btn')}</span>
              </button>
            </div>
            <span className="text-xs text-gray-400">{t('import.supported')}</span>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 hover:border-indigo-400 rounded-2xl p-8 cursor-pointer bg-gray-50/60 transition-colors">
            <Upload size={28} className="text-indigo-500 mb-2" />
            <span className="text-sm font-medium text-gray-700">
              {fileName ?? t('import.choose_file')}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {errorMsg && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successCount !== null && (
            <div className="flex items-center gap-2 bg-green-50 text-green-700 text-sm rounded-xl px-4 py-3 border border-green-100">
              <CheckCircle2 size={16} />
              <span>
                {successCount} {t('import.done')}
              </span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 font-medium">
                  {rows.length} {t('import.preview_count')}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700 font-medium">
                  {validCount} {t('import.valid_count')}
                </span>
                {invalidCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 font-medium">
                    {invalidCount} {t('import.invalid_count')}
                  </span>
                )}
              </div>

              <div className="border border-gray-100 rounded-2xl overflow-x-auto max-h-60">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-gray-500 border-b border-gray-100">
                    <tr>
                      <th className="text-start py-2.5 px-3">{t('products.col.product')}</th>
                      <th className="text-start py-2.5 px-3">{t('products.col.category')}</th>
                      <th className="text-start py-2.5 px-3">{t('products.col.codes')}</th>
                      <th className="text-end py-2.5 px-3">{t('products.col.purchase')}</th>
                      <th className="text-end py-2.5 px-3">{t('products.col.selling')}</th>
                      <th className="text-end py-2.5 px-3">{t('products.col.stock')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.slice(0, 20).map((r, idx) => (
                      <tr key={idx} className={!r.valid ? 'bg-red-50/50 text-red-600' : ''}>
                        <td className="py-2 px-3 font-medium">{r.name || '—'}</td>
                        <td className="py-2 px-3 text-gray-500">{r.categoryName || '—'}</td>
                        <td className="py-2 px-3 font-mono text-gray-500" dir="ltr">
                          {r.barcode || r.sku || '—'}
                        </td>
                        <td className="py-2 px-3 text-end">{formatTND(r.purchase_price, lang)}</td>
                        <td className="py-2 px-3 text-end">{formatTND(r.selling_price, lang)}</td>
                        <td className="py-2 px-3 text-end">
                          {r.quantity} {r.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
          >
            {t('common.close')}
          </button>
          <button
            type="button"
            disabled={importing || validCount === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50"
          >
            {importing && <Loader2 size={15} className="animate-spin" />}
            <span>{importing ? t('import.importing') : t('import.submit')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
