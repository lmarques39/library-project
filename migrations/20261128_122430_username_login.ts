import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

// Users: log in with a username, email optional (loginWithUsername in cms/collections.ts).
//
// SQLite cannot drop a NOT NULL constraint in place, so the users table is rebuilt. Payload runs a
// migration in a transaction, where `PRAGMA foreign_keys=OFF` has no effect: `DROP TABLE users` then
// fires the foreign-key actions of every table that points at it (sessions, admin preferences and
// document locks are CASCADE-deleted; files/covers.uploaded_by is SET NULL). The generated SQL was
// therefore changed to copy those rows aside first and put them back after the rebuild. The restore
// is idempotent (INSERT OR IGNORE, UPDATE by id), so it is also right where foreign keys are off.
// The generated copy also selected a `username` column that does not exist yet: it now inserts NULL.

type Db = MigrateUpArgs['db']

const USER_COLUMNS = `"id", "name", "role", "library_id", "updated_at", "created_at", "email", "reset_password_token", "reset_password_expiration", "salt", "hash", "reset_password_requested_at", "login_attempts", "lock_until"`

/** Tables whose rows a DROP of users would delete (CASCADE): copied aside and restored as they were. */
const CASCADE_CHILDREN = ['users_sessions', 'payload_locked_documents_rels', 'payload_preferences_rels'] as const
/** Tables whose user reference a DROP would clear (SET NULL): the reference is restored. */
const SET_NULL_CHILDREN = ['files', 'covers'] as const

async function keepChildren(db: Db) {
  for (const t of CASCADE_CHILDREN) {
    await db.run(sql.raw(`DROP TABLE IF EXISTS \`__keep_${t}\`;`))
    await db.run(sql.raw(`CREATE TABLE \`__keep_${t}\` AS SELECT * FROM \`${t}\`;`))
  }
  for (const t of SET_NULL_CHILDREN) {
    await db.run(sql.raw(`DROP TABLE IF EXISTS \`__keep_${t}\`;`))
    await db.run(sql.raw(`CREATE TABLE \`__keep_${t}\` AS SELECT id, uploaded_by_id FROM \`${t}\` WHERE uploaded_by_id IS NOT NULL;`))
  }
}

async function restoreChildren(db: Db) {
  for (const t of CASCADE_CHILDREN) {
    await db.run(sql.raw(`INSERT OR IGNORE INTO \`${t}\` SELECT * FROM \`__keep_${t}\`;`))
    await db.run(sql.raw(`DROP TABLE \`__keep_${t}\`;`))
  }
  for (const t of SET_NULL_CHILDREN) {
    await db.run(
      sql.raw(
        `UPDATE \`${t}\` SET uploaded_by_id = (SELECT k.uploaded_by_id FROM \`__keep_${t}\` k WHERE k.id = \`${t}\`.id) WHERE id IN (SELECT id FROM \`__keep_${t}\`);`,
      ),
    )
    await db.run(sql.raw(`DROP TABLE \`__keep_${t}\`;`))
  }
}

async function counts(db: Db) {
  const out: Record<string, number> = {}
  for (const t of ['users', ...CASCADE_CHILDREN]) {
    const rows = (await db.all(sql.raw(`SELECT count(*) AS n FROM \`${t}\`;`))) as { n: number }[]
    out[t] = Number(rows[0]?.n ?? 0)
  }
  for (const t of SET_NULL_CHILDREN) {
    const rows = (await db.all(sql.raw(`SELECT count(*) AS n FROM \`${t}\` WHERE uploaded_by_id IS NOT NULL;`))) as { n: number }[]
    out[`${t}.uploaded_by`] = Number(rows[0]?.n ?? 0)
  }
  return out
}

/** Rebuilds users with the given email/username columns, keeping every row that points at a user. */
async function rebuildUsers(db: Db, emailAndUsername: string, copy: { into: string; from: string }, uniqueIndexes: string[]) {
  const before = await counts(db)
  await keepChildren(db)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(
    sql.raw(`CREATE TABLE \`__new_users\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text,
  	\`role\` text DEFAULT 'librarian' NOT NULL,
  	\`library_id\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	${emailAndUsername},
  	\`reset_password_token\` text,
  	\`reset_password_expiration\` text,
  	\`salt\` text,
  	\`hash\` text,
  	\`reset_password_requested_at\` text,
  	\`login_attempts\` numeric DEFAULT 0,
  	\`lock_until\` text,
  	FOREIGN KEY (\`library_id\`) REFERENCES \`libraries\`(\`id\`) ON UPDATE no action ON DELETE set null
  );`),
  )
  await db.run(sql.raw(`INSERT INTO \`__new_users\`(${copy.into}) SELECT ${copy.from} FROM \`users\`;`))
  await db.run(sql`DROP TABLE \`users\`;`)
  await db.run(sql`ALTER TABLE \`__new_users\` RENAME TO \`users\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`users_library_idx\` ON \`users\` (\`library_id\`);`)
  await db.run(sql`CREATE INDEX \`users_updated_at_idx\` ON \`users\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`users_created_at_idx\` ON \`users\` (\`created_at\`);`)
  for (const column of uniqueIndexes) {
    await db.run(sql.raw(`CREATE UNIQUE INDEX \`users_${column}_idx\` ON \`users\` (\`${column}\`);`))
  }
  await restoreChildren(db)
  // Nothing may be lost: if any count changed, throw, so the transaction rolls the whole migration back.
  const after = await counts(db)
  for (const [key, n] of Object.entries(before)) {
    if (after[key] !== n) throw new Error(`username_login: ${key} changed from ${n} to ${after[key]}; rolled back`)
  }
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await rebuildUsers(
    db,
    '`email` text,\n  \t`username` text',
    { into: `${USER_COLUMNS}, "username"`, from: `${USER_COLUMNS}, NULL` },
    ['email', 'username'],
  )
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const rows = (await db.all(sql`SELECT count(*) AS n FROM \`users\` WHERE \`email\` IS NULL;`)) as { n: number }[]
  if (Number(rows[0]?.n ?? 0) > 0) {
    throw new Error('username_login down: some users have no email; give them one in /admin before reverting')
  }
  await rebuildUsers(db, '`email` text NOT NULL', { into: USER_COLUMNS, from: USER_COLUMNS }, ['email'])
}
