import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`works_buy_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text NOT NULL,
  	\`publisher\` text NOT NULL,
  	\`language\` text NOT NULL,
  	\`url\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`works\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`works_buy_links_order_idx\` ON \`works_buy_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`works_buy_links_parent_id_idx\` ON \`works_buy_links\` (\`_parent_id\`);`)
  await db.run(sql`ALTER TABLE \`works\` ADD \`free_text_source\` text;`)
  await db.run(sql`ALTER TABLE \`works\` ADD \`free_text_source_url\` text;`)
  await db.run(sql`ALTER TABLE \`works\` ADD \`free_text_license\` text;`)
  await db.run(sql`ALTER TABLE \`works\` ADD \`free_text_file_id\` integer REFERENCES files(id);`)
  await db.run(sql`CREATE INDEX \`works_free_text_free_text_file_idx\` ON \`works\` (\`free_text_file_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`works_buy_links\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_works\` (
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text NOT NULL,
  	\`original_language\` text NOT NULL,
  	\`first_published\` numeric NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`INSERT INTO \`__new_works\`("id", "title", "original_language", "first_published", "updated_at", "created_at") SELECT "id", "title", "original_language", "first_published", "updated_at", "created_at" FROM \`works\`;`)
  await db.run(sql`DROP TABLE \`works\`;`)
  await db.run(sql`ALTER TABLE \`__new_works\` RENAME TO \`works\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`works_updated_at_idx\` ON \`works\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`works_created_at_idx\` ON \`works\` (\`created_at\`);`)
}
