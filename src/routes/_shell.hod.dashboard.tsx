import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/hod/dashboard")({
  head: () => ({
    meta: [{ title: "HOD Dashboard — EduPort" }],
  }),
  component: () => <Navigate to="/hod" replace />,
});
