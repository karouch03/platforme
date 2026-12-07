// types/database.ts
// Types TypeScript complets alignés sur les migrations SQL Supabase PIXORA (001 à 007)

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
export type StockMovementType =
  | 'purchase_in'
  | 'sale_out'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'return_in'
  | 'return_out'
  | 'initial'
export type SaleSource = 'pos' | 'manual' | 'import'
export type DocumentType =
  | 'purchase_invoice'
  | 'sale_receipt'
  | 'expense_receipt'
  | 'warranty'
  | 'maintenance'
  | 'contract'
  | 'other'
export type NotificationType =
  | 'low_stock'
  | 'out_of_stock'
  | 'invoice_due'
  | 'payment_received'
  | 'new_member'
  | 'subscription_expiry'
  | 'system'
export type AiActionType =
  | 'stock_adjustment'
  | 'price_update'
  | 'expense_create'
  | 'purchase_invoice_create'
  | 'other'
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
          id?: string
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          preferred_lang?: AppLang
          is_super_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          name_ar?: string | null
          slug?: string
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
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          id: string
          store_id: string
          plan: SubscriptionPlan
          status: SubscriptionStatus
          trial_ends_at: string | null
          current_period_start: string | null
          current_period_end: string | null
          canceled_at: string | null
          external_ref: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          plan?: SubscriptionPlan
          status?: SubscriptionStatus
          trial_ends_at?: string | null
          current_period_start?: string | null
          current_period_end?: string | null
          canceled_at?: string | null
          external_ref?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          plan?: SubscriptionPlan
          status?: SubscriptionStatus
          trial_ends_at?: string | null
          current_period_start?: string | null
          current_period_end?: string | null
          canceled_at?: string | null
          external_ref?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'subscriptions_store_id_fkey'
            columns: ['store_id']
            isOneToOne: true
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      feature_flags: {
        Row: {
          id: string
          store_id: string
          flag_name: string
          is_enabled: boolean
          config: Json
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          flag_name: string
          is_enabled?: boolean
          config?: Json
          created_at?: string
        }
        Update: {
          flag_name?: string
          is_enabled?: boolean
          config?: Json
        }
        Relationships: [
          {
            foreignKeyName: 'feature_flags_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          user_id?: string
          role?: MemberRole
          is_active?: boolean
          invited_by?: string | null
          joined_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'store_members_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      store_settings: {
        Row: {
          id: string
          store_id: string
          invoice_prefix: string | null
          next_invoice_number: number
          show_tax_on_invoice: boolean
          tax_rate: number | null
          low_stock_alert_enabled: boolean
          low_stock_email: boolean
          pos_require_customer: boolean
          pos_print_receipt: boolean
          theme: string | null
          extra: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          invoice_prefix?: string | null
          next_invoice_number?: number
          show_tax_on_invoice?: boolean
          tax_rate?: number | null
          low_stock_alert_enabled?: boolean
          low_stock_email?: boolean
          pos_require_customer?: boolean
          pos_print_receipt?: boolean
          theme?: string | null
          extra?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          invoice_prefix?: string | null
          next_invoice_number?: number
          show_tax_on_invoice?: boolean
          tax_rate?: number | null
          low_stock_alert_enabled?: boolean
          low_stock_email?: boolean
          pos_require_customer?: boolean
          pos_print_receipt?: boolean
          theme?: string | null
          extra?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'store_settings_store_id_fkey'
            columns: ['store_id']
            isOneToOne: true
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      categories: {
        Row: {
          id: string
          store_id: string
          name: string
          name_ar: string | null
          name_fr: string | null
          color: string | null
          icon: string | null
          sort_order: number
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          name: string
          name_ar?: string | null
          name_fr?: string | null
          color?: string | null
          icon?: string | null
          sort_order?: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          name_ar?: string | null
          name_fr?: string | null
          color?: string | null
          icon?: string | null
          sort_order?: number
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'categories_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          sku?: string | null
          barcode?: string | null
          name?: string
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
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'products_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'products_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'categories'
            referencedColumns: ['id']
          }
        ]
      }
      stock_movements: {
        Row: {
          id: string
          store_id: string
          product_id: string
          movement_type: StockMovementType
          quantity: number
          quantity_before: number
          quantity_after: number
          reference_type: string | null
          reference_id: string | null
          unit_cost: number | null
          note: string | null
          performed_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          product_id: string
          movement_type: StockMovementType
          quantity: number
          quantity_before: number
          quantity_after: number
          reference_type?: string | null
          reference_id?: string | null
          unit_cost?: number | null
          note?: string | null
          performed_by?: string | null
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'stock_movements_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'stock_movements_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          }
        ]
      }
      suppliers: {
        Row: {
          id: string
          store_id: string
          name: string
          phone: string | null
          email: string | null
          address: string | null
          tax_number: string | null
          total_purchases: number
          total_paid: number
          balance_due: number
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
          tax_number?: string | null
          notes?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          phone?: string | null
          email?: string | null
          address?: string | null
          tax_number?: string | null
          notes?: string | null
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'suppliers_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      purchase_invoices: {
        Row: {
          id: string
          store_id: string
          supplier_id: string | null
          invoice_number: string | null
          invoice_date: string
          due_date: string | null
          subtotal: number
          discount_amount: number
          tax_amount: number
          total_amount: number
          amount_paid: number
          amount_due: number
          payment_status: PaymentStatus
          source: string
          document_id: string | null
          is_validated: boolean
          validated_at: string | null
          validated_by: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          supplier_id?: string | null
          invoice_number?: string | null
          invoice_date?: string
          due_date?: string | null
          subtotal?: number
          discount_amount?: number
          tax_amount?: number
          total_amount?: number
          amount_paid?: number
          payment_status?: PaymentStatus
          source?: string
          document_id?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          supplier_id?: string | null
          invoice_number?: string | null
          invoice_date?: string
          due_date?: string | null
          subtotal?: number
          discount_amount?: number
          tax_amount?: number
          total_amount?: number
          amount_paid?: number
          payment_status?: PaymentStatus
          document_id?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'purchase_invoices_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'purchase_invoices_supplier_id_fkey'
            columns: ['supplier_id']
            isOneToOne: false
            referencedRelation: 'suppliers'
            referencedColumns: ['id']
          }
        ]
      }
      purchase_invoice_lines: {
        Row: {
          id: string
          purchase_invoice_id: string
          store_id: string
          product_id: string | null
          description: string | null
          quantity: number
          unit_price: number
          discount_rate: number
          line_total: number
          update_product_cost: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          purchase_invoice_id: string
          store_id: string
          product_id?: string | null
          description?: string | null
          quantity: number
          unit_price: number
          discount_rate?: number
          update_product_cost?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          product_id?: string | null
          description?: string | null
          quantity?: number
          unit_price?: number
          discount_rate?: number
          update_product_cost?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: 'purchase_invoice_lines_purchase_invoice_id_fkey'
            columns: ['purchase_invoice_id']
            isOneToOne: false
            referencedRelation: 'purchase_invoices'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'purchase_invoice_lines_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          }
        ]
      }
      supplier_payments: {
        Row: {
          id: string
          store_id: string
          supplier_id: string
          amount: number
          payment_method: PaymentMethod
          payment_date: string
          reference: string | null
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          supplier_id: string
          amount: number
          payment_method?: PaymentMethod
          payment_date?: string
          reference?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          reference?: string | null
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'supplier_payments_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'supplier_payments_supplier_id_fkey'
            columns: ['supplier_id']
            isOneToOne: false
            referencedRelation: 'suppliers'
            referencedColumns: ['id']
          }
        ]
      }
      supplier_payment_lines: {
        Row: {
          id: string
          supplier_payment_id: string
          purchase_invoice_id: string
          amount_applied: number
          created_at: string
        }
        Insert: {
          id?: string
          supplier_payment_id: string
          purchase_invoice_id: string
          amount_applied: number
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'supplier_payment_lines_supplier_payment_id_fkey'
            columns: ['supplier_payment_id']
            isOneToOne: false
            referencedRelation: 'supplier_payments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'supplier_payment_lines_purchase_invoice_id_fkey'
            columns: ['purchase_invoice_id']
            isOneToOne: false
            referencedRelation: 'purchase_invoices'
            referencedColumns: ['id']
          }
        ]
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          phone?: string | null
          email?: string | null
          address?: string | null
          notes?: string | null
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'customers_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          customer_id?: string | null
          notes?: string | null
          receipt_printed?: boolean
          receipt_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sales_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sales_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          }
        ]
      }
      sale_lines: {
        Row: {
          id: string
          sale_id: string
          store_id: string
          product_id: string | null
          description: string | null
          quantity: number
          unit_price: number
          unit_cost: number | null
          discount_rate: number
          line_total: number
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          sale_id: string
          store_id: string
          product_id?: string | null
          description?: string | null
          quantity: number
          unit_price: number
          unit_cost?: number | null
          discount_rate?: number
          sort_order?: number
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'sale_lines_sale_id_fkey'
            columns: ['sale_id']
            isOneToOne: false
            referencedRelation: 'sales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_lines_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          }
        ]
      }
      sale_payments: {
        Row: {
          id: string
          sale_id: string
          store_id: string
          amount: number
          payment_method: PaymentMethod
          payment_date: string
          reference: string | null
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          sale_id: string
          store_id: string
          amount: number
          payment_method: PaymentMethod
          payment_date?: string
          reference?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'sale_payments_sale_id_fkey'
            columns: ['sale_id']
            isOneToOne: false
            referencedRelation: 'sales'
            referencedColumns: ['id']
          }
        ]
      }
      customer_payments: {
        Row: {
          id: string
          store_id: string
          customer_id: string
          sale_id: string | null
          amount: number
          payment_method: PaymentMethod
          payment_date: string
          reference: string | null
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          customer_id: string
          sale_id?: string | null
          amount: number
          payment_method?: PaymentMethod
          payment_date?: string
          reference?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'customer_payments_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'customer_payments_sale_id_fkey'
            columns: ['sale_id']
            isOneToOne: false
            referencedRelation: 'sales'
            referencedColumns: ['id']
          }
        ]
      }
      sale_returns: {
        Row: {
          id: string
          store_id: string
          sale_id: string
          customer_id: string | null
          return_number: string
          reason: string | null
          refund_method: PaymentMethod
          total_amount: number
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          sale_id: string
          customer_id?: string | null
          return_number: string
          reason?: string | null
          refund_method?: PaymentMethod
          total_amount?: number
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'sale_returns_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_returns_sale_id_fkey'
            columns: ['sale_id']
            isOneToOne: false
            referencedRelation: 'sales'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_returns_customer_id_fkey'
            columns: ['customer_id']
            isOneToOne: false
            referencedRelation: 'customers'
            referencedColumns: ['id']
          }
        ]
      }
      sale_return_items: {
        Row: {
          id: string
          return_id: string
          store_id: string
          sale_item_id: string
          product_id: string
          quantity: number
          unit_price: number
          subtotal: number
          created_at: string
        }
        Insert: {
          id?: string
          return_id: string
          store_id: string
          sale_item_id: string
          product_id: string
          quantity: number
          unit_price: number
          subtotal: number
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'sale_return_items_return_id_fkey'
            columns: ['return_id']
            isOneToOne: false
            referencedRelation: 'sale_returns'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_return_items_sale_item_id_fkey'
            columns: ['sale_item_id']
            isOneToOne: false
            referencedRelation: 'sale_lines'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_return_items_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          }
        ]
      }
      expense_categories: {
        Row: {
          id: string
          store_id: string | null
          name: string
          name_ar: string | null
          name_fr: string | null
          icon: string | null
          color: string | null
          is_system: boolean
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          store_id?: string | null
          name: string
          name_ar?: string | null
          name_fr?: string | null
          icon?: string | null
          color?: string | null
          is_system?: boolean
          is_active?: boolean
          created_at?: string
        }
        Update: {
          name?: string
          name_ar?: string | null
          name_fr?: string | null
          icon?: string | null
          color?: string | null
          is_active?: boolean
        }
        Relationships: []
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
          created_at?: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          description?: string
          description_ar?: string | null
          amount?: number
          expense_date?: string
          payment_method?: PaymentMethod
          document_id?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'expenses_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'expenses_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'expense_categories'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'expenses_document_id_fkey'
            columns: ['document_id']
            isOneToOne: false
            referencedRelation: 'documents'
            referencedColumns: ['id']
          }
        ]
      }
      documents: {
        Row: {
          id: string
          store_id: string
          document_type: DocumentType
          title: string
          reference_type: string | null
          reference_id: string | null
          storage_bucket: string
          storage_path: string
          file_name: string
          file_size: number | null
          mime_type: string | null
          ai_extracted_data: Json
          ai_confidence: number | null
          is_ai_reviewed: boolean
          tags: string[] | null
          notes: string | null
          uploaded_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          document_type: DocumentType
          title: string
          reference_type?: string | null
          reference_id?: string | null
          storage_bucket: string
          storage_path: string
          file_name: string
          file_size?: number | null
          mime_type?: string | null
          ai_extracted_data?: Json
          ai_confidence?: number | null
          is_ai_reviewed?: boolean
          tags?: string[] | null
          notes?: string | null
          uploaded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          document_type?: DocumentType
          title?: string
          reference_type?: string | null
          reference_id?: string | null
          ai_extracted_data?: Json
          ai_confidence?: number | null
          is_ai_reviewed?: boolean
          tags?: string[] | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'documents_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      notifications: {
        Row: {
          id: string
          store_id: string
          user_id: string | null
          type: NotificationType
          title: string
          title_ar: string | null
          message: string | null
          message_ar: string | null
          reference_type: string | null
          reference_id: string | null
          is_read: boolean
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          user_id?: string | null
          type: NotificationType
          title: string
          title_ar?: string | null
          message?: string | null
          message_ar?: string | null
          reference_type?: string | null
          reference_id?: string | null
          is_read?: boolean
          read_at?: string | null
          created_at?: string
        }
        Update: {
          is_read?: boolean
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      ai_sessions: {
        Row: {
          id: string
          store_id: string
          user_id: string
          title: string | null
          messages: Json
          context: Json
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          user_id: string
          title?: string | null
          messages?: Json
          context?: Json
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          title?: string | null
          messages?: Json
          context?: Json
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ai_sessions_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
      ai_draft_actions: {
        Row: {
          id: string
          session_id: string
          store_id: string
          action_type: AiActionType
          summary: string
          summary_ar: string | null
          payload: Json
          status: AiDraftStatus
          confirmed_by: string | null
          confirmed_at: string | null
          rejected_by: string | null
          rejected_at: string | null
          rejection_note: string | null
          executed_ref_type: string | null
          executed_ref_id: string | null
          expires_at: string
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          store_id: string
          action_type: AiActionType
          summary: string
          summary_ar?: string | null
          payload: Json
          status?: AiDraftStatus
          expires_at?: string
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'ai_draft_actions_session_id_fkey'
            columns: ['session_id']
            isOneToOne: false
            referencedRelation: 'ai_sessions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ai_draft_actions_store_id_fkey'
            columns: ['store_id']
            isOneToOne: false
            referencedRelation: 'stores'
            referencedColumns: ['id']
          }
        ]
      }
    }
    Views: Record<string, never>
    Functions: {
      create_store_onboarding: {
        Args: {
          p_name: string
          p_name_ar?: string | null
          p_slug?: string | null
          p_phone?: string | null
          p_address?: string | null
          p_city?: string | null
          p_preferred_lang?: AppLang
          p_business_type?: string | null
        }
        Returns: Json
      }
      check_low_stock_alerts: {
        Args: { p_store_id: string }
        Returns: undefined
      }
      adjust_stock_manual: {
        Args: {
          p_store_id: string
          p_product_id: string
          p_quantity: number
          p_note?: string | null
        }
        Returns: undefined
      }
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
      confirm_ai_draft_action: {
        Args: { p_draft_id: string }
        Returns: Json
      }
      process_sale_return: {
        Args: {
          p_store_id: string
          p_sale_id: string
          p_items: Json
          p_refund_method?: PaymentMethod
          p_reason?: string | null
          p_notes?: string | null
        }
        Returns: Json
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
      ai_action_type: AiActionType
      ai_draft_status: AiDraftStatus
    }
    CompositeTypes: Record<string, never>
  }
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']

export type Inserts<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']

export type Updates<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']

export type Store = Tables<'stores'>
export type Profile = Tables<'profiles'>
export type Subscription = Tables<'subscriptions'>
export type FeatureFlag = Tables<'feature_flags'>
export type Member = Tables<'store_members'>
export type StoreSettings = Tables<'store_settings'>
export type Category = Tables<'categories'>
export type Product = Tables<'products'>
export type StockMovement = Tables<'stock_movements'>
export type Supplier = Tables<'suppliers'>
export type PurchaseInvoice = Tables<'purchase_invoices'>
export type PurchaseInvoiceLine = Tables<'purchase_invoice_lines'>
export type SupplierPayment = Tables<'supplier_payments'>
export type Customer = Tables<'customers'>
export type Sale = Tables<'sales'>
export type SaleLine = Tables<'sale_lines'>
export type SalePayment = Tables<'sale_payments'>
export type CustomerPayment = Tables<'customer_payments'>
export type SaleReturn = Tables<'sale_returns'>
export type SaleReturnItem = Tables<'sale_return_items'>
export type ExpenseCategory = Tables<'expense_categories'>
export type Expense = Tables<'expenses'>
export type DocumentRecord = Tables<'documents'>
export type Notification = Tables<'notifications'>
export type AiSession = Tables<'ai_sessions'>
export type AiDraftAction = Tables<'ai_draft_actions'>
