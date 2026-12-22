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
      account_business_connections: {
        Row: {
          accepted_by: string
          active: boolean
          created_at: string
          id: string
          invitation_id: string
          person_mfn_id: string
          relationship_kind: string
          updated_at: string
          workspace_a: string
          workspace_b: string
        }
        ComputedFields: never
        Insert: {
          accepted_by: string
          active?: boolean
          created_at?: string
          id?: string
          invitation_id: string
          person_mfn_id: string
          relationship_kind?: string
          updated_at?: string
          workspace_a: string
          workspace_b: string
        }
        Update: {
          accepted_by?: string
          active?: boolean
          created_at?: string
          id?: string
          invitation_id?: string
          person_mfn_id?: string
          relationship_kind?: string
          updated_at?: string
          workspace_a?: string
          workspace_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_business_connections_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "account_connection_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_business_connections_workspace_a_fkey"
            columns: ["workspace_a"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_business_connections_workspace_b_fkey"
            columns: ["workspace_b"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      account_connection_invitations: {
        Row: {
          created_at: string
          created_by: string
          delivery_status: string
          expires_at: string
          generation: number
          id: string
          intended_account_type: string | null
          intended_type: string
          inviter_workspace_id: string
          mfn_id: string
          person_mfn_id: string
          recipient_email: string
          recipient_workspace_id: string | null
          relationship_kind: string
          status: string
          token_hash: string
          updated_at: string
          workspace_mfn_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          delivery_status?: string
          expires_at: string
          generation?: number
          id?: string
          intended_account_type?: string | null
          intended_type: string
          inviter_workspace_id: string
          mfn_id?: string
          person_mfn_id: string
          recipient_email: string
          recipient_workspace_id?: string | null
          relationship_kind?: string
          status?: string
          token_hash: string
          updated_at?: string
          workspace_mfn_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          delivery_status?: string
          expires_at?: string
          generation?: number
          id?: string
          intended_account_type?: string | null
          intended_type?: string
          inviter_workspace_id?: string
          mfn_id?: string
          person_mfn_id?: string
          recipient_email?: string
          recipient_workspace_id?: string | null
          relationship_kind?: string
          status?: string
          token_hash?: string
          updated_at?: string
          workspace_mfn_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_connection_invitations_inviter_workspace_id_fkey"
            columns: ["inviter_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_connection_invitations_recipient_workspace_id_fkey"
            columns: ["recipient_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      account_relationship_events: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          person_mfn_id: string
          record_id: string | null
          workspace_id: string
          workspace_mfn_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          person_mfn_id: string
          record_id?: string | null
          workspace_id: string
          workspace_mfn_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          person_mfn_id?: string
          record_id?: string | null
          workspace_id?: string
          workspace_mfn_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_relationship_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      account_relationship_preferences: {
        Row: {
          default_share_email: boolean
          default_share_phone: boolean
          person_mfn_id: string | null
          preferred_provider_id: string | null
          referral_name: string | null
          referral_workspace_id: string | null
          source: string
          updated_at: string
          updated_by: string | null
          workspace_id: string
          workspace_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          default_share_email?: boolean
          default_share_phone?: boolean
          person_mfn_id?: string | null
          preferred_provider_id?: string | null
          referral_name?: string | null
          referral_workspace_id?: string | null
          source?: string
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
          workspace_mfn_id?: string | null
        }
        Update: {
          default_share_email?: boolean
          default_share_phone?: boolean
          person_mfn_id?: string | null
          preferred_provider_id?: string | null
          referral_name?: string | null
          referral_workspace_id?: string | null
          source?: string
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
          workspace_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_relationship_preferences_preferred_provider_id_fkey"
            columns: ["preferred_provider_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationship_preferences_referral_workspace_id_fkey"
            columns: ["referral_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationship_preferences_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      account_security_audit: {
        Row: {
          correlation_id: string | null
          created_at: string
          details: NonNullable<Json>
          driver_ids: string[]
          event_type: string
          id: string
          range_end: string | null
          range_start: string | null
          result: string
          sender_mfn_id: string | null
          user_id: string
          workspace_id: string | null
          workspace_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          correlation_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          driver_ids?: string[]
          event_type: string
          id?: string
          range_end?: string | null
          range_start?: string | null
          result: string
          sender_mfn_id?: string | null
          user_id: string
          workspace_id?: string | null
          workspace_mfn_id?: string | null
        }
        Update: {
          correlation_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          driver_ids?: string[]
          event_type?: string
          id?: string
          range_end?: string | null
          range_start?: string | null
          result?: string
          sender_mfn_id?: string | null
          user_id?: string
          workspace_id?: string | null
          workspace_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_security_audit_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_permission_scopes: {
        Row: {
          admin_user_id: string
          created_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          created_at?: string
          workspace_id: string
        }
        Update: {
          admin_user_id?: string
          created_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_permission_scopes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_permissions: {
        Row: {
          active: boolean
          created_at: string
          preset: string
          scope: string
          sections: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          preset?: string
          scope?: string
          sections?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          preset?: string
          scope?: string
          sections?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      business_search_consents: {
        Row: {
          public_changed_at: string | null
          public_enabled: boolean
          public_person_mfn_id: string | null
          signed_in_changed_at: string | null
          signed_in_enabled: boolean
          signed_in_person_mfn_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          public_changed_at?: string | null
          public_enabled?: boolean
          public_person_mfn_id?: string | null
          signed_in_changed_at?: string | null
          signed_in_enabled?: boolean
          signed_in_person_mfn_id?: string | null
          workspace_id: string
        }
        Update: {
          public_changed_at?: string | null
          public_enabled?: boolean
          public_person_mfn_id?: string | null
          signed_in_changed_at?: string | null
          signed_in_enabled?: boolean
          signed_in_person_mfn_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_search_consents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_policy_acceptances: {
        Row: {
          amount_cents: number
          attribution_hash: string
          checkout_key: string
          created_at: string
          currency: string
          id: string
          invoice_id: string | null
          mfn_id: string
          person_id: string
          provider_policy_snapshot: Json | null
          reference_id: string
          reference_type: string
          refund_version: string
          review_snapshot: NonNullable<Json>
          terms_version: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          attribution_hash: string
          checkout_key: string
          created_at?: string
          currency: string
          id?: string
          invoice_id?: string | null
          mfn_id?: string
          person_id: string
          provider_policy_snapshot?: Json | null
          reference_id: string
          reference_type: string
          refund_version: string
          review_snapshot: NonNullable<Json>
          terms_version: string
          workspace_id?: string | null
        }
        Update: {
          amount_cents?: number
          attribution_hash?: string
          checkout_key?: string
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string | null
          mfn_id?: string
          person_id?: string
          provider_policy_snapshot?: Json | null
          reference_id?: string
          reference_type?: string
          refund_version?: string
          review_snapshot?: NonNullable<Json>
          terms_version?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_policy_acceptances_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "trip_invoice_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_policy_acceptances_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_contact_sharing: {
        Row: {
          connection_id: string
          share_email: boolean
          share_phone: boolean
          source: string
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          share_email?: boolean
          share_phone?: boolean
          source?: string
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
        }
        Update: {
          connection_id?: string
          share_email?: boolean
          share_phone?: boolean
          source?: string
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_contact_sharing_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "account_business_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_contact_sharing_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          business_name: string | null
          category: string | null
          created_at: string
          email: string
          id: string
          ip_address: string | null
          message: string
          name: string
          phone: string | null
          read_at: string | null
          source: string
          subject: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          category?: string | null
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          message: string
          name: string
          phone?: string | null
          read_at?: string | null
          source?: string
          subject?: string | null
          user_agent?: string | null
        }
        Update: {
          business_name?: string | null
          category?: string | null
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          message?: string
          name?: string
          phone?: string | null
          read_at?: string | null
          source?: string
          subject?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      contractor_requirement_responses: {
        Row: {
          acknowledged_at: string | null
          actor_id: string
          credential_id: string | null
          expires_on: string | null
          requirement_id: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          actor_id: string
          credential_id?: string | null
          expires_on?: string | null
          requirement_id: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          acknowledged_at?: string | null
          actor_id?: string
          credential_id?: string | null
          expires_on?: string | null
          requirement_id?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_requirement_responses_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "provider_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_requirement_responses_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "contractor_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_requirement_responses_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_requirements: {
        Row: {
          active: boolean
          created_at: string
          id: string
          kind: string
          label: string
          notes: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          kind: string
          label: string
          notes?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          kind?: string
          label?: string
          notes?: string
        }
        Relationships: []
      }
      contractor_safety_events: {
        Row: {
          actor_id: string
          created_at: string
          hold: boolean
          id: string
          reason: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          hold: boolean
          id?: string
          reason: string
          workspace_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          hold?: boolean
          id?: string
          reason?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_safety_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      course_attempts: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          enrollment_id: string
          id: string
          passed: boolean | null
          score: number | null
          started_at: string
          submitted_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          enrollment_id: string
          id?: string
          passed?: boolean | null
          score?: number | null
          started_at?: string
          submitted_at?: string | null
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          enrollment_id?: string
          id?: string
          passed?: boolean | null
          score?: number | null
          started_at?: string
          submitted_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_attempts_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "course_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      course_certificates: {
        Row: {
          cert_number: string
          course_id: string
          created_at: string
          enrollment_id: string
          expires_at: string | null
          holder_name: string
          id: string
          issued_at: string
          pdf_storage_path: string | null
          user_id: string
          verify_token: string
        }
        ComputedFields: never
        Insert: {
          cert_number: string
          course_id: string
          created_at?: string
          enrollment_id: string
          expires_at?: string | null
          holder_name: string
          id?: string
          issued_at?: string
          pdf_storage_path?: string | null
          user_id: string
          verify_token: string
        }
        Update: {
          cert_number?: string
          course_id?: string
          created_at?: string
          enrollment_id?: string
          expires_at?: string | null
          holder_name?: string
          id?: string
          issued_at?: string
          pdf_storage_path?: string | null
          user_id?: string
          verify_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_certificates_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "course_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      course_enrollments: {
        Row: {
          completed_at: string | null
          course_id: string
          created_at: string
          id: string
          policy_acceptance_id: string | null
          progress: NonNullable<Json>
          purchased_at: string
          resource_payment_evidence: Json | null
          status: string
          stripe_session_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          course_id: string
          created_at?: string
          id?: string
          policy_acceptance_id?: string | null
          progress?: NonNullable<Json>
          purchased_at?: string
          resource_payment_evidence?: Json | null
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          created_at?: string
          id?: string
          policy_acceptance_id?: string | null
          progress?: NonNullable<Json>
          purchased_at?: string
          resource_payment_evidence?: Json | null
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_enrollments_policy_acceptance_id_fkey"
            columns: ["policy_acceptance_id"]
            isOneToOne: false
            referencedRelation: "checkout_policy_acceptances"
            referencedColumns: ["id"]
          },
        ]
      }
      course_modules: {
        Row: {
          body_markdown: string
          course_id: string
          created_at: string
          id: string
          ord: number
          title: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          body_markdown?: string
          course_id: string
          created_at?: string
          id?: string
          ord: number
          title: string
          video_url?: string | null
        }
        Update: {
          body_markdown?: string
          course_id?: string
          created_at?: string
          id?: string
          ord?: number
          title?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_questions: {
        Row: {
          choices: NonNullable<Json>
          correct_index: number
          course_id: string
          created_at: string
          explanation: string | null
          id: string
          ord: number
          prompt: string
        }
        ComputedFields: never
        Insert: {
          choices?: NonNullable<Json>
          correct_index: number
          course_id: string
          created_at?: string
          explanation?: string | null
          id?: string
          ord: number
          prompt: string
        }
        Update: {
          choices?: NonNullable<Json>
          correct_index?: number
          course_id?: string
          created_at?: string
          explanation?: string | null
          id?: string
          ord?: number
          prompt?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_questions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          cert_validity_months: number
          commerce_catalog_version: Json | null
          cover_image: string | null
          created_at: string
          description: string
          duration_min: number
          id: string
          is_published: boolean
          passing_score: number
          price_cents: number
          price_id: string | null
          private_file_path: string | null
          product_kind: string
          resource_download_allowed: boolean
          slug: string
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cert_validity_months?: number
          commerce_catalog_version?: Json | null
          cover_image?: string | null
          created_at?: string
          description?: string
          duration_min?: number
          id?: string
          is_published?: boolean
          passing_score?: number
          price_cents?: number
          price_id?: string | null
          private_file_path?: string | null
          product_kind?: string
          resource_download_allowed?: boolean
          slug: string
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          cert_validity_months?: number
          commerce_catalog_version?: Json | null
          cover_image?: string | null
          created_at?: string
          description?: string
          duration_min?: number
          id?: string
          is_published?: boolean
          passing_score?: number
          price_cents?: number
          price_id?: string | null
          private_file_path?: string | null
          product_kind?: string
          resource_download_allowed?: boolean
          slug?: string
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      csv_import_jobs: {
        Row: {
          actor_mfn_id: string | null
          created_at: string
          draft_ids: string[]
          error_summary: NonNullable<Json>
          failed_rows: number
          id: string
          idempotency_key: string
          kind: string
          source_type: string
          status: string
          submitted_rows: number
          total_rows: number
          user_id: string
          workspace_id: string
          workspace_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          created_at?: string
          draft_ids?: string[]
          error_summary?: NonNullable<Json>
          failed_rows?: number
          id?: string
          idempotency_key: string
          kind: string
          source_type?: string
          status?: string
          submitted_rows?: number
          total_rows?: number
          user_id: string
          workspace_id: string
          workspace_mfn_id?: string | null
        }
        Update: {
          actor_mfn_id?: string | null
          created_at?: string
          draft_ids?: string[]
          error_summary?: NonNullable<Json>
          failed_rows?: number
          id?: string
          idempotency_key?: string
          kind?: string
          source_type?: string
          status?: string
          submitted_rows?: number
          total_rows?: number
          user_id?: string
          workspace_id?: string
          workspace_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csv_import_jobs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      digital_guide_download_events: {
        Row: {
          action: string
          course_id: string
          created_at: string
          enrollment_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          course_id: string
          created_at?: string
          enrollment_id: string
          id?: string
          user_id: string
        }
        Update: {
          action?: string
          course_id?: string
          created_at?: string
          enrollment_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "digital_guide_download_events_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digital_guide_download_events_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "course_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_zone_zips: {
        Row: {
          county_id: string | null
          created_at: string
          updated_at: string
          zip: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          county_id?: string | null
          created_at?: string
          updated_at?: string
          zip: string
          zone_id: string
        }
        Update: {
          county_id?: string | null
          created_at?: string
          updated_at?: string
          zip?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_zone_zips_county_id_fkey"
            columns: ["county_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_zone_zips_county_id_fkey"
            columns: ["county_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
          {
            foreignKeyName: "dispatch_zone_zips_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_zone_zips_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
        ]
      }
      dispatch_zones: {
        Row: {
          code: string
          created_at: string
          id: string
          is_preset: boolean
          kind: string
          name: string
          region_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_preset?: boolean
          kind?: string
          name: string
          region_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_preset?: boolean
          kind?: string
          name?: string
          region_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_zones_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_zones_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
        ]
      }
      driver_account_links: {
        Row: {
          connected_at: string | null
          driver_id: string
          id: string
          invited_at: string
          invited_by: string | null
          invited_email: string | null
          invited_phone: string | null
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          status: string
          user_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          driver_id: string
          id?: string
          invited_at?: string
          invited_by?: string | null
          invited_email?: string | null
          invited_phone?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          user_id?: string | null
          workspace_id: string
        }
        Update: {
          connected_at?: string | null
          driver_id?: string
          id?: string
          invited_at?: string
          invited_by?: string | null
          invited_email?: string | null
          invited_phone?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_account_links_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_approved_shifts: {
        Row: {
          approved_at: string
          approved_by: string | null
          driver_id: string
          end_time: string
          id: string
          start_time: string
          work_date: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          driver_id: string
          end_time: string
          id?: string
          start_time: string
          work_date: string
          workspace_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          driver_id?: string
          end_time?: string
          id?: string
          start_time?: string
          work_date?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_approved_shifts_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_approved_shifts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_availability_shares: {
        Row: {
          enabled: boolean
          id: string
          owner_workspace_id: string
          partner_workspace_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: string
          owner_workspace_id: string
          partner_workspace_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          id?: string
          owner_workspace_id?: string
          partner_workspace_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      driver_conversation_reads: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_conversation_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "driver_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_conversations: {
        Row: {
          created_at: string
          driver_id: string
          id: string
          last_message_at: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          driver_id: string
          id?: string
          last_message_at?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          driver_id?: string
          id?: string
          last_message_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_conversations_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_conversations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_earning_adjustments: {
        Row: {
          amount_cents: number
          applied_on: string
          created_at: string
          created_by: string | null
          driver_id: string
          id: string
          owner_id: string
          reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          applied_on?: string
          created_at?: string
          created_by?: string | null
          driver_id: string
          id?: string
          owner_id: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          applied_on?: string
          created_at?: string
          created_by?: string | null
          driver_id?: string
          id?: string
          owner_id?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_earning_adjustments_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_earnings_reports: {
        Row: {
          created_at: string
          driver_id: string
          id: string
          notes: string | null
          owner_id: string
          period_end: string
          period_start: string
          recipient_email: string
          sent_at: string
          sent_by: string | null
          snapshot: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          driver_id: string
          id?: string
          notes?: string | null
          owner_id: string
          period_end: string
          period_start: string
          recipient_email: string
          sent_at?: string
          sent_by?: string | null
          snapshot?: NonNullable<Json>
          status?: string
        }
        Update: {
          created_at?: string
          driver_id?: string
          id?: string
          notes?: string | null
          owner_id?: string
          period_end?: string
          period_start?: string
          recipient_email?: string
          sent_at?: string
          sent_by?: string | null
          snapshot?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_earnings_reports_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_employee_documents: {
        Row: {
          content_type: string | null
          created_at: string
          driver_id: string
          file_name: string
          id: string
          storage_path: string
          updated_at: string | null
          uploaded_by: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          driver_id: string
          file_name: string
          id?: string
          storage_path: string
          updated_at?: string | null
          uploaded_by?: string
          workspace_id?: string | null
        }
        Update: {
          content_type?: string | null
          created_at?: string
          driver_id?: string
          file_name?: string
          id?: string
          storage_path?: string
          updated_at?: string | null
          uploaded_by?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_employee_documents_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_leg_offers: {
        Row: {
          created_at: string
          driver_id: string
          end_time: string | null
          id: string
          leg_date: string
          leg_id: string
          payout_cents: number | null
          payout_kind: string | null
          responded_at: string | null
          start_time: string | null
          status: string
          vehicle_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          driver_id: string
          end_time?: string | null
          id?: string
          leg_date: string
          leg_id: string
          payout_cents?: number | null
          payout_kind?: string | null
          responded_at?: string | null
          start_time?: string | null
          status?: string
          vehicle_id?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          driver_id?: string
          end_time?: string | null
          id?: string
          leg_date?: string
          leg_id?: string
          payout_cents?: number | null
          payout_kind?: string | null
          responded_at?: string | null
          start_time?: string | null
          status?: string
          vehicle_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_leg_offers_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_leg_offers_leg_id_fkey"
            columns: ["leg_id"]
            isOneToOne: false
            referencedRelation: "trip_schedule_legs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_leg_offers_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_messages: {
        Row: {
          body: string
          client_id: string
          conversation_id: string
          created_at: string
          id: string
          sender_kind: string
          sent_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          client_id: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_kind: string
          sent_by_user_id: string
        }
        Update: {
          body?: string
          client_id?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_kind?: string
          sent_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "driver_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_pay_overrides: {
        Row: {
          driver_id: string
          pay_basis: string | null
          rate_cents: number | null
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          driver_id: string
          pay_basis?: string | null
          rate_cents?: number | null
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
        }
        Update: {
          driver_id?: string
          pay_basis?: string | null
          rate_cents?: number | null
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_pay_overrides_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: true
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_pay_overrides_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_payments: {
        Row: {
          amount_paid_cents: number
          created_at: string
          created_by: string | null
          driver_id: string
          gross_cents: number
          id: string
          method: string | null
          notes: string | null
          owner_id: string
          paid_at: string | null
          period_end: string | null
          period_start: string | null
          reference: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid_cents?: number
          created_at?: string
          created_by?: string | null
          driver_id: string
          gross_cents?: number
          id?: string
          method?: string | null
          notes?: string | null
          owner_id: string
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_paid_cents?: number
          created_at?: string
          created_by?: string | null
          driver_id?: string
          gross_cents?: number
          id?: string
          method?: string | null
          notes?: string | null
          owner_id?: string
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_payments_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_personal_settings: {
        Row: {
          home_address: string
          home_city: string
          home_state: string
          home_zip: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          home_address?: string
          home_city?: string
          home_state?: string
          home_zip?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          home_address?: string
          home_city?: string
          home_state?: string
          home_zip?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      driver_schedule_bases: {
        Row: {
          address: string
          city: string
          driver_id: string
          state: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          city: string
          driver_id: string
          state: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          address?: string
          city?: string
          driver_id?: string
          state?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_schedule_bases_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: true
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_schedule_bases_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_schedule_email_batches: {
        Row: {
          actor_mfn_id: string | null
          actor_user_id: string
          created_at: string
          driver_ids: string[]
          id: string
          idempotency_key: string
          range_end: string
          range_start: string
          sent_count: number
          status: string
          trip_count: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          actor_user_id: string
          created_at?: string
          driver_ids: string[]
          id?: string
          idempotency_key: string
          range_end: string
          range_start: string
          sent_count?: number
          status?: string
          trip_count?: number
          workspace_id: string
        }
        Update: {
          actor_mfn_id?: string | null
          actor_user_id?: string
          created_at?: string
          driver_ids?: string[]
          id?: string
          idempotency_key?: string
          range_end?: string
          range_start?: string
          sent_count?: number
          status?: string
          trip_count?: number
          workspace_id?: string
        }
        Relationships: []
      }
      driver_schedule_email_deliveries: {
        Row: {
          actor_mfn_id: string | null
          actor_user_id: string
          batch_id: string
          created_at: string
          driver_id: string
          id: string
          idempotency_key: string
          safe_reason: string | null
          status: string
          trip_count: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          actor_user_id: string
          batch_id: string
          created_at?: string
          driver_id: string
          id?: string
          idempotency_key: string
          safe_reason?: string | null
          status: string
          trip_count?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          actor_mfn_id?: string | null
          actor_user_id?: string
          batch_id?: string
          created_at?: string
          driver_id?: string
          id?: string
          idempotency_key?: string
          safe_reason?: string | null
          status?: string
          trip_count?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_schedule_email_deliveries_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "driver_schedule_email_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      drivers: {
        Row: {
          assignment_email_enabled: boolean
          assignment_sms_enabled: boolean
          availability: NonNullable<Json>
          contractor_pricing: NonNullable<Json>
          created_at: string
          created_by: string | null
          creator_mfn_id: string | null
          email: string | null
          employment_type: string | null
          first_name: string
          id: string
          last_name: string
          license_expiry: string | null
          license_number: string | null
          license_state: string | null
          notes: string | null
          owner_id: string
          pay_type: string | null
          phone: string | null
          primary_vehicle_id: string | null
          regional_service_areas: Json | null
          service_capabilities: string[]
          status: string
          updated_at: string
          user_id: string | null
          vacation_end: string | null
          vacation_start: string | null
          workspace_id: string | null
          driver_verified_identity_matches: boolean | null
        }
        ComputedFields: "driver_verified_identity_matches"
        Insert: {
          assignment_email_enabled?: boolean
          assignment_sms_enabled?: boolean
          availability?: NonNullable<Json>
          contractor_pricing?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          email?: string | null
          employment_type?: string | null
          first_name: string
          id?: string
          last_name: string
          license_expiry?: string | null
          license_number?: string | null
          license_state?: string | null
          notes?: string | null
          owner_id: string
          pay_type?: string | null
          phone?: string | null
          primary_vehicle_id?: string | null
          regional_service_areas?: Json | null
          service_capabilities?: string[]
          status?: string
          updated_at?: string
          user_id?: string | null
          vacation_end?: string | null
          vacation_start?: string | null
          workspace_id?: string | null
        }
        Update: {
          assignment_email_enabled?: boolean
          assignment_sms_enabled?: boolean
          availability?: NonNullable<Json>
          contractor_pricing?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          email?: string | null
          employment_type?: string | null
          first_name?: string
          id?: string
          last_name?: string
          license_expiry?: string | null
          license_number?: string | null
          license_state?: string | null
          notes?: string | null
          owner_id?: string
          pay_type?: string | null
          phone?: string | null
          primary_vehicle_id?: string | null
          regional_service_areas?: Json | null
          service_capabilities?: string[]
          status?: string
          updated_at?: string
          user_id?: string | null
          vacation_end?: string | null
          vacation_start?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drivers_primary_vehicle_id_fkey"
            columns: ["primary_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      facility_saved_providers: {
        Row: {
          created_at: string
          facility_user_id: string
          id: string
          notes: string | null
          provider_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          facility_user_id: string
          id?: string
          notes?: string | null
          provider_user_id: string
        }
        Update: {
          created_at?: string
          facility_user_id?: string
          id?: string
          notes?: string | null
          provider_user_id?: string
        }
        Relationships: []
      }
      feedback_submissions: {
        Row: {
          admin_notes: string | null
          category: string
          created_at: string
          id: string
          message: string
          portal: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          subject: string
          submitter_display_id: string | null
          submitter_email: string | null
          submitter_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          category: string
          created_at?: string
          id?: string
          message: string
          portal: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject: string
          submitter_display_id?: string | null
          submitter_email?: string | null
          submitter_user_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          category?: string
          created_at?: string
          id?: string
          message?: string
          portal?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject?: string
          submitter_display_id?: string | null
          submitter_email?: string | null
          submitter_user_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fin_admin_actions: {
        Row: {
          action: string
          admin_user_id: string | null
          amount_cents: number | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          policy_acceptance_id: string | null
          provider_user_id: string | null
          reason: string | null
          responsibility_evidence: Json | null
          trip_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id?: string | null
          amount_cents?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          policy_acceptance_id?: string | null
          provider_user_id?: string | null
          reason?: string | null
          responsibility_evidence?: Json | null
          trip_id?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string | null
          amount_cents?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          policy_acceptance_id?: string | null
          provider_user_id?: string | null
          reason?: string | null
          responsibility_evidence?: Json | null
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fin_admin_actions_policy_acceptance_id_fkey"
            columns: ["policy_acceptance_id"]
            isOneToOne: false
            referencedRelation: "checkout_policy_acceptances"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_bank_holidays: {
        Row: {
          holiday_date: string
          label: string
        }
        ComputedFields: never
        Insert: {
          holiday_date: string
          label: string
        }
        Update: {
          holiday_date?: string
          label?: string
        }
        Relationships: []
      }
      fin_charges: {
        Row: {
          amount_cents: number
          created_at: string
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          payer_kind: Database["public"]["Enums"]["fin_payer_kind"]
          payer_user_id: string | null
          payment_source: string
          processed_at: string | null
          status: Database["public"]["Enums"]["fin_charge_status"]
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_kind: Database["public"]["Enums"]["fin_payer_kind"]
          payer_user_id?: string | null
          payment_source: string
          processed_at?: string | null
          status?: Database["public"]["Enums"]["fin_charge_status"]
          trip_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_kind?: Database["public"]["Enums"]["fin_payer_kind"]
          payer_user_id?: string | null
          payment_source?: string
          processed_at?: string | null
          status?: Database["public"]["Enums"]["fin_charge_status"]
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_charges_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "fin_charges_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_charges_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_cron_runs: {
        Row: {
          created_at: string
          ended_at: string | null
          error_text: string | null
          failed: number
          id: string
          job_name: string
          ok: boolean
          processed: number
          started_at: string
          triggered_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          error_text?: string | null
          failed?: number
          id?: string
          job_name: string
          ok?: boolean
          processed?: number
          started_at?: string
          triggered_by?: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          error_text?: string | null
          failed?: number
          id?: string
          job_name?: string
          ok?: boolean
          processed?: number
          started_at?: string
          triggered_by?: string
        }
        Relationships: []
      }
      fin_payouts: {
        Row: {
          amount_cents: number
          created_at: string
          failure_reason: string | null
          id: string
          metadata: NonNullable<Json>
          provider_user_id: string
          released_at: string | null
          released_by: string | null
          status: Database["public"]["Enums"]["fin_payout_status"]
          transfer_ref: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          metadata?: NonNullable<Json>
          provider_user_id: string
          released_at?: string | null
          released_by?: string | null
          status?: Database["public"]["Enums"]["fin_payout_status"]
          transfer_ref?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          metadata?: NonNullable<Json>
          provider_user_id?: string
          released_at?: string | null
          released_by?: string | null
          status?: Database["public"]["Enums"]["fin_payout_status"]
          transfer_ref?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_payouts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "fin_payouts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_payouts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_settings: {
        Row: {
          id: boolean
          medicaid_hold_days: number
          medicaid_net_business_days: number
          platform_fee_bps: number
          standard_hold_days: number
          standard_hold_hours: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          medicaid_hold_days?: number
          medicaid_net_business_days?: number
          platform_fee_bps?: number
          standard_hold_days?: number
          standard_hold_hours?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          medicaid_hold_days?: number
          medicaid_net_business_days?: number
          platform_fee_bps?: number
          standard_hold_days?: number
          standard_hold_hours?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fleet_resource_status_events: {
        Row: {
          actor_mfn_id: string | null
          actor_user_id: string
          created_at: string
          id: string
          new_status: string
          previous_status: string | null
          reason: string
          resource_id: string
          resource_kind: string
          resource_reference: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          actor_user_id: string
          created_at?: string
          id?: string
          new_status: string
          previous_status?: string | null
          reason: string
          resource_id: string
          resource_kind: string
          resource_reference?: string | null
          workspace_id: string
        }
        Update: {
          actor_mfn_id?: string | null
          actor_user_id?: string
          created_at?: string
          id?: string
          new_status?: string
          previous_status?: string | null
          reason?: string
          resource_id?: string
          resource_kind?: string
          resource_reference?: string | null
          workspace_id?: string
        }
        Relationships: []
      }
      hipaa_acknowledgments: {
        Row: {
          acknowledged_at: string
          context: string
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          context: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id: string
          version?: string
        }
        Update: {
          acknowledged_at?: string
          context?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      marketplace_events: {
        Row: {
          actor_id: string | null
          actor_side: string
          amount_cents: number | null
          created_at: string
          event_type: string
          id: string
          listing_id: string
          response_id: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_side: string
          amount_cents?: number | null
          created_at?: string
          event_type: string
          id?: string
          listing_id: string
          response_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_side?: string
          amount_cents?: number | null
          created_at?: string
          event_type?: string
          id?: string
          listing_id?: string
          response_id?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_events_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "marketplace_responses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_listings: {
        Row: {
          amount_cents: number
          awarded_amount_cents: number | null
          awarded_at: string | null
          awarded_distribution_id: string | null
          awarded_response_id: string | null
          awarded_workspace_id: string | null
          created_at: string
          expires_at: string
          first_pickup_lat: number | null
          first_pickup_lng: number | null
          id: string
          leg_ids: string[]
          leg_numbers: number[]
          listing_code: string
          location_key: string | null
          payment_ack_at: string
          posted_by: string
          source_workspace_id: string
          status: string
          trip_id: string
          updated_at: string
          withdrawn_at: string | null
          withdrawn_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          awarded_amount_cents?: number | null
          awarded_at?: string | null
          awarded_distribution_id?: string | null
          awarded_response_id?: string | null
          awarded_workspace_id?: string | null
          created_at?: string
          expires_at: string
          first_pickup_lat?: number | null
          first_pickup_lng?: number | null
          id?: string
          leg_ids: string[]
          leg_numbers: number[]
          listing_code?: string
          location_key?: string | null
          payment_ack_at: string
          posted_by: string
          source_workspace_id: string
          status?: string
          trip_id: string
          updated_at?: string
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Update: {
          amount_cents?: number
          awarded_amount_cents?: number | null
          awarded_at?: string | null
          awarded_distribution_id?: string | null
          awarded_response_id?: string | null
          awarded_workspace_id?: string | null
          created_at?: string
          expires_at?: string
          first_pickup_lat?: number | null
          first_pickup_lng?: number | null
          id?: string
          leg_ids?: string[]
          leg_numbers?: number[]
          listing_code?: string
          location_key?: string | null
          payment_ack_at?: string
          posted_by?: string
          source_workspace_id?: string
          status?: string
          trip_id?: string
          updated_at?: string
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_listings_awarded_distribution_id_fkey"
            columns: ["awarded_distribution_id"]
            isOneToOne: false
            referencedRelation: "trip_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_awarded_workspace_id_fkey"
            columns: ["awarded_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_source_workspace_id_fkey"
            columns: ["source_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "marketplace_listings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_preferences: {
        Row: {
          radius_miles: number
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          radius_miles?: number
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
        }
        Update: {
          radius_miles?: number
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_preferences_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_responses: {
        Row: {
          amount_cents: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          kind: string
          listing_id: string
          provider_workspace_id: string
          status: string
          submitted_by: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind: string
          listing_id: string
          provider_workspace_id: string
          status?: string
          submitted_by: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind?: string
          listing_id?: string
          provider_workspace_id?: string
          status?: string
          submitted_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_responses_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_responses_provider_workspace_id_fkey"
            columns: ["provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      media_expiry_notices: {
        Row: {
          dismissed_until: string | null
          document_id: string
          first_seen_at: string
          source: string
          user_id: string
          version_key: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_until?: string | null
          document_id: string
          first_seen_at?: string
          source: string
          user_id: string
          version_key: string
          workspace_id: string
        }
        Update: {
          dismissed_until?: string | null
          document_id?: string
          first_seen_at?: string
          source?: string
          user_id?: string
          version_key?: string
          workspace_id?: string
        }
        Relationships: []
      }
      medicaid_contacts: {
        Row: {
          contact_name: string
          created_at: string
          email: string | null
          id: string
          is_public: boolean
          notes: string | null
          organization: string | null
          phone: string | null
          provider_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          created_at?: string
          email?: string | null
          id?: string
          is_public?: boolean
          notes?: string | null
          organization?: string | null
          phone?: string | null
          provider_user_id?: string | null
          updated_at?: string
        }
        Update: {
          contact_name?: string
          created_at?: string
          email?: string | null
          id?: string
          is_public?: boolean
          notes?: string | null
          organization?: string | null
          phone?: string | null
          provider_user_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      medicaid_eligibility_checks: {
        Row: {
          created_at: string
          id: string
          medicaid_number: string
          patient_dob: string | null
          patient_last_name: string | null
          provider_user_id: string
          result_details: NonNullable<Json>
          result_plan: string | null
          result_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          medicaid_number: string
          patient_dob?: string | null
          patient_last_name?: string | null
          provider_user_id: string
          result_details?: NonNullable<Json>
          result_plan?: string | null
          result_status?: string
        }
        Update: {
          created_at?: string
          id?: string
          medicaid_number?: string
          patient_dob?: string | null
          patient_last_name?: string | null
          provider_user_id?: string
          result_details?: NonNullable<Json>
          result_plan?: string | null
          result_status?: string
        }
        Relationships: []
      }
      medicaid_packet_events: {
        Row: {
          action: string
          actor_display_id: string | null
          actor_user_id: string | null
          created_at: string
          from_status: string | null
          id: string
          metadata: NonNullable<Json>
          packet_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_display_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          metadata?: NonNullable<Json>
          packet_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          actor_display_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          metadata?: NonNullable<Json>
          packet_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "medicaid_packet_events_packet_id_fkey"
            columns: ["packet_id"]
            isOneToOne: false
            referencedRelation: "medicaid_packets"
            referencedColumns: ["id"]
          },
        ]
      }
      medicaid_packet_items: {
        Row: {
          created_at: string
          doc_path: string | null
          id: string
          kind: string
          label: string | null
          meta: NonNullable<Json>
          packet_id: string
          trip_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_path?: string | null
          id?: string
          kind: string
          label?: string | null
          meta?: NonNullable<Json>
          packet_id: string
          trip_id?: string | null
        }
        Update: {
          created_at?: string
          doc_path?: string | null
          id?: string
          kind?: string
          label?: string | null
          meta?: NonNullable<Json>
          packet_id?: string
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "medicaid_packet_items_packet_id_fkey"
            columns: ["packet_id"]
            isOneToOne: false
            referencedRelation: "medicaid_packets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medicaid_packet_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "medicaid_packet_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medicaid_packet_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      medicaid_packets: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          medicaid_contact_id: string | null
          notes: string | null
          provider_user_id: string
          status: string
          submission_reference: string | null
          submitted_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          id?: string
          medicaid_contact_id?: string | null
          notes?: string | null
          provider_user_id: string
          status?: string
          submission_reference?: string | null
          submitted_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          id?: string
          medicaid_contact_id?: string | null
          notes?: string | null
          provider_user_id?: string
          status?: string
          submission_reference?: string | null
          submitted_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medicaid_packets_medicaid_contact_id_fkey"
            columns: ["medicaid_contact_id"]
            isOneToOne: false
            referencedRelation: "medicaid_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      member_profiles: {
        Row: {
          allow_live_medicaid_verification: boolean
          auto_upgraded_to_facility_at: string | null
          billing_contact: Json | null
          business_address: string | null
          center_lat: number | null
          center_lng: number | null
          city: string | null
          company_name: string | null
          created_at: string
          current_period_end: string | null
          date_of_birth: string | null
          dispatch_email: string | null
          dispatch_zone_id: string | null
          display_id: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string | null
          id: string
          last_name: string | null
          long_distance_ok: boolean
          medicaid_cert_doc_path: string | null
          medicaid_cert_expires_at: string | null
          medicaid_number: string | null
          medicaid_plan: string | null
          medicaid_verified: boolean
          medicaid_verified_at: string | null
          membership_status: string
          membership_tier: Database["public"]["Enums"]["membership_tier"]
          npi: string | null
          patient_relationship: string | null
          patient_relationship_other: string | null
          patient_type: string | null
          patient_type_other: string | null
          phone: string | null
          postal_code: string | null
          preferred_zip_codes: string[]
          provider_application_id: string | null
          referral_fee_amount: number | null
          referral_fee_type: string | null
          region: string | null
          service_radius_miles: number
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
          work_hours_end: string | null
          work_hours_start: string | null
          work_hours_weekly: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          allow_live_medicaid_verification?: boolean
          auto_upgraded_to_facility_at?: string | null
          billing_contact?: Json | null
          business_address?: string | null
          center_lat?: number | null
          center_lng?: number | null
          city?: string | null
          company_name?: string | null
          created_at?: string
          current_period_end?: string | null
          date_of_birth?: string | null
          dispatch_email?: string | null
          dispatch_zone_id?: string | null
          display_id?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          long_distance_ok?: boolean
          medicaid_cert_doc_path?: string | null
          medicaid_cert_expires_at?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          medicaid_verified?: boolean
          medicaid_verified_at?: string | null
          membership_status?: string
          membership_tier?: Database["public"]["Enums"]["membership_tier"]
          npi?: string | null
          patient_relationship?: string | null
          patient_relationship_other?: string | null
          patient_type?: string | null
          patient_type_other?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_zip_codes?: string[]
          provider_application_id?: string | null
          referral_fee_amount?: number | null
          referral_fee_type?: string | null
          region?: string | null
          service_radius_miles?: number
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
          work_hours_end?: string | null
          work_hours_start?: string | null
          work_hours_weekly?: NonNullable<Json>
        }
        Update: {
          allow_live_medicaid_verification?: boolean
          auto_upgraded_to_facility_at?: string | null
          billing_contact?: Json | null
          business_address?: string | null
          center_lat?: number | null
          center_lng?: number | null
          city?: string | null
          company_name?: string | null
          created_at?: string
          current_period_end?: string | null
          date_of_birth?: string | null
          dispatch_email?: string | null
          dispatch_zone_id?: string | null
          display_id?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          long_distance_ok?: boolean
          medicaid_cert_doc_path?: string | null
          medicaid_cert_expires_at?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          medicaid_verified?: boolean
          medicaid_verified_at?: string | null
          membership_status?: string
          membership_tier?: Database["public"]["Enums"]["membership_tier"]
          npi?: string | null
          patient_relationship?: string | null
          patient_relationship_other?: string | null
          patient_type?: string | null
          patient_type_other?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_zip_codes?: string[]
          provider_application_id?: string | null
          referral_fee_amount?: number | null
          referral_fee_type?: string | null
          region?: string | null
          service_radius_miles?: number
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
          work_hours_end?: string | null
          work_hours_start?: string | null
          work_hours_weekly?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "member_profiles_dispatch_zone_id_fkey"
            columns: ["dispatch_zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_profiles_dispatch_zone_id_fkey"
            columns: ["dispatch_zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
          {
            foreignKeyName: "member_profiles_provider_application_id_fkey"
            columns: ["provider_application_id"]
            isOneToOne: false
            referencedRelation: "provider_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_opportunity_email_log: {
        Row: {
          batch_period_start: string
          estimated_revenue_cents: number
          id: string
          provider_user_id: string
          sent_at: string
          trip_count: number
        }
        ComputedFields: never
        Insert: {
          batch_period_start: string
          estimated_revenue_cents?: number
          id?: string
          provider_user_id: string
          sent_at?: string
          trip_count?: number
        }
        Update: {
          batch_period_start?: string
          estimated_revenue_cents?: number
          id?: string
          provider_user_id?: string
          sent_at?: string
          trip_count?: number
        }
        Relationships: []
      }
      message_threads: {
        Row: {
          created_at: string
          created_by: string
          feedback_id: string | null
          id: string
          kind: string
          last_message_at: string
          related_person_id: string | null
          related_workspace_id: string | null
          subject: string | null
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          feedback_id?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          related_person_id?: string | null
          related_workspace_id?: string | null
          subject?: string | null
          zone_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          feedback_id?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          related_person_id?: string | null
          related_workspace_id?: string | null
          subject?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_threads_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_id: string
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      network_disputes: {
        Row: {
          category: string
          created_at: string
          evidence_meta: NonNullable<Json>
          explanation: string | null
          id: string
          opened_by_mfn_id: string | null
          resolution: string | null
          resolution_reason: string | null
          resolved_at: string | null
          resolved_by_mfn_id: string | null
          settlement_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          evidence_meta?: NonNullable<Json>
          explanation?: string | null
          id?: string
          opened_by_mfn_id?: string | null
          resolution?: string | null
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by_mfn_id?: string | null
          settlement_id: string
          status?: string
        }
        Update: {
          category?: string
          created_at?: string
          evidence_meta?: NonNullable<Json>
          explanation?: string | null
          id?: string
          opened_by_mfn_id?: string | null
          resolution?: string | null
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by_mfn_id?: string | null
          settlement_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_disputes_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "network_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      network_distribution_exclusions: {
        Row: {
          created_at: string
          distribution_id: string
          id: string
          provider_workspace_id: string
          provider_workspace_mfn_id: string | null
          reason_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distribution_id: string
          id?: string
          provider_workspace_id: string
          provider_workspace_mfn_id?: string | null
          reason_code: string
        }
        Update: {
          created_at?: string
          distribution_id?: string
          id?: string
          provider_workspace_id?: string
          provider_workspace_mfn_id?: string | null
          reason_code?: string
        }
        Relationships: []
      }
      network_fee_policies: {
        Row: {
          active: boolean
          cap_cents: number | null
          created_at: string
          environment: string
          fixed_cents: number
          method_category: string
          note: string | null
          percent_bps: number
          sandbox_estimate: boolean
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cap_cents?: number | null
          created_at?: string
          environment: string
          fixed_cents?: number
          method_category: string
          note?: string | null
          percent_bps: number
          sandbox_estimate?: boolean
          version: number
        }
        Update: {
          active?: boolean
          cap_cents?: number | null
          created_at?: string
          environment?: string
          fixed_cents?: number
          method_category?: string
          note?: string | null
          percent_bps?: number
          sandbox_estimate?: boolean
          version?: number
        }
        Relationships: []
      }
      network_payment_attempt_events: {
        Row: {
          attempt_id: string
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_payment_attempt_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "network_payment_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      network_payment_attempts: {
        Row: {
          acting_user_mfn_id: string | null
          application_fee_ref: string | null
          canceled_at: string | null
          charge_ref: string | null
          charge_type: string | null
          confirmed_at: string | null
          created_at: string
          error_code: string | null
          failed_at: string | null
          fee_cap_cents: number | null
          fee_fixed_cents: number | null
          fee_percent_bps: number | null
          fee_policy_version: number
          fee_sandbox_estimate: boolean | null
          id: string
          idempotency_key: string
          method_category: string
          mfn_id: string
          network_fee_cents: number
          payment_intent_ref: string | null
          policy_acceptance_id: string | null
          processing_fee_cents: number
          processor_fee_variance_cents: number | null
          receiver_payout_cents: number
          refunded_at: string | null
          reported_processor_fee_cents: number | null
          sender_workspace_id: string
          sender_workspace_mfn_id: string | null
          settlement_id: string
          settlement_mfn_id: string
          status: string
          stripe_environment: string
          subtotal_cents: number | null
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acting_user_mfn_id?: string | null
          application_fee_ref?: string | null
          canceled_at?: string | null
          charge_ref?: string | null
          charge_type?: string | null
          confirmed_at?: string | null
          created_at?: string
          error_code?: string | null
          failed_at?: string | null
          fee_cap_cents?: number | null
          fee_fixed_cents?: number | null
          fee_percent_bps?: number | null
          fee_policy_version: number
          fee_sandbox_estimate?: boolean | null
          id?: string
          idempotency_key: string
          method_category: string
          mfn_id?: string
          network_fee_cents: number
          payment_intent_ref?: string | null
          policy_acceptance_id?: string | null
          processing_fee_cents: number
          processor_fee_variance_cents?: number | null
          receiver_payout_cents: number
          refunded_at?: string | null
          reported_processor_fee_cents?: number | null
          sender_workspace_id: string
          sender_workspace_mfn_id?: string | null
          settlement_id: string
          settlement_mfn_id: string
          status?: string
          stripe_environment: string
          subtotal_cents?: number | null
          total_cents: number
          updated_at?: string
        }
        Update: {
          acting_user_mfn_id?: string | null
          application_fee_ref?: string | null
          canceled_at?: string | null
          charge_ref?: string | null
          charge_type?: string | null
          confirmed_at?: string | null
          created_at?: string
          error_code?: string | null
          failed_at?: string | null
          fee_cap_cents?: number | null
          fee_fixed_cents?: number | null
          fee_percent_bps?: number | null
          fee_policy_version?: number
          fee_sandbox_estimate?: boolean | null
          id?: string
          idempotency_key?: string
          method_category?: string
          mfn_id?: string
          network_fee_cents?: number
          payment_intent_ref?: string | null
          policy_acceptance_id?: string | null
          processing_fee_cents?: number
          processor_fee_variance_cents?: number | null
          receiver_payout_cents?: number
          refunded_at?: string | null
          reported_processor_fee_cents?: number | null
          sender_workspace_id?: string
          sender_workspace_mfn_id?: string | null
          settlement_id?: string
          settlement_mfn_id?: string
          status?: string
          stripe_environment?: string
          subtotal_cents?: number | null
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_payment_attempts_policy_acceptance_id_fkey"
            columns: ["policy_acceptance_id"]
            isOneToOne: false
            referencedRelation: "checkout_policy_acceptances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "network_payment_attempts_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "network_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      network_settlement_adjustments: {
        Row: {
          actor_mfn_id: string | null
          created_at: string
          delta_receiver_cents: number
          id: string
          reason: string
          settlement_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          created_at?: string
          delta_receiver_cents: number
          id?: string
          reason: string
          settlement_id: string
          version: number
        }
        Update: {
          actor_mfn_id?: string | null
          created_at?: string
          delta_receiver_cents?: number
          id?: string
          reason?: string
          settlement_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "network_settlement_adjustments_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "network_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      network_settlement_events: {
        Row: {
          accounting_evidence: Json | null
          actor_mfn_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          settlement_id: string
        }
        ComputedFields: never
        Insert: {
          accounting_evidence?: Json | null
          actor_mfn_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          settlement_id: string
        }
        Update: {
          accounting_evidence?: Json | null
          actor_mfn_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          settlement_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_settlement_events_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "network_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      network_settlements: {
        Row: {
          acting_sender_mfn_id: string | null
          charge_ref: string | null
          chargeback_status: string | null
          completed_at: string | null
          completion_confirmed_at: string | null
          created_at: string
          currency: string
          dispute_opened_at: string | null
          dispute_ref: string | null
          dispute_resolved_at: string | null
          distribution_id: string
          fee_policy_version: number | null
          gross_amount_cents: number | null
          hold_days: number | null
          hold_started_at: string | null
          id: string
          mfn_id: string
          network_fee_bps: number
          network_fee_cents: number
          offer_id: string | null
          paid_out_at: string | null
          payment_deadline_at: string | null
          payment_idempotency_key: string
          payment_intent_ref: string | null
          payment_succeeded_at: string | null
          payout_ref: string | null
          payout_status: string | null
          processing_fee_cents: number | null
          processing_fee_rule: string
          receiver_payout_cents: number
          receiver_workspace_id: string
          receiver_workspace_mfn_id: string | null
          refund_ref: string | null
          refunded_at: string | null
          release_eligible_at: string | null
          review_window_ends_at: string | null
          sender_retained_cents: number | null
          sender_total_due_cents: number
          sender_workspace_id: string
          sender_workspace_mfn_id: string | null
          source_mfn_id: string | null
          state: string
          stripe_environment: string
          transfer_created_at: string | null
          transfer_group: string | null
          transfer_idempotency_key: string
          transfer_ref: string | null
          transfer_reversed_at: string | null
          transfer_status: string | null
          trip_id: string | null
          updated_at: string
          verification_tier_snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          acting_sender_mfn_id?: string | null
          charge_ref?: string | null
          chargeback_status?: string | null
          completed_at?: string | null
          completion_confirmed_at?: string | null
          created_at?: string
          currency?: string
          dispute_opened_at?: string | null
          dispute_ref?: string | null
          dispute_resolved_at?: string | null
          distribution_id: string
          fee_policy_version?: number | null
          gross_amount_cents?: number | null
          hold_days?: number | null
          hold_started_at?: string | null
          id?: string
          mfn_id?: string
          network_fee_bps?: number
          network_fee_cents: number
          offer_id?: string | null
          paid_out_at?: string | null
          payment_deadline_at?: string | null
          payment_idempotency_key?: string
          payment_intent_ref?: string | null
          payment_succeeded_at?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          processing_fee_cents?: number | null
          processing_fee_rule?: string
          receiver_payout_cents: number
          receiver_workspace_id: string
          receiver_workspace_mfn_id?: string | null
          refund_ref?: string | null
          refunded_at?: string | null
          release_eligible_at?: string | null
          review_window_ends_at?: string | null
          sender_retained_cents?: number | null
          sender_total_due_cents: number
          sender_workspace_id: string
          sender_workspace_mfn_id?: string | null
          source_mfn_id?: string | null
          state?: string
          stripe_environment?: string
          transfer_created_at?: string | null
          transfer_group?: never
          transfer_idempotency_key?: string
          transfer_ref?: string | null
          transfer_reversed_at?: string | null
          transfer_status?: string | null
          trip_id?: string | null
          updated_at?: string
          verification_tier_snapshot?: string | null
        }
        Update: {
          acting_sender_mfn_id?: string | null
          charge_ref?: string | null
          chargeback_status?: string | null
          completed_at?: string | null
          completion_confirmed_at?: string | null
          created_at?: string
          currency?: string
          dispute_opened_at?: string | null
          dispute_ref?: string | null
          dispute_resolved_at?: string | null
          distribution_id?: string
          fee_policy_version?: number | null
          gross_amount_cents?: number | null
          hold_days?: number | null
          hold_started_at?: string | null
          id?: string
          mfn_id?: string
          network_fee_bps?: number
          network_fee_cents?: number
          offer_id?: string | null
          paid_out_at?: string | null
          payment_deadline_at?: string | null
          payment_idempotency_key?: string
          payment_intent_ref?: string | null
          payment_succeeded_at?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          processing_fee_cents?: number | null
          processing_fee_rule?: string
          receiver_payout_cents?: number
          receiver_workspace_id?: string
          receiver_workspace_mfn_id?: string | null
          refund_ref?: string | null
          refunded_at?: string | null
          release_eligible_at?: string | null
          review_window_ends_at?: string | null
          sender_retained_cents?: number | null
          sender_total_due_cents?: number
          sender_workspace_id?: string
          sender_workspace_mfn_id?: string | null
          source_mfn_id?: string | null
          state?: string
          stripe_environment?: string
          transfer_created_at?: string | null
          transfer_group?: never
          transfer_idempotency_key?: string
          transfer_ref?: string | null
          transfer_reversed_at?: string | null
          transfer_status?: string | null
          trip_id?: string | null
          updated_at?: string
          verification_tier_snapshot?: string | null
        }
        Relationships: []
      }
      network_stripe_events: {
        Row: {
          environment: string
          event_id: string
          event_type: string
          preparation_evidence: Json | null
          processed_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          environment: string
          event_id: string
          event_type: string
          preparation_evidence?: Json | null
          processed_at?: string
          source?: string
        }
        Update: {
          environment?: string
          event_id?: string
          event_type?: string
          preparation_evidence?: Json | null
          processed_at?: string
          source?: string
        }
        Relationships: []
      }
      network_transfers: {
        Row: {
          actor_mfn_id: string | null
          amount_cents: number
          created_at: string
          destination_ref: string | null
          error_code: string | null
          failed_at: string | null
          id: string
          idempotency_key: string
          reversed_at: string | null
          settlement_id: string
          status: string
          stripe_environment: string
          transfer_ref: string | null
          transferred_at: string | null
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          amount_cents: number
          created_at?: string
          destination_ref?: string | null
          error_code?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key: string
          reversed_at?: string | null
          settlement_id: string
          status?: string
          stripe_environment: string
          transfer_ref?: string | null
          transferred_at?: string | null
        }
        Update: {
          actor_mfn_id?: string | null
          amount_cents?: number
          created_at?: string
          destination_ref?: string | null
          error_code?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key?: string
          reversed_at?: string | null
          settlement_id?: string
          status?: string
          stripe_environment?: string
          transfer_ref?: string | null
          transferred_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "network_transfers_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: true
            referencedRelation: "network_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_email_queue: {
        Row: {
          body: string
          created_at: string
          error: string | null
          id: string
          recipient_email: string
          ride_request_id: string | null
          sent_at: string | null
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          error?: string | null
          id?: string
          recipient_email: string
          ride_request_id?: string | null
          sent_at?: string | null
          subject: string
        }
        Update: {
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          recipient_email?: string
          ride_request_id?: string | null
          sent_at?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_email_queue_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          communication: Json | null
          created_at: string
          dismissed_at: string | null
          event_key: string | null
          id: string
          link: string | null
          read_at: string | null
          ride_request_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          communication?: Json | null
          created_at?: string
          dismissed_at?: string | null
          event_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          ride_request_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          communication?: Json | null
          created_at?: string
          dismissed_at?: string | null
          event_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          ride_request_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_payment_methods: {
        Row: {
          brand: string | null
          created_at: string
          environment: string
          exp_month: number | null
          exp_year: number | null
          id: string
          is_default: boolean
          label: string | null
          last4: string | null
          payer_id: string
          stripe_payment_method_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          created_at?: string
          environment?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          payer_id: string
          stripe_payment_method_id: string
        }
        Update: {
          brand?: string | null
          created_at?: string
          environment?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          payer_id?: string
          stripe_payment_method_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payer_payment_methods_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_stripe_customers: {
        Row: {
          created_at: string
          environment: string
          payer_id: string
          stripe_customer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment?: string
          payer_id: string
          stripe_customer_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          environment?: string
          payer_id?: string
          stripe_customer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payer_stripe_customers_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      payers: {
        Row: {
          active: boolean
          billing_address: string | null
          billing_county: string | null
          billing_state: string | null
          billing_timezone: string | null
          billing_zip: string | null
          created_at: string
          created_by: string | null
          creator_mfn_id: string | null
          dropoff_signature_required: boolean
          early_late_minutes: number | null
          early_late_preference: string | null
          ein: string | null
          email: string | null
          id: string
          linked_contact_id: string | null
          multi_load_ok: boolean
          name: string
          notes: string | null
          owner_user_id: string
          payer_type: string | null
          phone: string | null
          pickup_signature_required: boolean
          preferred_driver: string | null
          updated_at: string
          vehicle_preference: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          billing_address?: string | null
          billing_county?: string | null
          billing_state?: string | null
          billing_timezone?: string | null
          billing_zip?: string | null
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          dropoff_signature_required?: boolean
          early_late_minutes?: number | null
          early_late_preference?: string | null
          ein?: string | null
          email?: string | null
          id?: string
          linked_contact_id?: string | null
          multi_load_ok?: boolean
          name: string
          notes?: string | null
          owner_user_id: string
          payer_type?: string | null
          phone?: string | null
          pickup_signature_required?: boolean
          preferred_driver?: string | null
          updated_at?: string
          vehicle_preference?: string | null
          workspace_id?: string | null
        }
        Update: {
          active?: boolean
          billing_address?: string | null
          billing_county?: string | null
          billing_state?: string | null
          billing_timezone?: string | null
          billing_zip?: string | null
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          dropoff_signature_required?: boolean
          early_late_minutes?: number | null
          early_late_preference?: string | null
          ein?: string | null
          email?: string | null
          id?: string
          linked_contact_id?: string | null
          multi_load_ok?: boolean
          name?: string
          notes?: string | null
          owner_user_id?: string
          payer_type?: string | null
          phone?: string | null
          pickup_signature_required?: boolean
          preferred_driver?: string | null
          updated_at?: string
          vehicle_preference?: string | null
          workspace_id?: string | null
        }
        Relationships: []
      }
      platform_launch_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_master_admin: {
        Row: {
          designated_at: string
          singleton: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          designated_at?: string
          singleton?: boolean
          user_id: string
        }
        Update: {
          designated_at?: string
          singleton?: boolean
          user_id?: string
        }
        Relationships: []
      }
      platform_request_events: {
        Row: {
          actor_user_id: string | null
          body: string | null
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          request_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          body?: string | null
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          request_id: string
          to_status?: string | null
        }
        Update: {
          actor_user_id?: string | null
          body?: string | null
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          request_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "platform_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_requests: {
        Row: {
          category: string
          created_at: string
          id: string
          message: string
          mfn_id: string | null
          status: string
          subject: string
          submitted_by: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          message: string
          mfn_id?: string | null
          status?: string
          subject: string
          submitted_by: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          message?: string
          mfn_id?: string | null
          status?: string
          subject?: string
          submitted_by?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          contractor_price_mapping: Json | null
          id: boolean
          market_pricing: NonNullable<Json>
          medicaid_pricing: NonNullable<Json>
          platform_fee_pct: number
          referral_fee_pct: number
          updated_at: string
          updated_by: string | null
          zip_fallback_mode: string
          zip_fallback_zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          contractor_price_mapping?: Json | null
          id?: boolean
          market_pricing?: NonNullable<Json>
          medicaid_pricing?: NonNullable<Json>
          platform_fee_pct?: number
          referral_fee_pct?: number
          updated_at?: string
          updated_by?: string | null
          zip_fallback_mode?: string
          zip_fallback_zone_id?: string | null
        }
        Update: {
          contractor_price_mapping?: Json | null
          id?: boolean
          market_pricing?: NonNullable<Json>
          medicaid_pricing?: NonNullable<Json>
          platform_fee_pct?: number
          referral_fee_pct?: number
          updated_at?: string
          updated_by?: string | null
          zip_fallback_mode?: string
          zip_fallback_zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_zip_fallback_zone_id_fkey"
            columns: ["zip_fallback_zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_settings_zip_fallback_zone_id_fkey"
            columns: ["zip_fallback_zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
        ]
      }
      platform_theme: {
        Row: {
          accent_color: string
          background_color: string
          border_color: string
          card_color: string
          card_style: string
          created_at: string
          custom_css: string | null
          footer_style: string
          foreground_color: string
          form_accent_color: string | null
          form_primary_color: string | null
          header_style: string
          id: string
          is_active: boolean
          layout_style: string
          muted_color: string
          portal_accent_color: string | null
          portal_background_color: string | null
          portal_border_color: string | null
          portal_card_color: string | null
          portal_foreground_color: string | null
          portal_primary_color: string | null
          primary_color: string
          radius_scale: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          background_color?: string
          border_color?: string
          card_color?: string
          card_style?: string
          created_at?: string
          custom_css?: string | null
          footer_style?: string
          foreground_color?: string
          form_accent_color?: string | null
          form_primary_color?: string | null
          header_style?: string
          id?: string
          is_active?: boolean
          layout_style?: string
          muted_color?: string
          portal_accent_color?: string | null
          portal_background_color?: string | null
          portal_border_color?: string | null
          portal_card_color?: string | null
          portal_foreground_color?: string | null
          portal_primary_color?: string | null
          primary_color?: string
          radius_scale?: string
          updated_at?: string
        }
        Update: {
          accent_color?: string
          background_color?: string
          border_color?: string
          card_color?: string
          card_style?: string
          created_at?: string
          custom_css?: string | null
          footer_style?: string
          foreground_color?: string
          form_accent_color?: string | null
          form_primary_color?: string | null
          header_style?: string
          id?: string
          is_active?: boolean
          layout_style?: string
          muted_color?: string
          portal_accent_color?: string | null
          portal_background_color?: string | null
          portal_border_color?: string | null
          portal_card_color?: string | null
          portal_foreground_color?: string | null
          portal_primary_color?: string | null
          primary_color?: string
          radius_scale?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_webhook_endpoints: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          enabled: boolean
          events: string[]
          id: string
          label: string
          signing_secret: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          events?: string[]
          id?: string
          label: string
          signing_secret?: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          events?: string[]
          id?: string
          label?: string
          signing_secret?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      provider_api_access_events: {
        Row: {
          created_at: string
          credential_id: string
          endpoint: string
          id: string
          outcome: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_id: string
          endpoint: string
          id?: string
          outcome: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          endpoint?: string
          id?: string
          outcome?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_api_access_events_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "provider_api_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_api_credential_events: {
        Row: {
          actor_mfn_id: string | null
          actor_user_id: string
          created_at: string
          credential_id: string
          detail: string | null
          event: string
          id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_mfn_id?: string | null
          actor_user_id: string
          created_at?: string
          credential_id: string
          detail?: string | null
          event: string
          id?: string
          workspace_id: string
        }
        Update: {
          actor_mfn_id?: string | null
          actor_user_id?: string
          created_at?: string
          credential_id?: string
          detail?: string | null
          event?: string
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_api_credential_events_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "provider_api_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_api_credentials: {
        Row: {
          created_at: string
          created_by: string
          created_by_mfn_id: string | null
          id: string
          key_last4: string
          key_prefix: string
          last_used_at: string | null
          name: string
          replaced_by: string | null
          revoked_at: string | null
          revoked_by_mfn_id: string | null
          rotated_at: string | null
          scopes: string[]
          secret_hash: string
          status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          created_by_mfn_id?: string | null
          id?: string
          key_last4: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          replaced_by?: string | null
          revoked_at?: string | null
          revoked_by_mfn_id?: string | null
          rotated_at?: string | null
          scopes?: string[]
          secret_hash: string
          status?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          created_by_mfn_id?: string | null
          id?: string
          key_last4?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          replaced_by?: string | null
          revoked_at?: string | null
          revoked_by_mfn_id?: string | null
          rotated_at?: string | null
          scopes?: string[]
          secret_hash?: string
          status?: string
          workspace_id?: string
        }
        Relationships: []
      }
      provider_applications: {
        Row: {
          city: string
          company_name: string
          compliance_last_escalated_at: string | null
          compliance_notes: string | null
          compliance_review_started_at: string | null
          compliance_status: string
          compliance_updated_at: string | null
          compliance_updated_by: string | null
          contact_name: string | null
          county: string | null
          created_at: string
          dispatch_email: string | null
          display_id: string | null
          documents: NonNullable<Json>
          driver_license_number: string | null
          ein: string | null
          email: string
          first_name: string | null
          fleet_size: number | null
          id: string
          insurance_carrier: string | null
          insurance_policy_number: string | null
          last_name: string | null
          notes: string | null
          npi: string | null
          phone: string
          preferred_zip_codes: string[]
          region: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_types: string[]
          status: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          city: string
          company_name: string
          compliance_last_escalated_at?: string | null
          compliance_notes?: string | null
          compliance_review_started_at?: string | null
          compliance_status?: string
          compliance_updated_at?: string | null
          compliance_updated_by?: string | null
          contact_name?: string | null
          county?: string | null
          created_at?: string
          dispatch_email?: string | null
          display_id?: string | null
          documents?: NonNullable<Json>
          driver_license_number?: string | null
          ein?: string | null
          email: string
          first_name?: string | null
          fleet_size?: number | null
          id?: string
          insurance_carrier?: string | null
          insurance_policy_number?: string | null
          last_name?: string | null
          notes?: string | null
          npi?: string | null
          phone: string
          preferred_zip_codes?: string[]
          region?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_types?: string[]
          status?: string
          zip_code?: string | null
        }
        Update: {
          city?: string
          company_name?: string
          compliance_last_escalated_at?: string | null
          compliance_notes?: string | null
          compliance_review_started_at?: string | null
          compliance_status?: string
          compliance_updated_at?: string | null
          compliance_updated_by?: string | null
          contact_name?: string | null
          county?: string | null
          created_at?: string
          dispatch_email?: string | null
          display_id?: string | null
          documents?: NonNullable<Json>
          driver_license_number?: string | null
          ein?: string | null
          email?: string
          first_name?: string | null
          fleet_size?: number | null
          id?: string
          insurance_carrier?: string | null
          insurance_policy_number?: string | null
          last_name?: string | null
          notes?: string | null
          npi?: string | null
          phone?: string
          preferred_zip_codes?: string[]
          region?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_types?: string[]
          status?: string
          zip_code?: string | null
        }
        Relationships: []
      }
      provider_balance_entries: {
        Row: {
          amount_cents: number
          available_at: string | null
          cashout_id: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["fin_ledger_kind"]
          note: string | null
          provider_user_id: string
          state: Database["public"]["Enums"]["fin_ledger_state"]
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          available_at?: string | null
          cashout_id?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["fin_ledger_kind"]
          note?: string | null
          provider_user_id: string
          state: Database["public"]["Enums"]["fin_ledger_state"]
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          available_at?: string | null
          cashout_id?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["fin_ledger_kind"]
          note?: string | null
          provider_user_id?: string
          state?: Database["public"]["Enums"]["fin_ledger_state"]
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_balance_entries_cashout_id_fkey"
            columns: ["cashout_id"]
            isOneToOne: false
            referencedRelation: "provider_cashouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_balance_entries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "provider_balance_entries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_balance_entries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_balances: {
        Row: {
          available_cents: number
          lifetime_paid_out_cents: number
          pending_cents: number
          provider_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_cents?: number
          lifetime_paid_out_cents?: number
          pending_cents?: number
          provider_user_id: string
          updated_at?: string
        }
        Update: {
          available_cents?: number
          lifetime_paid_out_cents?: number
          pending_cents?: number
          provider_user_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      provider_cashouts: {
        Row: {
          amount_cents: number
          completed_at: string | null
          failure_reason: string | null
          id: string
          provider_user_id: string
          requested_at: string
          status: Database["public"]["Enums"]["fin_cashout_status"]
          stripe_transfer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          completed_at?: string | null
          failure_reason?: string | null
          id?: string
          provider_user_id: string
          requested_at?: string
          status?: Database["public"]["Enums"]["fin_cashout_status"]
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          completed_at?: string | null
          failure_reason?: string | null
          id?: string
          provider_user_id?: string
          requested_at?: string
          status?: Database["public"]["Enums"]["fin_cashout_status"]
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      provider_contacts: {
        Row: {
          active: boolean
          address: string
          billing_allowed: boolean
          city: string
          company_name: string | null
          contact_roles: string[]
          contact_type: string
          coordination_allowed: boolean
          county_equivalent: string | null
          created_at: string
          created_by: string | null
          creator_mfn_id: string | null
          default_dropoff_location_id: string | null
          default_pickup_location_id: string | null
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          mobility_notes: string | null
          notes: string | null
          owner_id: string
          payer: string | null
          payer_id: string | null
          phone: string | null
          relationship: string | null
          state: string
          timezone: string | null
          updated_at: string
          workspace_id: string | null
          workspace_mfn_id: string | null
          zip: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string
          billing_allowed?: boolean
          city?: string
          company_name?: string | null
          contact_roles?: string[]
          contact_type: string
          coordination_allowed?: boolean
          county_equivalent?: string | null
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          default_dropoff_location_id?: string | null
          default_pickup_location_id?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobility_notes?: string | null
          notes?: string | null
          owner_id: string
          payer?: string | null
          payer_id?: string | null
          phone?: string | null
          relationship?: string | null
          state?: string
          timezone?: string | null
          updated_at?: string
          workspace_id?: string | null
          workspace_mfn_id?: string | null
          zip?: string
        }
        Update: {
          active?: boolean
          address?: string
          billing_allowed?: boolean
          city?: string
          company_name?: string | null
          contact_roles?: string[]
          contact_type?: string
          coordination_allowed?: boolean
          county_equivalent?: string | null
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          default_dropoff_location_id?: string | null
          default_pickup_location_id?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          mobility_notes?: string | null
          notes?: string | null
          owner_id?: string
          payer?: string | null
          payer_id?: string | null
          phone?: string | null
          relationship?: string | null
          state?: string
          timezone?: string | null
          updated_at?: string
          workspace_id?: string | null
          workspace_mfn_id?: string | null
          zip?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_contacts_default_dropoff_fk"
            columns: ["default_dropoff_location_id"]
            isOneToOne: false
            referencedRelation: "saved_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_contacts_default_pickup_fk"
            columns: ["default_pickup_location_id"]
            isOneToOne: false
            referencedRelation: "saved_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_credentials: {
        Row: {
          accuracy_attested_at: string | null
          business_name: string | null
          coverage_cents: number | null
          created_at: string
          doc_path: string | null
          document_name: string | null
          effective_at: string | null
          expires_at: string | null
          id: string
          insurance_carrier: string | null
          kind: string
          label: string
          lifecycle_state: string | null
          notes: string | null
          policy_reference: string | null
          provider_user_id: string
          required: boolean
          updated_at: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_attested_at?: string | null
          business_name?: string | null
          coverage_cents?: number | null
          created_at?: string
          doc_path?: string | null
          document_name?: string | null
          effective_at?: string | null
          expires_at?: string | null
          id?: string
          insurance_carrier?: string | null
          kind: string
          label: string
          lifecycle_state?: string | null
          notes?: string | null
          policy_reference?: string | null
          provider_user_id: string
          required?: boolean
          updated_at?: string
          workspace_id?: string | null
        }
        Update: {
          accuracy_attested_at?: string | null
          business_name?: string | null
          coverage_cents?: number | null
          created_at?: string
          doc_path?: string | null
          document_name?: string | null
          effective_at?: string | null
          expires_at?: string | null
          id?: string
          insurance_carrier?: string | null
          kind?: string
          label?: string
          lifecycle_state?: string | null
          notes?: string | null
          policy_reference?: string | null
          provider_user_id?: string
          required?: boolean
          updated_at?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_credentials_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_customer_pricing_versions: {
        Row: {
          agreement_active: boolean
          agreement_label: string | null
          agreement_notes: string | null
          created_by: string
          effective_at: string
          effective_end: string | null
          id: string
          legacy_snapshot: Json | null
          payer_id: string | null
          person_mfn_id: string
          rates: NonNullable<Json>
          version: number
          workspace_id: string
          workspace_mfn_id: string
        }
        ComputedFields: never
        Insert: {
          agreement_active?: boolean
          agreement_label?: string | null
          agreement_notes?: string | null
          created_by: string
          effective_at?: string
          effective_end?: string | null
          id?: string
          legacy_snapshot?: Json | null
          payer_id?: string | null
          person_mfn_id: string
          rates: NonNullable<Json>
          version: number
          workspace_id: string
          workspace_mfn_id: string
        }
        Update: {
          agreement_active?: boolean
          agreement_label?: string | null
          agreement_notes?: string | null
          created_by?: string
          effective_at?: string
          effective_end?: string | null
          id?: string
          legacy_snapshot?: Json | null
          payer_id?: string | null
          person_mfn_id?: string
          rates?: NonNullable<Json>
          version?: number
          workspace_id?: string
          workspace_mfn_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_customer_pricing_versions_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_customer_pricing_versions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_embed_tokens: {
        Row: {
          created_at: string
          id: string
          provider_user_id: string
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          provider_user_id: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          created_at?: string
          id?: string
          provider_user_id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: []
      }
      provider_facility_agreement_versions: {
        Row: {
          approved_total_cents: number
          bill_to_workspace_id: string
          connection_id: string
          created_at: string
          creator_person_mfn_id: string | null
          currency: string
          facility_confirmed_by: string
          facility_workspace_id: string
          id: string
          provider_confirmed_by: string
          provider_policy_snapshot: string
          provider_workspace_id: string
          quote_reference: string
          responsible_payer_workspace_id: string
          scope_fingerprint: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_total_cents: number
          bill_to_workspace_id: string
          connection_id: string
          created_at?: string
          creator_person_mfn_id?: string | null
          currency?: string
          facility_confirmed_by: string
          facility_workspace_id: string
          id?: string
          provider_confirmed_by: string
          provider_policy_snapshot: string
          provider_workspace_id: string
          quote_reference: string
          responsible_payer_workspace_id: string
          scope_fingerprint?: string | null
          version: number
        }
        Update: {
          approved_total_cents?: number
          bill_to_workspace_id?: string
          connection_id?: string
          created_at?: string
          creator_person_mfn_id?: string | null
          currency?: string
          facility_confirmed_by?: string
          facility_workspace_id?: string
          id?: string
          provider_confirmed_by?: string
          provider_policy_snapshot?: string
          provider_workspace_id?: string
          quote_reference?: string
          responsible_payer_workspace_id?: string
          scope_fingerprint?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "provider_facility_agreement_v_responsible_payer_workspace__fkey"
            columns: ["responsible_payer_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_facility_agreement_versions_bill_to_workspace_id_fkey"
            columns: ["bill_to_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_facility_agreement_versions_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "account_business_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_facility_agreement_versions_facility_workspace_id_fkey"
            columns: ["facility_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_facility_agreement_versions_provider_workspace_id_fkey"
            columns: ["provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_integrations: {
        Row: {
          api_key_encrypted: string | null
          config: NonNullable<Json>
          created_at: string
          enabled: boolean
          id: string
          last_sync_at: string | null
          provider_id: string
          updated_at: string
          vendor: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_encrypted?: string | null
          config?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          last_sync_at?: string | null
          provider_id: string
          updated_at?: string
          vendor: string
          webhook_secret?: string | null
        }
        Update: {
          api_key_encrypted?: string | null
          config?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          last_sync_at?: string | null
          provider_id?: string
          updated_at?: string
          vendor?: string
          webhook_secret?: string | null
        }
        Relationships: []
      }
      provider_media: {
        Row: {
          category: string
          content_type: string
          created_at: string
          driver_id: string | null
          expires_on: string | null
          expiry_version: number
          file_name: string
          id: string
          storage_path: string
          uploaded_by: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          content_type: string
          created_at?: string
          driver_id?: string | null
          expires_on?: string | null
          expiry_version?: number
          file_name: string
          id?: string
          storage_path: string
          uploaded_by?: string
          workspace_id: string
        }
        Update: {
          category?: string
          content_type?: string
          created_at?: string
          driver_id?: string | null
          expires_on?: string | null
          expiry_version?: number
          file_name?: string
          id?: string
          storage_path?: string
          uploaded_by?: string
          workspace_id?: string
        }
        Relationships: []
      }
      provider_membership_grandfathering: {
        Row: {
          effective_at: string | null
          eligible: boolean
          environment: string
          expires_at: string | null
          id: string
          original_cents: number
          prepared_at: string
          prepared_by: string | null
          status: string
          subscription_row_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          effective_at?: string | null
          eligible?: boolean
          environment: string
          expires_at?: string | null
          id?: string
          original_cents: number
          prepared_at?: string
          prepared_by?: string | null
          status?: string
          subscription_row_id: string
          workspace_id: string
        }
        Update: {
          effective_at?: string | null
          eligible?: boolean
          environment?: string
          expires_at?: string | null
          id?: string
          original_cents?: number
          prepared_at?: string
          prepared_by?: string | null
          status?: string
          subscription_row_id?: string
          workspace_id?: string
        }
        Relationships: []
      }
      provider_membership_transitions: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          activated_by_mfn_id: string | null
          current_cents: number | null
          environment: string
          id: string
          prepared_at: string
          prepared_by: string | null
          prepared_by_mfn_id: string | null
          proposed_cents: number
          reason: string | null
          renewal_at: string | null
          status: string
          subscription_row_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          activated_by_mfn_id?: string | null
          current_cents?: number | null
          environment: string
          id?: string
          prepared_at?: string
          prepared_by?: string | null
          prepared_by_mfn_id?: string | null
          proposed_cents?: number
          reason?: string | null
          renewal_at?: string | null
          status?: string
          subscription_row_id: string
          workspace_id?: string | null
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          activated_by_mfn_id?: string | null
          current_cents?: number | null
          environment?: string
          id?: string
          prepared_at?: string
          prepared_by?: string | null
          prepared_by_mfn_id?: string | null
          proposed_cents?: number
          reason?: string | null
          renewal_at?: string | null
          status?: string
          subscription_row_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_membership_transitions_subscription_row_id_fkey"
            columns: ["subscription_row_id"]
            isOneToOne: true
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_membership_transitions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_membership_trials: {
        Row: {
          created_at: string
          ends_at: string
          environment: string
          source_subscription_id: string | null
          started_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          environment: string
          source_subscription_id?: string | null
          started_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          environment?: string
          source_subscription_id?: string | null
          started_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_membership_trials_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_network_profiles: {
        Row: {
          accepting_connections: boolean
          approved_service_types: string[]
          business_contact_email: string | null
          business_contact_phone: string | null
          cities: string[]
          contact_email_public: boolean
          contact_phone_public: boolean
          counties: string[]
          customer_communication_settings: Json | null
          description: string | null
          eligibility_expires_at: string | null
          facility_category: string | null
          hours: string | null
          location_city: string | null
          location_county: string | null
          location_zip: string | null
          looking_for_work: boolean
          matching_consent: NonNullable<Json>
          matching_settings: NonNullable<Json>
          medical_delivery: boolean
          nearby_opt_in: boolean
          public_center_lat: number | null
          public_center_lng: number | null
          regional_service_areas: Json | null
          seeking_contractors: boolean
          service_base_address: string | null
          service_base_lat: number | null
          service_base_lng: number | null
          service_base_verified_at: string | null
          service_radius_miles: number | null
          service_types: string[]
          trip_dispatch_phone: string | null
          trip_dispatch_phone_designated: boolean
          updated_at: string
          updated_by: string | null
          verification_details: NonNullable<Json>
          visible: boolean
          workspace_id: string
          zips: string[]
        }
        ComputedFields: never
        Insert: {
          accepting_connections?: boolean
          approved_service_types?: string[]
          business_contact_email?: string | null
          business_contact_phone?: string | null
          cities?: string[]
          contact_email_public?: boolean
          contact_phone_public?: boolean
          counties?: string[]
          customer_communication_settings?: Json | null
          description?: string | null
          eligibility_expires_at?: string | null
          facility_category?: string | null
          hours?: string | null
          location_city?: string | null
          location_county?: string | null
          location_zip?: string | null
          looking_for_work?: boolean
          matching_consent?: NonNullable<Json>
          matching_settings?: NonNullable<Json>
          medical_delivery?: boolean
          nearby_opt_in?: boolean
          public_center_lat?: number | null
          public_center_lng?: number | null
          regional_service_areas?: Json | null
          seeking_contractors?: boolean
          service_base_address?: string | null
          service_base_lat?: number | null
          service_base_lng?: number | null
          service_base_verified_at?: string | null
          service_radius_miles?: number | null
          service_types?: string[]
          trip_dispatch_phone?: string | null
          trip_dispatch_phone_designated?: boolean
          updated_at?: string
          updated_by?: string | null
          verification_details?: NonNullable<Json>
          visible?: boolean
          workspace_id: string
          zips?: string[]
        }
        Update: {
          accepting_connections?: boolean
          approved_service_types?: string[]
          business_contact_email?: string | null
          business_contact_phone?: string | null
          cities?: string[]
          contact_email_public?: boolean
          contact_phone_public?: boolean
          counties?: string[]
          customer_communication_settings?: Json | null
          description?: string | null
          eligibility_expires_at?: string | null
          facility_category?: string | null
          hours?: string | null
          location_city?: string | null
          location_county?: string | null
          location_zip?: string | null
          looking_for_work?: boolean
          matching_consent?: NonNullable<Json>
          matching_settings?: NonNullable<Json>
          medical_delivery?: boolean
          nearby_opt_in?: boolean
          public_center_lat?: number | null
          public_center_lng?: number | null
          regional_service_areas?: Json | null
          seeking_contractors?: boolean
          service_base_address?: string | null
          service_base_lat?: number | null
          service_base_lng?: number | null
          service_base_verified_at?: string | null
          service_radius_miles?: number | null
          service_types?: string[]
          trip_dispatch_phone?: string | null
          trip_dispatch_phone_designated?: boolean
          updated_at?: string
          updated_by?: string | null
          verification_details?: NonNullable<Json>
          visible?: boolean
          workspace_id?: string
          zips?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "provider_network_profiles_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_payout_accounts: {
        Row: {
          capability_readiness: Json | null
          charges_enabled: boolean
          created_at: string
          details_submitted: boolean
          disabled_reason_code: string | null
          environment: string | null
          identity_ready: boolean
          payouts_enabled: boolean
          requirements_due: Json | null
          status: Database["public"]["Enums"]["payout_account_status"]
          stripe_account_id: string | null
          updated_at: string
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          capability_readiness?: Json | null
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          disabled_reason_code?: string | null
          environment?: string | null
          identity_ready?: boolean
          payouts_enabled?: boolean
          requirements_due?: Json | null
          status?: Database["public"]["Enums"]["payout_account_status"]
          stripe_account_id?: string | null
          updated_at?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          capability_readiness?: Json | null
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          disabled_reason_code?: string | null
          environment?: string | null
          identity_ready?: boolean
          payouts_enabled?: boolean
          requirements_due?: Json | null
          status?: Database["public"]["Enums"]["payout_account_status"]
          stripe_account_id?: string | null
          updated_at?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_payout_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_payout_transfers: {
        Row: {
          created_at: string
          failure_reason: string | null
          fee_cents: number
          gross_cents: number
          id: string
          net_cents: number
          provider_user_id: string
          status: string
          stripe_account_id: string
          stripe_transfer_id: string | null
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          failure_reason?: string | null
          fee_cents: number
          gross_cents: number
          id?: string
          net_cents: number
          provider_user_id: string
          status?: string
          stripe_account_id: string
          stripe_transfer_id?: string | null
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          failure_reason?: string | null
          fee_cents?: number
          gross_cents?: number
          id?: string
          net_cents?: number
          provider_user_id?: string
          status?: string
          stripe_account_id?: string
          stripe_transfer_id?: string | null
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_payout_transfers_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "provider_payout_transfers_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_payout_transfers_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_pricing: {
        Row: {
          additional_passenger: number
          after_hours_addon: number
          after_hours_end: string
          after_hours_start: string
          base_pickup: number
          cancellation: number
          created_at: string
          currency: string
          delivery_base: number
          delivery_cold_chain_surcharge: number
          delivery_enabled: boolean
          delivery_min_fee: number
          delivery_per_mile: number
          delivery_rush_surcharge: number
          delivery_signature_surcharge: number
          delivery_wait_per_unit: number
          holiday_surcharge: number
          holidays: string[]
          minimum_fare: number
          no_show: number
          owner_id: string
          pay_additional_passenger: number | null
          pay_after_hours_addon: number | null
          pay_base_pickup: number | null
          pay_cancellation: number | null
          pay_holiday_surcharge: number | null
          pay_no_show: number | null
          pay_per_mile: number | null
          pay_stretcher_addon: number | null
          pay_wait_per_min: number | null
          pay_wait_unit: string | null
          pay_wheelchair_addon: number | null
          per_mile: number
          pricing_mode: string
          stretcher_addon: number
          updated_at: string
          wait_per_min: number
          wait_unit: string
          wheelchair_addon: number
        }
        ComputedFields: never
        Insert: {
          additional_passenger?: number
          after_hours_addon?: number
          after_hours_end?: string
          after_hours_start?: string
          base_pickup?: number
          cancellation?: number
          created_at?: string
          currency?: string
          delivery_base?: number
          delivery_cold_chain_surcharge?: number
          delivery_enabled?: boolean
          delivery_min_fee?: number
          delivery_per_mile?: number
          delivery_rush_surcharge?: number
          delivery_signature_surcharge?: number
          delivery_wait_per_unit?: number
          holiday_surcharge?: number
          holidays?: string[]
          minimum_fare?: number
          no_show?: number
          owner_id: string
          pay_additional_passenger?: number | null
          pay_after_hours_addon?: number | null
          pay_base_pickup?: number | null
          pay_cancellation?: number | null
          pay_holiday_surcharge?: number | null
          pay_no_show?: number | null
          pay_per_mile?: number | null
          pay_stretcher_addon?: number | null
          pay_wait_per_min?: number | null
          pay_wait_unit?: string | null
          pay_wheelchair_addon?: number | null
          per_mile?: number
          pricing_mode?: string
          stretcher_addon?: number
          updated_at?: string
          wait_per_min?: number
          wait_unit?: string
          wheelchair_addon?: number
        }
        Update: {
          additional_passenger?: number
          after_hours_addon?: number
          after_hours_end?: string
          after_hours_start?: string
          base_pickup?: number
          cancellation?: number
          created_at?: string
          currency?: string
          delivery_base?: number
          delivery_cold_chain_surcharge?: number
          delivery_enabled?: boolean
          delivery_min_fee?: number
          delivery_per_mile?: number
          delivery_rush_surcharge?: number
          delivery_signature_surcharge?: number
          delivery_wait_per_unit?: number
          holiday_surcharge?: number
          holidays?: string[]
          minimum_fare?: number
          no_show?: number
          owner_id?: string
          pay_additional_passenger?: number | null
          pay_after_hours_addon?: number | null
          pay_base_pickup?: number | null
          pay_cancellation?: number | null
          pay_holiday_surcharge?: number | null
          pay_no_show?: number | null
          pay_per_mile?: number | null
          pay_stretcher_addon?: number | null
          pay_wait_per_min?: number | null
          pay_wait_unit?: string | null
          pay_wheelchair_addon?: number | null
          per_mile?: number
          pricing_mode?: string
          stretcher_addon?: number
          updated_at?: string
          wait_per_min?: number
          wait_unit?: string
          wheelchair_addon?: number
        }
        Relationships: []
      }
      provider_profile_images: {
        Row: {
          content_type: string
          kind: string
          media_id: string | null
          screened_at: string
          screened_by: string | null
          storage_path: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          content_type: string
          kind: string
          media_id?: string | null
          screened_at?: string
          screened_by?: string | null
          storage_path: string
          workspace_id: string
        }
        Update: {
          content_type?: string
          kind?: string
          media_id?: string | null
          screened_at?: string
          screened_by?: string | null
          storage_path?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_profile_images_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_profile_settings: {
        Row: {
          additional_fees: NonNullable<Json>
          dispatcher_email: string | null
          document_media: NonNullable<Json>
          ein: string | null
          hours_days: string
          hours_from: string | null
          hours_to: string | null
          locations: NonNullable<Json>
          service_zips: string[]
          services: string[]
          state: string
          updated_at: string
          updated_by: string | null
          vehicle_counts: NonNullable<Json>
          visibility: NonNullable<Json>
          workspace_id: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          additional_fees?: NonNullable<Json>
          dispatcher_email?: string | null
          document_media?: NonNullable<Json>
          ein?: string | null
          hours_days?: string
          hours_from?: string | null
          hours_to?: string | null
          locations?: NonNullable<Json>
          service_zips?: string[]
          services?: string[]
          state?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_counts?: NonNullable<Json>
          visibility?: NonNullable<Json>
          workspace_id: string
          zip?: string | null
        }
        Update: {
          additional_fees?: NonNullable<Json>
          dispatcher_email?: string | null
          document_media?: NonNullable<Json>
          ein?: string | null
          hours_days?: string
          hours_from?: string | null
          hours_to?: string | null
          locations?: NonNullable<Json>
          service_zips?: string[]
          services?: string[]
          state?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_counts?: NonNullable<Json>
          visibility?: NonNullable<Json>
          workspace_id?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_profile_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_ratings: {
        Row: {
          cleanliness: number | null
          comment: string | null
          completed_pickup: number | null
          created_at: string
          id: string
          on_time_arrival: number | null
          on_time_pickup: number | null
          overall: number
          professionalism: number | null
          provider_id: string
          rater_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          cleanliness?: number | null
          comment?: string | null
          completed_pickup?: number | null
          created_at?: string
          id?: string
          on_time_arrival?: number | null
          on_time_pickup?: number | null
          overall: number
          professionalism?: number | null
          provider_id: string
          rater_id: string
          trip_id: string
        }
        Update: {
          cleanliness?: number | null
          comment?: string | null
          completed_pickup?: number | null
          created_at?: string
          id?: string
          on_time_arrival?: number | null
          on_time_pickup?: number | null
          overall?: number
          professionalism?: number | null
          provider_id?: string
          rater_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_ratings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "provider_ratings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_ratings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_schedule_entries: {
        Row: {
          created_at: string
          dropoff_address: string
          dropoff_time: string | null
          id: string
          notes: string | null
          owner_id: string
          passenger_first_name: string
          passenger_last_name: string
          passenger_phone: string | null
          pickup_address: string
          pickup_date: string
          pickup_time: string
          round_trip: boolean
          updated_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dropoff_address: string
          dropoff_time?: string | null
          id?: string
          notes?: string | null
          owner_id: string
          passenger_first_name: string
          passenger_last_name: string
          passenger_phone?: string | null
          pickup_address: string
          pickup_date: string
          pickup_time: string
          round_trip?: boolean
          updated_at?: string
          week_start: string
        }
        Update: {
          created_at?: string
          dropoff_address?: string
          dropoff_time?: string | null
          id?: string
          notes?: string | null
          owner_id?: string
          passenger_first_name?: string
          passenger_last_name?: string
          passenger_phone?: string | null
          pickup_address?: string
          pickup_date?: string
          pickup_time?: string
          round_trip?: boolean
          updated_at?: string
          week_start?: string
        }
        Relationships: []
      }
      provider_trip_offers: {
        Row: {
          accepted_by: string | null
          activity_revision: number
          amount_cents: number
          approved_by: string | null
          conversation_id: string | null
          created_at: string
          decline_reason: string | null
          distribution_id: string
          expires_at: string
          id: string
          match_explanation: NonNullable<Json>
          mfn_id: string
          provider_workspace_id: string
          status: string
          updated_at: string
          wave_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          activity_revision?: number
          amount_cents: number
          approved_by?: string | null
          conversation_id?: string | null
          created_at?: string
          decline_reason?: string | null
          distribution_id: string
          expires_at: string
          id?: string
          match_explanation?: NonNullable<Json>
          mfn_id?: string
          provider_workspace_id: string
          status?: string
          updated_at?: string
          wave_id: string
        }
        Update: {
          accepted_by?: string | null
          activity_revision?: number
          amount_cents?: number
          approved_by?: string | null
          conversation_id?: string | null
          created_at?: string
          decline_reason?: string | null
          distribution_id?: string
          expires_at?: string
          id?: string
          match_explanation?: NonNullable<Json>
          mfn_id?: string
          provider_workspace_id?: string
          status?: string
          updated_at?: string
          wave_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_trip_offers_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "workspace_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_trip_offers_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "trip_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_trip_offers_provider_workspace_id_fkey"
            columns: ["provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_trip_offers_wave_id_fkey"
            columns: ["wave_id"]
            isOneToOne: false
            referencedRelation: "trip_distribution_waves"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_w2_pay_settings: {
        Row: {
          overtime_multiplier: number
          overtime_weekly_hours: number
          pay_basis: string
          rate_cents: number
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          overtime_multiplier?: number
          overtime_weekly_hours?: number
          pay_basis?: string
          rate_cents?: number
          updated_at?: string
          updated_by?: string | null
          workspace_id: string
        }
        Update: {
          overtime_multiplier?: number
          overtime_weekly_hours?: number
          pay_basis?: string
          rate_cents?: number
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_w2_pay_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_webhook_endpoints: {
        Row: {
          created_at: string
          enabled: boolean
          events: string[]
          id: string
          label: string
          last_failure_at: string | null
          last_success_at: string | null
          provider_user_id: string
          signing_secret: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          events?: string[]
          id?: string
          label: string
          last_failure_at?: string | null
          last_success_at?: string | null
          provider_user_id: string
          signing_secret?: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          events?: string[]
          id?: string
          label?: string
          last_failure_at?: string | null
          last_success_at?: string | null
          provider_user_id?: string
          signing_secret?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      refund_policy_versions: {
        Row: {
          created_at: string
          created_by: string
          effective_from: string | null
          effective_through: string | null
          matrix: NonNullable<Json>
          source_version: string | null
          state: string
          terms_version: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          effective_from?: string | null
          effective_through?: string | null
          matrix: NonNullable<Json>
          source_version?: string | null
          state?: string
          terms_version: string
          version: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_from?: string | null
          effective_through?: string | null
          matrix?: NonNullable<Json>
          source_version?: string | null
          state?: string
          terms_version?: string
          version?: string
        }
        Relationships: []
      }
      regional_configuration: {
        Row: {
          configuration: NonNullable<Json>
          state_code: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          configuration?: NonNullable<Json>
          state_code: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          configuration?: NonNullable<Json>
          state_code?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      request_status_events: {
        Row: {
          action: string
          actor_mfn_id: string | null
          actor_user_id: string | null
          created_at: string
          from_state: string | null
          id: string
          note: string | null
          ride_request_id: string
          to_state: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_mfn_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_state?: string | null
          id?: string
          note?: string | null
          ride_request_id: string
          to_state?: string | null
        }
        Update: {
          action?: string
          actor_mfn_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_state?: string | null
          id?: string
          note?: string | null
          ride_request_id?: string
          to_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "request_status_events_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      requester_saved_locations: {
        Row: {
          address: string
          city: string
          created_at: string
          id: string
          label: string
          notes: string | null
          updated_at: string
          user_id: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          city: string
          created_at?: string
          id?: string
          label: string
          notes?: string | null
          updated_at?: string
          user_id: string
          zip?: string | null
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          id?: string
          label?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
          zip?: string | null
        }
        Relationships: []
      }
      ride_request_history: {
        Row: {
          action: string
          changed_by: string | null
          changed_by_email: string | null
          changed_by_role: string | null
          changes: NonNullable<Json>
          created_at: string
          id: string
          ride_request_id: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          ride_request_id: string
          summary?: string | null
        }
        Update: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          ride_request_id?: string
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ride_request_history_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_request_revisions: {
        Row: {
          change_summary: string | null
          changed_by: string | null
          changed_by_email: string | null
          changed_by_role: string | null
          created_at: string
          id: string
          revision_number: number
          ride_request_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          change_summary?: string | null
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          created_at?: string
          id?: string
          revision_number: number
          ride_request_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          change_summary?: string | null
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          created_at?: string
          id?: string
          revision_number?: number
          ride_request_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ride_request_revisions_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_requests: {
        Row: {
          actor_user_id: string | null
          additional_stops: NonNullable<Json>
          appointment_time: string | null
          assigned_driver_id: string | null
          assigned_provider_id: string | null
          assigned_vehicle_id: string | null
          authorization_number: string | null
          black_tie_quote_cents: number | null
          black_tie_quote_notes: string | null
          black_tie_quote_status: string
          black_tie_vehicle: string | null
          cancel_reason: string | null
          canceled_at: string | null
          child_care_details: Json | null
          confirmed_driver_end_time: string | null
          confirmed_provider_driver_id: string | null
          coordination_contact_id: string | null
          copy_fingerprint: string | null
          created_at: string
          creator_person_mfn_id: string | null
          customer_quote_draft_id: string | null
          customer_quote_id: string | null
          deactivated_at: string | null
          delivery_hazmat: boolean
          delivery_instructions: string | null
          delivery_item_description: string | null
          delivery_item_type:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_recipient_name: string | null
          delivery_recipient_phone: string | null
          delivery_rush: boolean
          delivery_signature_required: boolean
          delivery_temperature_sensitive: boolean
          delivery_weight_lbs: number | null
          diagnosis_code: string | null
          dispatch_source: string
          distance_miles: number | null
          dropoff_access_code: string | null
          dropoff_address: string
          dropoff_city: string
          dropoff_county: string | null
          dropoff_lat: number | null
          dropoff_lng: number | null
          dropoff_state: string | null
          dropoff_timezone: string | null
          dropoff_unit: string | null
          dropoff_zip: string | null
          embed_provider_id: string | null
          embed_token: string | null
          estimated_cost_cents: number | null
          estimated_duration_seconds: number | null
          estimated_duration_traffic_seconds: number | null
          has_passenger: boolean
          hipaa_ack_id: string | null
          id: string
          import_job_id: string | null
          intake_source: string | null
          ip_address: string | null
          is_black_tie: boolean
          is_medicaid_patient: boolean
          is_test: boolean
          last_updated_at: string
          lifecycle_state: string
          medicaid_number: string | null
          medicaid_plan: string | null
          mfn_id: string | null
          mobility_notes: string | null
          needs_assistance_to_vehicle: boolean
          needs_surgery_signin: boolean
          needs_surgery_signout: boolean
          needs_wheelchair: boolean
          network_status: string | null
          on_behalf_of_user_id: string | null
          originating_workspace_mfn_id: string | null
          passenger_count: number | null
          patient_date_of_birth: string | null
          patient_email: string | null
          patient_first_name: string
          patient_gender: string | null
          patient_last_name: string
          patient_phone: string
          patient_workspace_id: string | null
          patient_workspace_mfn_id: string | null
          payer: string | null
          payer_id: string | null
          payment_amount_cents: number | null
          payment_status: string
          pickup_access_code: string | null
          pickup_address: string
          pickup_address_details: string | null
          pickup_city: string
          pickup_county: string | null
          pickup_date: string
          pickup_lat: number | null
          pickup_lng: number | null
          pickup_state: string | null
          pickup_time: string
          pickup_timezone: string | null
          pickup_unit: string | null
          pickup_zip: string | null
          promoted_at: string | null
          promoted_trip_id: string | null
          provider_notes: string | null
          provider_owned_operation: boolean
          provider_selection_status: string | null
          recurrence_end_date: string | null
          recurrence_exceptions: string[]
          recurrence_rule: string | null
          regional_evidence: Json | null
          regional_time_events: Json | null
          requested_wait_minutes: number | null
          requester_email: string | null
          requester_phone: string | null
          requester_user_id: string | null
          requester_workspace_mfn_id: string | null
          reservation_state: string | null
          return_date: string | null
          return_dropoff_time: string | null
          return_pickup_building: string | null
          return_pickup_doctor: string | null
          return_pickup_suite: string | null
          return_pickup_time: string | null
          round_trip: boolean
          route_computed_at: string | null
          route_polyline: string | null
          saved_patient_id: string | null
          scheduled_start_time: string | null
          selected_provider_mfn_id: string | null
          selected_provider_workspace_id: string | null
          series_evidence: Json | null
          series_id: string | null
          series_index: number | null
          service_level: Database["public"]["Enums"]["service_level"] | null
          service_line: string
          special_instructions: string | null
          status: string
          submitted_via: string
          transport_type: string
          trip_billing_email: string | null
          trip_billing_first_name: string | null
          trip_billing_last_name: string | null
          trip_billing_phone: string | null
          trip_billing_source: string | null
          trip_kind: Database["public"]["Enums"]["trip_kind"]
          trip_type: string
          user_agent: string | null
          wheelchair_positions: number | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          additional_stops?: NonNullable<Json>
          appointment_time?: string | null
          assigned_driver_id?: string | null
          assigned_provider_id?: string | null
          assigned_vehicle_id?: string | null
          authorization_number?: string | null
          black_tie_quote_cents?: number | null
          black_tie_quote_notes?: string | null
          black_tie_quote_status?: string
          black_tie_vehicle?: string | null
          cancel_reason?: string | null
          canceled_at?: string | null
          child_care_details?: Json | null
          confirmed_driver_end_time?: string | null
          confirmed_provider_driver_id?: string | null
          coordination_contact_id?: string | null
          copy_fingerprint?: string | null
          created_at?: string
          creator_person_mfn_id?: string | null
          customer_quote_draft_id?: string | null
          customer_quote_id?: string | null
          deactivated_at?: string | null
          delivery_hazmat?: boolean
          delivery_instructions?: string | null
          delivery_item_description?: string | null
          delivery_item_type?:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_recipient_name?: string | null
          delivery_recipient_phone?: string | null
          delivery_rush?: boolean
          delivery_signature_required?: boolean
          delivery_temperature_sensitive?: boolean
          delivery_weight_lbs?: number | null
          diagnosis_code?: string | null
          dispatch_source?: string
          distance_miles?: number | null
          dropoff_access_code?: string | null
          dropoff_address: string
          dropoff_city: string
          dropoff_county?: string | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_state?: string | null
          dropoff_timezone?: string | null
          dropoff_unit?: string | null
          dropoff_zip?: string | null
          embed_provider_id?: string | null
          embed_token?: string | null
          estimated_cost_cents?: number | null
          estimated_duration_seconds?: number | null
          estimated_duration_traffic_seconds?: number | null
          has_passenger?: boolean
          hipaa_ack_id?: string | null
          id?: string
          import_job_id?: string | null
          intake_source?: string | null
          ip_address?: string | null
          is_black_tie?: boolean
          is_medicaid_patient?: boolean
          is_test?: boolean
          last_updated_at?: string
          lifecycle_state?: string
          medicaid_number?: string | null
          medicaid_plan?: string | null
          mfn_id?: string | null
          mobility_notes?: string | null
          needs_assistance_to_vehicle?: boolean
          needs_surgery_signin?: boolean
          needs_surgery_signout?: boolean
          needs_wheelchair?: boolean
          network_status?: string | null
          on_behalf_of_user_id?: string | null
          originating_workspace_mfn_id?: string | null
          passenger_count?: number | null
          patient_date_of_birth?: string | null
          patient_email?: string | null
          patient_first_name: string
          patient_gender?: string | null
          patient_last_name: string
          patient_phone: string
          patient_workspace_id?: string | null
          patient_workspace_mfn_id?: string | null
          payer?: string | null
          payer_id?: string | null
          payment_amount_cents?: number | null
          payment_status?: string
          pickup_access_code?: string | null
          pickup_address: string
          pickup_address_details?: string | null
          pickup_city: string
          pickup_county?: string | null
          pickup_date: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_state?: string | null
          pickup_time: string
          pickup_timezone?: string | null
          pickup_unit?: string | null
          pickup_zip?: string | null
          promoted_at?: string | null
          promoted_trip_id?: string | null
          provider_notes?: string | null
          provider_owned_operation?: boolean
          provider_selection_status?: string | null
          recurrence_end_date?: string | null
          recurrence_exceptions?: string[]
          recurrence_rule?: string | null
          regional_evidence?: Json | null
          regional_time_events?: Json | null
          requested_wait_minutes?: number | null
          requester_email?: string | null
          requester_phone?: string | null
          requester_user_id?: string | null
          requester_workspace_mfn_id?: string | null
          reservation_state?: string | null
          return_date?: string | null
          return_dropoff_time?: string | null
          return_pickup_building?: string | null
          return_pickup_doctor?: string | null
          return_pickup_suite?: string | null
          return_pickup_time?: string | null
          round_trip?: boolean
          route_computed_at?: string | null
          route_polyline?: string | null
          saved_patient_id?: string | null
          scheduled_start_time?: string | null
          selected_provider_mfn_id?: string | null
          selected_provider_workspace_id?: string | null
          series_evidence?: Json | null
          series_id?: string | null
          series_index?: number | null
          service_level?: Database["public"]["Enums"]["service_level"] | null
          service_line?: string
          special_instructions?: string | null
          status?: string
          submitted_via?: string
          transport_type: string
          trip_billing_email?: string | null
          trip_billing_first_name?: string | null
          trip_billing_last_name?: string | null
          trip_billing_phone?: string | null
          trip_billing_source?: string | null
          trip_kind?: Database["public"]["Enums"]["trip_kind"]
          trip_type?: string
          user_agent?: string | null
          wheelchair_positions?: number | null
          workspace_id?: string | null
        }
        Update: {
          actor_user_id?: string | null
          additional_stops?: NonNullable<Json>
          appointment_time?: string | null
          assigned_driver_id?: string | null
          assigned_provider_id?: string | null
          assigned_vehicle_id?: string | null
          authorization_number?: string | null
          black_tie_quote_cents?: number | null
          black_tie_quote_notes?: string | null
          black_tie_quote_status?: string
          black_tie_vehicle?: string | null
          cancel_reason?: string | null
          canceled_at?: string | null
          child_care_details?: Json | null
          confirmed_driver_end_time?: string | null
          confirmed_provider_driver_id?: string | null
          coordination_contact_id?: string | null
          copy_fingerprint?: string | null
          created_at?: string
          creator_person_mfn_id?: string | null
          customer_quote_draft_id?: string | null
          customer_quote_id?: string | null
          deactivated_at?: string | null
          delivery_hazmat?: boolean
          delivery_instructions?: string | null
          delivery_item_description?: string | null
          delivery_item_type?:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_recipient_name?: string | null
          delivery_recipient_phone?: string | null
          delivery_rush?: boolean
          delivery_signature_required?: boolean
          delivery_temperature_sensitive?: boolean
          delivery_weight_lbs?: number | null
          diagnosis_code?: string | null
          dispatch_source?: string
          distance_miles?: number | null
          dropoff_access_code?: string | null
          dropoff_address?: string
          dropoff_city?: string
          dropoff_county?: string | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_state?: string | null
          dropoff_timezone?: string | null
          dropoff_unit?: string | null
          dropoff_zip?: string | null
          embed_provider_id?: string | null
          embed_token?: string | null
          estimated_cost_cents?: number | null
          estimated_duration_seconds?: number | null
          estimated_duration_traffic_seconds?: number | null
          has_passenger?: boolean
          hipaa_ack_id?: string | null
          id?: string
          import_job_id?: string | null
          intake_source?: string | null
          ip_address?: string | null
          is_black_tie?: boolean
          is_medicaid_patient?: boolean
          is_test?: boolean
          last_updated_at?: string
          lifecycle_state?: string
          medicaid_number?: string | null
          medicaid_plan?: string | null
          mfn_id?: string | null
          mobility_notes?: string | null
          needs_assistance_to_vehicle?: boolean
          needs_surgery_signin?: boolean
          needs_surgery_signout?: boolean
          needs_wheelchair?: boolean
          network_status?: string | null
          on_behalf_of_user_id?: string | null
          originating_workspace_mfn_id?: string | null
          passenger_count?: number | null
          patient_date_of_birth?: string | null
          patient_email?: string | null
          patient_first_name?: string
          patient_gender?: string | null
          patient_last_name?: string
          patient_phone?: string
          patient_workspace_id?: string | null
          patient_workspace_mfn_id?: string | null
          payer?: string | null
          payer_id?: string | null
          payment_amount_cents?: number | null
          payment_status?: string
          pickup_access_code?: string | null
          pickup_address?: string
          pickup_address_details?: string | null
          pickup_city?: string
          pickup_county?: string | null
          pickup_date?: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_state?: string | null
          pickup_time?: string
          pickup_timezone?: string | null
          pickup_unit?: string | null
          pickup_zip?: string | null
          promoted_at?: string | null
          promoted_trip_id?: string | null
          provider_notes?: string | null
          provider_owned_operation?: boolean
          provider_selection_status?: string | null
          recurrence_end_date?: string | null
          recurrence_exceptions?: string[]
          recurrence_rule?: string | null
          regional_evidence?: Json | null
          regional_time_events?: Json | null
          requested_wait_minutes?: number | null
          requester_email?: string | null
          requester_phone?: string | null
          requester_user_id?: string | null
          requester_workspace_mfn_id?: string | null
          reservation_state?: string | null
          return_date?: string | null
          return_dropoff_time?: string | null
          return_pickup_building?: string | null
          return_pickup_doctor?: string | null
          return_pickup_suite?: string | null
          return_pickup_time?: string | null
          round_trip?: boolean
          route_computed_at?: string | null
          route_polyline?: string | null
          saved_patient_id?: string | null
          scheduled_start_time?: string | null
          selected_provider_mfn_id?: string | null
          selected_provider_workspace_id?: string | null
          series_evidence?: Json | null
          series_id?: string | null
          series_index?: number | null
          service_level?: Database["public"]["Enums"]["service_level"] | null
          service_line?: string
          special_instructions?: string | null
          status?: string
          submitted_via?: string
          transport_type?: string
          trip_billing_email?: string | null
          trip_billing_first_name?: string | null
          trip_billing_last_name?: string | null
          trip_billing_phone?: string | null
          trip_billing_source?: string | null
          trip_kind?: Database["public"]["Enums"]["trip_kind"]
          trip_type?: string
          user_agent?: string | null
          wheelchair_positions?: number | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ride_requests_assigned_driver_id_fkey"
            columns: ["assigned_driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_confirmed_provider_driver_id_fkey"
            columns: ["confirmed_provider_driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_coordination_contact_id_fkey"
            columns: ["coordination_contact_id"]
            isOneToOne: false
            referencedRelation: "provider_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_customer_quote_draft_id_fkey"
            columns: ["customer_quote_draft_id"]
            isOneToOne: false
            referencedRelation: "trip_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_hipaa_ack_id_fkey"
            columns: ["hipaa_ack_id"]
            isOneToOne: false
            referencedRelation: "hipaa_acknowledgments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_patient_workspace_id_fkey"
            columns: ["patient_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_promoted_trip_id_fkey"
            columns: ["promoted_trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "ride_requests_promoted_trip_id_fkey"
            columns: ["promoted_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_promoted_trip_id_fkey"
            columns: ["promoted_trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_saved_patient_id_fkey"
            columns: ["saved_patient_id"]
            isOneToOne: false
            referencedRelation: "saved_patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_selected_provider_workspace_id_fkey"
            columns: ["selected_provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ride_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_locations: {
        Row: {
          address: string
          city: string | null
          contact_id: string | null
          created_at: string
          id: string
          label: string
          lat: number | null
          lng: number | null
          notes: string | null
          owner_id: string
          state: string | null
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          city?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          label: string
          lat?: number | null
          lng?: number | null
          notes?: string | null
          owner_id: string
          state?: string | null
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: string
          city?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          label?: string
          lat?: number | null
          lng?: number | null
          notes?: string | null
          owner_id?: string
          state?: string | null
          updated_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_locations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "provider_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_network_providers: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          provider_workspace_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          provider_workspace_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          provider_workspace_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_network_providers_provider_workspace_id_fkey"
            columns: ["provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_patient_events: {
        Row: {
          action: string
          actor_mfn_id: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          patient_id: string
          reason: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_mfn_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          patient_id: string
          reason?: string | null
          workspace_id?: string | null
        }
        Update: {
          action?: string
          actor_mfn_id?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          patient_id?: string
          reason?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_patient_events_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "saved_patients"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_patients: {
        Row: {
          active: boolean
          address_line1: string | null
          address_line2: string | null
          assistance_needs: string | null
          authorization_number: string | null
          city: string | null
          communication_needs: string | null
          county_equivalent: string | null
          created_at: string
          deactivated_at: string | null
          deactivation_reason: string | null
          default_dropoff_address: string | null
          default_dropoff_city: string | null
          default_payer_id: string | null
          default_pickup_address: string | null
          default_pickup_city: string | null
          diagnosis_code: string | null
          dob: string | null
          email: string | null
          family_update_preparation: Json | null
          first_name: string
          gender: string | null
          id: string
          kind: string
          last_name: string
          medicaid_id: string | null
          medicaid_number: string | null
          medicaid_plan: string | null
          mobility: string | null
          mobility_device: string | null
          notes: string | null
          owner_id: string
          oxygen_required: boolean
          patient_workspace_id: string | null
          payer: string | null
          phone: string | null
          preferred_driver_id: string | null
          relationship_links: NonNullable<Json>
          service_requirements: string | null
          state: string | null
          timezone: string | null
          updated_at: string
          weight_lbs: number | null
          wheelchair_type: string | null
          workspace_id: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address_line1?: string | null
          address_line2?: string | null
          assistance_needs?: string | null
          authorization_number?: string | null
          city?: string | null
          communication_needs?: string | null
          county_equivalent?: string | null
          created_at?: string
          deactivated_at?: string | null
          deactivation_reason?: string | null
          default_dropoff_address?: string | null
          default_dropoff_city?: string | null
          default_payer_id?: string | null
          default_pickup_address?: string | null
          default_pickup_city?: string | null
          diagnosis_code?: string | null
          dob?: string | null
          email?: string | null
          family_update_preparation?: Json | null
          first_name: string
          gender?: string | null
          id?: string
          kind?: string
          last_name: string
          medicaid_id?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          mobility?: string | null
          mobility_device?: string | null
          notes?: string | null
          owner_id: string
          oxygen_required?: boolean
          patient_workspace_id?: string | null
          payer?: string | null
          phone?: string | null
          preferred_driver_id?: string | null
          relationship_links?: NonNullable<Json>
          service_requirements?: string | null
          state?: string | null
          timezone?: string | null
          updated_at?: string
          weight_lbs?: number | null
          wheelchair_type?: string | null
          workspace_id?: string | null
          zip?: string | null
        }
        Update: {
          active?: boolean
          address_line1?: string | null
          address_line2?: string | null
          assistance_needs?: string | null
          authorization_number?: string | null
          city?: string | null
          communication_needs?: string | null
          county_equivalent?: string | null
          created_at?: string
          deactivated_at?: string | null
          deactivation_reason?: string | null
          default_dropoff_address?: string | null
          default_dropoff_city?: string | null
          default_payer_id?: string | null
          default_pickup_address?: string | null
          default_pickup_city?: string | null
          diagnosis_code?: string | null
          dob?: string | null
          email?: string | null
          family_update_preparation?: Json | null
          first_name?: string
          gender?: string | null
          id?: string
          kind?: string
          last_name?: string
          medicaid_id?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          mobility?: string | null
          mobility_device?: string | null
          notes?: string | null
          owner_id?: string
          oxygen_required?: boolean
          patient_workspace_id?: string | null
          payer?: string | null
          phone?: string | null
          preferred_driver_id?: string | null
          relationship_links?: NonNullable<Json>
          service_requirements?: string | null
          state?: string | null
          timezone?: string | null
          updated_at?: string
          weight_lbs?: number | null
          wheelchair_type?: string | null
          workspace_id?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_patients_default_payer_id_fkey"
            columns: ["default_payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_patients_patient_workspace_id_fkey"
            columns: ["patient_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_patients_preferred_driver_id_fkey"
            columns: ["preferred_driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_patients_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_payment_methods: {
        Row: {
          brand: string | null
          created_at: string
          environment: string
          exp_month: number | null
          exp_year: number | null
          id: string
          is_default: boolean
          label: string | null
          last4: string | null
          patient_id: string | null
          stripe_payment_method_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          created_at?: string
          environment?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          patient_id?: string | null
          stripe_payment_method_id: string
          user_id: string
        }
        Update: {
          brand?: string | null
          created_at?: string
          environment?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          is_default?: boolean
          label?: string | null
          last4?: string | null
          patient_id?: string | null
          stripe_payment_method_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_payment_methods_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "saved_patients"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_day_drivers: {
        Row: {
          created_at: string
          created_by: string
          driver_id: string
          service_date: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          driver_id: string
          service_date: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          driver_id?: string
          service_date?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_day_drivers_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_day_drivers_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_day_layouts: {
        Row: {
          column_order: string[]
          service_date: string
          updated_at: string
          updated_by: string | null
          vehicle_overrides: NonNullable<Json>
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          column_order?: string[]
          service_date: string
          updated_at?: string
          updated_by?: string | null
          vehicle_overrides?: NonNullable<Json>
          workspace_id: string
        }
        Update: {
          column_order?: string[]
          service_date?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_overrides?: NonNullable<Json>
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_day_layouts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_audit_log: {
        Row: {
          action: string
          actor_display_id: string | null
          actor_email: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          target_id: string | null
          target_kind: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_display_id?: string | null
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_kind?: string | null
        }
        Update: {
          action?: string
          actor_display_id?: string | null
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_kind?: string | null
        }
        Relationships: []
      }
      stripe_customers: {
        Row: {
          created_at: string
          environment: string
          stripe_customer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment?: string
          stripe_customer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          stripe_customer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_cancellation_reasons: {
        Row: {
          canceled_at: string
          comment: string | null
          created_at: string
          effective_at: string | null
          environment: string | null
          id: string
          plan_tier: string | null
          price_id: string | null
          reason_code: string
          reason_label: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string
          comment?: string | null
          created_at?: string
          effective_at?: string | null
          environment?: string | null
          id?: string
          plan_tier?: string | null
          price_id?: string | null
          reason_code: string
          reason_label?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          user_id: string
        }
        Update: {
          canceled_at?: string
          comment?: string | null
          created_at?: string
          effective_at?: string | null
          environment?: string | null
          id?: string
          plan_tier?: string | null
          price_id?: string | null
          reason_code?: string
          reason_label?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          base_price_cents: number | null
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          entitlement_version_snapshot: Json | null
          environment: string
          id: string
          initial_policy_acceptance_id: string | null
          membership_currency: string | null
          membership_invoice_id: string | null
          membership_kind: string | null
          membership_paid_at: string | null
          membership_paid_cents: number | null
          membership_payment_state: string | null
          network_addon_cancel_at: string | null
          network_addon_status: string
          price_effective_through: string | null
          price_id: string
          product_id: string
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string
          trial_end: string | null
          updated_at: string | null
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          base_price_cents?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          entitlement_version_snapshot?: Json | null
          environment?: string
          id?: string
          initial_policy_acceptance_id?: string | null
          membership_currency?: string | null
          membership_invoice_id?: string | null
          membership_kind?: string | null
          membership_paid_at?: string | null
          membership_paid_cents?: number | null
          membership_payment_state?: string | null
          network_addon_cancel_at?: string | null
          network_addon_status?: string
          price_effective_through?: string | null
          price_id: string
          product_id: string
          status?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          trial_end?: string | null
          updated_at?: string | null
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          base_price_cents?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          entitlement_version_snapshot?: Json | null
          environment?: string
          id?: string
          initial_policy_acceptance_id?: string | null
          membership_currency?: string | null
          membership_invoice_id?: string | null
          membership_kind?: string | null
          membership_paid_at?: string | null
          membership_paid_cents?: number | null
          membership_payment_state?: string | null
          network_addon_cancel_at?: string | null
          network_addon_status?: string
          price_effective_through?: string | null
          price_id?: string
          product_id?: string
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          trial_end?: string | null
          updated_at?: string | null
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_initial_policy_acceptance_id_fkey"
            columns: ["initial_policy_acceptance_id"]
            isOneToOne: false
            referencedRelation: "checkout_policy_acceptances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tab_view_marks: {
        Row: {
          last_viewed_at: string
          offer_revision: number | null
          tab_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_viewed_at?: string
          offer_revision?: number | null
          tab_key: string
          user_id: string
        }
        Update: {
          last_viewed_at?: string
          offer_revision?: number | null
          tab_key?: string
          user_id?: string
        }
        Relationships: []
      }
      thread_participants: {
        Row: {
          joined_at: string
          last_read_at: string | null
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          last_read_at?: string | null
          thread_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          last_read_at?: string | null
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "thread_participants_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_dispatch_events: {
        Row: {
          created_at: string
          event_time: string | null
          event_type: string
          external_ride_id: string | null
          id: string
          latitude: number | null
          longitude: number | null
          payload: NonNullable<Json>
          provider_id: string | null
          trip_id: string | null
          vendor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_time?: string | null
          event_type: string
          external_ride_id?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          payload?: NonNullable<Json>
          provider_id?: string | null
          trip_id?: string | null
          vendor: string
        }
        Update: {
          created_at?: string
          event_time?: string | null
          event_type?: string
          external_ride_id?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          payload?: NonNullable<Json>
          provider_id?: string | null
          trip_id?: string | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_dispatch_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_dispatch_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_dispatch_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_distribution_waves: {
        Row: {
          distribution_id: string
          id: string
          radius_miles: number
          sent_at: string
          sent_by: string
        }
        ComputedFields: never
        Insert: {
          distribution_id: string
          id?: string
          radius_miles: number
          sent_at?: string
          sent_by: string
        }
        Update: {
          distribution_id?: string
          id?: string
          radius_miles?: number
          sent_at?: string
          sent_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_distribution_waves_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "trip_distributions"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_distributions: {
        Row: {
          accepted_by: string | null
          acting_person_id: string
          acting_person_mfn_id: string | null
          amount_cents: number
          approved_by: string | null
          capability: string
          completion_information_submitted_at: string | null
          created_at: string
          current_radius: number | null
          customer_invoice_document_id: string | null
          destination_area: string
          destination_state: string | null
          destination_timezone: string | null
          dispute_opened_at: string | null
          dispute_reason_code: string | null
          dispute_resolved_at: string | null
          estimated_miles: number | null
          expires_at: string
          funding_required: boolean
          funding_versions: NonNullable<Json>
          id: string
          intended_receiver_workspace_id: string | null
          leg_ids: string[] | null
          mfn_id: string
          network_completed_at: string | null
          network_payment_environment: string | null
          network_payment_observed_at: string | null
          network_payment_state: string
          network_recipient_account_id: string | null
          network_stripe_payment_intent_id: string | null
          original_person_id: string | null
          original_person_mfn_id: string | null
          original_workspace_mfn_id: string | null
          payment_completed_at: string | null
          payment_due_at: string | null
          payment_initiated_at: string | null
          payment_responsibility_ack_at: string | null
          payment_responsibility_ack_by: string | null
          pickup_area: string
          pickup_date: string
          pickup_geography_evidence: NonNullable<Json>
          pickup_lat: number
          pickup_lng: number
          pickup_state: string | null
          pickup_time: string
          pickup_timezone: string | null
          pilot_wave: boolean
          referral_mode: string
          represented_person_id: string | null
          request_id: string | null
          selected_offer_id: string | null
          selected_workspace_id: string | null
          service_type: string
          source_mfn_id: string
          source_workspace_id: string | null
          status: string
          submission_source: string
          trip_id: string | null
          trip_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          acting_person_id: string
          acting_person_mfn_id?: string | null
          amount_cents: number
          approved_by?: string | null
          capability: string
          completion_information_submitted_at?: string | null
          created_at?: string
          current_radius?: number | null
          customer_invoice_document_id?: string | null
          destination_area: string
          destination_state?: string | null
          destination_timezone?: string | null
          dispute_opened_at?: string | null
          dispute_reason_code?: string | null
          dispute_resolved_at?: string | null
          estimated_miles?: number | null
          expires_at: string
          funding_required?: boolean
          funding_versions?: NonNullable<Json>
          id?: string
          intended_receiver_workspace_id?: string | null
          leg_ids?: string[] | null
          mfn_id?: string
          network_completed_at?: string | null
          network_payment_environment?: string | null
          network_payment_observed_at?: string | null
          network_payment_state?: string
          network_recipient_account_id?: string | null
          network_stripe_payment_intent_id?: string | null
          original_person_id?: string | null
          original_person_mfn_id?: string | null
          original_workspace_mfn_id?: string | null
          payment_completed_at?: string | null
          payment_due_at?: string | null
          payment_initiated_at?: string | null
          payment_responsibility_ack_at?: string | null
          payment_responsibility_ack_by?: string | null
          pickup_area: string
          pickup_date: string
          pickup_geography_evidence?: NonNullable<Json>
          pickup_lat: number
          pickup_lng: number
          pickup_state?: string | null
          pickup_time: string
          pickup_timezone?: string | null
          pilot_wave?: boolean
          referral_mode?: string
          represented_person_id?: string | null
          request_id?: string | null
          selected_offer_id?: string | null
          selected_workspace_id?: string | null
          service_type: string
          source_mfn_id: string
          source_workspace_id?: string | null
          status?: string
          submission_source: string
          trip_id?: string | null
          trip_type: string
          updated_at?: string
        }
        Update: {
          accepted_by?: string | null
          acting_person_id?: string
          acting_person_mfn_id?: string | null
          amount_cents?: number
          approved_by?: string | null
          capability?: string
          completion_information_submitted_at?: string | null
          created_at?: string
          current_radius?: number | null
          customer_invoice_document_id?: string | null
          destination_area?: string
          destination_state?: string | null
          destination_timezone?: string | null
          dispute_opened_at?: string | null
          dispute_reason_code?: string | null
          dispute_resolved_at?: string | null
          estimated_miles?: number | null
          expires_at?: string
          funding_required?: boolean
          funding_versions?: NonNullable<Json>
          id?: string
          intended_receiver_workspace_id?: string | null
          leg_ids?: string[] | null
          mfn_id?: string
          network_completed_at?: string | null
          network_payment_environment?: string | null
          network_payment_observed_at?: string | null
          network_payment_state?: string
          network_recipient_account_id?: string | null
          network_stripe_payment_intent_id?: string | null
          original_person_id?: string | null
          original_person_mfn_id?: string | null
          original_workspace_mfn_id?: string | null
          payment_completed_at?: string | null
          payment_due_at?: string | null
          payment_initiated_at?: string | null
          payment_responsibility_ack_at?: string | null
          payment_responsibility_ack_by?: string | null
          pickup_area?: string
          pickup_date?: string
          pickup_geography_evidence?: NonNullable<Json>
          pickup_lat?: number
          pickup_lng?: number
          pickup_state?: string | null
          pickup_time?: string
          pickup_timezone?: string | null
          pilot_wave?: boolean
          referral_mode?: string
          represented_person_id?: string | null
          request_id?: string | null
          selected_offer_id?: string | null
          selected_workspace_id?: string | null
          service_type?: string
          source_mfn_id?: string
          source_workspace_id?: string | null
          status?: string
          submission_source?: string
          trip_id?: string | null
          trip_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_distributions_customer_invoice_document_id_fkey"
            columns: ["customer_invoice_document_id"]
            isOneToOne: false
            referencedRelation: "trip_invoice_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_intended_receiver_workspace_id_fkey"
            columns: ["intended_receiver_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_selected_workspace_id_fkey"
            columns: ["selected_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_source_workspace_id_fkey"
            columns: ["source_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_distributions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_distributions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_drafts: {
        Row: {
          autosaved: boolean
          created_at: string
          customer_quote_history: NonNullable<Json>
          id: string
          import_job_id: string | null
          import_row: number | null
          payload: NonNullable<Json>
          source: string | null
          submitted_trip_id: string | null
          summary: string | null
          updated_at: string
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          autosaved?: boolean
          created_at?: string
          customer_quote_history?: NonNullable<Json>
          id?: string
          import_job_id?: string | null
          import_row?: number | null
          payload?: NonNullable<Json>
          source?: string | null
          submitted_trip_id?: string | null
          summary?: string | null
          updated_at?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          autosaved?: boolean
          created_at?: string
          customer_quote_history?: NonNullable<Json>
          id?: string
          import_job_id?: string | null
          import_row?: number | null
          payload?: NonNullable<Json>
          source?: string | null
          submitted_trip_id?: string | null
          summary?: string | null
          updated_at?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_drafts_import_job_id_fkey"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "csv_import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_invoice_access_tokens: {
        Row: {
          created_at: string
          created_by: string
          customer_workspace_id: string | null
          environment: string | null
          expires_at: string
          first_view_at: string | null
          id: string
          invoice_id: string
          invoice_version: string | null
          provider_workspace_id: string | null
          revoked_at: string | null
          scope: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          customer_workspace_id?: string | null
          environment?: string | null
          expires_at: string
          first_view_at?: string | null
          id?: string
          invoice_id: string
          invoice_version?: string | null
          provider_workspace_id?: string | null
          revoked_at?: string | null
          scope: string
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string
          customer_workspace_id?: string | null
          environment?: string | null
          expires_at?: string
          first_view_at?: string | null
          id?: string
          invoice_id?: string
          invoice_version?: string | null
          provider_workspace_id?: string | null
          revoked_at?: string | null
          scope?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_invoice_access_tokens_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "trip_invoice_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_invoice_documents: {
        Row: {
          bill_to_snapshot: NonNullable<Json>
          billed_workspace_id: string | null
          created_at: string
          created_by: string
          due_at: string | null
          facility_agreement_id: string | null
          id: string
          mfn_id: string
          patient_workspace_id: string | null
          person_mfn_id: string | null
          provider_snapshot: NonNullable<Json>
          provider_workspace_id: string
          quote_id: string
          quote_snapshot: NonNullable<Json>
          request_id: string
          responsible_payer_workspace_id: string | null
          sent_at: string | null
          show_to_linked_accounts: boolean
          status: string
          total_cents: number
          workspace_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          bill_to_snapshot: NonNullable<Json>
          billed_workspace_id?: string | null
          created_at?: string
          created_by: string
          due_at?: string | null
          facility_agreement_id?: string | null
          id?: string
          mfn_id?: string
          patient_workspace_id?: string | null
          person_mfn_id?: string | null
          provider_snapshot: NonNullable<Json>
          provider_workspace_id: string
          quote_id: string
          quote_snapshot: NonNullable<Json>
          request_id: string
          responsible_payer_workspace_id?: string | null
          sent_at?: string | null
          show_to_linked_accounts?: boolean
          status?: string
          total_cents: number
          workspace_mfn_id?: string | null
        }
        Update: {
          bill_to_snapshot?: NonNullable<Json>
          billed_workspace_id?: string | null
          created_at?: string
          created_by?: string
          due_at?: string | null
          facility_agreement_id?: string | null
          id?: string
          mfn_id?: string
          patient_workspace_id?: string | null
          person_mfn_id?: string | null
          provider_snapshot?: NonNullable<Json>
          provider_workspace_id?: string
          quote_id?: string
          quote_snapshot?: NonNullable<Json>
          request_id?: string
          responsible_payer_workspace_id?: string | null
          sent_at?: string | null
          show_to_linked_accounts?: boolean
          status?: string
          total_cents?: number
          workspace_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_invoice_documents_billed_workspace_id_fkey"
            columns: ["billed_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invoice_documents_facility_agreement_id_fkey"
            columns: ["facility_agreement_id"]
            isOneToOne: false
            referencedRelation: "provider_facility_agreement_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invoice_documents_patient_workspace_id_fkey"
            columns: ["patient_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invoice_documents_provider_workspace_id_fkey"
            columns: ["provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invoice_documents_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invoice_documents_responsible_payer_workspace_id_fkey"
            columns: ["responsible_payer_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_invoice_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          invoice_id: string
          person_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          invoice_id: string
          person_mfn_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          invoice_id?: string
          person_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_invoice_events_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "trip_invoice_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_network_events: {
        Row: {
          actor_id: string | null
          actor_mfn_id: string | null
          created_at: string
          details: NonNullable<Json>
          distribution_id: string
          event_type: string
          id: string
          offer_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_mfn_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          distribution_id: string
          event_type: string
          id?: string
          offer_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_mfn_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          distribution_id?: string
          event_type?: string
          id?: string
          offer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_network_events_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "trip_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_network_events_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "provider_trip_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_network_settings: {
        Row: {
          automatic_expansion: boolean
          id: boolean
          max_candidates: number
          max_radius: number
          pilot_config: NonNullable<Json>
          pilot_safety_evidence: NonNullable<Json>
          response_minutes: number
          updated_at: string
          updated_by: string | null
          wave_100_delay_minutes: number | null
          wave_200_delay_minutes: number | null
          wave_50_delay_minutes: number | null
        }
        ComputedFields: never
        Insert: {
          automatic_expansion?: boolean
          id?: boolean
          max_candidates?: number
          max_radius?: number
          pilot_config?: NonNullable<Json>
          pilot_safety_evidence?: NonNullable<Json>
          response_minutes?: number
          updated_at?: string
          updated_by?: string | null
          wave_100_delay_minutes?: number | null
          wave_200_delay_minutes?: number | null
          wave_50_delay_minutes?: number | null
        }
        Update: {
          automatic_expansion?: boolean
          id?: boolean
          max_candidates?: number
          max_radius?: number
          pilot_config?: NonNullable<Json>
          pilot_safety_evidence?: NonNullable<Json>
          response_minutes?: number
          updated_at?: string
          updated_by?: string | null
          wave_100_delay_minutes?: number | null
          wave_200_delay_minutes?: number | null
          wave_50_delay_minutes?: number | null
        }
        Relationships: []
      }
      trip_offer_negotiations: {
        Row: {
          action: string
          actor_id: string
          actor_mfn_id: string | null
          amount_cents: number | null
          business_note: string | null
          created_at: string
          expires_at: string | null
          id: string
          offer_id: string
          side: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          actor_mfn_id?: string | null
          amount_cents?: number | null
          business_note?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          offer_id: string
          side: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_mfn_id?: string | null
          amount_cents?: number | null
          business_note?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          offer_id?: string
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_offer_negotiations_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "provider_trip_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_payments: {
        Row: {
          amount_cents: number
          amount_refunded_cents: number
          application_fee_ref: string | null
          charge_type: string | null
          created_at: string
          environment: string
          id: string
          invoice_document_id: string | null
          invoice_idempotency_key: string | null
          invoice_payment_evidence: NonNullable<Json>
          payer_user_id: string
          platform_fee_cents: number
          policy_acceptance_id: string | null
          provider_user_id: string | null
          reversal_evidence: NonNullable<Json>
          ride_request_id: string | null
          status: string
          stripe_charge_id: string | null
          stripe_checkout_session_id: string | null
          stripe_connected_account_id: string | null
          stripe_payment_intent_id: string
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          amount_refunded_cents?: number
          application_fee_ref?: string | null
          charge_type?: string | null
          created_at?: string
          environment?: string
          id?: string
          invoice_document_id?: string | null
          invoice_idempotency_key?: string | null
          invoice_payment_evidence?: NonNullable<Json>
          payer_user_id: string
          platform_fee_cents?: number
          policy_acceptance_id?: string | null
          provider_user_id?: string | null
          reversal_evidence?: NonNullable<Json>
          ride_request_id?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_connected_account_id?: string | null
          stripe_payment_intent_id: string
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          amount_refunded_cents?: number
          application_fee_ref?: string | null
          charge_type?: string | null
          created_at?: string
          environment?: string
          id?: string
          invoice_document_id?: string | null
          invoice_idempotency_key?: string | null
          invoice_payment_evidence?: NonNullable<Json>
          payer_user_id?: string
          platform_fee_cents?: number
          policy_acceptance_id?: string | null
          provider_user_id?: string | null
          reversal_evidence?: NonNullable<Json>
          ride_request_id?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_connected_account_id?: string | null
          stripe_payment_intent_id?: string
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_payments_invoice_document_id_fkey"
            columns: ["invoice_document_id"]
            isOneToOne: false
            referencedRelation: "trip_invoice_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_payments_policy_acceptance_id_fkey"
            columns: ["policy_acceptance_id"]
            isOneToOne: false
            referencedRelation: "checkout_policy_acceptances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_payments_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_payments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_payments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_payments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_quotes: {
        Row: {
          amount_cents: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          note: string | null
          provider_user_id: string
          status: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          note?: string | null
          provider_user_id: string
          status?: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          note?: string | null
          provider_user_id?: string
          status?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_quotes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_quotes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_quotes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_referral_history: {
        Row: {
          action: string
          created_at: string
          from_user_id: string
          id: string
          reason: string | null
          to_user_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          from_user_id: string
          id?: string
          reason?: string | null
          to_user_id: string
          trip_id: string
        }
        Update: {
          action?: string
          created_at?: string
          from_user_id?: string
          id?: string
          reason?: string | null
          to_user_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_referral_history_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_referral_history_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_referral_history_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_schedule_legs: {
        Row: {
          booking_date: string | null
          booking_end: string | null
          booking_start: string | null
          completed_at: string | null
          completed_by: string | null
          driver_id: string | null
          end_time: string | null
          from_address: string | null
          from_city: string | null
          id: string
          leg_date: string
          leg_key: string
          payout_cents: number | null
          payout_kind: string | null
          payout_set_at: string | null
          payout_set_by: string | null
          payout_source: string | null
          performing_workspace_id: string | null
          referral_amount_cents: number | null
          referral_distribution_id: string | null
          retired_at: string | null
          review_reason: string | null
          route_signature: string | null
          sequence: number | null
          start_time: string | null
          status: string
          time_source: string
          to_address: string | null
          to_city: string | null
          trip_id: string
          updated_at: string
          updated_by: string | null
          vehicle_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          booking_date?: string | null
          booking_end?: string | null
          booking_start?: string | null
          completed_at?: string | null
          completed_by?: string | null
          driver_id?: string | null
          end_time?: string | null
          from_address?: string | null
          from_city?: string | null
          id?: string
          leg_date: string
          leg_key: string
          payout_cents?: number | null
          payout_kind?: string | null
          payout_set_at?: string | null
          payout_set_by?: string | null
          payout_source?: string | null
          performing_workspace_id?: string | null
          referral_amount_cents?: number | null
          referral_distribution_id?: string | null
          retired_at?: string | null
          review_reason?: string | null
          route_signature?: string | null
          sequence?: number | null
          start_time?: string | null
          status?: string
          time_source?: string
          to_address?: string | null
          to_city?: string | null
          trip_id: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
          workspace_id: string
        }
        Update: {
          booking_date?: string | null
          booking_end?: string | null
          booking_start?: string | null
          completed_at?: string | null
          completed_by?: string | null
          driver_id?: string | null
          end_time?: string | null
          from_address?: string | null
          from_city?: string | null
          id?: string
          leg_date?: string
          leg_key?: string
          payout_cents?: number | null
          payout_kind?: string | null
          payout_set_at?: string | null
          payout_set_by?: string | null
          payout_source?: string | null
          performing_workspace_id?: string | null
          referral_amount_cents?: number | null
          referral_distribution_id?: string | null
          retired_at?: string | null
          review_reason?: string | null
          route_signature?: string | null
          sequence?: number | null
          start_time?: string | null
          status?: string
          time_source?: string
          to_address?: string | null
          to_city?: string | null
          trip_id?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_schedule_legs_referral_distribution_id_fkey"
            columns: ["referral_distribution_id"]
            isOneToOne: false
            referencedRelation: "trip_distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_schedule_legs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_schedule_legs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_schedule_legs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_summary_logs: {
        Row: {
          created_at: string
          dropoff_arrival_at: string | null
          id: string
          incidents: string | null
          notes: string | null
          odometer_end: number | null
          odometer_start: number | null
          pickup_arrival_at: string | null
          provider_user_id: string
          total_miles: number | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dropoff_arrival_at?: string | null
          id?: string
          incidents?: string | null
          notes?: string | null
          odometer_end?: number | null
          odometer_start?: number | null
          pickup_arrival_at?: string | null
          provider_user_id: string
          total_miles?: number | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dropoff_arrival_at?: string | null
          id?: string
          incidents?: string | null
          notes?: string | null
          odometer_end?: number | null
          odometer_start?: number | null
          pickup_arrival_at?: string | null
          provider_user_id?: string
          total_miles?: number | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_summary_logs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "admin_fin_ledger"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "trip_summary_logs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_summary_logs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips_admin_metadata"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          actual_dropoff_at: string | null
          actual_miles: number | null
          actual_pickup_at: string | null
          additional_passengers: number
          additional_stops: NonNullable<Json>
          appointment_time: string | null
          assigned_to: string | null
          assignment_end_time: string | null
          authorization_number: string | null
          auto_assigned_at: string | null
          cancel_reason: string | null
          communication_timezone: string | null
          completed_at: string | null
          completed_by: string | null
          completion_attested: boolean
          completion_attested_at: string | null
          completion_attested_by: string | null
          completion_source: string | null
          contact_id: string | null
          contractor_assigned_workspace_id: string | null
          cost_breakdown: Json | null
          cost_total: number | null
          created_at: string
          created_by: string | null
          customer_driver_withheld: boolean | null
          delivery_hazmat: boolean
          delivery_item_description: string | null
          delivery_item_type:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_proof_url: string | null
          delivery_recipient_name: string | null
          delivery_recipient_phone: string | null
          delivery_rush: boolean
          delivery_signature_required: boolean
          delivery_temperature_sensitive: boolean
          delivery_weight_lbs: number | null
          diagnosis_code: string | null
          dispatch_zone_id: string | null
          display_id: string | null
          distance_miles: number | null
          driver_arrived_at: string | null
          driver_id: string | null
          dropoff_access_code: string | null
          dropoff_address: string
          dropoff_arrived_at: string | null
          dropoff_city: string
          dropoff_county: string | null
          dropoff_lat: number | null
          dropoff_lng: number | null
          dropoff_location_id: string | null
          dropoff_state: string | null
          dropoff_timezone: string | null
          dropoff_unit: string | null
          dropoff_zip: string | null
          duet_last_event: string | null
          duet_last_event_at: string | null
          duet_ride_id: string | null
          duet_synced_at: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          estimated_cost_cents: number | null
          estimated_dropoff_at: string | null
          estimated_duration_seconds: number | null
          estimated_duration_traffic_seconds: number | null
          estimated_miles: number | null
          estimated_pickup_at: string | null
          fin_completed_at: string | null
          fin_gross_cents: number
          fin_is_medicaid: boolean
          fin_locked_at: string | null
          fin_medicaid_funds_received_at: string | null
          fin_payer_kind: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payer_user_id: string | null
          fin_payment_source: string | null
          fin_payment_state: Database["public"]["Enums"]["fin_payment_state"]
          fin_payout_hold_until: string | null
          fin_payout_state: Database["public"]["Enums"]["fin_payout_state"]
          fin_platform_fee_bps: number
          fin_platform_fee_cents: number
          fin_provider_net_cents: number
          fin_referral_fee_bps: number
          fin_referral_fee_cents: number
          financial_locked_at: string | null
          has_passenger: boolean
          hipaa_ack_id: string | null
          id: string
          is_medicaid_patient: boolean
          leg_miles: number[] | null
          leg_miles_at: string | null
          leg_miles_key: string | null
          manually_completed_at: string | null
          manually_completed_by: string | null
          medicaid_number: string | null
          medicaid_plan: string | null
          medicaid_remit_received_at: string | null
          mileage: number | null
          mobility_notes: string | null
          needs_assistance_to_vehicle: boolean
          needs_surgery_signin: boolean
          needs_surgery_signout: boolean
          needs_wheelchair: boolean
          network_distribution_id: string | null
          network_provider_workspace_id: string | null
          network_status: string | null
          no_show_reason: string | null
          odometer_end: number | null
          odometer_start: number | null
          passenger_count: number | null
          patient_contact_driver_id: string | null
          patient_date_of_birth: string | null
          patient_driver_confirmed: boolean
          patient_driver_phone: string | null
          patient_driver_provider_confirmed: boolean
          patient_email: string | null
          patient_first_name: string
          patient_last_name: string
          patient_phone: string | null
          payer: string | null
          payer_id: string | null
          payer_kind: string | null
          payer_user_id: string | null
          payment_source: string | null
          payment_status: string
          payout_eligible_at: string | null
          payout_hold_reasons: string[]
          payout_is_medicaid: boolean
          payout_released_at: string | null
          payout_released_by: string | null
          payout_status: Database["public"]["Enums"]["trip_payout_status"]
          payout_transfer_id: string | null
          payout_validated_at: string | null
          payout_validated_by: string | null
          pickup_access_code: string | null
          pickup_address: string
          pickup_address_details: string | null
          pickup_city: string
          pickup_county: string | null
          pickup_date: string
          pickup_lat: number | null
          pickup_lng: number | null
          pickup_location_id: string | null
          pickup_state: string | null
          pickup_time: string
          pickup_timezone: string | null
          pickup_unit: string | null
          pickup_zip: string | null
          platform_fee_cents: number | null
          priority_offer_accepted_at: string | null
          priority_offer_created_at: string | null
          priority_offer_expires_at: string | null
          priority_offer_provider_id: string | null
          priority_offer_refused_at: string | null
          provider_payout_cents: number | null
          recurrence_end_date: string | null
          recurrence_exceptions: NonNullable<Json>
          recurrence_rule: string | null
          referral_decided_at: string | null
          referral_decline_reason: string | null
          referral_fee_cents: number
          referral_fee_source_user_id: string | null
          referral_sent_at: string | null
          referral_status: string | null
          referral_target_id: string | null
          region: string | null
          regional_evidence: Json | null
          regional_time_events: Json | null
          requested_wait_minutes: number | null
          reservation_state: string | null
          return_date: string | null
          return_dropoff_at: string | null
          return_dropoff_time: string | null
          return_pickup_at: string | null
          return_pickup_building: string | null
          return_pickup_doctor: string | null
          return_pickup_suite: string | null
          return_pickup_time: string | null
          ride_request_id: string | null
          round_trip: boolean
          route_computed_at: string | null
          route_polyline: string | null
          scheduled_start_time: string | null
          service_level: Database["public"]["Enums"]["service_level"] | null
          signature_name: string | null
          signature_relation: string | null
          signature_signed_at: string | null
          source: string
          special_instructions: string | null
          status: string
          transport_type: string | null
          trip_kind: Database["public"]["Enums"]["trip_kind"]
          trip_number: string | null
          unconfirmed_expires_at: string | null
          updated_at: string
          vehicle_id: string | null
          wait_minutes: number | null
          wheelchair_positions: number | null
          canonical_trip_legs: Json | null
          schedule_trip_workspace: string | null
          schedule_trip_zone: string | null
        }
        ComputedFields:
          | "canonical_trip_legs"
          | "schedule_trip_workspace"
          | "schedule_trip_zone"
        Insert: {
          actual_dropoff_at?: string | null
          actual_miles?: number | null
          actual_pickup_at?: string | null
          additional_passengers?: number
          additional_stops?: NonNullable<Json>
          appointment_time?: string | null
          assigned_to?: string | null
          assignment_end_time?: string | null
          authorization_number?: string | null
          auto_assigned_at?: string | null
          cancel_reason?: string | null
          communication_timezone?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completion_attested?: boolean
          completion_attested_at?: string | null
          completion_attested_by?: string | null
          completion_source?: string | null
          contact_id?: string | null
          contractor_assigned_workspace_id?: string | null
          cost_breakdown?: Json | null
          cost_total?: number | null
          created_at?: string
          created_by?: string | null
          customer_driver_withheld?: boolean | null
          delivery_hazmat?: boolean
          delivery_item_description?: string | null
          delivery_item_type?:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_proof_url?: string | null
          delivery_recipient_name?: string | null
          delivery_recipient_phone?: string | null
          delivery_rush?: boolean
          delivery_signature_required?: boolean
          delivery_temperature_sensitive?: boolean
          delivery_weight_lbs?: number | null
          diagnosis_code?: string | null
          dispatch_zone_id?: string | null
          display_id?: string | null
          distance_miles?: number | null
          driver_arrived_at?: string | null
          driver_id?: string | null
          dropoff_access_code?: string | null
          dropoff_address: string
          dropoff_arrived_at?: string | null
          dropoff_city: string
          dropoff_county?: string | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_location_id?: string | null
          dropoff_state?: string | null
          dropoff_timezone?: string | null
          dropoff_unit?: string | null
          dropoff_zip?: string | null
          duet_last_event?: string | null
          duet_last_event_at?: string | null
          duet_ride_id?: string | null
          duet_synced_at?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          estimated_cost_cents?: number | null
          estimated_dropoff_at?: string | null
          estimated_duration_seconds?: number | null
          estimated_duration_traffic_seconds?: number | null
          estimated_miles?: number | null
          estimated_pickup_at?: string | null
          fin_completed_at?: string | null
          fin_gross_cents?: number
          fin_is_medicaid?: boolean
          fin_locked_at?: string | null
          fin_medicaid_funds_received_at?: string | null
          fin_payer_kind?: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payer_user_id?: string | null
          fin_payment_source?: string | null
          fin_payment_state?: Database["public"]["Enums"]["fin_payment_state"]
          fin_payout_hold_until?: string | null
          fin_payout_state?: Database["public"]["Enums"]["fin_payout_state"]
          fin_platform_fee_bps?: number
          fin_platform_fee_cents?: number
          fin_provider_net_cents?: number
          fin_referral_fee_bps?: number
          fin_referral_fee_cents?: number
          financial_locked_at?: string | null
          has_passenger?: boolean
          hipaa_ack_id?: string | null
          id?: string
          is_medicaid_patient?: boolean
          leg_miles?: number[] | null
          leg_miles_at?: string | null
          leg_miles_key?: string | null
          manually_completed_at?: string | null
          manually_completed_by?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          medicaid_remit_received_at?: string | null
          mileage?: number | null
          mobility_notes?: string | null
          needs_assistance_to_vehicle?: boolean
          needs_surgery_signin?: boolean
          needs_surgery_signout?: boolean
          needs_wheelchair?: boolean
          network_distribution_id?: string | null
          network_provider_workspace_id?: string | null
          network_status?: string | null
          no_show_reason?: string | null
          odometer_end?: number | null
          odometer_start?: number | null
          passenger_count?: number | null
          patient_contact_driver_id?: string | null
          patient_date_of_birth?: string | null
          patient_driver_confirmed?: boolean
          patient_driver_phone?: string | null
          patient_driver_provider_confirmed?: boolean
          patient_email?: string | null
          patient_first_name: string
          patient_last_name: string
          patient_phone?: string | null
          payer?: string | null
          payer_id?: string | null
          payer_kind?: string | null
          payer_user_id?: string | null
          payment_source?: string | null
          payment_status?: string
          payout_eligible_at?: string | null
          payout_hold_reasons?: string[]
          payout_is_medicaid?: boolean
          payout_released_at?: string | null
          payout_released_by?: string | null
          payout_status?: Database["public"]["Enums"]["trip_payout_status"]
          payout_transfer_id?: string | null
          payout_validated_at?: string | null
          payout_validated_by?: string | null
          pickup_access_code?: string | null
          pickup_address: string
          pickup_address_details?: string | null
          pickup_city: string
          pickup_county?: string | null
          pickup_date: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_location_id?: string | null
          pickup_state?: string | null
          pickup_time: string
          pickup_timezone?: string | null
          pickup_unit?: string | null
          pickup_zip?: string | null
          platform_fee_cents?: number | null
          priority_offer_accepted_at?: string | null
          priority_offer_created_at?: string | null
          priority_offer_expires_at?: string | null
          priority_offer_provider_id?: string | null
          priority_offer_refused_at?: string | null
          provider_payout_cents?: number | null
          recurrence_end_date?: string | null
          recurrence_exceptions?: NonNullable<Json>
          recurrence_rule?: string | null
          referral_decided_at?: string | null
          referral_decline_reason?: string | null
          referral_fee_cents?: number
          referral_fee_source_user_id?: string | null
          referral_sent_at?: string | null
          referral_status?: string | null
          referral_target_id?: string | null
          region?: string | null
          regional_evidence?: Json | null
          regional_time_events?: Json | null
          requested_wait_minutes?: number | null
          reservation_state?: string | null
          return_date?: string | null
          return_dropoff_at?: string | null
          return_dropoff_time?: string | null
          return_pickup_at?: string | null
          return_pickup_building?: string | null
          return_pickup_doctor?: string | null
          return_pickup_suite?: string | null
          return_pickup_time?: string | null
          ride_request_id?: string | null
          round_trip?: boolean
          route_computed_at?: string | null
          route_polyline?: string | null
          scheduled_start_time?: string | null
          service_level?: Database["public"]["Enums"]["service_level"] | null
          signature_name?: string | null
          signature_relation?: string | null
          signature_signed_at?: string | null
          source?: string
          special_instructions?: string | null
          status?: string
          transport_type?: string | null
          trip_kind?: Database["public"]["Enums"]["trip_kind"]
          trip_number?: string | null
          unconfirmed_expires_at?: string | null
          updated_at?: string
          vehicle_id?: string | null
          wait_minutes?: number | null
          wheelchair_positions?: number | null
        }
        Update: {
          actual_dropoff_at?: string | null
          actual_miles?: number | null
          actual_pickup_at?: string | null
          additional_passengers?: number
          additional_stops?: NonNullable<Json>
          appointment_time?: string | null
          assigned_to?: string | null
          assignment_end_time?: string | null
          authorization_number?: string | null
          auto_assigned_at?: string | null
          cancel_reason?: string | null
          communication_timezone?: string | null
          completed_at?: string | null
          completed_by?: string | null
          completion_attested?: boolean
          completion_attested_at?: string | null
          completion_attested_by?: string | null
          completion_source?: string | null
          contact_id?: string | null
          contractor_assigned_workspace_id?: string | null
          cost_breakdown?: Json | null
          cost_total?: number | null
          created_at?: string
          created_by?: string | null
          customer_driver_withheld?: boolean | null
          delivery_hazmat?: boolean
          delivery_item_description?: string | null
          delivery_item_type?:
            | Database["public"]["Enums"]["delivery_item_type"]
            | null
          delivery_proof_url?: string | null
          delivery_recipient_name?: string | null
          delivery_recipient_phone?: string | null
          delivery_rush?: boolean
          delivery_signature_required?: boolean
          delivery_temperature_sensitive?: boolean
          delivery_weight_lbs?: number | null
          diagnosis_code?: string | null
          dispatch_zone_id?: string | null
          display_id?: string | null
          distance_miles?: number | null
          driver_arrived_at?: string | null
          driver_id?: string | null
          dropoff_access_code?: string | null
          dropoff_address?: string
          dropoff_arrived_at?: string | null
          dropoff_city?: string
          dropoff_county?: string | null
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_location_id?: string | null
          dropoff_state?: string | null
          dropoff_timezone?: string | null
          dropoff_unit?: string | null
          dropoff_zip?: string | null
          duet_last_event?: string | null
          duet_last_event_at?: string | null
          duet_ride_id?: string | null
          duet_synced_at?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          estimated_cost_cents?: number | null
          estimated_dropoff_at?: string | null
          estimated_duration_seconds?: number | null
          estimated_duration_traffic_seconds?: number | null
          estimated_miles?: number | null
          estimated_pickup_at?: string | null
          fin_completed_at?: string | null
          fin_gross_cents?: number
          fin_is_medicaid?: boolean
          fin_locked_at?: string | null
          fin_medicaid_funds_received_at?: string | null
          fin_payer_kind?: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payer_user_id?: string | null
          fin_payment_source?: string | null
          fin_payment_state?: Database["public"]["Enums"]["fin_payment_state"]
          fin_payout_hold_until?: string | null
          fin_payout_state?: Database["public"]["Enums"]["fin_payout_state"]
          fin_platform_fee_bps?: number
          fin_platform_fee_cents?: number
          fin_provider_net_cents?: number
          fin_referral_fee_bps?: number
          fin_referral_fee_cents?: number
          financial_locked_at?: string | null
          has_passenger?: boolean
          hipaa_ack_id?: string | null
          id?: string
          is_medicaid_patient?: boolean
          leg_miles?: number[] | null
          leg_miles_at?: string | null
          leg_miles_key?: string | null
          manually_completed_at?: string | null
          manually_completed_by?: string | null
          medicaid_number?: string | null
          medicaid_plan?: string | null
          medicaid_remit_received_at?: string | null
          mileage?: number | null
          mobility_notes?: string | null
          needs_assistance_to_vehicle?: boolean
          needs_surgery_signin?: boolean
          needs_surgery_signout?: boolean
          needs_wheelchair?: boolean
          network_distribution_id?: string | null
          network_provider_workspace_id?: string | null
          network_status?: string | null
          no_show_reason?: string | null
          odometer_end?: number | null
          odometer_start?: number | null
          passenger_count?: number | null
          patient_contact_driver_id?: string | null
          patient_date_of_birth?: string | null
          patient_driver_confirmed?: boolean
          patient_driver_phone?: string | null
          patient_driver_provider_confirmed?: boolean
          patient_email?: string | null
          patient_first_name?: string
          patient_last_name?: string
          patient_phone?: string | null
          payer?: string | null
          payer_id?: string | null
          payer_kind?: string | null
          payer_user_id?: string | null
          payment_source?: string | null
          payment_status?: string
          payout_eligible_at?: string | null
          payout_hold_reasons?: string[]
          payout_is_medicaid?: boolean
          payout_released_at?: string | null
          payout_released_by?: string | null
          payout_status?: Database["public"]["Enums"]["trip_payout_status"]
          payout_transfer_id?: string | null
          payout_validated_at?: string | null
          payout_validated_by?: string | null
          pickup_access_code?: string | null
          pickup_address?: string
          pickup_address_details?: string | null
          pickup_city?: string
          pickup_county?: string | null
          pickup_date?: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_location_id?: string | null
          pickup_state?: string | null
          pickup_time?: string
          pickup_timezone?: string | null
          pickup_unit?: string | null
          pickup_zip?: string | null
          platform_fee_cents?: number | null
          priority_offer_accepted_at?: string | null
          priority_offer_created_at?: string | null
          priority_offer_expires_at?: string | null
          priority_offer_provider_id?: string | null
          priority_offer_refused_at?: string | null
          provider_payout_cents?: number | null
          recurrence_end_date?: string | null
          recurrence_exceptions?: NonNullable<Json>
          recurrence_rule?: string | null
          referral_decided_at?: string | null
          referral_decline_reason?: string | null
          referral_fee_cents?: number
          referral_fee_source_user_id?: string | null
          referral_sent_at?: string | null
          referral_status?: string | null
          referral_target_id?: string | null
          region?: string | null
          regional_evidence?: Json | null
          regional_time_events?: Json | null
          requested_wait_minutes?: number | null
          reservation_state?: string | null
          return_date?: string | null
          return_dropoff_at?: string | null
          return_dropoff_time?: string | null
          return_pickup_at?: string | null
          return_pickup_building?: string | null
          return_pickup_doctor?: string | null
          return_pickup_suite?: string | null
          return_pickup_time?: string | null
          ride_request_id?: string | null
          round_trip?: boolean
          route_computed_at?: string | null
          route_polyline?: string | null
          scheduled_start_time?: string | null
          service_level?: Database["public"]["Enums"]["service_level"] | null
          signature_name?: string | null
          signature_relation?: string | null
          signature_signed_at?: string | null
          source?: string
          special_instructions?: string | null
          status?: string
          transport_type?: string | null
          trip_kind?: Database["public"]["Enums"]["trip_kind"]
          trip_number?: string | null
          unconfirmed_expires_at?: string | null
          updated_at?: string
          vehicle_id?: string | null
          wait_minutes?: number | null
          wheelchair_positions?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "provider_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_contractor_assigned_workspace_id_fkey"
            columns: ["contractor_assigned_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_dispatch_zone_id_fkey"
            columns: ["dispatch_zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_dispatch_zone_id_fkey"
            columns: ["dispatch_zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_dropoff_location_id_fkey"
            columns: ["dropoff_location_id"]
            isOneToOne: false
            referencedRelation: "saved_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_hipaa_ack_id_fkey"
            columns: ["hipaa_ack_id"]
            isOneToOne: false
            referencedRelation: "hipaa_acknowledgments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_network_provider_workspace_id_fkey"
            columns: ["network_provider_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_patient_contact_driver_id_fkey"
            columns: ["patient_contact_driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "saved_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_ride_request_id_fkey"
            columns: ["ride_request_id"]
            isOneToOne: false
            referencedRelation: "ride_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      upload_originals: {
        Row: {
          byte_size: number
          created_at: string
          deleted_at: string | null
          expires_at: string
          id: string
          import_job_id: string | null
          source_hash: string
          source_type: string
          storage_path: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          created_at?: string
          deleted_at?: string | null
          expires_at?: string
          id?: string
          import_job_id?: string | null
          source_hash: string
          source_type: string
          storage_path: string
          user_id: string
          workspace_id: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          deleted_at?: string | null
          expires_at?: string
          id?: string
          import_job_id?: string | null
          source_hash?: string
          source_type?: string
          storage_path?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upload_originals_import_job_id_fkey"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "csv_import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_portal_preferences: {
        Row: {
          default_payer_id: string | null
          default_payment_method_id: string | null
          detail_columns: number[] | null
          high_contrast: boolean
          history_columns: Json | null
          home_state: string | null
          interface_density: string
          page_after_sign_in: string | null
          pay_by_invoice: boolean
          schedule_clock: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          default_payer_id?: string | null
          default_payment_method_id?: string | null
          detail_columns?: number[] | null
          high_contrast?: boolean
          history_columns?: Json | null
          home_state?: string | null
          interface_density?: string
          page_after_sign_in?: string | null
          pay_by_invoice?: boolean
          schedule_clock?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          default_payer_id?: string | null
          default_payment_method_id?: string | null
          detail_columns?: number[] | null
          high_contrast?: boolean
          history_columns?: Json | null
          home_state?: string | null
          interface_density?: string
          page_after_sign_in?: string | null
          pay_by_invoice?: boolean
          schedule_clock?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_portal_preferences_default_payer_id_fkey"
            columns: ["default_payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_portal_preferences_default_payment_method_id_fkey"
            columns: ["default_payment_method_id"]
            isOneToOne: false
            referencedRelation: "saved_payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          created_at: string
          deleted_at: string | null
          display_name: string
          first_name: string | null
          is_test_account: boolean
          last_name: string | null
          legacy_review_needed: boolean
          mfn_id: string | null
          notification_preferences: NonNullable<Json>
          onboarding_completed_at: string | null
          onboarding_policy_accepted_at: string | null
          onboarding_policy_version: string | null
          onboarding_step: number | null
          phone: string | null
          regional_profile: Json | null
          status: Database["public"]["Enums"]["profile_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          display_name?: string
          first_name?: string | null
          is_test_account?: boolean
          last_name?: string | null
          legacy_review_needed?: boolean
          mfn_id?: string | null
          notification_preferences?: NonNullable<Json>
          onboarding_completed_at?: string | null
          onboarding_policy_accepted_at?: string | null
          onboarding_policy_version?: string | null
          onboarding_step?: number | null
          phone?: string | null
          regional_profile?: Json | null
          status?: Database["public"]["Enums"]["profile_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          display_name?: string
          first_name?: string | null
          is_test_account?: boolean
          last_name?: string | null
          legacy_review_needed?: boolean
          mfn_id?: string | null
          notification_preferences?: NonNullable<Json>
          onboarding_completed_at?: string | null
          onboarding_policy_accepted_at?: string | null
          onboarding_policy_version?: string | null
          onboarding_step?: number | null
          phone?: string | null
          regional_profile?: Json | null
          status?: Database["public"]["Enums"]["profile_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      vehicle_media: {
        Row: {
          content_type: string
          created_at: string
          file_name: string
          id: string
          slot: string
          storage_path: string
          updated_at: string | null
          uploaded_by: string
          vehicle_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          file_name: string
          id?: string
          slot: string
          storage_path: string
          updated_at?: string | null
          uploaded_by?: string
          vehicle_id: string
          workspace_id: string
        }
        Update: {
          content_type?: string
          created_at?: string
          file_name?: string
          id?: string
          slot?: string
          storage_path?: string
          updated_at?: string | null
          uploaded_by?: string
          vehicle_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_media_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_private_identifiers: {
        Row: {
          vehicle_id: string
          vin: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          vehicle_id: string
          vin: string
          workspace_id: string
        }
        Update: {
          vehicle_id?: string
          vin?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_private_identifiers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          accessibility_equipment: string | null
          assigned_driver_id: string | null
          capacity: number
          created_at: string
          created_by: string | null
          creator_mfn_id: string | null
          evidence_status: string
          id: string
          insurance_credential_id: string | null
          insurance_doc_path: string | null
          insurance_expiry: string | null
          make: string | null
          model: string | null
          model_year: number | null
          name: string
          notes: string | null
          operating_timezone: string | null
          operation_type: string
          owner_id: string
          plate: string | null
          regional_service_areas: Json | null
          registration_doc_path: string | null
          registration_expiry: string | null
          service_capabilities: string[]
          service_cities: string[]
          service_counties: string[]
          service_features: string[]
          service_regions: string[]
          service_states: string[] | null
          service_zips: string[]
          status: string
          travel_radius_miles: number | null
          updated_at: string
          vehicle_category: string | null
          vehicle_type: string
          vin: string | null
          wheelchair_capacity: number | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          accessibility_equipment?: string | null
          assigned_driver_id?: string | null
          capacity?: number
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          evidence_status?: string
          id?: string
          insurance_credential_id?: string | null
          insurance_doc_path?: string | null
          insurance_expiry?: string | null
          make?: string | null
          model?: string | null
          model_year?: number | null
          name: string
          notes?: string | null
          operating_timezone?: string | null
          operation_type?: string
          owner_id: string
          plate?: string | null
          regional_service_areas?: Json | null
          registration_doc_path?: string | null
          registration_expiry?: string | null
          service_capabilities?: string[]
          service_cities?: string[]
          service_counties?: string[]
          service_features?: string[]
          service_regions?: string[]
          service_states?: string[] | null
          service_zips?: string[]
          status?: string
          travel_radius_miles?: number | null
          updated_at?: string
          vehicle_category?: string | null
          vehicle_type?: string
          vin?: string | null
          wheelchair_capacity?: number | null
          workspace_id?: string | null
        }
        Update: {
          accessibility_equipment?: string | null
          assigned_driver_id?: string | null
          capacity?: number
          created_at?: string
          created_by?: string | null
          creator_mfn_id?: string | null
          evidence_status?: string
          id?: string
          insurance_credential_id?: string | null
          insurance_doc_path?: string | null
          insurance_expiry?: string | null
          make?: string | null
          model?: string | null
          model_year?: number | null
          name?: string
          notes?: string | null
          operating_timezone?: string | null
          operation_type?: string
          owner_id?: string
          plate?: string | null
          regional_service_areas?: Json | null
          registration_doc_path?: string | null
          registration_expiry?: string | null
          service_capabilities?: string[]
          service_cities?: string[]
          service_counties?: string[]
          service_features?: string[]
          service_regions?: string[]
          service_states?: string[] | null
          service_zips?: string[]
          status?: string
          travel_radius_miles?: number | null
          updated_at?: string
          vehicle_category?: string | null
          vehicle_type?: string
          vin?: string | null
          wheelchair_capacity?: number | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_assigned_driver_id_fkey"
            columns: ["assigned_driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_insurance_credential_id_fkey"
            columns: ["insurance_credential_id"]
            isOneToOne: false
            referencedRelation: "provider_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          event_type: string
          id: string
          last_attempted_at: string | null
          last_response_body: string | null
          last_response_status: number | null
          payload: NonNullable<Json>
          platform_endpoint_id: string | null
          provider_endpoint_id: string | null
          provider_user_id: string | null
          scope: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          event_type: string
          id?: string
          last_attempted_at?: string | null
          last_response_body?: string | null
          last_response_status?: number | null
          payload?: NonNullable<Json>
          platform_endpoint_id?: string | null
          provider_endpoint_id?: string | null
          provider_user_id?: string | null
          scope: string
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          event_type?: string
          id?: string
          last_attempted_at?: string | null
          last_response_body?: string | null
          last_response_status?: number | null
          payload?: NonNullable<Json>
          platform_endpoint_id?: string | null
          provider_endpoint_id?: string | null
          provider_user_id?: string | null
          scope?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_platform_endpoint_id_fkey"
            columns: ["platform_endpoint_id"]
            isOneToOne: false
            referencedRelation: "platform_webhook_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_provider_endpoint_id_fkey"
            columns: ["provider_endpoint_id"]
            isOneToOne: false
            referencedRelation: "provider_webhook_endpoints"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_classification_log: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_type: string | null
          old_type: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_type?: string | null
          old_type?: string | null
          workspace_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_type?: string | null
          old_type?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_classification_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_conversations: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by_user_id: string
          creation_source: string
          id: string
          is_test: boolean
          last_message_at: string | null
          updated_at: string
          workspace_a_id: string
          workspace_b_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by_user_id: string
          creation_source: string
          id?: string
          is_test?: boolean
          last_message_at?: string | null
          updated_at?: string
          workspace_a_id: string
          workspace_b_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by_user_id?: string
          creation_source?: string
          id?: string
          is_test?: boolean
          last_message_at?: string | null
          updated_at?: string
          workspace_a_id?: string
          workspace_b_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_conversations_workspace_a_id_fkey"
            columns: ["workspace_a_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_conversations_workspace_b_id_fkey"
            columns: ["workspace_b_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          can_create_requests: boolean
          can_manage_trips: boolean
          can_message_for_workspace: boolean
          can_view_workspace_requests: boolean
          created_at: string
          id: string
          is_contractor: boolean
          record_permissions: NonNullable<Json>
          removed_at: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          can_create_requests?: boolean
          can_manage_trips?: boolean
          can_message_for_workspace?: boolean
          can_view_workspace_requests?: boolean
          created_at?: string
          id?: string
          is_contractor?: boolean
          record_permissions?: NonNullable<Json>
          removed_at?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          can_create_requests?: boolean
          can_manage_trips?: boolean
          can_message_for_workspace?: boolean
          can_view_workspace_requests?: boolean
          created_at?: string
          id?: string
          is_contractor?: boolean
          record_permissions?: NonNullable<Json>
          removed_at?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          is_test: boolean
          read_at: string | null
          recipient_workspace_id: string
          sender_workspace_id: string
          sent_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          is_test?: boolean
          read_at?: string | null
          recipient_workspace_id: string
          sender_workspace_id: string
          sent_by_user_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_test?: boolean
          read_at?: string | null
          recipient_workspace_id?: string
          sender_workspace_id?: string
          sent_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "workspace_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_messages_recipient_workspace_id_fkey"
            columns: ["recipient_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_messages_sender_workspace_id_fkey"
            columns: ["sender_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_notes: {
        Row: {
          archived_at: string | null
          body: string
          created_at: string
          created_by: string
          creator_mfn_id: string | null
          id: string
          title: string
          updated_at: string
          visibility: string
          workspace_id: string
          workspace_mfn_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          body?: string
          created_at?: string
          created_by?: string
          creator_mfn_id?: string | null
          id?: string
          title?: string
          updated_at?: string
          visibility?: string
          workspace_id: string
          workspace_mfn_id?: string | null
        }
        Update: {
          archived_at?: string | null
          body?: string
          created_at?: string
          created_by?: string
          creator_mfn_id?: string | null
          id?: string
          title?: string
          updated_at?: string
          visibility?: string
          workspace_id?: string
          workspace_mfn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_notes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_record_shares: {
        Row: {
          access_level: string
          created_at: string
          created_by: string
          id: string
          record_id: string
          record_kind: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          created_at?: string
          created_by: string
          id?: string
          record_id: string
          record_kind: string
          user_id: string
          workspace_id: string
        }
        Update: {
          access_level?: string
          created_at?: string
          created_by?: string
          id?: string
          record_id?: string
          record_kind?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_record_shares_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          account_type: Database["public"]["Enums"]["workspace_type"]
          account_verification_evidence: Json | null
          automatic_verification_level: string | null
          business_address: string | null
          business_phone: string | null
          contractor_intake_progress: Json | null
          created_at: string
          created_by: string
          dispatch_phone: string | null
          display_name: string
          driver_assignment_email_enabled: boolean
          driver_assignment_sms_enabled: boolean
          id: string
          is_test_account: boolean
          legacy_backfilled: boolean
          legal_business_name: string | null
          mailing_address: string | null
          mfn_id: string | null
          operating_hours: string | null
          organization_type: string
          pickup_delay_minutes: number | null
          provider_service_roles: string[]
          provider_subtype: string
          provider_subtype_selected_at: string | null
          provider_verified: boolean
          regional_profile: Json | null
          status: Database["public"]["Enums"]["workspace_status"]
          updated_at: string
          verification_paused_reason: string | null
          verification_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_type: Database["public"]["Enums"]["workspace_type"]
          account_verification_evidence?: Json | null
          automatic_verification_level?: string | null
          business_address?: string | null
          business_phone?: string | null
          contractor_intake_progress?: Json | null
          created_at?: string
          created_by: string
          dispatch_phone?: string | null
          display_name: string
          driver_assignment_email_enabled?: boolean
          driver_assignment_sms_enabled?: boolean
          id?: string
          is_test_account?: boolean
          legacy_backfilled?: boolean
          legal_business_name?: string | null
          mailing_address?: string | null
          mfn_id?: string | null
          operating_hours?: string | null
          organization_type?: string
          pickup_delay_minutes?: number | null
          provider_service_roles?: string[]
          provider_subtype?: string
          provider_subtype_selected_at?: string | null
          provider_verified?: boolean
          regional_profile?: Json | null
          status?: Database["public"]["Enums"]["workspace_status"]
          updated_at?: string
          verification_paused_reason?: string | null
          verification_updated_at?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["workspace_type"]
          account_verification_evidence?: Json | null
          automatic_verification_level?: string | null
          business_address?: string | null
          business_phone?: string | null
          contractor_intake_progress?: Json | null
          created_at?: string
          created_by?: string
          dispatch_phone?: string | null
          display_name?: string
          driver_assignment_email_enabled?: boolean
          driver_assignment_sms_enabled?: boolean
          id?: string
          is_test_account?: boolean
          legacy_backfilled?: boolean
          legal_business_name?: string | null
          mailing_address?: string | null
          mfn_id?: string | null
          operating_hours?: string | null
          organization_type?: string
          pickup_delay_minutes?: number | null
          provider_service_roles?: string[]
          provider_subtype?: string
          provider_subtype_selected_at?: string | null
          provider_verified?: boolean
          regional_profile?: Json | null
          status?: Database["public"]["Enums"]["workspace_status"]
          updated_at?: string
          verification_paused_reason?: string | null
          verification_updated_at?: string | null
        }
        Relationships: []
      }
      zone_manager_assignments: {
        Row: {
          created_at: string
          id: string
          user_id: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
          zone_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "zone_manager_assignments_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "dispatch_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zone_manager_assignments_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zone_pricing_averages"
            referencedColumns: ["zone_id"]
          },
        ]
      }
    }
    Views: {
      admin_fin_cron_status: {
        Row: {
          errors_24h: number | null
          job_name: string | null
          last_ended_at: string | null
          last_error: string | null
          last_failed: number | null
          last_ok: boolean | null
          last_processed: number | null
          last_run_at: string | null
          last_success_at: string | null
          last_triggered_by: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_fin_ledger: {
        Row: {
          created_at: string | null
          fin_gross_cents: number | null
          fin_is_medicaid: boolean | null
          fin_medicaid_funds_received_at: string | null
          fin_payer_kind: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payment_source: string | null
          fin_payment_state:
            | Database["public"]["Enums"]["fin_payment_state"]
            | null
          fin_payout_hold_until: string | null
          fin_payout_state:
            | Database["public"]["Enums"]["fin_payout_state"]
            | null
          fin_platform_fee_cents: number | null
          fin_provider_net_cents: number | null
          fin_referral_fee_cents: number | null
          provider_user_id: string | null
          trip_id: string | null
          trip_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fin_gross_cents?: number | null
          fin_is_medicaid?: boolean | null
          fin_medicaid_funds_received_at?: string | null
          fin_payer_kind?: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payment_source?: string | null
          fin_payment_state?:
            | Database["public"]["Enums"]["fin_payment_state"]
            | null
          fin_payout_hold_until?: string | null
          fin_payout_state?:
            | Database["public"]["Enums"]["fin_payout_state"]
            | null
          fin_platform_fee_cents?: number | null
          fin_provider_net_cents?: number | null
          fin_referral_fee_cents?: number | null
          provider_user_id?: string | null
          trip_id?: string | null
          trip_status?: string | null
        }
        Update: {
          created_at?: string | null
          fin_gross_cents?: number | null
          fin_is_medicaid?: boolean | null
          fin_medicaid_funds_received_at?: string | null
          fin_payer_kind?: Database["public"]["Enums"]["fin_payer_kind"] | null
          fin_payment_source?: string | null
          fin_payment_state?:
            | Database["public"]["Enums"]["fin_payment_state"]
            | null
          fin_payout_hold_until?: string | null
          fin_payout_state?:
            | Database["public"]["Enums"]["fin_payout_state"]
            | null
          fin_platform_fee_cents?: number | null
          fin_provider_net_cents?: number | null
          fin_referral_fee_cents?: number | null
          provider_user_id?: string | null
          trip_id?: string | null
          trip_status?: string | null
        }
        Relationships: []
      }
      expiring_provider_credentials: {
        Row: {
          company_name: string | null
          days_until_expiry: number | null
          expires_at: string | null
          kind: string | null
          label: string | null
          provider_display_id: string | null
          provider_user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      member_directory: {
        Row: {
          city: string | null
          company_name: string | null
          display_id: string | null
          first_name: string | null
          last_name: string | null
          membership_status: string | null
          membership_tier: Database["public"]["Enums"]["membership_tier"] | null
          preferred_zip_codes: string[] | null
          region: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          company_name?: string | null
          display_id?: string | null
          first_name?: string | null
          last_name?: string | null
          membership_status?: string | null
          membership_tier?:
            | Database["public"]["Enums"]["membership_tier"]
            | null
          preferred_zip_codes?: string[] | null
          region?: string | null
          user_id?: string | null
        }
        Update: {
          city?: string | null
          company_name?: string | null
          display_id?: string | null
          first_name?: string | null
          last_name?: string | null
          membership_status?: string | null
          membership_tier?:
            | Database["public"]["Enums"]["membership_tier"]
            | null
          preferred_zip_codes?: string[] | null
          region?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      patient_last_provider: {
        Row: {
          dob_key: string | null
          first_key: string | null
          last_key: string | null
          last_trip_at: string | null
          provider_user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      provider_rating_summary: {
        Row: {
          avg_cleanliness: number | null
          avg_completed_pickup: number | null
          avg_on_time_arrival: number | null
          avg_on_time_pickup: number | null
          avg_overall: number | null
          avg_professionalism: number | null
          provider_id: string | null
          ratings_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      regional_state_foundations: {
        Row: {
          availability: string | null
          country: string | null
          state_code: string | null
          state_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      trips_admin_metadata: {
        Row: {
          assigned_to: string | null
          cost_total: number | null
          created_at: string | null
          created_by: string | null
          dropoff_city: string | null
          dropoff_zip: string | null
          hipaa_ack_id: string | null
          id: string | null
          payer: string | null
          pickup_city: string | null
          pickup_date: string | null
          pickup_time: string | null
          pickup_zip: string | null
          region: string | null
          round_trip: boolean | null
          source: string | null
          status: string | null
          transport_type: string | null
          trip_number: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          cost_total?: number | null
          created_at?: string | null
          created_by?: string | null
          dropoff_city?: string | null
          dropoff_zip?: string | null
          hipaa_ack_id?: string | null
          id?: string | null
          payer?: string | null
          pickup_city?: string | null
          pickup_date?: string | null
          pickup_time?: string | null
          pickup_zip?: string | null
          region?: string | null
          round_trip?: boolean | null
          source?: string | null
          status?: string | null
          transport_type?: string | null
          trip_number?: string | null
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          cost_total?: number | null
          created_at?: string | null
          created_by?: string | null
          dropoff_city?: string | null
          dropoff_zip?: string | null
          hipaa_ack_id?: string | null
          id?: string | null
          payer?: string | null
          pickup_city?: string | null
          pickup_date?: string | null
          pickup_time?: string | null
          pickup_zip?: string | null
          region?: string | null
          round_trip?: boolean | null
          source?: string | null
          status?: string | null
          transport_type?: string | null
          trip_number?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_hipaa_ack_id_fkey"
            columns: ["hipaa_ack_id"]
            isOneToOne: false
            referencedRelation: "hipaa_acknowledgments"
            referencedColumns: ["id"]
          },
        ]
      }
      zone_pricing_averages: {
        Row: {
          avg_base_pickup: number | null
          avg_minimum_fare: number | null
          avg_per_mile: number | null
          avg_stretcher_addon: number | null
          avg_wait_per_min: number | null
          avg_wheelchair_addon: number | null
          last_updated_at: string | null
          provider_count: number | null
          zone_code: string | null
          zone_id: string | null
          zone_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _fin_log_admin: {
        Args: {
          _action: string
          _amount_cents: number
          _metadata?: Json
          _provider: string
          _reason: string
          _trip_id: string
        }
        Returns: undefined
      }
      accept_driver_invitation: { Args: { _link: string }; Returns: Json }
      accept_facility_quote: { Args: { _proposal: string }; Returns: string }
      accept_trip: { Args: { _trip_id: string }; Returns: undefined }
      account_profile_evidence: { Args: { _ws: string }; Returns: Json }
      admin_account_conversation_access: {
        Args: { _thread: string; _write?: boolean }
        Returns: boolean
      }
      admin_can: {
        Args: { _level: string; _section: string }
        Returns: boolean
      }
      admin_can_account: { Args: { _workspace_id: string }; Returns: boolean }
      admin_extend_unconfirmed_reservation: {
        Args: { _days?: number; _trip_id: string }
        Returns: string
      }
      admin_finalize_user_removal: {
        Args: { _mode: string; _reason: string; _user: string }
        Returns: undefined
      }
      admin_grant_free_membership: {
        Args: { _user_id: string }
        Returns: undefined
      }
      admin_message_person: {
        Args: { _body: string; _user: string; _workspace: string }
        Returns: string
      }
      admin_pause_provider_badge: {
        Args: {
          _category: string
          _confirmed: boolean
          _reason: string
          _workspace: string
        }
        Returns: undefined
      }
      admin_payout_account_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          charges_enabled: boolean
          details_submitted: boolean
          environment: string
          identity_ready: boolean
          payouts_enabled: boolean
          status: string
          workspace_id: string
        }[]
      }
      admin_person_scope_ok: { Args: { _user: string }; Returns: boolean }
      admin_request_action: {
        Args: {
          _action: string
          _patch?: Json
          _reason?: string
          _request: string
        }
        Returns: string
      }
      admin_set_membership: {
        Args: {
          _status?: string
          _tier: Database["public"]["Enums"]["membership_tier"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_set_person_active: {
        Args: { _active: boolean; _reason: string; _user: string }
        Returns: boolean
      }
      admin_update_person: {
        Args: {
          _city: string
          _first: string
          _last: string
          _phone: string
          _postal: string
          _reason: string
          _user: string
        }
        Returns: boolean
      }
      admin_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      admin_user_removal_plan: { Args: { _user: string }; Returns: Json }
      apply_referral_legs: {
        Args: { _amount: number; _d: string; _trip: string; _ws: string }
        Returns: undefined
      }
      apply_verified_invoice_payment: {
        Args: {
          _account: string
          _amount: number
          _currency: string
          _env: string
          _event: string
          _intent: string
          _payment: string
          _status: string
        }
        Returns: boolean
      }
      approve_membership_transition: {
        Args: { _id: string }
        Returns: undefined
      }
      assign_schedule_leg: {
        Args: {
          _date: string
          _driver: string
          _end: string
          _leg: string
          _start: string
          _trip: string
          _vehicle: string
        }
        Returns: Json
      }
      assign_trip_resources: {
        Args: {
          _driver: string
          _end?: string
          _time: string
          _trip: string
          _vehicle: string
        }
        Returns: undefined
      }
      audit_email_change_failure: {
        Args: { _expired?: boolean; _user: string }
        Returns: undefined
      }
      authorized_trip_record: {
        Args: { _actor: string; _id: string; _kind: string; _ws: string }
        Returns: boolean
      }
      auto_assign_trip: { Args: { _trip_id: string }; Returns: string }
      bind_provider_payout_account: {
        Args: {
          _account: string
          _environment: string
          _user: string
          _workspace: string
        }
        Returns: string
      }
      business_record_access: {
        Args: { _id: string; _kind: string; _level: string; _ws: string }
        Returns: boolean
      }
      business_vehicle_service_eligible: {
        Args: {
          _service: string
          _v: Omit<
            Database["public"]["Tables"]["vehicles"]["Row"],
            Database["public"]["Tables"]["vehicles"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      can_access_workspace_messages: { Args: { ws: string }; Returns: boolean }
      can_create_workspace_requests: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      can_manage_account_connections: {
        Args: { _ws: string }
        Returns: boolean
      }
      can_manage_driver_folder: { Args: { _folder: string }; Returns: boolean }
      can_manage_provider_customer_pricing: {
        Args: { _workspace: string }
        Returns: boolean
      }
      can_manage_provider_profile: { Args: { _ws: string }; Returns: boolean }
      can_manage_workspace_requests: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      can_message: { Args: { _a: string; _b: string }; Returns: boolean }
      can_send_trips: { Args: { _user_id: string }; Returns: boolean }
      can_view_trip_via_workspace: {
        Args: { _ride_request_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_workspace_requests: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      cancel_communication_preparation: {
        Args: { _id: string }
        Returns: undefined
      }
      canonical_trip_legs: {
        Args: {
          t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      change_provider_subtype: {
        Args: { _confirmed: boolean; _subtype: string; _ws: string }
        Returns: undefined
      }
      claim_provider_invitation: {
        Args: {
          _action: string
          _email: string
          _hash: string
          _id: string
          _type: string
          _ws: string
        }
        Returns: Json
      }
      claim_schedule_notice_channel: {
        Args: { _event: string; _key: string }
        Returns: boolean
      }
      complete_account_setup: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      complete_schedule_leg: { Args: { _leg: string }; Returns: Json }
      compute_ride_reservation_state: {
        Args: {
          _assigned_provider_id: string
          _cancel_reason: string
          _payment_status: string
          _reference_at: string
          _scheduled_at: string
          _status: string
        }
        Returns: string
      }
      compute_trip_reservation_state: {
        Args: {
          _assigned_to: string
          _cancel_reason: string
          _completed_at: string
          _no_show_reason: string
          _payment_status: string
          _scheduled_at: string
          _status: string
        }
        Returns: string
      }
      confirm_onboarding_policy: {
        Args: { _confirmed: boolean; _version: string }
        Returns: undefined
      }
      confirm_pilot_geography: {
        Args: { _county: string; _distribution: string; _reason: string }
        Returns: undefined
      }
      confirm_schedule_batch: {
        Args: { _date: string; _items: Json; _key: string; _workspace: string }
        Returns: undefined
      }
      confirm_schedule_email_preview: {
        Args: { _drivers: string[]; _end: string; _start: string }
        Returns: string
      }
      connection_sharing_view: { Args: { _ws: string }; Returns: Json }
      contractor_admin_configuration: {
        Args: { _action: string; _details: Json }
        Returns: undefined
      }
      contractor_assign_trip: {
        Args: { _contractor: string; _trip: string }
        Returns: undefined
      }
      contractor_assignment_options: { Args: { _trip: string }; Returns: Json }
      contractor_configure_mapping: {
        Args: { _environment: string; _price: string }
        Returns: undefined
      }
      contractor_connected: {
        Args: { _business: string; _contractor: string }
        Returns: boolean
      }
      contractor_documented_hold: {
        Args: { _hold: boolean; _reason: string; _ws: string }
        Returns: undefined
      }
      contractor_eligibility: { Args: { _ws: string }; Returns: Json }
      contractor_evidence_access: { Args: { _ws: string }; Returns: boolean }
      contractor_evidence_summary: { Args: { _ws: string }; Returns: Json }
      contractor_hold_scope: { Args: { _ws: string }; Returns: boolean }
      contractor_network_directory: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      contractor_relationship_action: {
        Args: { _action: string; _id?: string; _target: string; _ws: string }
        Returns: string
      }
      contractor_requirement_save: {
        Args: {
          _ack?: boolean
          _credential?: string
          _expires?: string
          _req: string
          _ws: string
        }
        Returns: undefined
      }
      contractor_save_progress: {
        Args: { _reviewed: number; _step: number; _ws: string }
        Returns: undefined
      }
      contractor_set_listing: {
        Args: {
          _looking: boolean
          _seeking: boolean
          _visible: boolean
          _ws: string
        }
        Returns: undefined
      }
      current_offer_revision: {
        Args: { _expires: string; _revision: number; _status: string }
        Returns: number
      }
      customer_quote_fingerprint: { Args: { _form: Json }; Returns: string }
      customer_selected_request_export: {
        Args: { _format: string; _ids: string[] }
        Returns: Json
      }
      deactivate_account_connection: {
        Args: { _confirmed: boolean; _id: string; _ws: string }
        Returns: undefined
      }
      decide_trip_quote: {
        Args: { _approve: boolean; _decision_note?: string; _quote_id: string }
        Returns: undefined
      }
      decline_trip: {
        Args: { _reason?: string; _trip_id: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      directed_offer_access: { Args: { _offer: string }; Returns: boolean }
      directed_partner_current: {
        Args: { _distribution: string }
        Returns: boolean
      }
      dispatch_county_stats: {
        Args: { _region_id?: string }
        Returns: {
          active_trips: number
          code: string
          county_id: string
          facilities: number
          name: string
          patients: number
          providers: number
          region_code: string
          region_id: string
          zip_count: number
        }[]
      }
      dispatch_zone_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_trips: number
          code: string
          facilities: number
          managers: Json
          name: string
          patients: number
          providers: number
          sort_order: number
          zip_count: number
          zone_id: string
        }[]
      }
      driver_conversation_messages: {
        Args: { _conversation: string }
        Returns: {
          body: string
          created_at: string
          id: string
          sender_kind: string
          sender_name: string
        }[]
      }
      driver_conversation_side: {
        Args: { _conversation: string }
        Returns: string
      }
      driver_messaging_inbox: {
        Args: { _ws?: string }
        Returns: {
          can_send: boolean
          category: string
          conversation_id: string
          driver_id: string
          last_message: string
          last_message_at: string
          other_name: string
          unread_count: number
          workspace_id: string
        }[]
      }
      driver_on_vacation: {
        Args: { _driver_id: string; _on?: string }
        Returns: boolean
      }
      driver_own_license_file: {
        Args: { _document: string; _driver: string; _user: string }
        Returns: {
          content_type: string
          document_id: string
          file_name: string
          storage_path: string
          workspace_id: string
        }[]
      }
      driver_relationship_active: {
        Args: { _driver: string; _ws: string }
        Returns: boolean
      }
      driver_verified_identity_matches: {
        Args: {
          _driver: Omit<
            Database["public"]["Tables"]["drivers"]["Row"],
            Database["public"]["Tables"]["drivers"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enqueue_platform_webhook_event: {
        Args: { _event_type: string; _payload?: Json }
        Returns: number
      }
      enqueue_provider_webhook_event: {
        Args: {
          _event_type: string
          _payload?: Json
          _provider_user_id: string
        }
        Returns: number
      }
      ensure_member_display_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      escalate_overdue_compliance_reviews: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_stale_unconfirmed_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fin_admin_adjust_balance: {
        Args: { _amount_cents: number; _note: string; _provider: string }
        Returns: undefined
      }
      fin_admin_fee_adjust: {
        Args: {
          _new_platform_cents?: number
          _new_referral_cents?: number
          _reason?: string
          _trip_id: string
        }
        Returns: undefined
      }
      fin_admin_force_release:
        | { Args: { _trip_id: string }; Returns: undefined }
        | { Args: { _reason?: string; _trip_id: string }; Returns: undefined }
      fin_admin_recent_actions: {
        Args: { _limit?: number }
        Returns: {
          action: string
          admin_user_id: string | null
          amount_cents: number | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          policy_acceptance_id: string | null
          provider_user_id: string | null
          reason: string | null
          responsibility_evidence: Json | null
          trip_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "fin_admin_actions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      fin_business_days_from: {
        Args: { _days: number; _start: string }
        Returns: string
      }
      fin_complete_cashout: {
        Args: { _cashout_id: string; _transfer_id: string }
        Returns: undefined
      }
      fin_fail_cashout: {
        Args: { _cashout_id: string; _reason: string }
        Returns: undefined
      }
      fin_get_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          medicaid_hold_days: number
          platform_fee_bps: number
          standard_hold_hours: number
        }[]
      }
      fin_mark_cashout_processing: {
        Args: { _cashout_id: string }
        Returns: undefined
      }
      fin_mark_medicaid_received: {
        Args: { _received_at?: string; _trip_id: string }
        Returns: undefined
      }
      fin_mark_paid:
        | {
            Args: {
              _amount_cents: number
              _external_ref?: string
              _source: string
              _trip_id: string
            }
            Returns: string
          }
        | { Args: { _source?: string; _trip_id: string }; Returns: undefined }
      fin_record_cron_run: {
        Args: {
          _error?: string
          _failed: number
          _job: string
          _ok: boolean
          _processed: number
          _started_at?: string
          _triggered_by?: string
        }
        Returns: string
      }
      fin_refund: {
        Args: { _reason?: string; _trip_id: string }
        Returns: undefined
      }
      fin_release_payout: {
        Args: { _transfer_ref?: string; _trip_id: string }
        Returns: string
      }
      fin_release_to_balance: { Args: { _trip_id: string }; Returns: undefined }
      fin_request_cashout: { Args: { _amount_cents: number }; Returns: string }
      fin_set_amounts: {
        Args: {
          _gross_cents: number
          _is_medicaid?: boolean
          _payer_kind?: Database["public"]["Enums"]["fin_payer_kind"]
          _payer_user_id?: string
          _payment_source?: string
          _referral_flat_cents?: number
          _trip_id: string
        }
        Returns: undefined
      }
      fin_validate_payment: { Args: { _trip_id: string }; Returns: undefined }
      find_or_create_workspace_conversation: {
        Args: {
          _created_by: string
          _sender_ws: string
          _source: string
          _target_ws: string
        }
        Returns: string
      }
      fl_zip_zone_code: { Args: { _zip: string }; Returns: string }
      florida_county_region: { Args: { _county: string }; Returns: string }
      gen_webhook_secret: { Args: Record<PropertyKey, never>; Returns: string }
      get_provider_verification_details: {
        Args: { _workspace: string }
        Returns: Json
      }
      get_referral_fee_pct: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_trip_invoice_snapshot: { Args: { _invoice: string }; Returns: Json }
      get_trips_admin_metadata: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned_to: string | null
          cost_total: number | null
          created_at: string | null
          created_by: string | null
          dropoff_city: string | null
          dropoff_zip: string | null
          hipaa_ack_id: string | null
          id: string | null
          payer: string | null
          pickup_city: string | null
          pickup_date: string | null
          pickup_time: string | null
          pickup_zip: string | null
          region: string | null
          round_trip: boolean | null
          source: string | null
          status: string | null
          transport_type: string | null
          trip_number: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "trips_admin_metadata"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_active_transport_workspace: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      haversine_miles: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      holds_admin_label: { Args: { _user_id: string }; Returns: boolean }
      import_workspace_contacts: {
        Args: {
          _confirmed: boolean
          _key: string
          _rows: Json
          _source: string
          _workspace: string
        }
        Returns: Json
      }
      invite_driver_account: { Args: { _driver: string }; Returns: Json }
      invoice_safe_events: { Args: { _invoice: string }; Returns: Json }
      invoice_viewed: { Args: { _invoice: string }; Returns: undefined }
      is_active_workspace_member: {
        Args: { _uid: string; _ws: string }
        Returns: boolean
      }
      is_approved_provider: { Args: { _user_id: string }; Returns: boolean }
      is_eligible_transport_provider: {
        Args: { _user_id: string }
        Returns: boolean
      }
      is_facility_or_provider: { Args: { _user_id: string }; Returns: boolean }
      is_master_admin: { Args: { _user_id: string }; Returns: boolean }
      is_ops_staff: { Args: { _user_id: string }; Returns: boolean }
      is_provider_workspace_manager: {
        Args: { _uid: string; _ws: string }
        Returns: boolean
      }
      is_thread_participant: {
        Args: { _thread_id: string; _user_id: string }
        Returns: boolean
      }
      launch_flag_enabled: { Args: { _key: string }; Returns: boolean }
      leg_endpoint_parts: {
        Args: {
          _from: boolean
          _key: string
          _seq: number
          _stop: Json
          t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
        }
        Returns: {
          access: string
          building: string
          unit: string
        }[]
      }
      leg_hm: { Args: { _v: string }; Returns: string }
      leg_norm: { Args: { _a: string }; Returns: string }
      leg_plus: { Args: { _m: number; _t: string }; Returns: string }
      linked_patient_trip_defaults: {
        Args: { _patient: string; _source: string }
        Returns: Json
      }
      list_communication_preparations: {
        Args: { _admin?: boolean }
        Returns: {
          body: string | null
          communication: Json | null
          created_at: string
          dismissed_at: string | null
          event_key: string | null
          id: string
          link: string | null
          read_at: string | null
          ride_request_id: string | null
          title: string
          type: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_driver_share_partners: {
        Args: { _owner: string }
        Returns: {
          enabled: boolean
          partner_name: string
          partner_workspace_id: string
        }[]
      }
      list_eligible_providers: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          company_name: string
          display_id: string
          phone: string
          preferred_zip_codes: string[]
          region: string
          user_id: string
        }[]
      }
      list_eligible_providers_in_region: {
        Args: { _region: string }
        Returns: {
          city: string
          company_name: string
          contact_name: string
          display_id: string
          email: string
          phone: string
          region: string
          user_id: string
        }[]
      }
      list_expiring_provider_credentials: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string | null
          days_until_expiry: number | null
          expires_at: string | null
          kind: string | null
          label: string | null
          provider_display_id: string | null
          provider_user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "expiring_provider_credentials"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_facility_authorized_patients: {
        Args: { _source: string }
        Returns: Json
      }
      list_linked_patient_accounts: {
        Args: { _ws: string }
        Returns: {
          display_name: string
          mfn_id: string
          workspace_id: string
        }[]
      }
      list_network_providers: {
        Args: {
          _accepting?: boolean
          _city?: string
          _county?: string
          _medical_delivery?: boolean
          _saved_only?: boolean
          _search?: string
          _service_type?: string
          _zip?: string
        }
        Returns: {
          accepting_connections: boolean
          business_contact_email: string
          business_contact_phone: string
          business_name: string
          cities: string[]
          counties: string[]
          description: string
          hours: string
          is_saved: boolean
          medical_delivery: boolean
          mfn_id: string
          service_types: string[]
          workspace_id: string
          zips: string[]
        }[]
      }
      list_open_ride_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          appointment_time: string
          created_at: string
          dispatch_source: string
          distance_miles: number
          dropoff_address: string
          dropoff_city: string
          dropoff_lat: number
          dropoff_lng: number
          dropoff_zip: string
          estimated_cost_cents: number
          estimated_duration_seconds: number
          estimated_duration_traffic_seconds: number
          id: string
          is_medicaid: boolean
          needs_wheelchair: boolean
          payer: string
          pickup_address: string
          pickup_address_details: string
          pickup_city: string
          pickup_date: string
          pickup_lat: number
          pickup_lng: number
          pickup_time: string
          pickup_zip: string
          requester_user_id: string
          return_date: string
          return_dropoff_time: string
          return_pickup_time: string
          round_trip: boolean
          service_level: string
          status: string
          transport_type: string
          trip_type: string
        }[]
      }
      list_patient_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      list_request_invoices: { Args: { _request: string }; Returns: Json[] }
      list_targeted_patient_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          destination_area: string
          id: string
          mfn_id: string
          pickup_area: string
          pickup_date: string
          pickup_time: string
          selection_status: string
          transport_type: string
        }[]
      }
      list_unmapped_zips: {
        Args: Record<PropertyKey, never>
        Returns: {
          facility_count: number
          patient_count: number
          provider_count: number
          trip_count: number
          zip: string
        }[]
      }
      log_staff_action: {
        Args: {
          _action: string
          _metadata?: Json
          _target_id: string
          _target_kind: string
        }
        Returns: string
      }
      manage_account_invitation: {
        Args: {
          _action: string
          _confirmed: boolean
          _email: string
          _hash: string
          _id: string
          _type: string
          _ws: string
        }
        Returns: string
      }
      manages_zone: {
        Args: { _user_id: string; _zone_id: string }
        Returns: boolean
      }
      mark_accessible_conversations_read: {
        Args: { _ids?: string[] }
        Returns: number
      }
      mark_driver_conversation_read: {
        Args: { _conversation: string }
        Returns: undefined
      }
      mark_offers_read: { Args: { _items: Json }; Returns: undefined }
      marketplace_activity: { Args: { _ws: string }; Returns: Json }
      marketplace_award: {
        Args: { _listing: string; _response: string }
        Returns: string
      }
      marketplace_closed_result: {
        Args: { _listing: string; _ws: string }
        Returns: Json
      }
      marketplace_connection_state: {
        Args: { _me: string; _other: string }
        Returns: string
      }
      marketplace_decide: {
        Args: { _action: string; _amount: number; _response: string }
        Returns: Json
      }
      marketplace_event: {
        Args: {
          _amount: number
          _listing: string
          _response: string
          _side: string
          _type: string
          _ws: string
        }
        Returns: undefined
      }
      marketplace_feed: { Args: { _ws: string }; Returns: Json }
      marketplace_first_pickup: {
        Args: { _listing: string }
        Returns: {
          address: string
          lat: number
          lng: number
        }[]
      }
      marketplace_leg_place: {
        Args: { _leg: string }
        Returns: {
          address: string
          from_state: string
          lat: number
          lng: number
          to_state: string
        }[]
      }
      marketplace_legs_available: {
        Args: { _legs: string[]; _trip: string; _ws: string }
        Returns: number
      }
      marketplace_listing_card: {
        Args: { _listing: string; _miles: number }
        Returns: Json
      }
      marketplace_listing_current: {
        Args: { _listing: string }
        Returns: boolean
      }
      marketplace_listing_state: {
        Args: { _listing: string; _ws: string }
        Returns: string
      }
      marketplace_listing_view: {
        Args: { _listing: string; _ws: string }
        Returns: Json
      }
      marketplace_miles_band: { Args: { _m: number }; Returns: Json }
      marketplace_request_connection: {
        Args: { _listing: string; _response: string; _ws: string }
        Returns: Json
      }
      marketplace_respond: {
        Args: {
          _action: string
          _amount: number
          _listing: string
          _ws: string
        }
        Returns: Json
      }
      marketplace_time_window: {
        Args: { _after: string; _t: string }
        Returns: Json
      }
      marketplace_viewer_eligible: {
        Args: { _listing: string; _ws: string }
        Returns: boolean
      }
      marketplace_viewer_miles: {
        Args: { _listing: string; _ws: string }
        Returns: number
      }
      matching_pilot_config: { Args: Record<PropertyKey, never>; Returns: Json }
      media_access: {
        Args: { _driver?: string; _ws: string }
        Returns: boolean
      }
      media_expired_current: {
        Args: { _today: string; _ws: string }
        Returns: {
          category: string
          document_id: string
          expires_on: string
          file_name: string
          source: string
          version_key: string
        }[]
      }
      media_expiry_alerts: {
        Args: { _ws: string }
        Returns: {
          category: string
          document_id: string
          expires_on: string
          file_name: string
          source: string
        }[]
      }
      media_expiry_alerts_internal: {
        Args: { _now: string; _today: string; _ws: string }
        Returns: {
          category: string
          document_id: string
          expires_on: string
          file_name: string
          source: string
        }[]
      }
      media_expiry_dismiss: {
        Args: { _document: string; _source: string; _ws: string }
        Returns: boolean
      }
      media_expiry_dismiss_internal: {
        Args: {
          _document: string
          _now: string
          _source: string
          _today: string
          _ws: string
        }
        Returns: boolean
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_access_state: { Args: Record<PropertyKey, never>; Returns: Json }
      my_account_profile_verification: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_confirmed_usual_provider: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_driver_adjustments: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_cents: number
          applied_on: string
          driver_id: string
          id: string
          provider_name: string
        }[]
      }
      my_driver_connection_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_name: string
          employment_type: string
          id: string
          invited_at: string
          provider_name: string
          provider_workspace_id: string
        }[]
      }
      my_driver_connections: {
        Args: Record<PropertyKey, never>
        Returns: {
          basis: string
          contractor_workspace_id: string
          driver_id: string
          employment_type: string
          link_id: string
          provider_name: string
          provider_workspace_id: string
          status: string
        }[]
      }
      my_driver_earnings: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_at: string
          driver_id: string
          id: string
          leg_date: string
          payout_cents: number
          provider_name: string
          status: string
        }[]
      }
      my_driver_earnings_detail: {
        Args: Record<PropertyKey, never>
        Returns: {
          assignment: string
          completed_at: string
          driver_id: string
          id: string
          leg_date: string
          leg_key: string
          payout_cents: number
          provider_name: string
          status: string
          trip_id: string
        }[]
      }
      my_driver_fleet: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_id: string
          license_expiry: string
          license_file_at: string
          license_last4: string
          license_on_file: boolean
          provider_name: string
          vehicles: Json
        }[]
      }
      my_driver_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_name: string
          id: string
          invited_at: string
          provider_name: string
        }[]
      }
      my_driver_leg_endpoints: {
        Args: { _from: string; _to: string }
        Returns: {
          dropoff: Json
          leg_id: string
          pickup: Json
        }[]
      }
      my_driver_leg_wait_requests: {
        Args: { _from: string; _to: string }
        Returns: {
          leg_id: string
          requested_wait_minutes: number
          wait_stop_address: string
          wait_stop_city: string
        }[]
      }
      my_driver_legs: {
        Args: { _from: string; _to: string }
        Returns: {
          completed_at: string
          driver_id: string
          end_time: string
          from_address: string
          from_city: string
          id: string
          leg_date: string
          leg_key: string
          patient: string
          payout_cents: number
          payout_kind: string
          provider_name: string
          start_time: string
          status: string
          to_address: string
          to_city: string
          trip_id: string
        }[]
      }
      my_driver_license: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_id: string
          license_file_id: string
          license_file_name: string
          license_state: string
        }[]
      }
      my_driver_profiles: {
        Args: Record<PropertyKey, never>
        Returns: {
          availability: Json
          driver_id: string
          employment_type: string
          link_id: string
          provider_name: string
          vacation_end: string
          vacation_start: string
        }[]
      }
      my_driver_schedule: {
        Args: { _from: string; _to: string }
        Returns: {
          completed_at: string
          driver_id: string
          end_time: string
          from_address: string
          from_city: string
          id: string
          leg_date: string
          leg_key: string
          patient: string
          patient_first_name: string
          patient_last_name: string
          payout_cents: number
          payout_kind: string
          provider_name: string
          start_time: string
          status: string
          to_address: string
          to_city: string
          trip_id: string
        }[]
      }
      my_driver_schedule_responses: {
        Args: { _from: string; _to: string }
        Returns: {
          completed_at: string
          driver_id: string
          end_time: string
          from_address: string
          from_city: string
          id: string
          leg_date: string
          leg_key: string
          offer_id: string
          patient: string
          patient_first_name: string
          patient_last_name: string
          payout_cents: number
          payout_kind: string
          provider_name: string
          response_required: boolean
          response_status: string
          start_time: string
          status: string
          to_address: string
          to_city: string
          trip_id: string
        }[]
      }
      my_driver_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      my_driver_w2_hours: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_id: string
          end_time: string
          overtime_multiplier: number
          overtime_weekly_hours: number
          pay_basis: string
          provider_name: string
          rate_cents: number
          start_time: string
          work_date: string
        }[]
      }
      my_driver_w2_terms: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_id: string
          overtime_multiplier: number
          overtime_weekly_hours: number
          pay_basis: string
          rate_cents: number
        }[]
      }
      my_operating_location: {
        Args: { _ws: string }
        Returns: {
          city: string
          state: string
          zip: string
        }[]
      }
      my_payout_binding_valid: {
        Args: { _workspace: string }
        Returns: boolean
      }
      network_accept_offer: {
        Args: { _approve?: boolean; _offer: string }
        Returns: Json
      }
      network_acceptance_candidates: {
        Args: { _distribution: string; _offer: string; _radius: number }
        Returns: {
          excluded: string
          explanation: Json
          score: number
          workspace: string
        }[]
      }
      network_ack_payment_responsibility: {
        Args: { _distribution: string }
        Returns: undefined
      }
      network_admin_attempt_fees: {
        Args: { _settlement: string }
        Returns: Json
      }
      network_admin_exclusion_reasons: {
        Args: { _distribution: string }
        Returns: Json
      }
      network_admin_resolve_dispute: {
        Args: {
          _adjust_cents: number
          _dispute: string
          _outcome: string
          _reason: string
        }
        Returns: Json
      }
      network_admin_settlement_detail: {
        Args: { _settlement: string }
        Returns: Json
      }
      network_assign_driver_slot: {
        Args: { _driver: string; _time: string; _trip: string }
        Returns: undefined
      }
      network_assigned_access: {
        Args: { _driver: string; _ws: string }
        Returns: boolean
      }
      network_audit: {
        Args: {
          _details?: Json
          _distribution: string
          _offer: string
          _type: string
        }
        Returns: undefined
      }
      network_claim_transfer: {
        Args: { _actor: string; _env: string; _settlement: string }
        Returns: Json
      }
      network_compute_quote: {
        Args: { _env: string; _method: string; _settlement: string }
        Returns: Json
      }
      network_confirm_completion: {
        Args: { _settlement: string }
        Returns: undefined
      }
      network_create_distribution: {
        Args: {
          _amount?: number
          _expires?: string
          _request?: string
          _trip?: string
        }
        Returns: string
      }
      network_file_dispute: {
        Args: { _category: string; _explanation: string; _settlement: string }
        Returns: undefined
      }
      network_list_activity: { Args: Record<PropertyKey, never>; Returns: Json }
      network_list_disputes: { Args: Record<PropertyKey, never>; Returns: Json }
      network_list_eligibility: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      network_list_offers: { Args: Record<PropertyKey, never>; Returns: Json }
      network_list_payments: { Args: Record<PropertyKey, never>; Returns: Json }
      network_list_settlements: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      network_mark_attention: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      network_matching_candidates: {
        Args: { _distribution: string; _radius: number }
        Returns: {
          excluded: string
          explanation: Json
          score: number
          workspace: string
        }[]
      }
      network_notify: {
        Args: {
          _important?: boolean
          _offer: string
          _type: string
          _ws: string
        }
        Returns: undefined
      }
      network_offer_access: { Args: { _id: string }; Returns: boolean }
      network_offer_safe_detail: { Args: { _offer: string }; Returns: Json }
      network_offer_safe_history: { Args: { _offer: string }; Returns: Json }
      network_open_payment_dispute: {
        Args: { _confirmed: boolean; _distribution: string; _reason: string }
        Returns: undefined
      }
      network_payment_due_at: { Args: { _completed: string }; Returns: string }
      network_payment_quote: {
        Args: { _env: string; _method: string; _settlement: string }
        Returns: Json
      }
      network_prepare_payment_attempt: {
        Args: { _env: string; _method: string; _settlement: string }
        Returns: Json
      }
      network_preview_matching: {
        Args: { _distribution: string }
        Returns: Json
      }
      network_public_service_centers: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          county: string
          lat: number
          lng: number
          radius_miles: number
          workspace_id: string
          zip: string
        }[]
      }
      network_receiver_hold_tier: {
        Args: { _workspace: string }
        Returns: Json
      }
      network_record_attempt_result: {
        Args: {
          _amount_received: number
          _charge: string
          _env: string
          _error: string
          _intent: string
          _status: string
        }
        Returns: undefined
      }
      network_record_charge_state: {
        Args: {
          _charge: string
          _dispute: string
          _env: string
          _refunded: boolean
        }
        Returns: undefined
      }
      network_record_completion: {
        Args: { _confirmed: boolean; _distribution: string }
        Returns: undefined
      }
      network_record_payout: {
        Args: {
          _account: string
          _payout: string
          _payout_created: string
          _status: string
        }
        Returns: undefined
      }
      network_record_processor_fee: {
        Args: { _env: string; _fee: number; _intent: string }
        Returns: undefined
      }
      network_record_transfer: {
        Args: {
          _error: string
          _settlement_mfn: string
          _status: string
          _transfer_ref: string
        }
        Returns: undefined
      }
      network_referral_address: {
        Args: {
          _access: string
          _building: string
          _city: string
          _private: boolean
          _state: string
          _street: string
          _unit: string
          _zip: string
        }
        Returns: Json
      }
      network_referral_legs: {
        Args: { _distribution: string; _private: boolean }
        Returns: Json
      }
      network_referral_transportation: {
        Args: { _distribution: string }
        Returns: string
      }
      network_regional_service_areas: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      network_reservation_state: {
        Args: { _state: string; _trip: string }
        Returns: string
      }
      network_resolve_payment_dispute: {
        Args: { _confirmed: boolean; _distribution: string; _reason: string }
        Returns: undefined
      }
      network_respond_offer: {
        Args: {
          _action: string
          _amount?: number
          _expires?: string
          _note?: string
          _offer: string
          _reason?: string
        }
        Returns: Json
      }
      network_send_wave: { Args: { _distribution: string }; Returns: Json }
      network_set_service_base: {
        Args: {
          _address: string
          _expires?: string
          _lat: number
          _lng: number
          _services: string[]
          _workspace: string
        }
        Returns: undefined
      }
      network_source_access: {
        Args: { _id: string; _manage?: boolean }
        Returns: boolean
      }
      network_workspace_access: {
        Args: { _manage?: boolean; _ws: string }
        Returns: boolean
      }
      notification_preference_allows: {
        Args: {
          _channel: string
          _event: string
          _required?: boolean
          _user: string
        }
        Returns: boolean
      }
      notify_expiring_unconfirmed_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      offer_read_state: { Args: { _ids: string[] }; Returns: Json }
      offer_trip_priority: {
        Args: { _provider_user_id: string; _trip_id: string }
        Returns: undefined
      }
      open_addressed_offer_conversation: {
        Args: { _offer: string }
        Returns: Json
      }
      open_dispatch_thread: { Args: { _zone_id?: string }; Returns: string }
      open_driver_conversation: {
        Args: { _driver: string; _ws: string }
        Returns: string
      }
      open_zone_manager_thread: { Args: { _zone_id: string }; Returns: string }
      operating_area_of: {
        Args: { _ws: string }
        Returns: {
          city: string
          state: string
          zip: string
        }[]
      }
      partner_referral_legs: {
        Args: { _from: string; _to: string; _ws: string }
        Returns: {
          booking_ref: string
          driver_id: string
          end_time: string
          from_address: string
          from_city: string
          id: string
          leg_count: number
          leg_date: string
          leg_key: string
          patient: string
          payout_cents: number
          payout_kind: string
          referral_amount_cents: number
          seq: number
          start_time: string
          status: string
          to_address: string
          to_city: string
          transport_type: string
          trip_id: string
          vehicle_id: string
        }[]
      }
      pass4m_claim_sandbox_event: {
        Args: { _evidence: Json; _id: string; _source: string; _type: string }
        Returns: boolean
      }
      pass4m_finish_sandbox_event: {
        Args: { _id: string; _outcome: string; _reason: string }
        Returns: undefined
      }
      pass4m_list_reconciliation: {
        Args: Record<PropertyKey, never>
        Returns: {
          environment: string
          event_id: string
          event_type: string
          preparation_evidence: Json
          processed_at: string
          source: string
        }[]
      }
      pass4m_reserve_workspace_trial: {
        Args: {
          _env: string
          _started: string
          _subscription: string
          _workspace: string
        }
        Returns: boolean
      }
      pass4p_document_present: {
        Args: { _kind: string; _ws: string }
        Returns: boolean
      }
      pass4p_service_eligible: {
        Args: { _service: string; _vehicle?: string; _ws: string }
        Returns: boolean
      }
      pass4p_vehicle_complete: { Args: { _v: string }; Returns: boolean }
      patient_driver_suggestion: {
        Args: { _date?: string; _patient: string; _service?: string }
        Returns: Json
      }
      patient_request_access: { Args: { _request: string }; Returns: boolean }
      patient_request_snapshot: { Args: { _request: string }; Returns: Json }
      patient_trip_contacts: { Args: { _request: string }; Returns: Json }
      payout_binding_valid: {
        Args: { _user: string; _workspace: string }
        Returns: boolean
      }
      payout_destination: {
        Args: { _environment: string; _user: string }
        Returns: string
      }
      persist_import_drafts: {
        Args: {
          _key: string
          _kind: string
          _problems: Json
          _rows: Json
          _source: string
          _upload?: string
          _workspace: string
        }
        Returns: Json
      }
      persist_provider_draft_quote: {
        Args: {
          _actor: string
          _draft: string
          _expected: string
          _replace: boolean
          _snapshot: Json
          _workspace: string
        }
        Returns: Json
      }
      pick_auto_provider: {
        Args: {
          _created_by: string
          _is_medicaid: boolean
          _needs_wheelchair: boolean
          _pickup_zip: string
          _service_level: string
          _zone_id: string
        }
        Returns: string
      }
      pilot_accept_offer: {
        Args: {
          _amount: number
          _approve: boolean
          _offer: string
          _version: string
        }
        Returns: Json
      }
      pilot_activation_checklist: { Args: { _config?: Json }; Returns: Json }
      pilot_geography_match: {
        Args: { _counties: string[]; _distribution: string; _region: string }
        Returns: string
      }
      pilot_local_instant: {
        Args: { _date: string; _time: string; _zone: string }
        Returns: string
      }
      pilot_preview_wave: { Args: { _distribution: string }; Returns: Json }
      pilot_provider_hours: {
        Args: { _distribution: string; _settings: Json }
        Returns: boolean
      }
      pilot_scope_reason: {
        Args: { _distribution: string; _receiver?: string }
        Returns: string
      }
      pilot_set_pickup_timezone: {
        Args: { _distribution: string; _timezone: string }
        Returns: undefined
      }
      post_marketplace_listing: {
        Args: {
          _ack: boolean
          _amount: number
          _expires: string
          _legs: string[]
          _trip: string
        }
        Returns: Json
      }
      prepare_customer_invoice_payment: {
        Args: {
          _account: string
          _env: string
          _invoice: string
          _payer: string
        }
        Returns: Json
      }
      prepare_directed_leg_referral: {
        Args: {
          _amount: number
          _expires: string
          _legs: string[]
          _receiver: string
          _refund: string
          _terms: string
          _trip: string
        }
        Returns: string
      }
      prepare_leg_referral: {
        Args: {
          _amount: number
          _expires: string
          _legs: string[]
          _refund: string
          _terms: string
          _trip: string
        }
        Returns: string
      }
      prepare_membership_grandfathering: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      prepare_membership_transitions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      prepare_owned_trip_referral: {
        Args: {
          _amount: number
          _expires: string
          _refund: string
          _terms: string
          _trip: string
        }
        Returns: string
      }
      prepare_patient_status_notice: {
        Args: { _channel: string; _request: string }
        Returns: string
      }
      prepare_referral_funding_version: {
        Args: {
          _distribution: string
          _env: string
          _refund: string
          _terms: string
        }
        Returns: Json
      }
      preview_patient_communication_context: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      private_regional_profile: {
        Args: { _id: string; _kind: string; _value?: Json }
        Returns: Json
      }
      promote_past_ride_requests_to_history: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      promote_past_trips_to_history: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      promote_ride_request_to_trip: {
        Args: { _ride_request_id: string }
        Returns: string
      }
      propose_facility_quote: {
        Args: { _cents: number; _policy: string; _request: string }
        Returns: string
      }
      provider_active_fleet: {
        Args: { _service: string; _ws: string }
        Returns: boolean
      }
      provider_can_serve_ride: {
        Args: {
          _dropoff_lat: number
          _dropoff_lng: number
          _pickup_lat: number
          _pickup_lng: number
          _provider_id: string
          _stored_miles: number
        }
        Returns: boolean
      }
      provider_covers_pickup: {
        Args: {
          _pickup_lat: number
          _pickup_lng: number
          _provider_id: string
          _trip_miles: number
        }
        Returns: boolean
      }
      provider_driver_available: {
        Args: { _date: string; _driver: string; _service: string; _ws: string }
        Returns: boolean
      }
      provider_has_valid_credentials: {
        Args: { _user_id: string }
        Returns: boolean
      }
      provider_network_entitled: { Args: { _ws: string }; Returns: boolean }
      provider_opportunity_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      provider_verification_badges: {
        Args: { _workspaces: string[] }
        Returns: Json
      }
      provider_verification_evidence_internal: {
        Args: { _workspace: string }
        Returns: Json
      }
      provider_verification_lifecycle: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      provider_verification_scheduled_run: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      provider_verification_summary: {
        Args: { _workspace: string }
        Returns: Json
      }
      rank_auto_providers: {
        Args: {
          _created_by: string
          _exclude?: string[]
          _is_medicaid: boolean
          _needs_wheelchair: boolean
          _pickup_zip: string
          _service_level: string
          _zone_id: string
        }
        Returns: {
          area_rank: number
          n_recent: number
          rating: number
          user_id: string
        }[]
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recalculate_membership_verification: {
        Args: { _workspace: string }
        Returns: undefined
      }
      reconcile_trip_legs: { Args: { _trip: string }; Returns: undefined }
      record_network_stripe_evidence: {
        Args: {
          _distribution: string
          _environment: string
          _initiated?: string
          _intent: string
          _paid?: string
          _state: string
        }
        Returns: undefined
      }
      record_request_provider_viewed: {
        Args: { _request: string }
        Returns: boolean
      }
      record_schedule_notice_channel: {
        Args: { _event: string; _key: string; _state: string }
        Returns: undefined
      }
      record_selected_export: {
        Args: { _columns: string[]; _format: string; _ids: string[] }
        Returns: undefined
      }
      refer_next_eligible_provider: {
        Args: { _trip_id: string }
        Returns: string
      }
      referral_legs_available: { Args: { _d: string }; Returns: boolean }
      referral_target_matches: {
        Args: { _distribution: string; _receiver: string }
        Returns: boolean
      }
      regional_boundary_contains: {
        Args: {
          _areas: Json
          _city: string
          _county: string
          _state: string
          _zip: string
        }
        Returns: boolean
      }
      regional_configuration_history: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      regional_geography_rank: {
        Args: {
          _areas: Json
          _cross_state: boolean
          _destination: Json
          _eligibility: boolean
          _gates: boolean
          _hours: boolean
          _pickup: Json
          _state_only?: boolean
        }
        Returns: Json
      }
      regional_manual_assignment_check: {
        Args: {
          _driver: string
          _end: string
          _start: string
          _t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
          _vehicle: string
          _ws: string
        }
        Returns: undefined
      }
      regional_state_eligibility: {
        Args: { _service: string; _state: string }
        Returns: Json
      }
      regional_trip_interval: {
        Args: {
          _end?: string
          _start?: string
          _t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
        }
        Returns: unknown
      }
      regional_weekly_contains: {
        Args: { _days: Json; _instant: string; _zone: string }
        Returns: boolean
      }
      request_existing_account_connection: {
        Args: { _confirmed: boolean; _target: string; _ws: string }
        Returns: string
      }
      request_facility_quote: { Args: { _draft: string }; Returns: string }
      request_lifecycle_allowed: {
        Args: { _from: string; _to: string }
        Returns: boolean
      }
      reservation_scheduled_at: {
        Args: {
          _pickup_date: string
          _pickup_time: string
          _return_date: string
          _return_time: string
        }
        Returns: string
      }
      respond_priority_offer: {
        Args: { _accept: boolean; _trip_id: string }
        Returns: undefined
      }
      respond_targeted_patient_request: {
        Args: { _accept: boolean; _request: string }
        Returns: undefined
      }
      respond_to_driver_leg: {
        Args: { _accept: boolean; _offer: string }
        Returns: Json
      }
      revoke_driver_account: {
        Args: { _link: string; _reason?: string }
        Returns: Json
      }
      save_account_relationship_preferences: {
        Args: {
          _confirmed: boolean
          _kind: string
          _name: string
          _source: string
          _target: string
          _ws: string
        }
        Returns: undefined
      }
      save_customer_communication_settings: {
        Args: { _settings: Json; _ws: string }
        Returns: undefined
      }
      save_driver_schedule_base: {
        Args: {
          _address: string
          _city: string
          _driver: string
          _state: string
        }
        Returns: undefined
      }
      save_home_state: { Args: { _state: string }; Returns: undefined }
      save_matching_pilot: {
        Args: { _config: Json; _reason: string }
        Returns: undefined
      }
      save_my_driver_settings: {
        Args: {
          _availability: Json
          _clock: string
          _first: string
          _home: Json
          _last: string
          _phone: string
        }
        Returns: undefined
      }
      save_nearby_settings: {
        Args: {
          _enabled: boolean
          _settings: Json
          _source: string
          _ws: string
        }
        Returns: undefined
      }
      save_notification_settings: {
        Args: { _email: boolean; _in_app: boolean }
        Returns: undefined
      }
      save_onboarding_progress: {
        Args: { _complete?: boolean; _step: number }
        Returns: undefined
      }
      save_patient_relationship_preparation: {
        Args: { _family?: Json; _links: Json; _patient: string }
        Returns: undefined
      }
      save_payer_rate_version: {
        Args: {
          _active: boolean
          _end: string
          _expected: number
          _label: string
          _notes: string
          _payer: string
          _rates: Json
          _start: string
          _workspace: string
        }
        Returns: string
      }
      save_personal_settings: {
        Args: {
          _first: string
          _last: string
          _phone: string
          _preferences: Json
        }
        Returns: undefined
      }
      save_provider_customer_pricing: {
        Args: {
          _confirmed: boolean
          _expected_version: number
          _rates: Json
          _workspace: string
        }
        Returns: string
      }
      save_provider_customer_pricing_v2: {
        Args: {
          _confirmed: boolean
          _expected_version: number
          _rates: Json
          _workspace: string
        }
        Returns: string
      }
      save_provider_service_roles: {
        Args: { _roles: string[]; _ws: string }
        Returns: undefined
      }
      save_provider_verification_details: {
        Args: { _details: Json; _workspace: string }
        Returns: undefined
      }
      save_regional_configuration: {
        Args: { _configuration: Json; _reason: string; _state: string }
        Returns: undefined
      }
      save_regional_service_areas: {
        Args: { _areas: Json; _ws: string }
        Returns: undefined
      }
      save_shared_business_identity: {
        Args: {
          _accepting: boolean
          _category: string
          _city: string
          _confirmed: boolean
          _description: string
          _email: string
          _email_public: boolean
          _phone: string
          _phone_public: boolean
          _ws: string
        }
        Returns: undefined
      }
      save_workspace_business_settings: {
        Args: { _details: Json; _ws: string }
        Returns: undefined
      }
      schedule_day_roster: {
        Args: { _date: string; _workspace: string }
        Returns: {
          driver_id: string
        }[]
      }
      schedule_leg_range: {
        Args: { _date: string; _end: string; _start: string; _zone: string }
        Returns: unknown
      }
      schedule_trip_workspace: {
        Args: {
          _t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
        }
        Returns: string
      }
      schedule_trip_zone: {
        Args: {
          _t: Omit<
            Database["public"]["Tables"]["trips"]["Row"],
            Database["public"]["Tables"]["trips"]["ComputedFields"]
          >
        }
        Returns: string
      }
      scoped_matching_pilot: { Args: Record<PropertyKey, never>; Returns: Json }
      search_business_identities: {
        Args: { _audience: string; _search?: string }
        Returns: {
          accepting_connections: boolean
          business_contact_email: string
          business_contact_phone: string
          business_name: string
          business_type: string
          cities: string[]
          counties: string[]
          description: string
          facility_category: string
          location: string
          medical_delivery: boolean
          mfn_id: string
          service_types: string[]
          verification_level: string
          workspace_id: string
        }[]
      }
      search_connection_businesses: {
        Args: { _mode: string; _value: string; _ws: string }
        Returns: {
          business_name: string
          business_type: string
          location: string
          mfn_id: string
          workspace_id: string
        }[]
      }
      search_providers_by_zip: {
        Args: { _zip: string }
        Returns: {
          center_lat: number
          center_lng: number
          city: string
          company_name: string
          dispatch_email: string
          first_name: string
          last_name: string
          long_distance_ok: boolean
          match_type: string
          medicaid_verified: boolean
          phone: string
          postal_code: string
          region: string
          service_radius_miles: number
          user_id: string
          zone_name: string
        }[]
      }
      select_provider_subtype: {
        Args: { _subtype: string; _ws: string }
        Returns: undefined
      }
      selected_trip_export: {
        Args: { _columns: string[]; _format: string; _ids: string[] }
        Returns: Json
      }
      send_driver_message: {
        Args: {
          _body: string
          _client_id: string
          _conversation: string
          _sender_side?: string
        }
        Returns: string
      }
      set_booking_leg_payout: {
        Args: { _cents: number; _kind: string; _leg: string }
        Returns: Json
      }
      set_business_member_permissions: {
        Args: {
          _manage_trips: boolean
          _permissions: Json
          _user: string
          _workspace: string
        }
        Returns: undefined
      }
      set_business_search_consent: {
        Args: {
          _audience: string
          _confirmed: boolean
          _enabled: boolean
          _ws: string
        }
        Returns: undefined
      }
      set_connection_contact_sharing: {
        Args: {
          _connection: string
          _email: boolean
          _phone: boolean
          _ws: string
        }
        Returns: undefined
      }
      set_connection_sharing_defaults: {
        Args: { _email: boolean; _phone: boolean; _ws: string }
        Returns: undefined
      }
      set_driver_assignment_email: {
        Args: { _enabled: boolean; _workspace: string }
        Returns: boolean
      }
      set_driver_assignment_sms: {
        Args: { _enabled: boolean; _workspace: string }
        Returns: undefined
      }
      set_driver_availability_share: {
        Args: { _enabled: boolean; _owner: string; _partner: string }
        Returns: undefined
      }
      set_fleet_resource_status: {
        Args: { _id: string; _kind: string; _reason: string; _status: string }
        Returns: Json
      }
      set_marketplace_radius: {
        Args: { _miles: number; _ws: string }
        Returns: number
      }
      set_patient_trip_contact: {
        Args: {
          _driver: string
          _driver_confirmed: boolean
          _phone: string
          _provider_confirmed: boolean
          _trip: string
        }
        Returns: undefined
      }
      set_payer_link: {
        Args: {
          _from_id: string
          _from_kind: string
          _payer: string
          _to_id: string
          _to_kind: string
        }
        Returns: undefined
      }
      set_schedule_day_driver: {
        Args: {
          _date: string
          _driver: string
          _scheduled: boolean
          _workspace: string
        }
        Returns: string
      }
      set_schedule_day_layout: {
        Args: {
          _date: string
          _order: string[]
          _vehicles: Json
          _workspace: string
        }
        Returns: undefined
      }
      set_schedule_leg_payout: {
        Args: { _cents: number; _kind: string; _leg: string }
        Returns: Json
      }
      set_trip_communication_override: {
        Args: { _timezone: string; _trip: string; _withhold: boolean }
        Returns: undefined
      }
      set_trip_dispatch_contact: {
        Args: { _confirmed: boolean; _phone: string; _workspace: string }
        Returns: undefined
      }
      set_trip_payment_status: {
        Args: {
          _status: Database["public"]["Enums"]["trip_payment_status"]
          _trip_id: string
        }
        Returns: undefined
      }
      shared_partner_drivers: {
        Args: { _date: string; _ws: string }
        Returns: {
          city: string
          day_end: string
          day_start: string
          display_name: string
          driver_id: string
          partner_workspace_id: string
          state: string
          zip: string
        }[]
      }
      start_direct_thread: { Args: { _recipient: string }; Returns: string }
      start_staff_thread: { Args: Record<PropertyKey, never>; Returns: string }
      store_marketplace_pickup_location: {
        Args: { _key: string; _lat: number; _listing: string; _lng: number }
        Returns: boolean
      }
      store_trip_leg_miles: {
        Args: { _key: string; _miles: number[]; _snapshot: Json; _trip: string }
        Returns: boolean
      }
      submit_feedback_message: {
        Args: { _body: string; _category?: string; _subject: string }
        Returns: string
      }
      submit_trip_quote:
        | {
            Args: { _amount_cents: number; _note?: string; _trip_id: string }
            Returns: string
          }
        | {
            Args: {
              _allow_over_cap?: boolean
              _amount_cents: number
              _note?: string
              _trip_id: string
            }
            Returns: string
          }
      suggest_providers_for_trip: {
        Args: { _trip_id: string }
        Returns: {
          affinity_active: boolean
          affinity_score: number
          area_score: number
          company_name: string
          display_id: string
          fairness_score: number
          fleet_score: number
          price_score: number
          provider_user_id: string
          rating_score: number
          reason: string
          score: number
          vehicle_score: number
        }[]
      }
      sync_reservation_states: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      transition_request_lifecycle: {
        Args: { _note?: string; _request: string; _to: string }
        Returns: string
      }
      trip_driver_suggestion: { Args: { _trip: string }; Returns: Json }
      trip_invoice_access: {
        Args: { _invoice: string; _manage?: boolean }
        Returns: boolean
      }
      trip_leg_requested_wait: {
        Args: {
          _kind: string
          _leg_key: string
          _primary: number
          _stops: Json
        }
        Returns: number
      }
      trip_referral_legs: {
        Args: { _trip: string }
        Returns: {
          from_city: string
          held: boolean
          id: string
          leg_date: string
          leg_key: string
          seq: number
          start_time: string
          status: string
          to_city: string
        }[]
      }
      us_regional_readiness: { Args: Record<PropertyKey, never>; Returns: Json }
      us_state_catalog: { Args: Record<PropertyKey, never>; Returns: Json }
      user_removal_dependency_count: {
        Args: { _user: string }
        Returns: number
      }
      validate_regional_profile_value: {
        Args: { _value: Json }
        Returns: boolean
      }
      vehicle_masked_vin: { Args: { _vehicle: string }; Returns: string }
      vehicle_media_access: {
        Args: { _vehicle: string; _ws: string }
        Returns: boolean
      }
      verification_normalize_name: { Args: { _name: string }; Returns: string }
      verify_course_certificate: {
        Args: { _token: string }
        Returns: {
          cert_number: string
          course_title: string
          expires_at: string
          holder_name: string
          issued_at: string
          valid: boolean
        }[]
      }
      withdraw_marketplace_listing: {
        Args: { _listing: string }
        Returns: boolean
      }
      withdraw_nearby_distribution: {
        Args: { _distribution: string }
        Returns: undefined
      }
      workspace_role_of: {
        Args: { _uid: string; _ws: string }
        Returns: Database["public"]["Enums"]["workspace_role"]
      }
      zone_id_for_zip: { Args: { _zip: string }; Returns: string }
    }
    Enums: {
      app_role:
        | "admin"
        | "staff"
        | "requester"
        | "app_manager"
        | "zone_manager"
        | "dispatcher"
      delivery_item_type:
        | "prescription"
        | "lab_sample"
        | "medical_supplies"
        | "equipment"
        | "dme"
        | "other"
      fin_cashout_status:
        | "requested"
        | "processing"
        | "paid"
        | "failed"
        | "cancelled"
      fin_charge_status: "pending" | "succeeded" | "failed" | "refunded"
      fin_ledger_kind:
        | "hold"
        | "release"
        | "cashout"
        | "reversal"
        | "adjustment"
      fin_ledger_state: "pending" | "available" | "paid_out" | "reversed"
      fin_payer_kind:
        | "patient"
        | "facility"
        | "broker"
        | "workers_comp"
        | "medicaid"
        | "provider_self"
      fin_payment_state: "none" | "invoiced" | "paid" | "validated" | "refunded"
      fin_payout_state:
        | "none"
        | "holding"
        | "releasable"
        | "released_to_balance"
        | "paid_out"
        | "cashed_out"
        | "cancelled"
      fin_payout_status: "pending" | "released" | "failed" | "reversed"
      membership_tier: "none" | "free" | "paid"
      payout_account_status:
        | "not_connected"
        | "pending"
        | "active"
        | "restricted"
      profile_status: "active" | "suspended"
      service_level:
        | "door_to_door"
        | "bed_to_bed"
        | "curb_to_curb"
        | "driveway_pickup"
      trip_kind: "passenger" | "medical_delivery"
      trip_payment_status:
        | "not_confirmed"
        | "pending"
        | "confirmed"
        | "refunded"
      trip_payout_status: "pending" | "held" | "released" | "canceled"
      workspace_role: "owner" | "admin" | "member"
      workspace_status: "active" | "pending" | "suspended"
      workspace_type: "private_pay" | "facility" | "hospital" | "provider"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: [
        "admin",
        "staff",
        "requester",
        "app_manager",
        "zone_manager",
        "dispatcher",
      ],
      delivery_item_type: [
        "prescription",
        "lab_sample",
        "medical_supplies",
        "equipment",
        "dme",
        "other",
      ],
      fin_cashout_status: [
        "requested",
        "processing",
        "paid",
        "failed",
        "cancelled",
      ],
      fin_charge_status: ["pending", "succeeded", "failed", "refunded"],
      fin_ledger_kind: ["hold", "release", "cashout", "reversal", "adjustment"],
      fin_ledger_state: ["pending", "available", "paid_out", "reversed"],
      fin_payer_kind: [
        "patient",
        "facility",
        "broker",
        "workers_comp",
        "medicaid",
        "provider_self",
      ],
      fin_payment_state: ["none", "invoiced", "paid", "validated", "refunded"],
      fin_payout_state: [
        "none",
        "holding",
        "releasable",
        "released_to_balance",
        "paid_out",
        "cashed_out",
        "cancelled",
      ],
      fin_payout_status: ["pending", "released", "failed", "reversed"],
      membership_tier: ["none", "free", "paid"],
      payout_account_status: [
        "not_connected",
        "pending",
        "active",
        "restricted",
      ],
      profile_status: ["active", "suspended"],
      service_level: [
        "door_to_door",
        "bed_to_bed",
        "curb_to_curb",
        "driveway_pickup",
      ],
      trip_kind: ["passenger", "medical_delivery"],
      trip_payment_status: [
        "not_confirmed",
        "pending",
        "confirmed",
        "refunded",
      ],
      trip_payout_status: ["pending", "held", "released", "canceled"],
      workspace_role: ["owner", "admin", "member"],
      workspace_status: ["active", "pending", "suspended"],
      workspace_type: ["private_pay", "facility", "hospital", "provider"],
    },
  },
} as const
