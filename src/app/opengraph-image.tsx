import { ImageResponse } from 'next/og';

// 링크 공유 시 카드에 뜨는 대표 이미지 (X/카카오톡/디스코드 등 공통, 1200×630)
export const alt = 'SETLIST.TOUCHED — 터치드 공연 세트리스트 아카이브';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const RED = '#E62D2D';

async function loadGoogleFont(family: string, text: string): Promise<ArrayBuffer | null> {
  try {
    const url = `https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`;
    const css = await (await fetch(url)).text();
    const match = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
    if (!match) return null;
    const res = await fetch(match[1]);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const montserrat = await loadGoogleFont('Montserrat:wght@800', 'SETLIST.TOUCHED');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          background: '#0a0a0a',
        }}
      >
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, background: RED }} />
        <div
          style={{
            display: 'flex',
            fontFamily: 'Montserrat',
            fontSize: 104,
            fontWeight: 800,
            letterSpacing: 4,
            color: '#ffffff',
            lineHeight: 1,
          }}
        >
          SETLIST<span style={{ color: RED }}>.</span>TOUCHED
        </div>
      </div>
    ),
    {
      ...size,
      fonts: montserrat ? [{ name: 'Montserrat', data: montserrat, weight: 800, style: 'normal' }] : undefined,
    },
  );
}
