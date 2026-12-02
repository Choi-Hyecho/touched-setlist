import { ImageResponse } from 'next/og';

// /recap/2026 링크 공유 이미지 (1200×630)
export const alt = 'RECAP. TOUCHED 2026 — 나만의 터치드 포토카드 연말 결산';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const RED = '#E62D2D';
const SUB = '함께한 스케줄로 만드는 나만의 포토카드 바인더';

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

const CARDS = [
  { frame: '#E62D2D', art: 'linear-gradient(160deg, #ff6b6b 0%, #b81f1f 55%, #3a0d0d 100%)', stars: '★', starColor: '#E62D2D', rotate: -14, x: 0, y: 40 },
  { frame: 'linear-gradient(135deg, #f7e3a1 0%, #c9962e 35%, #fbe9a8 60%, #a8771f 100%)', art: 'linear-gradient(160deg, #ffd36b 0%, #e07a2e 50%, #4a2210 100%)', stars: '★★', starColor: '#f5c84c', rotate: -2, x: 120, y: 10 },
  { frame: 'linear-gradient(135deg, #f4f6f8 0%, #9aa3ad 22%, #eef3ff 42%, #c7b8e6 58%, #a9d6e5 74%, #e6e9ee 100%)', art: 'linear-gradient(160deg, #6ea8ff 0%, #c58bf2 45%, #ffd27a 75%, #7ff0c8 100%)', stars: '★★★', starColor: '#cfe3ff', rotate: 11, x: 240, y: 36 },
];

export default async function OpengraphImage() {
  const [montserrat, pretendard] = await Promise.all([
    loadGoogleFont('Montserrat:wght@800', 'RECAP.TOUCHED2026No/0123456789'),
    loadGoogleFont('Noto+Sans+KR:wght@700', SUB + '★'),
  ]);

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#0a0a0a' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, background: RED }} />

        {/* 왼쪽 글자 */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingLeft: 88, width: 660 }}>
          <div style={{ display: 'flex', fontFamily: 'Montserrat', fontSize: 132, fontWeight: 800, color: '#fff', lineHeight: 1 }}>
            RECAP<span style={{ color: RED }}>.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 22, fontFamily: 'Montserrat', fontWeight: 800 }}>
            <span style={{ fontSize: 46, color: 'rgba(255,255,255,0.92)', letterSpacing: 2 }}>TOUCHED</span>
            <span style={{ fontSize: 46, color: 'rgba(255,255,255,0.4)', marginLeft: 18 }}>2026</span>
          </div>
          <div style={{ display: 'flex', width: 64, height: 4, background: RED, marginTop: 34 }} />
          <div style={{ display: 'flex', marginTop: 26, fontFamily: 'NotoKR', fontSize: 25, fontWeight: 700, color: 'rgba(255,255,255,0.6)', whiteSpace: 'nowrap' }}>
            {SUB}
          </div>
        </div>

        {/* 오른쪽 카드 3장 */}
        <div style={{ display: 'flex', position: 'relative', width: 580, height: '100%' }}>
          {CARDS.map((c, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: c.x,
                top: 110 + c.y,
                width: 230,
                height: 345,
                borderRadius: 16,
                background: c.frame,
                padding: 10,
                display: 'flex',
                transform: `rotate(${c.rotate}deg)`,
                boxShadow: '0 24px 48px rgba(0,0,0,0.6)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', borderRadius: 10, background: '#151516', padding: 10 }}>
                <div style={{ display: 'flex', width: '100%', height: 210, borderRadius: 7, background: c.art, alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ display: 'flex', fontFamily: 'Montserrat', fontWeight: 800, fontSize: 30, color: 'rgba(255,255,255,0.25)' }}>T.</div>
                </div>
                <div style={{ display: 'flex', width: '75%', height: 14, borderRadius: 7, background: 'rgba(255,255,255,0.85)', marginTop: 14 }} />
                <div style={{ display: 'flex', width: '55%', height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.3)', marginTop: 10 }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', fontFamily: 'Montserrat', fontSize: 14, fontWeight: 800 }}>
                  <span style={{ color: 'rgba(255,255,255,0.4)' }}>{`No.0${i + 1}`}</span>
                  <span style={{ color: c.starColor, fontSize: 16, fontFamily: 'NotoKR' }}>{c.stars}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        ...(montserrat ? [{ name: 'Montserrat', data: montserrat, weight: 800 as const, style: 'normal' as const }] : []),
        ...(pretendard ? [{ name: 'NotoKR', data: pretendard, weight: 700 as const, style: 'normal' as const }] : []),
      ],
    },
  );
}
