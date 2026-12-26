import { describe, expect, it } from "vitest";
import {
  clearUserOfflineData,
  enqueueOfflineOperation,
  getPendingOperations,
  resolveConflictInState,
  synchronizePendingQueue,
} from "@/lib/offline-db";

describe("Offline-first sync engine", () => {
  it("handles queue operations safely even when IndexedDB is unavailable in node/jsdom", async () => {
    await enqueueOfflineOperation({
      id: "op-1",
      userId: "user-1",
      type: "roadmap.task_toggle",
      payload: { roadmapId: "rm-1", taskId: "t-1", done: true },
      baseUpdatedAt: null,
      version: 1,
    });
    const ops = await getPendingOperations("user-1");
    expect(Array.isArray(ops)).toBe(true);
    await synchronizePendingQueue("user-1", async () => ({ ok: true }));
    resolveConflictInState("op-1");
    await clearUserOfflineData("user-1");
  });
});
