import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/skills/inventory")({
  head: () => ({
    meta: [{ title: "Skills Inventory — EduPort" }],
  }),
  component: () => <Navigate to="/skills" replace />,
});
