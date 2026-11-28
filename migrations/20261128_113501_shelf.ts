import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`shelf_books\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text NOT NULL,
  	\`subtitle\` text,
  	\`year\` numeric,
  	\`language\` text,
  	\`publisher\` text,
  	\`description\` text,
  	\`cover_id\` integer,
  	\`file_id\` integer,
  	\`slug\` text NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`cover_id\`) REFERENCES \`shelf_covers\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`file_id\`) REFERENCES \`shelf_files\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`shelf_books_cover_idx\` ON \`shelf_books\` (\`cover_id\`);`)
  await db.run(sql`CREATE INDEX \`shelf_books_file_idx\` ON \`shelf_books\` (\`file_id\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`shelf_books_slug_idx\` ON \`shelf_books\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`shelf_books_updated_at_idx\` ON \`shelf_books\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`shelf_books_created_at_idx\` ON \`shelf_books\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`shelf_books_texts\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`text\` text,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`shelf_books\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`shelf_books_texts_order_parent\` ON \`shelf_books_texts\` (\`order\`,\`parent_id\`);`)
  await db.run(sql`CREATE TABLE \`shelf_files\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`description\` text,
  	\`prefix\` text DEFAULT 'shelf/pdfs',
  	\`_objectkey\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`url\` text,
  	\`thumbnail_u_r_l\` text,
  	\`filename\` text,
  	\`mime_type\` text,
  	\`filesize\` numeric,
  	\`width\` numeric,
  	\`height\` numeric,
  	\`focal_x\` numeric,
  	\`focal_y\` numeric
  );
  `)
  await db.run(sql`CREATE INDEX \`shelf_files_updated_at_idx\` ON \`shelf_files\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`shelf_files_created_at_idx\` ON \`shelf_files\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`shelf_files_filename_idx\` ON \`shelf_files\` (\`filename\`);`)
  await db.run(sql`CREATE TABLE \`shelf_covers\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`alt\` text NOT NULL,
  	\`prefix\` text DEFAULT 'shelf/covers',
  	\`_objectkey\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`url\` text,
  	\`thumbnail_u_r_l\` text,
  	\`filename\` text,
  	\`mime_type\` text,
  	\`filesize\` numeric,
  	\`width\` numeric,
  	\`height\` numeric,
  	\`focal_x\` numeric,
  	\`focal_y\` numeric,
  	\`sizes_card_url\` text,
  	\`sizes_card_width\` numeric,
  	\`sizes_card_height\` numeric,
  	\`sizes_card_mime_type\` text,
  	\`sizes_card_filesize\` numeric,
  	\`sizes_card_filename\` text
  );
  `)
  await db.run(sql`CREATE INDEX \`shelf_covers_updated_at_idx\` ON \`shelf_covers\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`shelf_covers_created_at_idx\` ON \`shelf_covers\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`shelf_covers_filename_idx\` ON \`shelf_covers\` (\`filename\`);`)
  await db.run(sql`CREATE INDEX \`shelf_covers_sizes_card_sizes_card_filename_idx\` ON \`shelf_covers\` (\`sizes_card_filename\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`shelf_books_id\` integer REFERENCES shelf_books(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`shelf_files_id\` integer REFERENCES shelf_files(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`shelf_covers_id\` integer REFERENCES shelf_covers(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_shelf_books_id_idx\` ON \`payload_locked_documents_rels\` (\`shelf_books_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_shelf_files_id_idx\` ON \`payload_locked_documents_rels\` (\`shelf_files_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_shelf_covers_id_idx\` ON \`payload_locked_documents_rels\` (\`shelf_covers_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`shelf_books\`;`)
  await db.run(sql`DROP TABLE \`shelf_books_texts\`;`)
  await db.run(sql`DROP TABLE \`shelf_files\`;`)
  await db.run(sql`DROP TABLE \`shelf_covers\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`editions_id\` numeric,
  	\`items_id\` text,
  	\`files_id\` integer,
  	\`covers_id\` integer,
  	\`works_id\` text,
  	\`persons_id\` text,
  	\`subjects_id\` text,
  	\`themes_id\` text,
  	\`libraries_id\` text,
  	\`municipalities_id\` text,
  	\`districts_id\` text,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`editions_id\`) REFERENCES \`editions\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`items_id\`) REFERENCES \`items\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`files_id\`) REFERENCES \`files\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`covers_id\`) REFERENCES \`covers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`works_id\`) REFERENCES \`works\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`persons_id\`) REFERENCES \`persons\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subjects_id\`) REFERENCES \`subjects\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`themes_id\`) REFERENCES \`themes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`libraries_id\`) REFERENCES \`libraries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`municipalities_id\`) REFERENCES \`municipalities\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`districts_id\`) REFERENCES \`districts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "editions_id", "items_id", "files_id", "covers_id", "works_id", "persons_id", "subjects_id", "themes_id", "libraries_id", "municipalities_id", "districts_id", "users_id") SELECT "id", "order", "parent_id", "path", "editions_id", "items_id", "files_id", "covers_id", "works_id", "persons_id", "subjects_id", "themes_id", "libraries_id", "municipalities_id", "districts_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_editions_id_idx\` ON \`payload_locked_documents_rels\` (\`editions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_items_id_idx\` ON \`payload_locked_documents_rels\` (\`items_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_files_id_idx\` ON \`payload_locked_documents_rels\` (\`files_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_covers_id_idx\` ON \`payload_locked_documents_rels\` (\`covers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_works_id_idx\` ON \`payload_locked_documents_rels\` (\`works_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_persons_id_idx\` ON \`payload_locked_documents_rels\` (\`persons_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_subjects_id_idx\` ON \`payload_locked_documents_rels\` (\`subjects_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_themes_id_idx\` ON \`payload_locked_documents_rels\` (\`themes_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_libraries_id_idx\` ON \`payload_locked_documents_rels\` (\`libraries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_municipalities_id_idx\` ON \`payload_locked_documents_rels\` (\`municipalities_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_districts_id_idx\` ON \`payload_locked_documents_rels\` (\`districts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
}
