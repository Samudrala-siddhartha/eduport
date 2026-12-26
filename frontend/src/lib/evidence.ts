// Evidence file validation and storage-path helpers.
//
// Validation runs before upload and is repeated by the bucket's MIME/size
// limits. The bucket is private; previews use short-lived signed URLs only.

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_BUCKET = "evidence";

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/markdown",
] as const;

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".docx",
  ".pptx",
  ".xlsx",
  ".txt",
  ".md",
]);

export const BLOCKED_EVIDENCE_EXTENSIONS = [
  ".exe",
  ".msi",
  ".bat",
  ".cmd",
  ".sh",
  ".com",
  ".scr",
  ".js",
  ".mjs",
  ".cjs",
  ".jar",
  ".apk",
  ".docm",
  ".xlsm",
  ".pptm",
  ".xltm",
  ".potm",
  ".dotm",
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".xhtml",
  ".php",
  ".py",
  ".rb",
  ".pl",
  ".ps1",
  ".vbs",
  ".hta",
  ".lnk",
  ".iso",
  ".dll",
  ".so",
  ".dmg",
  ".pkg",
  ".deb",
  ".rpm",
  ".app",
  ".zip",
  ".rar",
  ".7z",
  ".gz",
  ".tar",
] as const;

const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain",
  ".md": "text/markdown",
};

export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

export function sanitizeEvidenceFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "evidence";
  const cleaned = base
    .replace(/[\p{Cc}]/gu, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || "evidence";
}

export function blockedEvidenceReason(fileName: string): string | null {
  const lower = fileName.toLowerCase();
  const segments = lower.split(".");
  const blockedSegment = BLOCKED_EVIDENCE_EXTENSIONS.find((ext) =>
    segments.some((segment, index) => index > 0 && `.${segment}` === ext),
  );
  if (blockedSegment) {
    return "Blocked for safety: executables, scripts, archives, SVG/HTML files and macro-enabled documents are not allowed in the evidence vault.";
  }
  const ext = fileExtension(lower);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return "Unsupported file type. Upload a PDF, image, Word, PowerPoint, Excel, text or Markdown file.";
  }
  return null;
}

function hasBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function magicMatches(ext: string, bytes: Uint8Array): boolean {
  switch (ext) {
    case ".pdf":
      return hasBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case ".png":
      return hasBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".jpg":
    case ".jpeg":
      return hasBytes(bytes, [0xff, 0xd8, 0xff]);
    case ".webp":
      return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP";
    case ".docx":
    case ".pptx":
    case ".xlsx":
      return hasBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) || hasBytes(bytes, [0x50, 0x4b, 0x05, 0x06]);
    case ".txt":
    case ".md": {
      if (bytes.includes(0)) return false;
      const start = ascii(bytes, 0, Math.min(bytes.length, 64)).trim().toLowerCase();
      return (
        !start.startsWith("<!doctype") &&
        !start.startsWith("<html") &&
        !start.startsWith("<svg") &&
        !start.startsWith("<script")
      );
    }
    default:
      return false;
  }
}

export interface EvidenceFileValidation {
  ok: boolean;
  reason?: string;
  mimeType?: string;
  extension?: string;
  safeName?: string;
}

export async function validateEvidenceFile(file: File): Promise<EvidenceFileValidation> {
  if (!file || file.size === 0) {
    return { ok: false, reason: "Choose a non-empty file." };
  }
  if (file.size > MAX_EVIDENCE_BYTES) {
    return { ok: false, reason: "File is larger than the 10 MB limit." };
  }

  const safeName = sanitizeEvidenceFileName(file.name);
  const ext = fileExtension(safeName);
  const blocked = blockedEvidenceReason(safeName);
  if (blocked) return { ok: false, reason: blocked };

  const expectedMime = MIME_BY_EXTENSION[ext];
  if (!expectedMime) {
    return { ok: false, reason: "Unsupported file type." };
  }

  const declared = (file.type || "").toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== expectedMime) {
    return { ok: false, reason: "The file's declared type does not match its extension." };
  }

  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (!magicMatches(ext, header)) {
    return { ok: false, reason: "The file contents do not match a supported file type." };
  }

  return { ok: true, mimeType: expectedMime, extension: ext, safeName };
}

export function evidenceStoragePath(userId: string, safeName: string): string {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${userId}/${id}/${safeName}`;
}

export function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
