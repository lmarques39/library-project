// Server-side checks for uploaded files. The browser's Content-Type and the
// file name are chosen by the client, so neither is trusted: the first bytes of
// the file ("magic bytes") decide what it is. Payload also sniffs files, this
// is a second, explicit allow-list that every upload collection reuses.
//
// Usage in a collection:
//   upload: { mimeTypes: mimeTypesFor(['pdf']) },
//   hooks: { beforeOperation: [guardUpload(['pdf'])] },
import { open } from 'node:fs/promises';
import { APIError, type CollectionBeforeOperationHook } from 'payload';

export type FileKind = 'pdf' | 'jpeg' | 'png' | 'webp';

interface KindInfo {
  mime: string;
  extensions: string[];
  matches: (b: Uint8Array) => boolean;
}

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export const FILE_KINDS: Record<FileKind, KindInfo> = {
  // ISO 32000: a PDF starts with "%PDF-".
  pdf: { mime: 'application/pdf', extensions: ['pdf'], matches: (b) => startsWith(b, ascii('%PDF-')) },
  jpeg: { mime: 'image/jpeg', extensions: ['jpg', 'jpeg'], matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  png: {
    mime: 'image/png',
    extensions: ['png'],
    matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  // RIFF container, 4-byte size, then "WEBP".
  webp: {
    mime: 'image/webp',
    extensions: ['webp'],
    matches: (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8),
  },
};

/** Bytes needed to recognise any kind above, plus enough text to spot markup. */
const SNIFF_BYTES = 1024;

/** Active content that is never accepted, whatever the collection allows (it could run script on our origin). */
const MARKUP_EXTENSIONS = ['svg', 'svgz', 'html', 'htm', 'xhtml', 'xht', 'xml', 'shtml'];
const MARKUP_MIME = /^(image\/svg\+xml|text\/html|application\/xhtml\+xml|text\/xml|application\/xml)\b/i;
const looksLikeMarkup = (b: Uint8Array) => {
  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(b.subarray(0, SNIFF_BYTES))
    .replace(/^﻿/, '')
    .trimStart()
    .toLowerCase();
  return head.startsWith('<') || /<(svg|html|script|!doctype|\?xml|body|iframe)\b/.test(head);
};

export const mimeTypesFor = (kinds: FileKind[]) => kinds.map((k) => FILE_KINDS[k].mime);

/** The kind of file the bytes really are, or null if none of the known signatures match. */
export function detectKind(bytes: Uint8Array): FileKind | null {
  for (const [kind, info] of Object.entries(FILE_KINDS) as [FileKind, KindInfo][]) {
    if (info.matches(bytes)) return kind;
  }
  return null;
}

export interface UploadCandidate {
  name: string;
  mimetype?: string;
  /** The first bytes of the file (at least the first 1 KB when available). */
  head: Uint8Array;
}

/**
 * Validates an upload against an allow-list. Returns the detected kind, or a
 * user-facing error message (English, like the rest of /admin).
 */
export function checkUpload(file: UploadCandidate, allowed: FileKind[]): { kind: FileKind } | { error: string } {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  const expected = allowed.map((k) => FILE_KINDS[k].extensions.map((e) => `.${e}`).join('/')).join(', ');
  if (MARKUP_EXTENSIONS.includes(ext) || MARKUP_MIME.test(file.mimetype ?? '') || looksLikeMarkup(file.head)) {
    return { error: 'SVG, HTML and XML files are not accepted.' };
  }
  const kind = detectKind(file.head);
  if (!kind || !allowed.includes(kind)) {
    return { error: `The file content is not a valid ${expected} file.` };
  }
  if (!FILE_KINDS[kind].extensions.includes(ext)) {
    return { error: `The file name must end in ${FILE_KINDS[kind].extensions.map((e) => `.${e}`).join(' or ')}.` };
  }
  return { kind };
}

interface RequestFile {
  name: string;
  mimetype: string;
  data?: Buffer;
  tempFilePath?: string;
}

async function readHead(file: RequestFile): Promise<Uint8Array> {
  if (file.data && file.data.length > 0) return file.data.subarray(0, SNIFF_BYTES);
  if (file.tempFilePath) {
    const fh = await open(file.tempFilePath, 'r');
    try {
      const buf = Buffer.alloc(SNIFF_BYTES);
      const { bytesRead } = await fh.read(buf, 0, SNIFF_BYTES, 0);
      return buf.subarray(0, bytesRead);
    } finally {
      await fh.close();
    }
  }
  return new Uint8Array();
}

/**
 * beforeOperation hook: rejects (400) any create/update whose file is not one
 * of `allowed`, and replaces the client's Content-Type with the detected one.
 */
export const guardUpload =
  (allowed: FileKind[]): CollectionBeforeOperationHook =>
  async ({ args, operation, req }) => {
    if (operation !== 'create' && operation !== 'update') return args;
    // Runs before access control: anonymous requests are left to it (403).
    if (!req.user && !(args as { overrideAccess?: boolean }).overrideAccess) return args;
    const file = req.file as RequestFile | undefined;
    if (!file) return args; // metadata-only change
    const result = checkUpload({ name: file.name, mimetype: file.mimetype, head: await readHead(file) }, allowed);
    if ('error' in result) {
      throw new APIError(`File: ${result.error}`, 400, { errors: [{ message: result.error, path: 'file' }] }, true);
    }
    file.mimetype = FILE_KINDS[result.kind].mime;
    return args;
  };

/** beforeOperation hook: rejects (413) an uploaded file bigger than `maxBytes`. */
export const guardSize =
  (maxBytes: number): CollectionBeforeOperationHook =>
  async ({ args, operation, req }) => {
    if (operation !== 'create' && operation !== 'update') return args;
    if (!req.user && !(args as { overrideAccess?: boolean }).overrideAccess) return args;
    const file = req.file as { size?: number; data?: Buffer } | undefined;
    const size = file?.size ?? file?.data?.length ?? 0;
    if (size > maxBytes) {
      const msg = `The file is too large (maximum ${Math.round(maxBytes / 1024 / 1024)} MB).`;
      throw new APIError(`File: ${msg}`, 413, { errors: [{ message: msg, path: 'file' }] }, true);
    }
    return args;
  };
