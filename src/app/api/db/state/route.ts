import { NextRequest, NextResponse } from 'next/server';
import { loadAllWorkspaceData, scrubBrandSecretsForClient, syncWorkspaceData } from '@/lib/db';

export async function GET() {
  try {
    const result = await loadAllWorkspaceData();
    return NextResponse.json(
      {
        success: true,
        ...result,
        brands: result.brands.map(scrubBrandSecretsForClient)
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
      }
    );
  } catch (err: unknown) {
    const error = err as Error;
    console.error('PostgreSQL GET /api/db/state error:', error);
    return NextResponse.json(
      {
        success: false,
        connected: false,
        brands: [],
        posts: [],
        contacts: [],
        error: error?.message || 'Failed to read from PostgreSQL'
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await syncWorkspaceData({
      brands: Array.isArray(body.brands) ? body.brands : undefined,
      posts: Array.isArray(body.posts) ? body.posts : undefined,
      contacts: Array.isArray(body.contacts) ? body.contacts : undefined,
      deletedBrandIds: Array.isArray(body.deletedBrandIds) ? body.deletedBrandIds : undefined,
      deletedPostIds: Array.isArray(body.deletedPostIds) ? body.deletedPostIds : undefined,
      deletedContactIds: Array.isArray(body.deletedContactIds) ? body.deletedContactIds : undefined
    });

    return NextResponse.json({
      success: true,
      ...result
    });
  } catch (err: unknown) {
    const error = err as Error;
    console.error('PostgreSQL POST /api/db/state error:', error);
    return NextResponse.json(
      {
        success: false,
        connected: false,
        error: error?.message || 'Failed to sync with PostgreSQL'
      },
      { status: 500 }
    );
  }
}
