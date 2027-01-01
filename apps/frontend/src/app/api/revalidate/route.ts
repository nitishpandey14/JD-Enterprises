import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

const EXPECTED_SECRET =
  process.env.REVALIDATE_SECRET || 'dev-revalidate-secret-replace-prod';

export async function POST(request: Request) {
  const provided = request.headers.get('x-revalidate-secret');
  if (!provided || provided !== EXPECTED_SECRET) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid revalidate secret' } },
      { status: 401 },
    );
  }

  let body: { tags?: unknown; paths?: unknown } = {};
  try {
    body = (await request.json()) as { tags?: unknown; paths?: unknown };
  } catch {
    body = {};
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.filter((t): t is string => typeof t === 'string' && t.length > 0)
    : ['cms-bootstrap', 'cms-pages', 'cms-products', 'cms-faqs'];

  const paths = Array.isArray(body.paths)
    ? body.paths.filter((p): p is string => typeof p === 'string' && p.startsWith('/'))
    : ['/'];

  for (const tag of tags) {
    revalidateTag(tag);
  }
  for (const routePath of paths) {
    revalidatePath(routePath);
  }
  revalidatePath('/', 'layout');

  return NextResponse.json({
    success: true,
    revalidatedTags: tags,
    revalidatedPaths: paths,
    timestamp: new Date().toISOString(),
  });
}
