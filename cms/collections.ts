// Payload collections. Field names match the domain types in lib/schemas.ts so
// the public data layer maps 1:1. The /admin UI is in English; the public site
// is Portuguese (pt-PT).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CollectionConfig, Field, GlobalConfig } from 'payload';
import { adminOnly, adminOrOwnLibrary, adminOrUploader, immutableField, isAdmin, isStaff, libraryOf, staffOnly } from './access';
import { enforcePasswordPolicy } from './password-policy';
import { globalAfterChangeRevalidate, revalidateHooks } from './revalidate';
import { guardSize, guardUpload, mimeTypesFor } from './upload-guards';
import { httpsOrEmpty } from '../lib/safe-url';
import { isHttpsProduction } from '../lib/security-headers';
import { isValidIsbn } from '../lib/isbn';

const dirname = path.dirname(fileURLToPath(import.meta.url));
export const PDF_DIR = path.resolve(dirname, '../media/pdfs');
// Payload's copies of the covers. The downloaded originals stay in media/covers/<workId>.<ext> (seed input).
export const COVERS_DIR = path.resolve(dirname, '../media/cover-files');

// Vercel caps a function's request and response body at 4.5 MB. Admin uploads pass
// through a function, so on Vercel both stay under 4 MB; bigger PDFs are loaded with the seed instead.
const MAX_COVER_BYTES = 4 * 1024 * 1024;
const MAX_PDF_BYTES = (process.env.VERCEL ? 4 : 60) * 1024 * 1024;

export const LANGUAGES = [
  { label: 'Portuguese', value: 'pt' },
  { label: 'English', value: 'en' },
  { label: 'Spanish', value: 'es' },
  { label: 'French', value: 'fr' },
  { label: 'Italian', value: 'it' },
  { label: 'Latin', value: 'la' },
];

// Same patterns as the Zod schemas in lib/schemas.ts (the site's routes rely on them).
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const matches = (re: RegExp, message: string) => (v: unknown) => (typeof v === 'string' && re.test(v) ? true : message);

const slugField: Field = {
  name: 'slug',
  type: 'text',
  label: 'Slug (URL)',
  required: true,
  index: true,
  admin: { description: 'Lowercase letters without accents, digits and hyphens. E.g. os-lusiadas' },
  validate: matches(SLUG, 'Use only a-z, 0-9 and hyphens.'),
};

const textId = (
  label: string,
  description?: string,
  pattern: { re: RegExp; message: string } = { re: SLUG, message: 'Use only a-z, 0-9 and hyphens.' },
): Field => ({
  name: 'id',
  type: 'text',
  label,
  required: true,
  admin: { description },
  validate: matches(pattern.re, pattern.message),
});

/** Whole number in a range (Payload's number field also accepts decimals). */
export const wholeNumber =
  (min: number, max = Number.MAX_SAFE_INTEGER) =>
  (v: unknown, { required }: { required?: boolean }) => {
    if (v === undefined || v === null || v === '') return required ? 'This field is required.' : true;
    return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
      ? true
      : max === Number.MAX_SAFE_INTEGER
        ? `Enter a whole number, ${min} or more.`
        : `Enter a whole number between ${min} and ${max}.`;
  };
export const YEAR = wholeNumber(1000, 2100);

/** Where a complete, free copy of the work came from (attribution shown on the site). */
const freeTextField: Field = {
  name: 'freeText',
  type: 'group',
  label: 'Free full text',
  admin: {
    description:
      'A complete public-domain copy of the work. Its PDF is attached to the holdings marked “PDF download”. Leave empty if none exists.',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'source',
          type: 'select',
          label: 'Source',
          options: [
            { label: 'Project Gutenberg', value: 'gutenberg' },
            { label: 'Wikisource', value: 'wikisource' },
            { label: 'Biblioteca Nacional Digital', value: 'bnd' },
            { label: 'Other', value: 'other' },
          ],
        },
        { name: 'sourceUrl', type: 'text', label: 'Source page (URL)', validate: (v: unknown) => httpsOrEmpty(v) },
      ],
    },
    { name: 'license', type: 'text', label: 'Licence / rights note' },
    { name: 'file', type: 'upload', relationTo: 'files', label: 'Complete PDF' },
  ],
};

/** Real publisher pages where a current edition can be seen and bought. */
const buyLinksField: Field = {
  name: 'buyLinks',
  type: 'array',
  label: 'Publisher pages (view / buy)',
  labels: { singular: 'Publisher page', plural: 'Publisher pages' },
  admin: { description: 'Shown when an edition cannot be downloaded (e.g. translations still in copyright).' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'title', type: 'text', label: 'Edition title', required: true },
        { name: 'publisher', type: 'text', label: 'Publisher', required: true },
        { name: 'language', type: 'select', label: 'Language', options: LANGUAGES, required: true },
      ],
    },
    { name: 'url', type: 'text', label: 'Publisher page (URL)', required: true, validate: (v: unknown) => httpsOrEmpty(v) },
  ],
};

/**
 * Read for logged-in staff only (the public site reads through the Local API), admin-only writes: all catalogue metadata (works, authors,
 * editions, themes, subjects, libraries, places). Librarians only manage the
 * holdings and PDF files of their own library (Items, Files).
 */
const reference = { read: staffOnly, create: adminOnly, update: adminOnly, delete: adminOnly };

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'User', plural: 'Users' },
  auth: {
    // Sessions last 2 h; the admin UI refreshes the token while it is in use.
    tokenExpiration: 2 * 60 * 60,
    // 5 failed logins lock the account for 15 minutes (brute-force protection).
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    // HttpOnly is always on in Payload. Secure needs https (production); Strict:
    // the staff cookie is never sent on requests started by other sites.
    cookies: { secure: isHttpsProduction(), sameSite: 'Strict' },
    // Log in with a username or the email. Either one is enough (Payload requires at least one),
    // so a family reader can have a username only. The username rules are in cms/password-policy.ts.
    loginWithUsername: { allowEmailLogin: true, requireEmail: false, requireUsername: false },
  },
  admin: { useAsTitle: 'name', group: 'Administration', defaultColumns: ['name', 'username', 'email', 'role', 'library'] },
  // Only admins create accounts. Payload's /api/users/first-register only works
  // while the collection is empty (the seed creates the staff accounts).
  access: {
    read: ({ req }) => (isAdmin(req) ? true : req.user ? { id: { equals: req.user.id } } : false),
    create: adminOnly,
    // Staff edit their own account; family readers change nothing (the admin resets their password).
    update: ({ req }) => (isAdmin(req) ? true : req.user && isStaff(req) ? { id: { equals: req.user.id } } : false),
    delete: adminOnly,
    unlock: adminOnly,
    // Readers log in on the site (/entrar) but get Payload's "unauthorized" screen at /admin.
    admin: ({ req }) => isStaff(req),
  },
  hooks: { beforeOperation: [enforcePasswordPolicy] },
  fields: [
    { name: 'name', type: 'text', label: 'Name' },
    {
      name: 'role',
      type: 'select',
      label: 'Role',
      required: true,
      defaultValue: 'librarian',
      saveToJWT: true,
      access: { update: ({ req }) => isAdmin(req) },
      options: [
        { label: 'Administrator', value: 'admin' },
        { label: 'Librarian', value: 'librarian' },
        { label: 'Reader (family shelf only)', value: 'reader' },
      ],
    },
    {
      name: 'library',
      type: 'relationship',
      relationTo: 'libraries',
      label: 'Library',
      saveToJWT: true,
      access: { update: ({ req }) => isAdmin(req) },
      admin: {
        condition: (data) => data?.role === 'librarian',
        description: 'Librarians can only manage the holdings and PDFs of this library.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: { role?: string } }) =>
        siblingData?.role === 'librarian' && !value ? 'Choose the library this librarian works at.' : true,
    },
  ],
};

export const Files: CollectionConfig = {
  slug: 'files',
  labels: { singular: 'PDF file', plural: 'PDF files' },
  admin: { group: 'Catalogue', useAsTitle: 'filename', defaultColumns: ['filename', 'filesize', 'uploadedBy', 'updatedAt'] },
  // Files are never public through the REST API: downloads go through
  // /descarregar/[item], which checks access and rights first.
  access: { read: staffOnly, create: staffOnly, update: adminOrUploader, delete: adminOrUploader },
  // Only real PDFs: the client's Content-Type is not trusted (cms/upload-guards.ts
  // checks the file's first bytes). No "paste URL": files come from disk only.
  upload: { staticDir: PDF_DIR, mimeTypes: mimeTypesFor(['pdf']), pasteURL: false },
  hooks: {
    beforeOperation: [guardUpload(['pdf']), guardSize(MAX_PDF_BYTES)],
    beforeChange: [
      ({ req, data, operation }) => {
        if (operation === 'create' && req.user) data.uploadedBy = req.user.id;
        return data;
      },
    ],
    ...revalidateHooks,
  },
  fields: [
    { name: 'description', type: 'text', label: 'Description' },
    {
      name: 'uploadedBy',
      type: 'relationship',
      relationTo: 'users',
      label: 'Uploaded by',
      // Set once by the beforeChange hook; nobody can reassign it through the API.
      access: { update: immutableField },
      admin: { readOnly: true, position: 'sidebar' },
    },
  ],
};

/** Cover images: only freely reusable ones, each with its licence and credit (shown on the book page). */
export const Covers: CollectionConfig = {
  slug: 'covers',
  labels: { singular: 'Cover image', plural: 'Cover images' },
  admin: {
    group: 'Catalogue',
    useAsTitle: 'alt',
    defaultColumns: ['filename', 'alt', 'license', 'credit', 'updatedAt'],
    description:
      'Covers and title pages shown on the site. Only upload images that are in the public domain or under a free licence (CC0, CC BY, CC BY-SA); the licence, credit and source are required.',
  },
  // The site shows covers through /media/capas; the REST API is for staff only.
  access: { read: staffOnly, create: staffOnly, update: adminOrUploader, delete: adminOrUploader },
  // JPEG, PNG and WebP only (no SVG: it can carry script). Checked against the
  // file's first bytes, not the client's Content-Type. Files come from disk only.
  upload: {
    staticDir: COVERS_DIR,
    mimeTypes: mimeTypesFor(['jpeg', 'png', 'webp']),
    pasteURL: false,
    focalPoint: false,
    crop: false,
    // Smaller copies for lists (width only: the aspect ratio is kept, nothing is cropped).
    // Cards show the 'card' size (2x for high-density screens); the book page shows the original.
    imageSizes: [
      { name: 'thumbnail', width: 200 },
      { name: 'card', width: 400 },
    ],
    adminThumbnail: 'thumbnail',
  },
  hooks: {
    beforeOperation: [guardUpload(['jpeg', 'png', 'webp']), guardSize(MAX_COVER_BYTES)],
    beforeChange: [
      ({ req, data, operation }) => {
        if (operation === 'create' && req.user) data.uploadedBy = req.user.id;
        return data;
      },
    ],
    ...revalidateHooks,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: 'Alternative text (in Portuguese)',
      required: true,
      admin: { description: 'Describe the image for screen-reader users. E.g. “Folha de rosto da primeira edição de Os Maias, 1888”.' },
    },
    { name: 'credit', type: 'text', label: 'Credit (author / holder)', required: true, admin: { description: 'Who made or holds the image, as the source asks. E.g. “Biblioteca Nacional de Portugal”.' } },
    { name: 'license', type: 'text', label: 'Licence', required: true, admin: { description: 'E.g. “Public domain”, “CC0”, “CC BY-SA 4.0”. Images without a free licence must not be uploaded.' } },
    { name: 'licenseUrl', type: 'text', label: 'Licence (URL)', validate: (v: unknown) => httpsOrEmpty(v) },
    {
      name: 'sourceUrl',
      type: 'text',
      label: 'Source page (URL)',
      required: true,
      admin: { description: 'The page where the image was found, so anyone can check its licence. https only.' },
      validate: (v: unknown) => (v ? httpsOrEmpty(v) : 'Enter the page where the image comes from.'),
    },
    {
      name: 'uploadedBy',
      type: 'relationship',
      relationTo: 'users',
      label: 'Uploaded by',
      // The cover files are public; who uploaded them is not.
      access: { read: ({ req }) => isStaff(req), update: immutableField },
      admin: { readOnly: true, position: 'sidebar' },
    },
  ],
};

export const Districts: CollectionConfig = {
  slug: 'districts',
  labels: { singular: 'District', plural: 'Districts' },
  admin: { group: 'Places', useAsTitle: 'name' },
  access: reference,
  hooks: revalidateHooks,
  fields: [textId('Code', 'Two digits.', { re: /^\d{2}$/, message: 'Two digits, e.g. 11.' }), { name: 'name', type: 'text', label: 'Name', required: true }],
};

export const Municipalities: CollectionConfig = {
  slug: 'municipalities',
  labels: { singular: 'Municipality', plural: 'Municipalities' },
  admin: { group: 'Places', useAsTitle: 'name', defaultColumns: ['name', 'districtId', 'id'] },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    textId('Code', 'Four digits. Illustrative codes in this demo (not the official INE codes).', { re: /^\d{4}$/, message: 'Four digits, e.g. 1106.' }),
    { name: 'name', type: 'text', label: 'Name', required: true },
    slugField,
    { name: 'districtId', type: 'relationship', relationTo: 'districts', label: 'District', required: true },
  ],
};

export const Libraries: CollectionConfig = {
  slug: 'libraries',
  labels: { singular: 'Library', plural: 'Libraries' },
  admin: { group: 'Places', useAsTitle: 'name', defaultColumns: ['name', 'municipalityId', 'email'] },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    textId('Identifier', 'E.g. bm-lisboa'),
    { name: 'name', type: 'text', label: 'Name', required: true },
    { name: 'municipalityId', type: 'relationship', relationTo: 'municipalities', label: 'Municipality', required: true },
    { name: 'address', type: 'text', label: 'Address', required: true },
    {
      type: 'row',
      fields: [
        { name: 'lat', type: 'number', label: 'Latitude', required: true, min: -90, max: 90 },
        { name: 'lon', type: 'number', label: 'Longitude', required: true, min: -180, max: 180 },
      ],
    },
    { name: 'hours', type: 'text', label: 'Opening hours', required: true },
    { name: 'phone', type: 'text', label: 'Phone' },
    { name: 'email', type: 'email', label: 'Email' },
    { name: 'website', type: 'text', label: 'Website', admin: { description: 'https only.' }, validate: httpsOrEmpty },
  ],
};

export const Persons: CollectionConfig = {
  slug: 'persons',
  labels: { singular: 'Author', plural: 'Authors' },
  admin: { group: 'Catalogue', useAsTitle: 'name', defaultColumns: ['name', 'birthYear', 'deathYear', 'role'] },
  access: reference,
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (data && !data.slug && data.id) data.slug = String(data.id);
        return data;
      },
    ],
    ...revalidateHooks,
  },
  fields: [
    textId('Identifier', 'E.g. eca-de-queiros'),
    { name: 'name', type: 'text', label: 'Name', required: true },
    // Unused by the site (author pages are /autor/[id]): hidden, and filled in from the id by
    // the beforeValidate hook, so nobody has to type it. It stays required (NOT NULL in the
    // database) on purpose: making it optional would rebuild the persons table, and that
    // DROP TABLE, run inside Payload's migration transaction, can cascade into works_rels.
    { ...slugField, admin: { hidden: true } },
    {
      type: 'row',
      fields: [
        { name: 'birthYear', type: 'number', label: 'Year of birth', validate: YEAR },
        { name: 'deathYear', type: 'number', label: 'Year of death', validate: YEAR },
      ],
    },
    { name: 'role', type: 'text', label: 'Occupation (shown in Portuguese)', required: true },
    { name: 'bio', type: 'textarea', label: 'Short biography (in Portuguese)', required: true },
  ],
};

export const Subjects: CollectionConfig = {
  slug: 'subjects',
  labels: { singular: 'Subject', plural: 'Subjects' },
  admin: { group: 'Catalogue', useAsTitle: 'label' },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    textId('Identifier', 'E.g. literatura-portuguesa'),
    { name: 'label', type: 'text', label: 'Label (in Portuguese)', required: true },
    { name: 'scheme', type: 'select', label: 'Scheme', options: ['CDU'], defaultValue: 'CDU', required: true },
    { name: 'code', type: 'text', label: 'UDC code', required: true },
  ],
};

export const Works: CollectionConfig = {
  slug: 'works',
  labels: { singular: 'Work', plural: 'Works' },
  admin: { group: 'Catalogue', useAsTitle: 'title', defaultColumns: ['title', 'authorIds', 'firstPublished'] },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    textId('Identifier', 'E.g. w107', { re: /^w\d+$/, message: 'Use w followed by digits, e.g. w107.' }),
    { name: 'title', type: 'text', label: 'Original title', required: true },
    { name: 'authorIds', type: 'relationship', relationTo: 'persons', hasMany: true, label: 'Authors', required: true },
    { name: 'originalLanguage', type: 'select', label: 'Original language', options: LANGUAGES, required: true },
    { name: 'firstPublished', type: 'number', label: 'Year first published', required: true, validate: YEAR },
    { name: 'subjects', type: 'relationship', relationTo: 'subjects', hasMany: true, label: 'Subjects', required: true },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'covers',
      label: 'Cover image',
      admin: {
        description:
          'Optional. Only images you may legally reuse (public domain, CC0, CC BY, CC BY-SA). The licence and credit are required on the image itself and are shown on the book page. Without an image the site shows a typographic cover.',
      },
    },
    freeTextField,
    buyLinksField,
  ],
};

export const Editions: CollectionConfig = {
  slug: 'editions',
  labels: { singular: 'Edition', plural: 'Editions' },
  admin: {
    group: 'Catalogue',
    useAsTitle: 'title',
    defaultColumns: ['title', 'year', 'publisher', 'language'],
    description: 'Each edition has its public page at /livro/[id]-[slug].',
  },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    { name: 'id', type: 'number', label: 'Number', required: true, validate: wholeNumber(1) },
    { name: 'workId', type: 'relationship', relationTo: 'works', label: 'Work', required: true },
    { name: 'title', type: 'text', label: 'Title of this edition', required: true },
    { name: 'subtitle', type: 'text', label: 'Subtitle' },
    slugField,
    {
      type: 'row',
      fields: [
        { name: 'publisher', type: 'text', label: 'Publisher', required: true },
        { name: 'place', type: 'text', label: 'Place', required: true },
        { name: 'year', type: 'number', label: 'Year', required: true, validate: YEAR },
      ],
    },
    {
      name: 'isbn',
      type: 'text',
      label: 'ISBN',
      validate: (v: unknown) =>
        !v || (typeof v === 'string' && isValidIsbn(v))
          ? true
          : 'ISBN-10 (until 2006) or ISBN-13, e.g. 972-10-0129-5 or 978-972-0-00000-0, with a valid check digit',
    },
    { name: 'language', type: 'select', label: 'Language', options: LANGUAGES, required: true },
    { name: 'pages', type: 'number', label: 'Pages', required: true, validate: wholeNumber(1) },
  ],
};

export const Items: CollectionConfig = {
  slug: 'items',
  labels: { singular: 'Holding', plural: 'Holdings' },
  admin: {
    group: 'Catalogue',
    useAsTitle: 'id',
    defaultColumns: ['id', 'editionId', 'libraryId', 'access', 'rights', 'file'],
    description: 'Which library holds each edition, and whether its PDF can be downloaded.',
  },
  access: {
    read: staffOnly,
    // Create access must be a boolean; the beforeValidate hook pins librarians to their library.
    create: ({ req }) => isAdmin(req) || Boolean(libraryOf(req)),
    update: adminOrOwnLibrary('libraryId'),
    delete: adminOrOwnLibrary('libraryId'),
  },
  hooks: {
    beforeValidate: [
      // Librarians always create holdings for their own library.
      ({ req, data }) => {
        if (data && !isAdmin(req)) {
          const lib = libraryOf(req);
          if (lib) data.libraryId = lib;
        }
        return data;
      },
    ],
    ...revalidateHooks,
  },
  fields: [
    textId('Identifier', 'E.g. i02320', { re: /^i\d+$/, message: 'Use i followed by digits, e.g. i02320.' }),
    { name: 'editionId', type: 'relationship', relationTo: 'editions', label: 'Edition', required: true },
    { name: 'libraryId', type: 'relationship', relationTo: 'libraries', label: 'Library', required: true },
    {
      name: 'rights',
      type: 'select',
      label: 'Rights',
      required: true,
      defaultValue: 'unknown',
      options: [
        { label: 'Public domain', value: 'public_domain' },
        { label: 'In copyright', value: 'in_copyright' },
        { label: 'Orphan work', value: 'orphan' },
        { label: 'Unknown', value: 'unknown' },
      ],
      admin: { description: 'In Portugal a work enters the public domain 70 years after the author’s death.' },
    },
    {
      name: 'access',
      type: 'select',
      label: 'Access',
      required: true,
      defaultValue: 'local',
      options: [
        { label: 'PDF download', value: 'pdf' },
        { label: 'On-site only', value: 'local' },
        { label: 'Unavailable', value: 'unavailable' },
      ],
      validate: (value: unknown, { siblingData }: { siblingData: { rights?: string; file?: unknown } }) => {
        if (value !== 'pdf') return true;
        if (siblingData?.rights !== 'public_domain')
          return 'A PDF can only be offered for public-domain works.';
        if (!siblingData?.file) return 'Upload the PDF file before choosing “PDF download”.';
        return true;
      },
    },
    {
      name: 'file',
      type: 'upload',
      relationTo: 'files',
      label: 'PDF file',
      admin: { description: 'Downloadable only when access is “PDF download” and the work is in the public domain.' },
    },
    {
      name: 'checkedAt',
      type: 'date',
      label: 'Checked on',
      required: true,
      defaultValue: () => new Date().toISOString().slice(0, 10),
      admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } },
    },
  ],
};

export const Themes: CollectionConfig = {
  slug: 'themes',
  labels: { singular: 'Theme', plural: 'Themes' },
  admin: { group: 'Highlights', useAsTitle: 'title', defaultColumns: ['title', 'order'] },
  access: reference,
  hooks: revalidateHooks,
  fields: [
    textId('Identifier (URL)', 'Shown at /temas/[identifier]. E.g. geracao-de-70'),
    { name: 'title', type: 'text', label: 'Title (in Portuguese)', required: true },
    { name: 'description', type: 'textarea', label: 'Introduction (in Portuguese)', required: true },
    { name: 'workIds', type: 'relationship', relationTo: 'works', hasMany: true, label: 'Works', required: true },
    { name: 'order', type: 'number', label: 'Order', defaultValue: 0, validate: wholeNumber(0), admin: { position: 'sidebar' } },
  ],
};

const rankedEditions = (name: string, label: string): Field => ({
  name,
  type: 'array',
  label,
  maxRows: 20,
  labels: { singular: 'Position', plural: 'Positions' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'editionId', type: 'relationship', relationTo: 'editions', label: 'Edition', required: true },
        { name: 'views', type: 'number', label: 'Views', required: true, validate: wholeNumber(0) },
      ],
    },
  ],
});

export const MostViewed: GlobalConfig = {
  slug: 'most-viewed',
  label: 'Most viewed',
  admin: { group: 'Highlights', description: 'Home page shelf. Fictional figures in this demo.' },
  access: { read: staffOnly, update: adminOnly },
  hooks: { afterChange: [globalAfterChangeRevalidate] },
  fields: [rankedEditions('semana', 'This week'), rankedEditions('mes', 'This month')],
};

/** Monthly download counter (lib/budget.ts): the cap that keeps bots from exhausting the free tiers. */
export const Usage: GlobalConfig = {
  slug: 'usage',
  label: 'Download usage',
  admin: {
    group: 'Highlights',
    description: 'Bytes sent by PDF downloads this month. Downloads stop (503) above DOWNLOAD_BUDGET_MB. Resets each month.',
  },
  access: { read: adminOnly, update: adminOnly },
  fields: [
    { name: 'month', type: 'text', label: 'Month (YYYY-MM)' },
    { name: 'bytes', type: 'number', label: 'Bytes sent', defaultValue: 0 },
    { name: 'downloads', type: 'number', label: 'Downloads', defaultValue: 0 },
  ],
};
