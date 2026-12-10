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
      applications: {
        Row: {
          ai_prefilled_fields: string[]
          answers: NonNullable<Json>
          candidate_id: string
          created_at: string
          id: string
          job_id: string
          org_id: string
          rejected_reason: string | null
          resume_id: string | null
          source: string | null
          stage_id: string
          updated_at: string
        }
        Insert: {
          ai_prefilled_fields?: string[]
          answers?: NonNullable<Json>
          candidate_id: string
          created_at?: string
          id?: string
          job_id: string
          org_id: string
          rejected_reason?: string | null
          resume_id?: string | null
          source?: string | null
          stage_id: string
          updated_at?: string
        }
        Update: {
          ai_prefilled_fields?: string[]
          answers?: NonNullable<Json>
          candidate_id?: string
          created_at?: string
          id?: string
          job_id?: string
          org_id?: string
          rejected_reason?: string | null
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
      interviews: {
        Row: {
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
      notes: {
        Row: {
          application_id: string
          author_id: string
          body: string
          created_at: string
          id: string
          mentions: string[]
          org_id: string
          updated_at: string
        }
        Insert: {
          application_id: string
          author_id: string
          body: string
          created_at?: string
          id?: string
          mentions?: string[]
          org_id: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          author_id?: string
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
          author_id: string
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
          author_id: string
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
          author_id?: string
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
      create_organization: {
        Args: { p_name: string; p_slug: string }
        Returns: string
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
