export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      columns: {
        Row: {
          created_at: string
          data_type: string
          form_col_span: number
          formula: string | null
          hidden: boolean
          id: string
          key: string
          label: string
          options_list_id: string | null
          role_badge: string | null
          sort_order: number
          table_id: string
          unit: string | null
          width: number | null
        }
        Insert: {
          created_at?: string
          data_type?: string
          form_col_span?: number
          formula?: string | null
          hidden?: boolean
          id?: string
          key: string
          label: string
          options_list_id?: string | null
          role_badge?: string | null
          sort_order?: number
          table_id: string
          unit?: string | null
          width?: number | null
        }
        Update: {
          created_at?: string
          data_type?: string
          form_col_span?: number
          formula?: string | null
          hidden?: boolean
          id?: string
          key?: string
          label?: string
          options_list_id?: string | null
          role_badge?: string | null
          sort_order?: number
          table_id?: string
          unit?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "columns_options_list_id_fkey"
            columns: ["options_list_id"]
            isOneToOne: false
            referencedRelation: "option_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "columns_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "module_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          email: string | null
          gstin: string | null
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          state: string | null
          state_code: string | null
          tagline: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          state?: string | null
          state_code?: string | null
          tagline?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          state?: string | null
          state_code?: string | null
          tagline?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cost_sheets: {
        Row: {
          boil_rate_override: number | null
          boiling_material_rate_per_kettu: number
          created_at: string
          created_by: string | null
          design: string
          dye_material_rate_per_kettu: number
          dye_rate_override: number | null
          extra_charges: number
          folding_enabled: boolean
          folding_rate_per_pc: number
          id: string
          margin_targets: Json
          notes: string | null
          pakkal_charge_override: number | null
          pakkal_manual_costs: Json
          raw_yarn_rate_override: number | null
          raw_yarn_rate_per_kettu: number
          selected_batch_key: string | null
          size_material_rate_per_kettu: number
          size_rate_override: number | null
          transport: number
          updated_at: string
          weaver_charge_override: number | null
        }
        Insert: {
          boil_rate_override?: number | null
          boiling_material_rate_per_kettu?: number
          created_at?: string
          created_by?: string | null
          design: string
          dye_material_rate_per_kettu?: number
          dye_rate_override?: number | null
          extra_charges?: number
          folding_enabled?: boolean
          folding_rate_per_pc?: number
          id?: string
          margin_targets?: Json
          notes?: string | null
          pakkal_charge_override?: number | null
          pakkal_manual_costs?: Json
          raw_yarn_rate_override?: number | null
          raw_yarn_rate_per_kettu?: number
          selected_batch_key?: string | null
          size_material_rate_per_kettu?: number
          size_rate_override?: number | null
          transport?: number
          updated_at?: string
          weaver_charge_override?: number | null
        }
        Update: {
          boil_rate_override?: number | null
          boiling_material_rate_per_kettu?: number
          created_at?: string
          created_by?: string | null
          design?: string
          dye_material_rate_per_kettu?: number
          dye_rate_override?: number | null
          extra_charges?: number
          folding_enabled?: boolean
          folding_rate_per_pc?: number
          id?: string
          margin_targets?: Json
          notes?: string | null
          pakkal_charge_override?: number | null
          pakkal_manual_costs?: Json
          raw_yarn_rate_override?: number | null
          raw_yarn_rate_per_kettu?: number
          selected_batch_key?: string | null
          size_material_rate_per_kettu?: number
          size_rate_override?: number | null
          transport?: number
          updated_at?: string
          weaver_charge_override?: number | null
        }
        Relationships: []
      }
      data_rows: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          sort_order: number
          table_id: string
          updated_at: string
          values: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          sort_order?: number
          table_id: string
          updated_at?: string
          values?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          sort_order?: number
          table_id?: string
          updated_at?: string
          values?: Json
        }
        Relationships: [
          {
            foreignKeyName: "data_rows_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "module_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_items: {
        Row: {
          amount: number
          bundle: number
          checked: boolean
          color: string | null
          created_at: string
          design: string | null
          dispatch_id: string
          id: string
          line_no: number
          product_category: string | null
          qty: number
          rate: number
          remarks: string | null
          size: string | null
        }
        Insert: {
          amount?: number
          bundle?: number
          checked?: boolean
          color?: string | null
          created_at?: string
          design?: string | null
          dispatch_id: string
          id?: string
          line_no?: number
          product_category?: string | null
          qty?: number
          rate?: number
          remarks?: string | null
          size?: string | null
        }
        Update: {
          amount?: number
          bundle?: number
          checked?: boolean
          color?: string | null
          created_at?: string
          design?: string | null
          dispatch_id?: string
          id?: string
          line_no?: number
          product_category?: string | null
          qty?: number
          rate?: number
          remarks?: string | null
          size?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_items_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "dispatches"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatches: {
        Row: {
          agent_name: string | null
          authorised_by: string | null
          balance_amount: number
          buyer_address: string | null
          buyer_city: string | null
          buyer_gstin: string | null
          buyer_name: string | null
          buyer_phone: string | null
          buyer_state: string | null
          cgst: number
          checked_by: string | null
          created_at: string
          created_by: string | null
          discount: number
          dispatch_date: string
          dispatch_no: string
          dispatch_time: string | null
          dispatch_type: string | null
          dispatched_by: string | null
          driver_contact: string | null
          expected_delivery_date: string | null
          freight: number
          goods_received_date: string | null
          id: string
          igst: number
          invoice_date: string | null
          invoice_no: string | null
          lr_awb_no: string | null
          net_amount: number
          order_no: string | null
          order_row_id: string
          packed_by: string | null
          packing_checklist: Json
          payment_followup_date: string | null
          payment_terms: string | null
          received_by: string | null
          round_off: number
          sgst: number
          special_instructions: string | null
          status: string
          taxable_value: number
          total_amount: number
          total_bundles: number
          total_qty: number
          transport_courier: string | null
          updated_at: string
          vehicle_no: string | null
        }
        Insert: {
          agent_name?: string | null
          authorised_by?: string | null
          balance_amount?: number
          buyer_address?: string | null
          buyer_city?: string | null
          buyer_gstin?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          buyer_state?: string | null
          cgst?: number
          checked_by?: string | null
          created_at?: string
          created_by?: string | null
          discount?: number
          dispatch_date?: string
          dispatch_no: string
          dispatch_time?: string | null
          dispatch_type?: string | null
          dispatched_by?: string | null
          driver_contact?: string | null
          expected_delivery_date?: string | null
          freight?: number
          goods_received_date?: string | null
          id?: string
          igst?: number
          invoice_date?: string | null
          invoice_no?: string | null
          lr_awb_no?: string | null
          net_amount?: number
          order_no?: string | null
          order_row_id: string
          packed_by?: string | null
          packing_checklist?: Json
          payment_followup_date?: string | null
          payment_terms?: string | null
          received_by?: string | null
          round_off?: number
          sgst?: number
          special_instructions?: string | null
          status?: string
          taxable_value?: number
          total_amount?: number
          total_bundles?: number
          total_qty?: number
          transport_courier?: string | null
          updated_at?: string
          vehicle_no?: string | null
        }
        Update: {
          agent_name?: string | null
          authorised_by?: string | null
          balance_amount?: number
          buyer_address?: string | null
          buyer_city?: string | null
          buyer_gstin?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          buyer_state?: string | null
          cgst?: number
          checked_by?: string | null
          created_at?: string
          created_by?: string | null
          discount?: number
          dispatch_date?: string
          dispatch_no?: string
          dispatch_time?: string | null
          dispatch_type?: string | null
          dispatched_by?: string | null
          driver_contact?: string | null
          expected_delivery_date?: string | null
          freight?: number
          goods_received_date?: string | null
          id?: string
          igst?: number
          invoice_date?: string | null
          invoice_no?: string | null
          lr_awb_no?: string | null
          net_amount?: number
          order_no?: string | null
          order_row_id?: string
          packed_by?: string | null
          packing_checklist?: Json
          payment_followup_date?: string | null
          payment_terms?: string | null
          received_by?: string | null
          round_off?: number
          sgst?: number
          special_instructions?: string | null
          status?: string
          taxable_value?: number
          total_amount?: number
          total_bundles?: number
          total_qty?: number
          transport_courier?: string | null
          updated_at?: string
          vehicle_no?: string | null
        }
        Relationships: []
      }
      dyeing_units: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpis: {
        Row: {
          color: string | null
          created_at: string
          formula: string
          id: string
          label: string
          module_id: string
          sort_order: number
          unit: string | null
        }
        Insert: {
          color?: string | null
          created_at?: string
          formula: string
          id?: string
          label: string
          module_id: string
          sort_order?: number
          unit?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          formula?: string
          id?: string
          label?: string
          module_id?: string
          sort_order?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kpis_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      module_tables: {
        Row: {
          created_at: string
          id: string
          module_id: string
          name: string
          row_limit: number | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          module_id: string
          name: string
          row_limit?: number | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          module_id?: string
          name?: string
          row_limit?: number | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "module_tables_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          color: string | null
          created_at: string
          hidden: boolean
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          color?: string | null
          created_at?: string
          hidden?: boolean
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          hidden?: boolean
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      option_lists: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      option_values: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          list_id: string
          metadata: Json
          sort_order: number
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          list_id: string
          metadata?: Json
          sort_order?: number
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          list_id?: string
          metadata?: Json
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "option_values_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "option_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          entry_pin_hash: string | null
          entry_pin_set_at: string | null
          first_name: string | null
          id: string
          last_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          entry_pin_hash?: string | null
          entry_pin_set_at?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          entry_pin_hash?: string | null
          entry_pin_set_at?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quick_entry_attempts: {
        Row: {
          attempted_at: string
          id: number
          success: boolean
          user_id: string | null
        }
        Insert: {
          attempted_at?: string
          id?: number
          success?: boolean
          user_id?: string | null
        }
        Update: {
          attempted_at?: string
          id?: number
          success?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      quick_entry_sessions: {
        Row: {
          created_at: string
          expires_at: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          token?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      ui_text: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      user_module_permissions: {
        Row: {
          created_at: string
          id: string
          module_id: string
          permission: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          module_id: string
          permission: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          module_id?: string
          permission?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_module_permissions_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      widgets: {
        Row: {
          config: Json
          created_at: string
          hidden: boolean
          id: string
          module_id: string
          size: number
          sort_order: number
          title: string
          type: string
        }
        Insert: {
          config?: Json
          created_at?: string
          hidden?: boolean
          id?: string
          module_id: string
          size?: number
          sort_order?: number
          title?: string
          type: string
        }
        Update: {
          config?: Json
          created_at?: string
          hidden?: boolean
          id?: string
          module_id?: string
          size?: number
          sort_order?: number
          title?: string
          type?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit_table: {
        Args: { _table_id: string; _user_id: string }
        Returns: boolean
      }
      dispatch_commit: { Args: { _dispatch_id: string }; Returns: undefined }
      dispatch_revert: { Args: { _dispatch_id: string }; Returns: undefined }
      get_module_permission: {
        Args: { _module_id: string; _user_id: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      public_lookup_dispatch: {
        Args: { _ref: string }
        Returns: {
          buyer_city: string
          buyer_name: string
          dispatch_date: string
          dispatch_no: string
          dispatch_type: string
          expected_delivery_date: string
          goods_received_date: string
          items_summary: string
          lr_awb_no: string
          order_no: string
          status: string
          total_qty: number
          transport_courier: string
        }[]
      }
      public_track_dispatch: {
        Args: { _ref: string }
        Returns: {
          buyer_name: string
          city: string
          color: string
          design: string
          dispatch_date: string
          dispatch_no: string
          lr_no: string
          order_no: string
          qty: number
          remarks: string
          status: string
          transport: string
        }[]
      }
      qe__check_token: { Args: { _token: string }; Returns: string }
      qe__resolve_token: { Args: { _token: string }; Returns: string }
      qe_admin_clear_pin: { Args: { _user_id: string }; Returns: undefined }
      qe_admin_list_pin_status: {
        Args: never
        Returns: {
          has_pin: boolean
          set_at: string
          user_id: string
        }[]
      }
      qe_admin_set_pin: {
        Args: { _pin: string; _user_id: string }
        Returns: undefined
      }
      qe_get_form_context: {
        Args: { _table_id: string; _token: string }
        Returns: Json
      }
      qe_insert_row: {
        Args: { _table_id: string; _token: string; _values: Json }
        Returns: string
      }
      qe_list_columns: {
        Args: { _table_id: string; _token: string }
        Returns: {
          data_type: string
          form_col_span: number
          hidden: boolean
          id: string
          key: string
          label: string
          options: Json
          options_list_id: string
          sort_order: number
          unit: string
        }[]
      }
      qe_list_modules: {
        Args: { _token: string }
        Returns: {
          module_color: string
          module_icon: string
          module_id: string
          module_name: string
          module_slug: string
          table_id: string
          table_name: string
        }[]
      }
      qe_list_operators: {
        Args: never
        Returns: {
          name: string
          user_id: string
        }[]
      }
      qe_login: {
        Args: { _pin: string; _user_id: string }
        Returns: {
          expires_at: string
          operator_name: string
          token: string
        }[]
      }
      qe_logout: { Args: { _token: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "staff"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "staff"],
    },
  },
} as const
