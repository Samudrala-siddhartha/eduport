-- 0010_career_intelligence_and_rbac.sql
-- Incremental, backward-compatible migration for the 7 Student Intelligence Modules
-- and Skill Freshness tracking. Preserves all existing student data.

-- 1. Skill Decay & Freshness Radar: extend existing skills table if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'skills'
  ) THEN
    ALTER TABLE public.skills
      ADD COLUMN IF NOT EXISTS last_active_date TIMESTAMPTZ NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS linked_projects JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE INDEX IF NOT EXISTS idx_skills_user_last_active
      ON public.skills (user_id, last_active_date ASC);
  END IF;
END $$;

-- 2. Placement Rejection & Round-Failure Vault
CREATE TABLE IF NOT EXISTS public.drive_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  round_failed TEXT NOT NULL CHECK (round_failed IN ('Aptitude', 'Coding', 'Technical', 'HR', 'Other')),
  missed_topic TEXT NOT NULL,
  drive_date DATE NOT NULL,
  personal_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_drive_feedback_user_date
  ON public.drive_feedback (user_id, drive_date DESC);

ALTER TABLE public.drive_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "drive_feedback_owner_all" ON public.drive_feedback;
CREATE POLICY "drive_feedback_owner_all" ON public.drive_feedback
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Grill Me: Portfolio-Specific Question Engine
CREATE TABLE IF NOT EXISTS public.grill_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tech_tag TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  question_text TEXT NOT NULL,
  expected_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_ai_generated BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grill_questions_tag
  ON public.grill_questions (lower(tech_tag));

ALTER TABLE public.grill_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "grill_questions_read_authenticated" ON public.grill_questions;
CREATE POLICY "grill_questions_read_authenticated" ON public.grill_questions
  FOR SELECT
  TO authenticated
  USING (true);

CREATE TABLE IF NOT EXISTS public.grill_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  question_id UUID NOT NULL REFERENCES public.grill_questions(id) ON DELETE CASCADE,
  answer_text TEXT,
  confidence_rating TEXT NOT NULL CHECK (confidence_rating IN ('Confident', 'Need Practice', 'Missed')),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grill_attempts_user_project
  ON public.grill_attempts (user_id, project_id, attempted_at DESC);

ALTER TABLE public.grill_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "grill_attempts_owner_all" ON public.grill_attempts;
CREATE POLICY "grill_attempts_owner_all" ON public.grill_attempts
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Project-First Mini-Track
CREATE TABLE IF NOT EXISTS public.mini_tracks (
  id TEXT PRIMARY KEY,
  project_title TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  estimated_hours INTEGER NOT NULL DEFAULT 4,
  outcome_summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mini_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mini_tracks_read_authenticated" ON public.mini_tracks;
CREATE POLICY "mini_tracks_read_authenticated" ON public.mini_tracks
  FOR SELECT
  TO authenticated
  USING (true);

CREATE TABLE IF NOT EXISTS public.mini_track_steps (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES public.mini_tracks(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  concept_name TEXT NOT NULL,
  free_resource_url TEXT NOT NULL,
  skill_name TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mini_track_steps_track
  ON public.mini_track_steps (track_id, step_order ASC);

ALTER TABLE public.mini_track_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mini_track_steps_read_authenticated" ON public.mini_track_steps;
CREATE POLICY "mini_track_steps_read_authenticated" ON public.mini_track_steps
  FOR SELECT
  TO authenticated
  USING (true);

CREATE TABLE IF NOT EXISTS public.mini_track_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES public.mini_tracks(id) ON DELETE CASCADE,
  completed_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, track_id)
);

ALTER TABLE public.mini_track_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mini_track_progress_owner_all" ON public.mini_track_progress;
CREATE POLICY "mini_track_progress_owner_all" ON public.mini_track_progress
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Seed 4 curated Mini-Tracks
INSERT INTO public.mini_tracks (id, project_title, difficulty, estimated_hours, outcome_summary)
VALUES
  ('expense-tracker', 'Student Expense Tracker', 'beginner', 5, 'Build a personal expense tracker with category filtering, monthly totals, and local/cloud persistence.'),
  ('weather-dashboard', 'Weather Dashboard', 'beginner', 4, 'Create a responsive weather dashboard consuming a live forecast API with search and 5-day outlook.'),
  ('personal-portfolio', 'Personal Portfolio', 'beginner', 6, 'Design and deploy a clean developer portfolio showcasing projects, skills, and verified credentials.'),
  ('task-manager', 'Task Management Application', 'intermediate', 8, 'Build a full-featured task manager with priorities, due dates, status boards, and persistent storage.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.mini_track_steps (id, track_id, step_order, concept_name, free_resource_url, skill_name)
VALUES
  ('et-1', 'expense-tracker', 1, 'State & Controlled Forms', 'https://react.dev/learn/sharing-state-between-components', 'React'),
  ('et-2', 'expense-tracker', 2, 'Array Reduce & Category Grouping', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reduce', 'JavaScript'),
  ('et-3', 'expense-tracker', 3, 'Persistent Storage & Validation', 'https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage', 'TypeScript'),
  ('wd-1', 'weather-dashboard', 1, 'Async Fetch & Error Handling', 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', 'JavaScript'),
  ('wd-2', 'weather-dashboard', 2, 'Debounced Search Input', 'https://react.dev/reference/react/useEffect', 'React'),
  ('wd-3', 'weather-dashboard', 3, 'Responsive Grid Layout', 'https://mui.com/material-ui/react-grid/', 'Material UI'),
  ('pp-1', 'personal-portfolio', 1, 'Semantic HTML & Accessibility', 'https://web.dev/learn/accessibility/', 'HTML/CSS'),
  ('pp-2', 'personal-portfolio', 2, 'Component-Driven UI', 'https://react.dev/learn/thinking-in-react', 'React'),
  ('pp-3', 'personal-portfolio', 3, 'Deployment & Custom Metadata', 'https://vitejs.dev/guide/static-deploy.html', 'Git'),
  ('tm-1', 'task-manager', 1, 'Relational Data Modeling', 'https://supabase.com/docs/guides/database/tables', 'PostgreSQL'),
  ('tm-2', 'task-manager', 2, 'Row-Level Security Policies', 'https://supabase.com/docs/guides/database/postgres/row-level-security', 'Supabase'),
  ('tm-3', 'task-manager', 3, 'Optimistic UI Updates', 'https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates', 'TypeScript')
ON CONFLICT (id) DO NOTHING;

-- Seed curated Grill Me questions
INSERT INTO public.grill_questions (id, tech_tag, difficulty, question_text, expected_points, is_ai_generated)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'React', 'intermediate', 'How did you manage state and avoid unnecessary re-renders in your React components?', '["Explain local vs lifted state", "Mention memoization or key props", "Describe data fetching lifecycle"]'::jsonb, false),
  ('11111111-1111-4111-8111-111111111102', 'TypeScript', 'intermediate', 'How do you type API responses and prevent runtime type mismatches in this project?', '["Mention Zod or runtime validation", "Explain strict interfaces/types", "Describe narrowing unknown errors"]'::jsonb, false),
  ('11111111-1111-4111-8111-111111111103', 'Supabase', 'intermediate', 'How does Row-Level Security (RLS) protect user data in your Supabase tables?', '["Explain auth.uid() policy checks", "Mention separation of anon vs service role", "Describe preventing IDOR"]'::jsonb, false),
  ('11111111-1111-4111-8111-111111111104', 'Authentication', 'advanced', 'Walk through how your application verifies user roles on the server rather than trusting the client.', '["Never trust client-sent role", "Verify JWT/session server-side", "Check user_roles table with has_role()"]'::jsonb, false),
  ('11111111-1111-4111-8111-111111111105', 'PostgreSQL', 'intermediate', 'What indexes did you add for frequent queries, and how do foreign keys preserve data integrity?', '["Composite indexes on user_id + timestamp", "ON DELETE CASCADE vs RESTRICT", "Preventing orphan records"]'::jsonb, false)
ON CONFLICT (id) DO NOTHING;
