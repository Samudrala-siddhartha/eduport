-- Least-privilege Data API grants for EduPort account-owned tables.
-- RLS remains the row boundary; these grants remove direct signed-out access.
REVOKE ALL PRIVILEGES ON TABLE
  public.education,
  public.experience,
  public.portfolio,
  public.profiles,
  public.roadmaps,
  public.skill_gap_assessments,
  public.skills,
  public.target_roles,
  public.task_completions,
  public.user_data,
  public.user_roles
FROM anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.education,
  public.experience,
  public.portfolio,
  public.profiles,
  public.roadmaps,
  public.skill_gap_assessments,
  public.skills,
  public.target_roles,
  public.task_completions,
  public.user_data,
  public.user_roles
TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.education,
  public.experience,
  public.portfolio,
  public.roadmaps,
  public.skill_gap_assessments,
  public.skills,
  public.target_roles,
  public.task_completions,
  public.user_data
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;

-- Role checks are callable only by authenticated users; role assignment remains trigger/service-only.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;