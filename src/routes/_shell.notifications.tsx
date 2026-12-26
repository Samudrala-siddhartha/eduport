import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";

import { PageHeader, SectionCard, EmptyState } from "@/features/ui";
import { clearNotifications, markNotificationRead, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — EduPort" },
      {
        name: "description",
        content: "Task reminders, share-link expiry alerts and roadmap updates.",
      },
      { property: "og:title", content: "Notifications — EduPort" },
      {
        property: "og:description",
        content: "Task reminders, share-link expiry alerts and roadmap updates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const data = useEduData();
  const unread = data.notifications.filter((n) => !n.read).length;

  return (
    <Box>
      <PageHeader
        title="Notifications"
        subtitle="Reminders and updates from your roadmap and portfolio."
        action={
          data.notifications.length > 0 ? (
            <Button onClick={clearNotifications} sx={{ textTransform: "none" }}>
              Clear all
            </Button>
          ) : undefined
        }
      />

      <SectionCard title={unread > 0 ? `${unread} unread` : "All caught up"}>
        {data.notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            body="Completing roadmap tasks and creating portfolio shares generates reminders here."
          />
        ) : (
          <List disablePadding>
            {data.notifications.map((n) => (
              <ListItem
                key={n.id}
                disableGutters
                divider
                secondaryAction={
                  !n.read ? (
                    <Button
                      size="small"
                      onClick={() => markNotificationRead(n.id)}
                      sx={{ textTransform: "none", minWidth: 0 }}
                    >
                      Mark read
                    </Button>
                  ) : null
                }
              >
                <ListItemText
                  primary={
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                      <Typography sx={{ fontWeight: n.read ? 400 : 600, fontSize: 14 }}>
                        {n.title}
                      </Typography>
                      <Chip size="small" label={n.kind.replace("-", " ")} variant="outlined" />
                    </Stack>
                  }
                  secondary={`${n.body} · ${new Date(n.createdAt).toLocaleString()}`}
                />
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>
    </Box>
  );
}
