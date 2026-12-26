// Public portfolio share helpers. Tokens are bearer secrets: 32 random bytes
// rendered as lowercase hex. They must never be derived from Math.random or a
// timestamp. The database function get_shared_portfolio validates this exact
// shape before returning any portfolio content.

import { z } from "zod";

export const SHARE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;
export const SHARE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export function generateShareToken(): string {
  const bytes = new Uint8Array(32);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error("Secure random generation is unavailable in this browser.");
  }
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function shareExpiry(now: number = Date.now()): string {
  return new Date(now + SHARE_LIFETIME_MS).toISOString();
}

export function shareUrl(token: string): string {
  if (typeof window === "undefined") return `/p/${token}`;
  return `${window.location.origin}/p/${token}`;
}

export function isValidShareToken(token: string): boolean {
  return SHARE_TOKEN_PATTERN.test(token);
}

const sharedItemSchema = z.record(z.string(), z.unknown());

export const sharedSectionSchema = z.object({
  type: z.enum(["about", "skills", "projects", "experience", "education", "evidence"]),
  title: z.string(),
  content: z.string(),
  items: z.array(sharedItemSchema),
});

export const sharedPortfolioSchema = z.object({
  title: z.string(),
  fullName: z.string(),
  headline: z.string().nullable().optional(),
  sections: z.array(sharedSectionSchema),
});

export type SharedSection = z.infer<typeof sharedSectionSchema>;
export type SharedPortfolio = z.infer<typeof sharedPortfolioSchema>;

export type SharedPortfolioState =
  | { status: "loading" }
  | { status: "ready"; portfolio: SharedPortfolio }
  | { status: "missing" }
  | { status: "error"; message: string };
