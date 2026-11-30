// types/database.ts
// Types TypeScript générés depuis le schéma Supabase PIXORA

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type AppLang = 'ar' | 'fr'
export type MemberRole = 'super_admin' | 'owner' | 'manager' | 'cashier' | 'accountant' | 'viewer'
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'paused'
export type SubscriptionPlan = 'free' | 'starter' | 'pro' | 'enterprise'
export type PaymentStatus = 'unpaid' | 'partial' | 'paid'
export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'check' | 'credit' | 'other'
export type StockMovementType = 'purchase_in' | 'sale_out' | 'adjustment_in' | 'adjustment_out' | 'return_in' | 'return_out' | 'initial'
export type SaleSource = 'pos' | 'manual' | 'import'
export type DocumentType = 'purchase_invoice' | 'sale_receipt' | 'expense_receipt' | 'warranty' | 'maintenance' | 'contract' | 'other'
export type NotificationType = 'low_stock' | 'out_of_stock' | 'invoice_due' | 'payment_received' | 'new_member' | 'subscription_expiry' | 'system'
export type AiActionType = 'stock_adjustment' | 'price_update' | 'expense_create' | 'purchase_invoice_create' | 'other'
export type AiDraftStatus = 'pending' | 'confirmed' | 'rejected' | 'expired'

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string | null
          avatar_url: string | null
          phone: string | null
          preferred_lang: AppLang
          is_super_admin: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          preferred_lang?: AppLang
          is_super_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          preferred_lang?: AppLang
          updated_at?: string
        }
      }
      stores: {
        Row: {
          id: string
          name: string
          name_ar: string | null
          slug: string
          logo_url: string | null
          phone: string | null
          email: string | null
          address: string | null
          address_ar: string | null
          city: string | null
          country: string
          currency: string
          preferred_lang: AppLang
          tax_number: string | null
          invoice_footer: string | null
          invoice_footer_ar: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          name_ar?: string | null
          slug: string
          logo_url?: string | null
          phone?: string | null
          email?: string | null
          address?: string | null
          address_ar?: string | null
          city?: string | null
          country?: string
          currency?: string
          preferred_lang?: AppLang
          tax_number?: string | null
          invoice_footer?: string | null
          invoice_footer_ar?: string | null
          is_active?: boolean
        }
        Update: Partial<Database['public']['Tables']['stores']['Insert']>
      }
      store_members: {
        Row: {
          id: string
          store_id: string
          user_id: string
          role: MemberRole
          is_active: boolean
          invited_by: string | null
          joined_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          user_id: string
          role?: MemberRole
          is_active?: boolean
          invited_by?: string | null
          joined_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['store_members']['Insert']>
      }
      products: {
        Row: {
          id: string
          store_id: string
          category_id: string | null
          sku: string | null
          barcode: string | null
          name: string
          name_ar: string | null
          name_fr: string | null
          description: string | null
          description_ar: string | null
          purchase_price: number
          selling_price: number
          quantity: number
          low_stock_alert: number
          image_url: string | null
          unit: string
          is_available: boolean
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          category_id?: string | null
          sku?: string | null
          barcode?: string | null
          name: string
          name_ar?: string | null
          name_fr?: string | null
          description?: string | null
          description_ar?: string | null
          purchase_price?: number
          selling_price?: number
          quantity?: number
          low_stock_alert?: number
          image_url?: string | null
          unit?: string
          is_available?: boolean
          is_active?: boolean
        }
        Update: Partial<Database['public']['Tables']['products']['Insert']>
      }
      customers: {
        Row: {
          id: string
          store_id: string
          name: string
          phone: string | null
          email: string | null
          address: string | null
          total_purchases: number
          total_paid: number
          credit_balance: number
          last_transaction_at: string | null
          notes: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          name: string
          phone?: string | null
          email?: string | null
          address?: string | null
          notes?: string | null
          is_active?: boolean
        }
        Update: Partial<Database['public']['Tables']['customers']['Insert']>
      }
      sales: {
        Row: {
          id: string
          store_id: string
          customer_id: string | null
          sale_number: string
          sale_date: string
          source: SaleSource
          subtotal: number
          discount_amount: number
          tax_amount: number
          total_amount: number
          amount_paid: number
          amount_due: number
          payment_status: PaymentStatus
          receipt_printed: boolean
          receipt_url: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          customer_id?: string | null
          sale_number: string
          sale_date?: string
          source?: SaleSource
          subtotal?: number
          discount_amount?: number
          tax_amount?: number
          total_amount?: number
          amount_paid?: number
          payment_status?: PaymentStatus
          notes?: string | null
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['sales']['Insert']>
      }
      expenses: {
        Row: {
          id: string
          store_id: string
          category_id: string | null
          description: string
          description_ar: string | null
          amount: number
          expense_date: string
          payment_method: PaymentMethod
          document_id: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          category_id?: string | null
          description: string
          description_ar?: string | null
          amount: number
          expense_date?: string
          payment_method?: PaymentMethod
          document_id?: string | null
          notes?: string | null
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['expenses']['Insert']>
      }
    }
    Functions: {
      validate_purchase_invoice: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      process_sale: {
        Args: {
          p_store_id: string
          p_customer_id: string | null
          p_lines: Json
          p_payments: Json
          p_discount?: number
          p_tax?: number
          p_notes?: string | null
        }
        Returns: Json
      }
      record_supplier_payment: {
        Args: {
          p_store_id: string
          p_supplier_id: string
          p_amount: number
          p_method: PaymentMethod
          p_date?: string
          p_reference?: string | null
          p_invoice_ids?: string[] | null
        }
        Returns: Json
      }
      adjust_stock_manual: {
        Args: {
          p_store_id: string
          p_product_id: string
          p_quantity: number
          p_note?: string | null
        }
        Returns: void
      }
    }
    Enums: {
      app_lang: AppLang
      member_role: MemberRole
      subscription_status: SubscriptionStatus
      subscription_plan: SubscriptionPlan
      payment_status: PaymentStatus
      payment_method: PaymentMethod
      stock_movement_type: StockMovementType
      sale_source: SaleSource
      document_type: DocumentType
      notification_type: NotificationType
    }
  }
}

// ─── Helper types pour faciliter l'usage ──────────────────────
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']

export type Inserts<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']

export type Updates<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']

export type Store    = Tables<'stores'>
export type Profile  = Tables<'profiles'>
export type Member   = Tables<'store_members'>
export type Product  = Tables<'products'>
export type Customer = Tables<'customers'>
export type Sale     = Tables<'sales'>
export type Expense  = Tables<'expenses'>
