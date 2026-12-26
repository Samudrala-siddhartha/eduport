export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      education: {
        Row: {
          degree: string;
          end_year: string;
          field: string;
          grade: string;
          id: string;
          institution: string;
          start_year: string;
          user_id: string;
        };
        Insert: {
          degree?: string;
          end_year?: string;
          field?: string;
          grade?: string;
          id: string;
          institution?: string;
          start_year?: string;
          user_id: string;
        };
        Update: {
          degree?: string;
          end_year?: string;
          field?: string;
          grade?: string;
          id?: string;
          institution?: string;
          start_year?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "education_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      experience: {
        Row: {
          end_month: string | null;
          id: string;
          org: string;
          role: string;
          start_month: string;
          summary: string;
          type: string;
          user_id: string;
        };
        Insert: {
          end_month?: string | null;
          id: string;
          org?: string;
          role?: string;
          start_month?: string;
          summary?: string;
          type?: string;
          user_id: string;
        };
        Update: {
          end_month?: string | null;
          id?: string;
          org?: string;
          role?: string;
          start_month?: string;
          summary?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "experience_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      portfolio: {
        Row: {
          sections: Json;
          share_links: Json;
          slug: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          sections?: Json;
          share_links?: Json;
          slug?: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          sections?: Json;
          share_links?: Json;
          slug?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_seed: string;
          bio: string;
          college: string;
          created_at: string;
          email: string;
          full_name: string;
          graduation_year: string;
          headline: string;
          id: string;
          links: Json;
          location: string;
          onboarded: boolean;
          phone: string;
          updated_at: string;
        };
        Insert: {
          avatar_seed?: string;
          bio?: string;
          college?: string;
          created_at?: string;
          email?: string;
          full_name?: string;
          graduation_year?: string;
          headline?: string;
          id: string;
          links?: Json;
          location?: string;
          onboarded?: boolean;
          phone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_seed?: string;
          bio?: string;
          college?: string;
          created_at?: string;
          email?: string;
          full_name?: string;
          graduation_year?: string;
          headline?: string;
          id?: string;
          links?: Json;
          location?: string;
          onboarded?: boolean;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      roadmaps: {
        Row: {
          budget: string;
          created_at: string;
          duration_weeks: number;
          feasibility: Json;
          id: string;
          phases: Json;
          role_id: string;
          role_title: string;
          start_date: string | null;
          status: string;
          tasks: Json;
          title: string;
          topics: Json;
          user_id: string;
          weekly_hours: number;
        };
        Insert: {
          budget?: string;
          created_at?: string;
          duration_weeks?: number;
          feasibility?: Json;
          id: string;
          phases?: Json;
          role_id?: string;
          role_title?: string;
          start_date?: string | null;
          status?: string;
          tasks?: Json;
          title?: string;
          topics?: Json;
          user_id: string;
          weekly_hours?: number;
        };
        Update: {
          budget?: string;
          created_at?: string;
          duration_weeks?: number;
          feasibility?: Json;
          id?: string;
          phases?: Json;
          role_id?: string;
          role_title?: string;
          start_date?: string | null;
          status?: string;
          tasks?: Json;
          title?: string;
          topics?: Json;
          user_id?: string;
          weekly_hours?: number;
        };
        Relationships: [
          {
            foreignKeyName: "roadmaps_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      skill_gap_assessments: {
        Row: {
          created_at: string;
          id: string;
          items: Json;
          readiness: number;
          readiness_explainer: Json;
          role_id: string;
          role_title: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id: string;
          items?: Json;
          readiness?: number;
          readiness_explainer?: Json;
          role_id?: string;
          role_title?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          items?: Json;
          readiness?: number;
          readiness_explainer?: Json;
          role_id?: string;
          role_title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "skill_gap_assessments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      skills: {
        Row: {
          category: string;
          id: string;
          level: number;
          name: string;
          source: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: string;
          id: string;
          level?: number;
          name: string;
          source?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string;
          id?: string;
          level?: number;
          name?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "skills_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      target_roles: {
        Row: {
          added_at: string;
          role_id: string;
          title: string;
          user_id: string;
        };
        Insert: {
          added_at?: string;
          role_id: string;
          title?: string;
          user_id: string;
        };
        Update: {
          added_at?: string;
          role_id?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "target_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      task_completions: {
        Row: {
          activity_date: string;
          activity_minutes: number;
          completed_at: string;
          id: string;
          roadmap_id: string;
          task_id: string;
          user_id: string;
        };
        Insert: {
          activity_date: string;
          activity_minutes?: number;
          completed_at?: string;
          id: string;
          roadmap_id: string;
          task_id: string;
          user_id: string;
        };
        Update: {
          activity_date?: string;
          activity_minutes?: number;
          completed_at?: string;
          id?: string;
          roadmap_id?: string;
          task_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_completions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_data: {
        Row: {
          data: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          data?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          data?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_data_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      consume_ai_quota: {
        Args: { _limit?: number };
        Returns: number;
      };
      get_shared_portfolio: { Args: { _share_token: string }; Returns: Json };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: {
      app_role: "student" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["student", "admin"],
    },
  },
} as const;
