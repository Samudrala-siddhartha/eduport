import { describe, expect, it } from "vitest";
import {
  SHARE_LIFETIME_MS,
  SHARE_TOKEN_PATTERN,
  generateShareToken,
  isValidShareToken,
  shareExpiry,
  shareUrl,
  sharedPortfolioSchema,
} from "@/lib/share";

describe("portfolio share tokens", () => {
  it("generates 64 lowercase hex characters", () => {
    for (let i = 0; i < 20; i++) {
      const token = generateShareToken();
      expect(token).toMatch(SHARE_TOKEN_PATTERN);
      expect(token).toHaveLength(64);
      expect(token).toBe(token.toLowerCase());
    }
  });

  it("never repeats a token", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateShareToken()));
    expect(tokens.size).toBe(50);
  });

  it("rejects legacy and malformed ids", () => {
    expect(isValidShareToken("share-abc123")).toBe(false);
    expect(isValidShareToken("")).toBe(false);
    expect(isValidShareToken("A".repeat(64))).toBe(false);
    expect(isValidShareToken("a".repeat(63))).toBe(false);
    expect(isValidShareToken("a".repeat(65))).toBe(false);
    expect(isValidShareToken(generateShareToken())).toBe(true);
  });

  it("expires after exactly seven days", () => {
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    expect(shareExpiry(now)).toBe(new Date(now + SHARE_LIFETIME_MS).toISOString());
    expect(SHARE_LIFETIME_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("builds a public path containing the token", () => {
    const token = generateShareToken();
    expect(shareUrl(token)).toContain(`/p/${token}`);
  });

  it("strips unexpected private fields from the public payload", () => {
    const parsed = sharedPortfolioSchema.parse({
      title: "Portfolio",
      fullName: "Student",
      email: "private@example.com",
      phone: "000",
      sections: [
        {
          type: "about",
          title: "About",
          content: "Hello",
          items: [],
          filePath: "user-1/private/cv.pdf",
          storageUrl: "https://private",
        },
      ],
    });
    expect(parsed).not.toHaveProperty("email");
    expect(parsed).not.toHaveProperty("phone");
    expect(parsed.sections[0]).not.toHaveProperty("filePath");
    expect(parsed.sections[0]).not.toHaveProperty("storageUrl");
  });
});
