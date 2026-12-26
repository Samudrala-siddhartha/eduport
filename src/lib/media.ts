// Private media storage helpers for the `eduport-private-media` bucket.
// Enforces 10 MB max, strict MIME + extension + magic-byte validation for
// JPEG, PNG, WebP, and PDF (plus image-only helper for profile avatars).
// Blocks executables, scripts, HTML, SVG, macro-enabled Office docs, and archives.

export const PRIVATE_MEDIA_BUCKET = "eduport-private-media";
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const ALLOWED_AVATAR_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const MEDIA_EXT_TO_MIME: Record<string, (typeof ALLOWED_MEDIA_MIME_TYPES)[number]> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const AVATAR_EXT_TO_MIME: Record<string, (typeof ALLOWED_AVATAR_MIME_TYPES)[number]> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const BLOCKED_EXTENSIONS = [
  ".exe", ".msi", ".bat", ".cmd", ".sh", ".com", ".scr", ".js", ".mjs", ".cjs",
  ".jar", ".apk", ".docm", ".xlsm", ".pptm", ".xltm", ".potm", ".dotm", ".svg",
  ".svgz", ".html", ".htm", ".xhtml", ".php", ".py", ".rb", ".pl", ".ps1", ".vbs",
  ".hta", ".lnk", ".iso", ".dll", ".so", ".dmg", ".pkg", ".deb", ".rpm", ".app",
  ".zip", ".rar", ".7z", ".gz", ".tar",
];

function getExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 100);
  return cleaned || "file";
}

function hasBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((v, i) => bytes[offset + i] === v);
}

function ascii(bytes: Uint8Array, offset: number, len: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + len));
}

function matchesMagicBytes(ext: string, header: Uint8Array): boolean {
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return hasBytes(header, [0xff, 0xd8, 0xff]);
    case ".png":
      return hasBytes(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".webp":
      return ascii(header, 0, 4) === "RIFF" && ascii(header, 8, 4) === "WEBP";
    case ".pdf":
      return hasBytes(header, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    default:
      return false;
  }
}

export interface MediaValidationResult {
  ok: boolean;
  reason?: string;
  mimeType?: string;
  extension?: string;
  safeName?: string;
}

export async function validateMediaFile(
  file: File,
  mode: "certificate" | "avatar" = "certificate",
): Promise<MediaValidationResult> {
  if (!file || file.size === 0) {
    return { ok: false, reason: "Please choose a non-empty file." };
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return { ok: false, reason: "File exceeds the 10 MB maximum size limit." };
  }

  const safeName = sanitizeFileName(file.name);
  const lower = safeName.toLowerCase();
  const segments = lower.split(".");
  const hasBlockedSegment = BLOCKED_EXTENSIONS.some((b) =>
    segments.some((seg, idx) => idx > 0 && `.${seg}` === b),
  );
  if (hasBlockedSegment) {
    return {
      ok: false,
      reason:
        "Blocked for security: executables, scripts, HTML/SVG, archives, and macro-enabled documents are not allowed.",
    };
  }

  const ext = getExt(lower);
  const allowedMap = mode === "avatar" ? AVATAR_EXT_TO_MIME : MEDIA_EXT_TO_MIME;
  const expectedMime = allowedMap[ext];
  if (!expectedMime) {
    return {
      ok: false,
      reason:
        mode === "avatar"
          ? "Profile photos must be JPEG, PNG, or WebP images."
          : "Only JPEG, PNG, WebP images and PDF documents are supported.",
    };
  }

  const declared = (file.type || "").toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== expectedMime) {
    return { ok: false, reason: "File type does not match its file extension." };
  }

  const header = await readHeaderBytes(file, 64);
  if (!matchesMagicBytes(ext, header)) {
    return { ok: false, reason: "File contents do not match a valid image or PDF document." };
  }

  return { ok: true, mimeType: expectedMime, extension: ext, safeName };
}

async function readHeaderBytes(file: File, length: number): Promise<Uint8Array> {
  const slice = file.slice(0, length);
  if (typeof slice.arrayBuffer === "function") {
    return new Uint8Array(await slice.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        resolve(new Uint8Array(0));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file header"));
    reader.readAsArrayBuffer(slice);
  });
}

export function avatarStoragePath(userId: string, ext: string): string {
  const cleanExt = ext.startsWith(".") ? ext.slice(1).toLowerCase() : ext.toLowerCase();
  return `${userId}/avatar.${cleanExt}`;
}

export function certificateStoragePath(userId: string, safeName: string): string {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${userId}/certificates/${id}-${safeName}`;
}

export function isOwnerStoragePath(userId: string, path: string): boolean {
  if (!userId || !path) return false;
  return path.startsWith(`${userId}/`) && !path.includes("..");
}
