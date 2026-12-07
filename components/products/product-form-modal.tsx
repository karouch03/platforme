'use client'
// components/products/product-form-modal.tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { X, Loader2, Package, ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createProductSchema, type ProductInput } from '@/lib/validations/inventory'
import { getLocalizedCategoryName } from '@/lib/utils/product-helpers'
import { useLang } from '@/lib/i18n/use-lang'
import { cn } from '@/lib/utils'
import type { Category, Product } from '@/types/database'

const UNITS = ['pcs', 'kg', 'g', 'l', 'ml', 'm', 'box', 'pack']
const PRODUCT_IMAGES_BUCKET = 'product-images'
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5 Mo

function extractProductImagePath(url: string | null): string | null {
  if (!url) return null
  const marker = `/${PRODUCT_IMAGES_BUCKET}/`
  const idx = url.indexOf(marker)
  if (idx === -1) return null
  return decodeURIComponent(url.slice(idx + marker.length).split('?')[0])
}

interface ProductFormModalProps {
  open: boolean
  onClose: () => void
  storeId: string
  categories: Category[]
  product: Product | null
  onSaved: (saved: Product, isEdit: boolean) => void
}

export function ProductFormModal({
  open,
  onClose,
  storeId,
  categories,
  product,
  onSaved,
}: ProductFormModalProps) {
  const supabase = createClient()
  const { t, lang, dir } = useLang()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [pickedImage, setPickedImage] = useState<{
    key: string
    file: File | null
    objectUrl: string | null
    removed: boolean
  } | null>(null)
  const schema = useMemo(() => createProductSchema(lang), [lang])

  useEffect(() => {
    const url = pickedImage?.objectUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [pickedImage?.objectUrl])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      name_fr: '',
      name_ar: '',
      category_id: '',
      sku: '',
      barcode: '',
      purchase_price: 0,
      selling_price: 0,
      quantity: 0,
      low_stock_alert: 5,
      unit: 'pcs',
      description: '',
      description_ar: '',
      is_available: true,
      is_active: true,
    },
  })

  useEffect(() => {
    if (!open) return
    if (product) {
      reset({
        name: product.name,
        name_fr: product.name_fr ?? '',
        name_ar: product.name_ar ?? '',
        category_id: product.category_id ?? '',
        sku: product.sku ?? '',
        barcode: product.barcode ?? '',
        purchase_price: Number(product.purchase_price ?? 0),
        selling_price: Number(product.selling_price ?? 0),
        quantity: Number(product.quantity ?? 0),
        low_stock_alert: Number(product.low_stock_alert ?? 5),
        unit: product.unit || 'pcs',
        description: product.description ?? '',
        description_ar: product.description_ar ?? '',
        is_available: product.is_available,
        is_active: product.is_active,
      })
    } else {
      reset({
        name: '',
        name_fr: '',
        name_ar: '',
        category_id: '',
        sku: '',
        barcode: '',
        purchase_price: 0,
        selling_price: 0,
        quantity: 0,
        low_stock_alert: 5,
        unit: 'pcs',
        description: '',
        description_ar: '',
        is_available: true,
        is_active: true,
      })
    }
  }, [open, product, reset])

  const currentKey = product?.id ?? '__new__'
  const activePick = pickedImage?.key === currentKey ? pickedImage : null
  const previewUrl = activePick?.removed
    ? null
    : (activePick?.objectUrl ?? product?.image_url ?? null)

  function handleFilePick(file: File | null) {
    if (!file) return
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setServerError(t('products.image.invalid_type'))
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setServerError(t('products.image.too_large'))
      return
    }
    setServerError(null)
    setPickedImage({
      key: currentKey,
      file,
      objectUrl: URL.createObjectURL(file),
      removed: false,
    })
  }

  function handleRemoveImage() {
    setServerError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setPickedImage({
      key: currentKey,
      file: null,
      objectUrl: null,
      removed: true,
    })
  }

  function handleClose() {
    setServerError(null)
    setPickedImage(null)
    setIsDragging(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    onClose()
  }

  if (!open) return null

  async function onSubmit(data: ProductInput) {
    setServerError(null)
    let newlyUploadedPath: string | null = null

    try {
      let finalImageUrl: string | null = activePick?.removed
        ? null
        : (product?.image_url ?? null)

      if (activePick?.file) {
        setUploadingImage(true)
        const safeName = activePick.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const storagePath = `${storeId}/${Date.now()}-${safeName}`

        const { error: uploadErr } = await supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .upload(storagePath, activePick.file, {
            contentType: activePick.file.type,
            upsert: false,
          })

        if (uploadErr) {
          setServerError(uploadErr.message)
          return
        }

        newlyUploadedPath = storagePath
        const { data: pub } = supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .getPublicUrl(storagePath)
        finalImageUrl = pub.publicUrl
      }

      const payload = {
        name: data.name.trim(),
        name_fr: data.name_fr?.trim() || null,
        name_ar: data.name_ar?.trim() || null,
        category_id: data.category_id || null,
        sku: data.sku?.trim() || null,
        barcode: data.barcode?.trim() || null,
        purchase_price: Number(data.purchase_price),
        selling_price: Number(data.selling_price),
        low_stock_alert: Number(data.low_stock_alert),
        unit: data.unit.trim() || 'pcs',
        description: data.description?.trim() || null,
        description_ar: data.description_ar?.trim() || null,
        image_url: finalImageUrl,
        is_available: data.is_available,
        is_active: data.is_active,
      }

      if (product) {
        const { data: updated, error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', product.id)
          .eq('store_id', storeId)
          .select('*')
          .single()

        if (error || !updated) {
          if (newlyUploadedPath) {
            await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([newlyUploadedPath])
          }
          setServerError(error?.message ?? t('common.error'))
          return
        }

        if ((activePick?.file || activePick?.removed) && product.image_url) {
          const oldPath = extractProductImagePath(product.image_url)
          if (oldPath && oldPath !== newlyUploadedPath) {
            await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([oldPath])
          }
        }

        onSaved(updated, true)
      } else {
        const { data: created, error } = await supabase
          .from('products')
          .insert({
            store_id: storeId,
            quantity: Number(data.quantity),
            ...payload,
          })
          .select('*')
          .single()

        if (error || !created) {
          if (newlyUploadedPath) {
            await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([newlyUploadedPath])
          }
          setServerError(error?.message ?? t('common.error'))
          return
        }
        onSaved(created, false)
      }
      handleClose()
    } catch {
      if (newlyUploadedPath) {
        await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([newlyUploadedPath])
      }
      setServerError(t('common.error'))
    } finally {
      setUploadingImage(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" dir={dir}>
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Package size={18} />
            </div>
            <h2 className="text-lg font-bold text-gray-900">
              {product ? t('products.edit_title') : t('products.create_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault()
            void handleSubmit(onSubmit)(e)
          }}
          noValidate
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          {/* Image du produit */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">
              {t('products.field.image')}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            {previewUrl ? (
              <div className="flex items-center gap-4 p-3 rounded-xl border border-gray-200 bg-gray-50/70">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt={product?.name || 'Preview'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <ImagePlus size={14} className="text-indigo-600" />
                    <span>{t('products.image.change')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 size={14} />
                    <span>{t('products.image.remove')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragging(false)
                  handleFilePick(e.dataTransfer.files?.[0] ?? null)
                }}
                className={cn(
                  'flex flex-col items-center justify-center gap-1.5 px-4 py-5 rounded-xl border-2 border-dashed cursor-pointer transition-colors text-center',
                  isDragging
                    ? 'border-indigo-500 bg-indigo-50/50'
                    : 'border-gray-200 bg-gray-50/60 hover:border-indigo-300 hover:bg-indigo-50/30'
                )}
              >
                <UploadCloud size={24} className="text-indigo-500" />
                <span className="text-xs font-semibold text-gray-700">
                  {t('products.image.upload_hint')}
                </span>
                <span className="text-[11px] text-gray-400">
                  {t('products.image.formats')}
                </span>
              </div>
            )}
          </div>

          {/* Libellés bilingues */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className={cn(
                  'w-full px-3.5 py-2.5 rounded-xl border text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
                  errors.name ? 'border-red-400 bg-red-50' : 'border-gray-200'
                )}
                {...register('name')}
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name_fr')}
              </label>
              <input
                type="text"
                dir="ltr"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('name_fr')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.name_ar')}
              </label>
              <input
                type="text"
                dir="rtl"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('name_ar')}
              />
            </div>
          </div>

          {/* Catégorie + Barcode + SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.category')}
              </label>
              <select
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('category_id')}
              >
                <option value="">{t('products.field.no_category')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedCategoryName(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.barcode')}
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="619..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('barcode')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.sku')}
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="PRD-001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('sku')}
              />
            </div>
          </div>

          {/* Prix TND + Stock + Seuil + Unité */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.purchase_price')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('purchase_price', { valueAsNumber: true })}
              />
              {errors.purchase_price && (
                <p className="mt-1 text-xs text-red-600">{errors.purchase_price.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.selling_price')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('selling_price', { valueAsNumber: true })}
              />
              {errors.selling_price && (
                <p className="mt-1 text-xs text-red-600">{errors.selling_price.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {product ? t('products.field.current_qty') : t('products.field.quantity')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                disabled={Boolean(product)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none disabled:bg-gray-100 disabled:text-gray-500"
                {...register('quantity', { valueAsNumber: true })}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.low_stock_alert')}
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('low_stock_alert', { valueAsNumber: true })}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.unit')}
              </label>
              <select
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('unit')}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {product && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-2">
              {t('products.qty_edit_hint')}
            </p>
          )}

          {/* Descriptions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.description')}
              </label>
              <textarea
                rows={2}
                dir="ltr"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-start"
                {...register('description')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('products.field.description_ar')}
              </label>
              <textarea
                rows={2}
                dir="rtl"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm bg-gray-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                {...register('description_ar')}
              />
            </div>
          </div>

          {/* Options */}
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                {...register('is_available')}
              />
              <span>{t('products.field.is_available')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                {...register('is_active')}
              />
              <span>{t('products.field.is_active')}</span>
            </label>
          </div>

          {serverError && (
            <div className="bg-red-50 text-red-700 text-sm rounded-xl px-4 py-3 border border-red-100">
              {serverError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || uploadingImage}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {(isSubmitting || uploadingImage) && <Loader2 size={16} className="animate-spin" />}
              <span>
                {uploadingImage ? t('products.image.uploading') : t('common.save')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
