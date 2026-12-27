// Generated from the Supabase project schema. Regenerate after each migration:
//   npx supabase gen types typescript --project-id lwdeuwfpbvqbgakyzivs > src/lib/supabase/database.types.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      billing_accounts: {
        Row: {
          billing_interval: string | null
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          has_subscribed: boolean
          org_id: string
          price_id: string | null
          status: string | null
          stripe_customer_id: string
          stripe_subscription_id: string | null
          synced_at: string | null
          trial_end: string | null
          updated_at: string
        }
        Insert: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          has_subscribed?: boolean
          org_id: string
          price_id?: string | null
          status?: string | null
          stripe_customer_id: string
          stripe_subscription_id?: string | null
          synced_at?: string | null
          trial_end?: string | null
          updated_at?: string
        }
        Update: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          has_subscribed?: boolean
          org_id?: string
          price_id?: string | null
          status?: string | null
          stripe_customer_id?: string
          stripe_subscription_id?: string | null
          synced_at?: string | null
          trial_end?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      stripe_events: {
        Row: { id: string; org_id: string | null; received_at: string; summary: NonNullable<Json>; type: string }
        Insert: { id: string; org_id?: string | null; received_at?: string; summary?: NonNullable<Json>; type: string }
        Update: { id?: string; org_id?: string | null; received_at?: string; summary?: NonNullable<Json>; type?: string }
        Relationships: []
      }
      application_events: {
        Row: {
          actor_id: string | null
          application_id: string
          created_at: string
          id: number
          org_id: string
          payload: NonNullable<Json>
          type: string
        }
        Insert: {
          actor_id?: string | null
          application_id: string
          created_at?: string
          id?: never
          org_id: string
          payload?: NonNullable<Json>
          type: string
        }
        Update: {
          actor_id?: string | null
          application_id?: string
          created_at?: string
          id?: never
          org_id?: string
          payload?: NonNullable<Json>
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_events_application_id_org_id_fkey"
            columns: ["application_id", "org_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      future_role_consents: {
        Row: {
          candidate_id: string
          expires_at: string
          given_at: string
          org_id: string
        }
        Insert: {
          candidate_id: string
          expires_at: string
          given_at?: string
          org_id: string
        }
        Update: {
          candidate_id?: string
          expires_at?: string
          given_at?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "future_role_consents_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: true
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "future_role_consents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      second_look_invites: {
        Row: {
          candidate_id: string
          created_at: string
          invited_by: string | null
          job_id: string
          org_id: string
        }
        Insert: {
          candidate_id: string
          created_at?: string
          invited_by?: string | null
          job_id: string
          org_id: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          invited_by?: string | null
          job_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "second_look_invites_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "second_look_invites_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "second_look_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      application_replies: {
        Row: {
          application_id: string
          applied_at: string
          due_at: string | null
          first_reply_at: string | null
          org_id: string
        }
        Insert: {
          application_id: string
          applied_at: string
          due_at?: string | null
          first_reply_at?: string | null
          org_id: string
        }
        Update: {
          application_id?: string
          applied_at?: string
          due_at?: string | null
          first_reply_at?: string | null
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_replies_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_replies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          withdrawn_at: string | null
          withdrawn_reason: string | null
          ai_prefilled_fields: string[]
          answers: NonNullable<Json>
          candidate_id: string
          created_at: string
          id: string
          job_id: string
          org_id: string
          rejected_reason: string | null
          rejection_category: string | null
          rejected_from_kind: Database["public"]["Enums"]["stage_kind"] | null
          rejection_feedback: string | null
          rejection_feedback_ai: boolean
          rejection_visible_at: string | null
          rejection_email: boolean
          resume_id: string | null
          source: string | null
          stage_id: string
          updated_at: string
        }
        Insert: {
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          ai_prefilled_fields?: string[]
          answers?: NonNullable<Json>
          candidate_id: string
          created_at?: string
          id?: string
          job_id: string
          org_id: string
          rejected_reason?: string | null
          rejection_category?: string | null
          rejected_from_kind?: Database["public"]["Enums"]["stage_kind"] | null
          rejection_feedback?: string | null
          rejection_feedback_ai?: boolean
          rejection_visible_at?: string | null
          rejection_email?: boolean
          resume_id?: string | null
          source?: string | null
          stage_id: string
          updated_at?: string
        }
        Update: {
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
          ai_prefilled_fields?: string[]
          answers?: NonNullable<Json>
          candidate_id?: string
          created_at?: string
          id?: string
          job_id?: string
          org_id?: string
          rejected_reason?: string | null
          rejection_category?: string | null
          rejected_from_kind?: Database["public"]["Enums"]["stage_kind"] | null
          rejection_feedback?: string | null
          rejection_feedback_ai?: boolean
          rejection_visible_at?: string | null
          rejection_email?: boolean
          resume_id?: string | null
          source?: string | null
          stage_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_candidate_id_org_id_fkey"
            columns: ["candidate_id", "org_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "applications_job_id_org_id_fkey"
            columns: ["job_id", "org_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "applications_resume_id_org_id_fkey"
            columns: ["resume_id", "org_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "applications_stage_id_job_id_fkey"
            columns: ["stage_id", "job_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id", "job_id"]
          },
        ]
      }
      candidates: {
        Row: {
          created_at: string
          deletion_requested_at: string | null
          email: string
          embedding: string | null
          full_name: string
          id: string
          links: NonNullable<Json>
          location: string | null
          org_id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deletion_requested_at?: string | null
          email: string
          embedding?: string | null
          full_name: string
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          org_id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deletion_requested_at?: string | null
          email?: string
          embedding?: string | null
          full_name?: string
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          org_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      application_demographics: {
        Row: {
          application_id: string
          org_id: string
          job_id: string
          gender: string | null
          race_ethnicity: string | null
          veteran_status: string | null
          disability_status: string | null
          created_at: string
        }
        Insert: {
          application_id: string
          org_id: string
          job_id: string
          gender?: string | null
          race_ethnicity?: string | null
          veteran_status?: string | null
          disability_status?: string | null
          created_at?: string
        }
        Update: {
          application_id?: string
          org_id?: string
          job_id?: string
          gender?: string | null
          race_ethnicity?: string | null
          veteran_status?: string | null
          disability_status?: string | null
          created_at?: string
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          id: string
          org_id: string | null
          application_id: string | null
          template: string
          to_email: string
          from_name: string | null
          reply_to: string | null
          subject: string
          html: string
          text: string
          attachments: Json
          idempotency_key: string
          status: string
          attempts: number
          last_error: string | null
          provider_id: string | null
          send_after: string
          locked_at: string | null
          sent_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          org_id?: string | null
          application_id?: string | null
          template: string
          to_email: string
          from_name?: string | null
          reply_to?: string | null
          subject: string
          html: string
          text: string
          attachments?: Json
          idempotency_key: string
          status?: string
          attempts?: number
          last_error?: string | null
          provider_id?: string | null
          send_after?: string
          locked_at?: string | null
          sent_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          org_id?: string | null
          application_id?: string | null
          template?: string
          to_email?: string
          from_name?: string | null
          reply_to?: string | null
          subject?: string
          html?: string
          text?: string
          attachments?: Json
          idempotency_key?: string
          status?: string
          attempts?: number
          last_error?: string | null
          provider_id?: string | null
          send_after?: string
          locked_at?: string | null
          sent_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      saved_views: {
        Row: {
          id: string
          org_id: string
          user_id: string
          name: string
          filters: NonNullable<Json>
          shared: boolean
          created_at: string
        }
        Insert: {
          id?: string
          org_id: string
          user_id: string
          name: string
          filters?: NonNullable<Json>
          shared?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          org_id?: string
          user_id?: string
          name?: string
          filters?: NonNullable<Json>
          shared?: boolean
          created_at?: string
        }
        Relationships: []
      }
      interviews: {
        Row: {
          candidate_response: string | null
          candidate_note: string | null
          candidate_responded_at: string | null
          time_zone: string | null
          slot_options: string[]
          application_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          id: string
          interviewer_ids: string[]
          meeting_url: string | null
          org_id: string
          scheduled_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          candidate_response?: string | null
          candidate_note?: string | null
          candidate_responded_at?: string | null
          time_zone?: string | null
          slot_options?: string[]
          application_id: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          interviewer_ids?: string[]
          meeting_url?: string | null
          org_id: string
          scheduled_at?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          candidate_response?: string | null
          candidate_note?: string | null
          candidate_responded_at?: string | null
          time_zone?: string | null
          slot_options?: string[]
          application_id?: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          interviewer_ids?: string[]
          meeting_url?: string | null
          org_id?: string
          scheduled_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interviews_application_id_org_id_fkey"
            columns: ["application_id", "org_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      jobs: {
        Row: {
          created_at: string
          created_by: string | null
          department: string | null
          description: string
          employment_type: string | null
          form_schema: NonNullable<Json>
          id: string
          location: string | null
          org_id: string
          published_at: string | null
          remote_type: string | null
          reply_within_days: number | null
          salary_currency: string
          salary_max: number | null
          salary_min: number | null
          slug: string
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string
          employment_type?: string | null
          form_schema?: NonNullable<Json>
          id?: string
          location?: string | null
          org_id: string
          published_at?: string | null
          remote_type?: string | null
          reply_within_days?: number | null
          salary_currency?: string
          salary_max?: number | null
          salary_min?: number | null
          slug: string
          status?: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string
          employment_type?: string | null
          form_schema?: NonNullable<Json>
          id?: string
          location?: string | null
          org_id?: string
          published_at?: string | null
          remote_type?: string | null
          reply_within_days?: number | null
          salary_currency?: string
          salary_max?: number | null
          salary_min?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_leads: {
        Row: {
          company: string | null
          company_size: string | null
          created_at: string
          current_ats: string | null
          email: string
          full_name: string | null
          hiring_volume: string | null
          id: string
          job_title: string | null
          kind: string
          landing_path: string | null
          message: string | null
          plan: string | null
          referrer: string | null
          source_path: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        Insert: {
          company?: string | null
          company_size?: string | null
          created_at?: string
          current_ats?: string | null
          email: string
          full_name?: string | null
          hiring_volume?: string | null
          id?: string
          job_title?: string | null
          kind: string
          landing_path?: string | null
          message?: string | null
          plan?: string | null
          referrer?: string | null
          source_path?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          company?: string | null
          company_size?: string | null
          created_at?: string
          current_ats?: string | null
          email?: string
          full_name?: string | null
          hiring_volume?: string | null
          id?: string
          job_title?: string | null
          kind?: string
          landing_path?: string | null
          message?: string | null
          plan?: string | null
          referrer?: string | null
          source_path?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      notes: {
        Row: {
          application_id: string
          author_id: string | null
          body: string
          created_at: string
          id: string
          mentions: string[]
          org_id: string
          updated_at: string
        }
        Insert: {
          application_id: string
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          mentions?: string[]
          org_id: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          mentions?: string[]
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_application_id_org_id_fkey"
            columns: ["application_id", "org_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      org_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          branding: NonNullable<Json>
          created_at: string
          custom_domain: string | null
          id: string
          name: string
          plan: string
          settings: NonNullable<Json>
          slug: string
          updated_at: string
        }
        Insert: {
          branding?: NonNullable<Json>
          created_at?: string
          custom_domain?: string | null
          id?: string
          name: string
          plan?: string
          settings?: NonNullable<Json>
          slug: string
          updated_at?: string
        }
        Update: {
          branding?: NonNullable<Json>
          created_at?: string
          custom_domain?: string | null
          id?: string
          name?: string
          plan?: string
          settings?: NonNullable<Json>
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      pipeline_stages: {
        Row: {
          created_at: string
          id: string
          job_id: string
          kind: Database["public"]["Enums"]["stage_kind"]
          name: string
          org_id: string
          position: number
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          kind: Database["public"]["Enums"]["stage_kind"]
          name: string
          org_id: string
          position: number
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          kind?: Database["public"]["Enums"]["stage_kind"]
          name?: string
          org_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_job_id_org_id_fkey"
            columns: ["job_id", "org_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      resumes: {
        Row: {
          candidate_id: string | null
          created_at: string
          file_name: string
          id: string
          mime_type: string
          org_id: string
          parse_error: string | null
          parse_model: string | null
          parse_status: Database["public"]["Enums"]["parse_status"]
          parsed: Json | null
          raw_text: string | null
          size_bytes: number
          storage_path: string
        }
        Insert: {
          candidate_id?: string | null
          created_at?: string
          file_name: string
          id?: string
          mime_type: string
          org_id: string
          parse_error?: string | null
          parse_model?: string | null
          parse_status?: Database["public"]["Enums"]["parse_status"]
          parsed?: Json | null
          raw_text?: string | null
          size_bytes: number
          storage_path: string
        }
        Update: {
          candidate_id?: string | null
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string
          org_id?: string
          parse_error?: string | null
          parse_model?: string | null
          parse_status?: Database["public"]["Enums"]["parse_status"]
          parsed?: Json | null
          raw_text?: string | null
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "resumes_candidate_id_org_id_fkey"
            columns: ["candidate_id", "org_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "resumes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scorecards: {
        Row: {
          author_id: string | null
          created_at: string
          id: string
          interview_id: string
          notes: string | null
          org_id: string
          ratings: NonNullable<Json>
          recommendation: string | null
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          created_at?: string
          id?: string
          interview_id: string
          notes?: string | null
          org_id: string
          ratings?: NonNullable<Json>
          recommendation?: string | null
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          id?: string
          interview_id?: string
          notes?: string | null
          org_id?: string
          ratings?: NonNullable<Json>
          recommendation?: string | null
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scorecards_interview_id_org_id_fkey"
            columns: ["interview_id", "org_id"]
            isOneToOne: false
            referencedRelation: "interviews"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: {
        Args: { p_token: string }
        Returns: string
      }
      cancel_interview: {
        Args: { p_interview: string }
        Returns: undefined
      }
      create_organization: {
        Args: { p_name: string; p_slug: string }
        Returns: string
      }
      delete_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_candidate: {
        Args: { p_org: string; p_candidate: string }
        Returns: undefined
      }
      delete_organization: {
        Args: { p_org: string; p_owner: string }
        Returns: undefined
      }
      org_response_record: {
        Args: { p_org: string }
        Returns: {
          applicants: number
          median_days: number | null
          replied: number
        }[]
      }
      pending_file_deletions: {
        Args: { p_limit?: number }
        Returns: { id: number; bucket: string; path: string }[]
      }
      finish_file_deletions: {
        Args: { p_ids: number[] }
        Returns: undefined
      }
      portal_rejection_feedback: {
        Args: { p_application: string }
        Returns: { feedback: string; ai_drafted: boolean }[]
      }
      portal_future_roles: {
        Args: { p_application: string }
        Returns: { offered: boolean; open_until: string | null }[]
      }
      portal_set_future_roles: {
        Args: { p_application: string; p_open: boolean }
        Returns: string | null
      }
      second_look: {
        Args: { p_job: string }
        Returns: {
          candidate_id: string
          full_name: string
          application_id: string
          job_title: string
          department: string | null
          same_department: boolean
          ended_at: string
          withdrew: boolean
          rejection_category: string | null
          invited_at: string | null
          scorecards: Json
        }[]
      }
      invite_second_look: {
        Args: { p_job: string; p_candidate: string }
        Returns: boolean
      }
      portal_reply_promises: {
        Args: never
        Returns: {
          application_id: string
          due_at: string
          first_reply_at: string | null
        }[]
      }
      portal_request_deletion: {
        Args: { p_application: string }
        Returns: boolean
      }
      portal_deletion_requested_at: {
        Args: { p_application: string }
        Returns: string | null
      }
      leave_organization: {
        Args: { p_org: string }
        Returns: undefined
      }
      replace_invitations: {
        Args: { p_org: string; p_invites: Json }
        Returns: { email: string; role: Database["public"]["Enums"]["org_role"]; token: string }[]
      }
      claim_email_batch: {
        Args: { p_limit?: number; p_ids?: string[] | null }
        Returns: Database["public"]["Tables"]["email_outbox"]["Row"][]
      }
      portal_applications: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      portal_application: {
        Args: { p_application: string }
        Returns: Json
      }
      portal_respond_interview: {
        Args: { p_interview: string; p_response: string; p_note?: string | null }
        Returns: undefined
      }
      bulk_move_applications: {
        Args: {
          p_applications: string[]
          p_stage?: string | null
          p_kind?: Database["public"]["Enums"]["stage_kind"] | null
        }
        Returns: string[]
      }
      portal_pick_slot: {
        Args: { p_interview: string; p_slot: string }
        Returns: undefined
      }
      offer_interview_slots: {
        Args: {
          p_application: string
          p_title: string
          p_slots: string[]
          p_duration: number
          p_interviewers: string[]
          p_meeting_url?: string | null
          p_time_zone?: string | null
        }
        Returns: string
      }
      portal_withdraw: {
        Args: { p_application: string; p_reason?: string | null }
        Returns: undefined
      }
      rate_limit_hit: {
        Args: { p_bucket: string; p_key: string; p_limit: number; p_window_seconds: number }
        Returns: number
      }
      purge_rate_limits: {
        Args: never
        Returns: number
      }
      claim_abandoned_resumes: {
        Args: { p_older_than: string; p_limit: number }
        Returns: string[]
      }
      record_application_demographics: {
        Args: { p_application: string; p_values: Json }
        Returns: undefined
      }
      demographics_summary: {
        Args: { p_org: string; p_job?: string | null }
        Returns: Json
      }
      is_org_member_email: {
        Args: { p_org: string; p_email: string }
        Returns: boolean
      }
      portal_update_application: {
        Args: {
          p_application: string
          p_full_name: string
          p_phone: string | null
          p_location: string | null
          p_links: Json
          p_answers: Json
        }
        Returns: Json
      }
      apply_billing_sync: {
        Args: { p_customer: string; p_fetched_at: string; p_account: Json; p_plan: string }
        Returns: string | null
      }
      org_usage: {
        Args: { p_org: string }
        Returns: { open_jobs: number; seats_used: number; max_open_jobs: number | null; max_seats: number | null }[]
      }
      org_insights: {
        Args: { p_org: string }
        Returns: Json
      }
      schedule_interview: {
        Args: {
          p_application: string
          p_title: string
          p_scheduled_at: string
          p_duration: number
          p_interviewers: string[]
          p_meeting_url?: string | null
        }
        Returns: string
      }
      job_summaries: {
        Args: { p_org: string }
        Returns: {
          id: string
          title: string
          slug: string
          status: Database["public"]["Enums"]["job_status"]
          department: string | null
          location: string | null
          published_at: string | null
          updated_at: string
          total: number
          active: number
          new_this_week: number
        }[]
      }
      move_application: {
        Args: {
          p_application: string
          p_stage: string
          p_reason?: string | null
          p_category?: string | null
          p_visible_at?: string | null
          p_email?: boolean
          p_feedback?: string | null
          p_feedback_ai?: boolean
        }
        Returns: Json
      }
      reject_applications: {
        Args: {
          p_applications: string[]
          p_reason?: string | null
          p_category?: string | null
          p_visible_at?: string | null
          p_email?: boolean
        }
        Returns: string[]
      }
      org_directory: {
        Args: { p_org: string }
        Returns: {
          user_id: string
          full_name: string | null
          email: string
          role: Database["public"]["Enums"]["org_role"]
          joined_at: string
        }[]
      }
      org_overview: {
        Args: { p_org: string }
        Returns: {
          open_jobs: number
          active_applications: number
          new_this_week: number
          hired_this_month: number
        }[]
      }
      submit_application: {
        Args: {
          p_job_id: string
          p_resume_id: string | null
          p_email: string
          p_full_name: string
          p_phone: string | null
          p_location: string | null
          p_links: Json
          p_answers: Json
          p_ai_prefilled_fields: string[]
          p_source: string | null
        }
        Returns: string
      }
    }
    Enums: {
      job_status: "draft" | "open" | "closed" | "archived"
      org_role: "owner" | "admin" | "recruiter" | "hiring_manager" | "interviewer"
      parse_status: "pending" | "processing" | "succeeded" | "failed"
      stage_kind: "applied" | "screen" | "interview" | "offer" | "hired" | "rejected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]
