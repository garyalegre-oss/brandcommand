import { Pool } from 'pg';
import { Brand, Post, Contact } from '@/types/brand';

const globalForPg = globalThis as unknown as {
  __brandCommandPgPool?: Pool;
  __brandCommandSchemaReady?: boolean;
};

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  if (lower.includes('localhost') || lower.includes('127.0.0.1')) return false;
  return true;
}

export function getPgPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;

  if (!globalForPg.__brandCommandPgPool) {
    globalForPg.__brandCommandPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined
    });
  }

  return globalForPg.__brandCommandPgPool;
}

export async function ensureDbSchema(): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  if (globalForPg.__brandCommandSchemaReady) return true;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bc_brands (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bc_posts (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      status TEXT NOT NULL,
      format TEXT NOT NULL,
      scheduled_for TIMESTAMPTZ,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_bc_posts_brand_status
      ON bc_posts (brand_id, status);

    CREATE INDEX IF NOT EXISTS idx_bc_posts_due
      ON bc_posts (status, scheduled_for);

    CREATE TABLE IF NOT EXISTS bc_contacts (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      email TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_bc_contacts_brand
      ON bc_contacts (brand_id);
  `);

  globalForPg.__brandCommandSchemaReady = true;
  return true;
}

export async function loadAllWorkspaceData(): Promise<{
  connected: boolean;
  brands: Brand[];
  posts: Post[];
  contacts: Contact[];
  error?: string;
}> {
  const pool = getPgPool();
  if (!pool) {
    return {
      connected: false,
      brands: [],
      posts: [],
      contacts: [],
      error: 'DATABASE_URL is not configured'
    };
  }

  await ensureDbSchema();

  const [brandsRes, postsRes, contactsRes] = await Promise.all([
    pool.query<{ data: Brand }>('SELECT data FROM bc_brands ORDER BY updated_at ASC'),
    pool.query<{ data: Post }>('SELECT data FROM bc_posts ORDER BY created_at DESC'),
    pool.query<{ data: Contact }>('SELECT data FROM bc_contacts ORDER BY updated_at DESC')
  ]);

  return {
    connected: true,
    brands: brandsRes.rows.map((r) => r.data),
    posts: postsRes.rows.map((r) => r.data),
    contacts: contactsRes.rows.map((r) => r.data)
  };
}

export async function syncWorkspaceData(payload: {
  brands?: Brand[];
  posts?: Post[];
  contacts?: Contact[];
  deletedBrandIds?: string[];
  deletedPostIds?: string[];
  deletedContactIds?: string[];
}): Promise<{ connected: boolean; syncedCounts: { brands: number; posts: number; contacts: number } }> {
  const pool = getPgPool();
  if (!pool) {
    return { connected: false, syncedCounts: { brands: 0, posts: 0, contacts: 0 } };
  }

  await ensureDbSchema();

  const client = await pool.connect();
  let brandsSynced = 0;
  let postsSynced = 0;
  let contactsSynced = 0;

  try {
    await client.query('BEGIN');

    if (Array.isArray(payload.deletedBrandIds) && payload.deletedBrandIds.length > 0) {
      await client.query('DELETE FROM bc_brands WHERE id = ANY($1::text[])', [payload.deletedBrandIds]);
    }

    if (Array.isArray(payload.deletedPostIds) && payload.deletedPostIds.length > 0) {
      await client.query('DELETE FROM bc_posts WHERE id = ANY($1::text[])', [payload.deletedPostIds]);
    }

    if (Array.isArray(payload.deletedContactIds) && payload.deletedContactIds.length > 0) {
      await client.query('DELETE FROM bc_contacts WHERE id = ANY($1::text[])', [payload.deletedContactIds]);
    }

    if (Array.isArray(payload.brands)) {
      for (const b of payload.brands) {
        if (!b?.id) continue;
        await client.query(
          `INSERT INTO bc_brands (id, slug, name, data, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET
             slug = EXCLUDED.slug,
             name = EXCLUDED.name,
             data = EXCLUDED.data,
             updated_at = NOW()`,
          [b.id, b.slug || b.id, b.name || 'Brand', JSON.stringify(b)]
        );
        brandsSynced++;
      }
    }

    if (Array.isArray(payload.posts)) {
      for (const p of payload.posts) {
        if (!p?.id || !p?.brandId) continue;
        const scheduledTs =
          p.scheduledFor && !Number.isNaN(Date.parse(p.scheduledFor)) ? p.scheduledFor : null;
        const createdTs =
          p.createdAt && !Number.isNaN(Date.parse(p.createdAt))
            ? p.createdAt
            : new Date().toISOString();

        await client.query(
          `INSERT INTO bc_posts (id, brand_id, status, format, scheduled_for, data, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::timestamptz, $6::jsonb, $7::timestamptz, NOW())
           ON CONFLICT (id) DO UPDATE SET
             brand_id = EXCLUDED.brand_id,
             status = EXCLUDED.status,
             format = EXCLUDED.format,
             scheduled_for = EXCLUDED.scheduled_for,
             data = EXCLUDED.data,
             updated_at = NOW()`,
          [
            p.id,
            p.brandId,
            p.status || 'draft',
            p.format || 'single',
            scheduledTs,
            JSON.stringify(p),
            createdTs
          ]
        );
        postsSynced++;
      }
    }

    if (Array.isArray(payload.contacts)) {
      for (const c of payload.contacts) {
        if (!c?.id || !c?.brandId) continue;
        await client.query(
          `INSERT INTO bc_contacts (id, brand_id, email, data, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET
             brand_id = EXCLUDED.brand_id,
             email = EXCLUDED.email,
             data = EXCLUDED.data,
             updated_at = NOW()`,
          [c.id, c.brandId, c.email || '', JSON.stringify(c)]
        );
        contactsSynced++;
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return {
    connected: true,
    syncedCounts: { brands: brandsSynced, posts: postsSynced, contacts: contactsSynced }
  };
}

export async function getDbHealthStats(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number;
  counts?: { brands: number; posts: number; contacts: number };
  error?: string;
}> {
  const startedAt = Date.now();
  if (!isPostgresConfigured()) {
    return {
      configured: false,
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: 'DATABASE_URL not set'
    };
  }

  try {
    const pool = getPgPool()!;
    await ensureDbSchema();
    const res = await pool.query<{ brands: string; posts: string; contacts: string }>(`
      SELECT
        (SELECT COUNT(*) FROM bc_brands) AS brands,
        (SELECT COUNT(*) FROM bc_posts) AS posts,
        (SELECT COUNT(*) FROM bc_contacts) AS contacts
    `);
    const row = res.rows[0];
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - startedAt,
      counts: {
        brands: Number(row?.brands || 0),
        posts: Number(row?.posts || 0),
        contacts: Number(row?.contacts || 0)
      }
    };
  } catch (err: unknown) {
    const error = err as Error;
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: error?.message || 'PostgreSQL connection failed'
    };
  }
}
