import { describe, expect, it } from "vitest";
import {
  blockedEvidenceReason,
  evidenceStoragePath,
  fileExtension,
  formatBytes,
  sanitizeEvidenceFileName,
} from "@/lib/evidence";

describe("evidence file validation helpers", () => {
  it("blocks executables, scripts, archives and macro-enabled documents", () => {
    for (const name of [
      "setup.exe",
      "run.ps1",
      "payload.svg",
      "page.html",
      "macro.docm",
      "sheet.xlsm",
      "bundle.zip",
      "photo.jpg.exe",
    ]) {
      expect(blockedEvidenceReason(name)).not.toBeNull();
    }
  });

  it("allows the documented evidence types", () => {
    for (const name of [
      "cv.pdf",
      "shot.png",
      "photo.jpeg",
      "image.webp",
      "notes.docx",
      "deck.pptx",
      "sheet.xlsx",
      "readme.txt",
      "notes.md",
    ]) {
      expect(blockedEvidenceReason(name)).toBeNull();
    }
  });

  it("sanitizes traversal, control characters and long names", () => {
    expect(sanitizeEvidenceFileName("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeEvidenceFileName("my\u0000file.pdf")).toBe("myfile.pdf");
    expect(sanitizeEvidenceFileName("   ")).toBe("evidence");
    expect(sanitizeEvidenceFileName(`${"a".repeat(300)}.pdf`).length).toBeLessThanOrEqual(120);
  });

  it("keeps storage paths scoped to the user id", () => {
    const path = evidenceStoragePath("user-123", "cv.pdf");
    expect(path.startsWith("user-123/")).toBe(true);
    expect(path.endsWith("/cv.pdf")).toBe(true);
    expect(path.split("/")).toHaveLength(3);
  });

  it("reports extensions and readable sizes", () => {
    expect(fileExtension("Report.PDF")).toBe(".pdf");
    expect(fileExtension("no-extension")).toBe("");
    expect(formatBytes(undefined)).toBe("");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});
