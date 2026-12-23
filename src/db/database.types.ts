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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      participant: {
        Row: {
          created_at: string
          id: string
          name: string
          own_tree_id: string | null
          rejoin_version: number
          round_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          own_tree_id?: string | null
          rejoin_version?: number
          round_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          own_tree_id?: string | null
          rejoin_version?: number
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "participant_own_tree_id_fkey"
            columns: ["own_tree_id"]
            isOneToOne: false
            referencedRelation: "tree"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participant_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "round"
            referencedColumns: ["id"]
          },
        ]
      }
      rating: {
        Row: {
          beer: number | null
          beer_name: string | null
          created_at: string
          id: string
          participant_id: string
          praise: string | null
          schnaps: number | null
          schnaps_name: string | null
          tree_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beer?: number | null
          beer_name?: string | null
          created_at?: string
          id?: string
          participant_id: string
          praise?: string | null
          schnaps?: number | null
          schnaps_name?: string | null
          tree_id: string
          updated_at?: string
        }
        Update: {
          beer?: number | null
          beer_name?: string | null
          created_at?: string
          id?: string
          participant_id?: string
          praise?: string | null
          schnaps?: number | null
          schnaps_name?: string | null
          tree_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rating_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participant"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_tree_id_fkey"
            columns: ["tree_id"]
            isOneToOne: false
            referencedRelation: "tree"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_criteria: {
        Row: {
          bonus: boolean
          id: string
          name: string
          position: number
          round_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          bonus?: boolean
          id?: string
          name: string
          position: number
          round_id: string
          weight?: number
        }
        Update: {
          bonus?: boolean
          id?: string
          name?: string
          position?: number
          round_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "rating_criteria_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "round"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_value: {
        Row: {
          criterion_id: string
          id: string
          rating_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          criterion_id: string
          id?: string
          rating_id: string
          value: number
        }
        Update: {
          criterion_id?: string
          id?: string
          rating_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "rating_value_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "rating_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rating_value_rating_id_fkey"
            columns: ["rating_id"]
            isOneToOne: false
            referencedRelation: "rating"
            referencedColumns: ["id"]
          },
        ]
      }
      round: {
        Row: {
          admin_pin_hash: string
          code: string
          created_at: string
          description: string | null
          id: string
          live_results: boolean
          logo_path: string | null
          name: string
          pin_failed_attempts: number
          pin_lock_count: number
          pin_locked_until: string | null
          status: Database["public"]["Enums"]["round_status"]
        }
        ComputedFields: never
        Insert: {
          admin_pin_hash: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          live_results?: boolean
          logo_path?: string | null
          name: string
          pin_failed_attempts?: number
          pin_lock_count?: number
          pin_locked_until?: string | null
          status?: Database["public"]["Enums"]["round_status"]
        }
        Update: {
          admin_pin_hash?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          live_results?: boolean
          logo_path?: string | null
          name?: string
          pin_failed_attempts?: number
          pin_lock_count?: number
          pin_locked_until?: string | null
          status?: Database["public"]["Enums"]["round_status"]
        }
        Relationships: []
      }
      session: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          participant_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          participant_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          participant_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participant"
            referencedColumns: ["id"]
          },
        ]
      }
      tree: {
        Row: {
          description: string | null
          height_cm: number | null
          id: string
          name: string
          photo_path: string | null
          position: number
          round_id: string
          species: Database["public"]["Enums"]["tree_species"] | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          height_cm?: number | null
          id?: string
          name: string
          photo_path?: string | null
          position: number
          round_id: string
          species?: Database["public"]["Enums"]["tree_species"] | null
        }
        Update: {
          description?: string | null
          height_cm?: number | null
          id?: string
          name?: string
          photo_path?: string | null
          position?: number
          round_id?: string
          species?: Database["public"]["Enums"]["tree_species"] | null
        }
        Relationships: [
          {
            foreignKeyName: "tree_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "round"
            referencedColumns: ["id"]
          },
        ]
      }
      tree_photo: {
        Row: {
          created_at: string
          id: string
          participant_id: string | null
          path: string
          round_id: string
          tree_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          participant_id?: string | null
          path: string
          round_id: string
          tree_id: string
        }
        Update: {
          created_at?: string
          id?: string
          participant_id?: string | null
          path?: string
          round_id?: string
          tree_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tree_photo_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participant"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tree_photo_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "round"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tree_photo_tree_id_fkey"
            columns: ["tree_id"]
            isOneToOne: false
            referencedRelation: "tree"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_criterion: {
        Args: { p_bonus?: boolean; p_name: string; p_round_id: string }
        Returns: {
          bonus: boolean
          id: string
          name: string
          position: number
          round_id: string
          weight: number
        }
        SetofOptions: {
          from: "*"
          to: "rating_criteria"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_tree: {
        Args: { p_fields: Json; p_round_id: string }
        Returns: {
          description: string | null
          height_cm: number | null
          id: string
          name: string
          photo_path: string | null
          position: number
          round_id: string
          species: Database["public"]["Enums"]["tree_species"] | null
        }
        SetofOptions: {
          from: "*"
          to: "tree"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_tree_photo: {
        Args: {
          p_participant_id: string | null
          p_path: string
          p_round_id: string
          p_tree_id: string
        }
        Returns: string
      }
      apply_preset: {
        Args: { p_criteria: Json; p_round_id: string }
        Returns: Json
      }
      assert_structure_editable: {
        Args: { p_round_id: string }
        Returns: undefined
      }
      claim_pin_attempt: {
        Args: { p_now: string; p_round_id: string }
        Returns: Json
      }
      create_round: {
        Args: {
          p_code: string
          p_criteria: Json
          p_description: string
          p_name: string
          p_pin_hash: string
        }
        Returns: {
          admin_pin_hash: string
          code: string
          created_at: string
          description: string | null
          id: string
          live_results: boolean
          logo_path: string | null
          name: string
          pin_failed_attempts: number
          pin_lock_count: number
          pin_locked_until: string | null
          status: Database["public"]["Enums"]["round_status"]
        }
        SetofOptions: {
          from: "*"
          to: "round"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_criterion: {
        Args: { p_criterion_id: string; p_round_id: string }
        Returns: Json
      }
      delete_tree: {
        Args: { p_round_id: string; p_tree_id: string }
        Returns: string
      }
      load_round_ratings: { Args: { p_round_id: string }; Returns: Json }
      move_criterion: {
        Args: {
          p_criterion_id: string
          p_direction: string
          p_round_id: string
        }
        Returns: boolean
      }
      move_tree: {
        Args: { p_direction: string; p_round_id: string; p_tree_id: string }
        Returns: boolean
      }
      purge_expired: { Args: { p_now: string }; Returns: Json }
      rating_value_counts: {
        Args: { p_participant_id?: string; p_round_id: string }
        Returns: Json
      }
      reset_pin_attempts: { Args: { p_round_id: string }; Returns: undefined }
      save_rating: {
        Args: {
          p_beer?: number
          p_beer_name?: string
          p_participant_id: string
          p_praise: string
          p_round_id: string
          p_schnaps?: number
          p_schnaps_name?: string
          p_shown_position: number
          p_tree_id: string
          p_values: Json
        }
        Returns: Json
      }
      set_own_tree: {
        Args: {
          p_participant_id: string
          p_round_id: string
          p_tree_id: string
        }
        Returns: Json
      }
      set_round_status: {
        Args: {
          p_round_id: string
          p_to: Database["public"]["Enums"]["round_status"]
        }
        Returns: Json
      }
      tree_praise: { Args: { p_round_id: string }; Returns: Json }
    }
    Enums: {
      round_status: "setup" | "active" | "finished"
      tree_species:
        | "nordmann"
        | "fichte"
        | "blaufichte"
        | "nobilis"
        | "kiefer"
        | "douglasie"
        | "birke"
        | "kuenstlich"
        | "andere"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export const Constants = {
  public: {
    Enums: {
      round_status: ["setup", "active", "finished"],
      tree_species: [
        "nordmann",
        "fichte",
        "blaufichte",
        "nobilis",
        "kiefer",
        "douglasie",
        "birke",
        "kuenstlich",
        "andere",
      ],
    },
  },
} as const
