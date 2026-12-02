import { NextRequest, NextResponse } from 'next/server';
import { ensureDbSchema, getPgPool } from '@/lib/db';
import { Brand, Post } from '@/types/brand';

async function dispatchDueScheduledPosts(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    const querySecret = req.nextUrl.searchParams.get('secret');
    if (authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
    }
  }

  const pool = getPgPool();
  if (!pool) {
    return NextResponse.json({
      success: false,
      connected: false,
      message: 'DATABASE_URL not configured. Server-side cron publishing requires PostgreSQL.'
    });
  }

  await ensureDbSchema();

  const dueRes = await pool.query<{ data: Post }>(
    `SELECT data FROM bc_posts
     WHERE status = 'scheduled'
       AND scheduled_for IS NOT NULL
       AND scheduled_for <= NOW()
     ORDER BY scheduled_for ASC
     LIMIT 10`
  );

  if (dueRes.rows.length === 0) {
    return NextResponse.json({
      success: true,
      processed: 0,
      message: 'No scheduled posts are due right now.'
    });
  }

  const brandsRes = await pool.query<{ id: string; data: Brand }>('SELECT id, data FROM bc_brands');
  const brandMap = new Map<string, Brand>(brandsRes.rows.map((r) => [r.id, r.data]));

  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || req.nextUrl.origin;

  const results: Array<{ postId: string; status: string; channels: string[] }> = [];

  for (const row of dueRes.rows) {
    const post = row.data;
    const brand = brandMap.get(post.brandId);
    if (!brand) continue;

    try {
      const pubRes = await fetch(`${origin}/api/publish-social`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand,
          post,
          channels: post.channels || brand.defaultChannels || ['instagram']
        })
      });

      const pubData = await pubRes.json().catch(() => ({}));
      const updatedPost: Post = {
        ...post,
        status: 'published',
        publishedUrls: pubData.publishedUrls || post.publishedUrls,
        publishLogs: pubData.logs || post.publishLogs
      };

      await pool.query(
        `UPDATE bc_posts
         SET status = 'published', data = $2::jsonb, updated_at = NOW()
         WHERE id = $1`,
        [post.id, JSON.stringify(updatedPost)]
      );

      results.push({
        postId: post.id,
        status: 'published',
        channels: post.channels || []
      });
    } catch (err: unknown) {
      const error = err as Error;
      results.push({
        postId: post.id,
        status: `failed: ${error?.message || 'dispatch error'}`,
        channels: post.channels || []
      });
    }
  }

  return NextResponse.json({
    success: true,
    processed: results.length,
    results
  });
}

export async function GET(req: NextRequest) {
  return dispatchDueScheduledPosts(req);
}

export async function POST(req: NextRequest) {
  return dispatchDueScheduledPosts(req);
}
