import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const target = request.nextUrl.searchParams.get('url');
  if (!target) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }

  try {
    const parsed = new URL(target);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return NextResponse.json({ error: 'Invalid protocol' }, { status: 400 });
    }

    const upstream = await fetch(parsed.toString(), { cache: 'no-store' });
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Failed to fetch image' }, { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') ?? 'image/jpeg';
    const arrayBuffer = await upstream.arrayBuffer();
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        // CDN(Netlify)이 ?url= 을 무시하고 한 이미지를 모든 요청에 돌려주지 않도록
        // 브라우저에만 캐시하고, 혹시 CDN이 캐시하더라도 쿼리별로 구분
        'Cache-Control': 'private, max-age=3600',
        'Netlify-CDN-Cache-Control': 'no-store',
        'Netlify-Vary': 'query',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
  }
}
