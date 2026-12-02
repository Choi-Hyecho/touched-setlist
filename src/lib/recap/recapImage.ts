import { SITE_LABEL, roundRectPath } from '@/lib/setlistPoster';
import {
  rarityOf, rareSongOf, typeColor, formatDot,
  type RecapResult, type RecapSchedule, type Rarity,
} from '@/lib/recap/compute';

// 연말 결산 공유 이미지 (1080×1350, 4:5 — X 타임라인에서 잘리지 않는 세로 비율)
// 1) 통계 페이지  2) 포토카드 바인더 페이지(들)

const W = 1080;
const H = 1350;
const RED = '#E62D2D';
const KR = "'Pretendard Variable', Pretendard, sans-serif";
const MONT = 'Montserrat, ' + KR;
const MONO = "'JetBrains Mono', monospace";
const CARD_RATIO = 2 / 3; // 가로/세로 (포스터 비율과 거의 같아 덜 잘림)
const BINDER_PAGE_SIZE = 12; // 4열 × 3행

// ── 공통 유틸 ────────────────────────────────────────────────
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, maxW: number, max: number, min: number) {
  for (let size = max; size >= min; size -= 1) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= maxW) return size;
  }
  ctx.font = font(min);
  return min;
}

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.allSettled([
    document.fonts.load(`800 80px Montserrat`),
    document.fonts.load(`700 40px 'Pretendard Variable'`),
    document.fonts.load(`500 24px 'Pretendard Variable'`),
    document.fonts.load(`500 24px 'JetBrains Mono'`),
  ]);
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadPoster(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  if (!imageCache.has(url)) {
    const tryLoad = (src: string) => new Promise<HTMLImageElement | null>(resolve => {
      const el = new window.Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = src;
    });
    imageCache.set(url, (async () => {
      if (url.startsWith('data:')) return tryLoad(url);
      // 1) 서버 프록시 → 2) 실패하면 원본 주소 직접(CORS 허용된 곳이면 성공)
      const abs = url.startsWith('/') ? new URL(url, window.location.origin).toString() : url;
      if (abs.startsWith(window.location.origin)) return tryLoad(abs);
      // v=2: 예전에 잘못 캐시된 응답을 피하기 위한 버전 표시
      return (await tryLoad(`/api/poster-proxy?v=2&url=${encodeURIComponent(abs)}`)) ?? tryLoad(abs);
    })());
  }
  return imageCache.get(url)!;
}

// 트위모지(오픈소스 이모지 이미지) 주소: 코드포인트를 16진수로, 변형 선택자(FE0F)는 뺀다
function twemojiUrl(emoji: string) {
  const cps = Array.from(emoji)
    .map(ch => ch.codePointAt(0)!.toString(16))
    .filter(h => h !== 'fe0f');
  return `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/${cps.join('-')}.png`;
}

// 이모지 이미지가 있으면 그림, 없으면 글자로 (x, y = 왼쪽 위)
function drawEmoji(ctx: CanvasRenderingContext2D, emoji: string, img: HTMLImageElement | null, x: number, y: number, size: number) {
  if (img) {
    ctx.drawImage(img, x, y, size, size);
    return;
  }
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.fillText(emoji, x, y);
  ctx.restore();
}

function newCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스 초기화 실패');
  return { canvas, ctx };
}

// 헤더 오른쪽 TOUCHED 로고 (public/recap/touched-logo.png, 300×47 흰색) — 못 불러오면 글자로
const LOGO_URL = '/recap/touched-logo.png';
function drawTouchedLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, right: number, top: number) {
  if (logo) {
    const h = 38;
    const w = h * (logo.width / logo.height);
    ctx.drawImage(logo, right - w, top, w, h);
    return;
  }
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `800 34px ${MONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('TOUCHED', right, top + 2);
}

function drawFooter(ctx: CanvasRenderingContext2D, year: number, y = H - 34) {
  // 한 줄: SETLIST.TOUCHED · 사이트주소/recap/연도
  const brand = 'SETLIST.TOUCHED';
  const sep = '  ·  ';
  const url = `${SITE_LABEL}/recap/${year}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 18px ${MONT}`;
  const bw = ctx.measureText(brand).width;
  const sw = ctx.measureText(sep).width;
  ctx.font = `400 17px ${MONO}`;
  const uw = ctx.measureText(url).width;
  let fx = (W - (bw + sw + uw)) / 2;
  ctx.font = `700 18px ${MONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillText(brand, fx, y);
  fx += bw;
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillText(sep, fx, y);
  fx += sw;
  ctx.font = `400 17px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillText(url, fx, y);
}

// ── 포토카드 ────────────────────────────────────────────────
// 테두리 = 레어도 (일반: 무광 실버 / 레어: 금박 / 플래티넘: 홀로 무지개 포일), 공연 종류 = 왼쪽 위 작은 배지
function frameFill(ctx: CanvasRenderingContext2D, rarity: Rarity, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  if (rarity === 'platinum') {
    // 차갑고 흰 플래티넘 바탕 (위에 브러시드 결·옅은 무지개빛·광택을 따로 얹음)
    const p = angledGradient(ctx, x, y, w, h, 135);
    p.addColorStop(0, '#f7f8fa');
    p.addColorStop(0.35, '#c3c7cf');
    p.addColorStop(0.55, '#fbfbfc');
    p.addColorStop(0.8, '#a7adb7');
    p.addColorStop(1, '#e9ebef');
    return p;
  }
  if (rarity === 'rare') {
    g.addColorStop(0, '#f7e3a3');
    g.addColorStop(0.5, '#b8893c');
    g.addColorStop(1, '#fff1c4');
    return g;
  }
  // 무광 실버그레이
  g.addColorStop(0, '#dcdce1');
  g.addColorStop(0.5, '#cfcfd4');
  g.addColorStop(1, '#bfbfc6');
  return g;
}


function addRoundRect(p: Path2D, x: number, y: number, w: number, h: number, r: number) {
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.arcTo(x + w, y, x + w, y + r, r);
  p.lineTo(x + w, y + h - r);
  p.arcTo(x + w, y + h, x + w - r, y + h, r);
  p.lineTo(x + r, y + h);
  p.arcTo(x, y + h, x, y + h - r, r);
  p.lineTo(x, y + r);
  p.arcTo(x, y, x + r, y, r);
  p.closePath();
}

// 방향(deg, CSS linear-gradient 기준)에 맞는 그라데이션 선분
function angledGradient(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, deg: number) {
  const rad = (deg - 90) * Math.PI / 180;
  const len = w * Math.abs(Math.cos(rad)) + h * Math.abs(Math.sin(rad));
  const cx = x + w / 2, cy = y + h / 2;
  const dx = Math.cos(rad) * len / 2, dy = Math.sin(rad) * len / 2;
  return ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
}

// 플래티넘 테두리 재질: 아주 옅은 무지개빛(주인공 X) + 세로 브러시드 결
function drawPlatinumSheen(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  const iri = angledGradient(ctx, x, y, w, h, 120);
  iri.addColorStop(0, 'rgba(255,190,230,0.25)');
  iri.addColorStop(0.5, 'rgba(190,230,255,0.25)');
  iri.addColorStop(1, 'rgba(210,255,230,0.25)');
  ctx.fillStyle = iri;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let xx = x; xx < x + w; xx += 3) ctx.fillRect(xx, y, 1, h);
  ctx.restore();
}

// 대각선 광택 한 줄 (115°) — pos(0~1)로 카드마다 위치를 다르게, screen 합성
function drawGlare(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pos: number, strength: number) {
  const g = angledGradient(ctx, x, y, w, h, 115);
  const c = Math.min(0.9, Math.max(0.1, pos));
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(Math.max(0, c - 0.09), 'rgba(255,255,255,0)');
  g.addColorStop(c, `rgba(255,255,255,${strength})`);
  g.addColorStop(Math.min(1, c + 0.09), 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// 네 갈래 반짝이 (✨ 이모지는 기기마다 안 나올 수 있어 직접 그린다)
function drawSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(255,220,140,0.9)';
  ctx.shadowBlur = r * 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fill();
  ctx.restore();
}

// 카드 번호·id로 광택 위치 20~80%
function glareOf(no: number, id: string) {
  const seed = Array.from(id).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, no * 97);
  return 0.2 + (seed % 600) / 1000;
}

// 글자 단위로 최대 2줄 (넘치면 말줄임)
function wrap2(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (ctx.measureText(text).width <= maxW) return [text];
  const chars = Array.from(text);
  let l1 = '';
  let i = 0;
  for (; i < chars.length; i++) {
    if (ctx.measureText(l1 + chars[i]).width > maxW) break;
    l1 += chars[i];
  }
  const sp = l1.lastIndexOf(' '); // 가능하면 공백에서 끊기
  if (sp > l1.length * 0.5) { i = Array.from(l1.slice(0, sp)).length + 1; l1 = l1.slice(0, sp); }
  return [l1, ellipsize(ctx, chars.slice(i).join('').trim(), maxW)];
}

// 포스터에서 가장 많이 쓰인 "선명한 색조" 하나 → 흑연색 패널에 살짝 물들이는 용도
// 평균을 내면 여러 색이 섞여 탁해지므로, 채도 높은 픽셀의 색조 분포에서 제일 큰 덩어리를 고른다.
// 회색·흑백 포스터처럼 선명한 색이 거의 없으면 null(기본 흑연색).
interface Tint { h: number; s: number } // h 0~360, s 0~1
const tintCache = new WeakMap<HTMLImageElement, Tint | null>();
function posterTint(img: HTMLImageElement | null): Tint | null {
  if (!img) return null;
  if (tintCache.has(img)) return tintCache.get(img)!;
  let tint: Tint | null = null;
  try {
    const N = 24;
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    const cx = c.getContext('2d');
    if (cx) {
      cx.drawImage(img, 0, 0, N, N);
      const d = cx.getImageData(0, 0, N, N).data;
      const BINS = 18;
      const wsum = new Array(BINS).fill(0), xs = new Array(BINS).fill(0), ys = new Array(BINS).fill(0), ss = new Array(BINS).fill(0);
      let total = 0;
      for (let p = 0; p < d.length; p += 4) {
        const r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), ch = mx - mn;
        total += 1;
        const sat = mx ? ch / mx : 0;
        if (sat < 0.25 || mx < 0.15) continue; // 회색·흰색·검정은 제외
        let hue = mx === r ? ((g - b) / ch) % 6 : mx === g ? (b - r) / ch + 2 : (r - g) / ch + 4;
        hue = (hue * 60 + 360) % 360;
        const wgt = sat * mx;
        const bin = Math.floor(hue / (360 / BINS)) % BINS;
        wsum[bin] += wgt; ss[bin] += sat * wgt;
        xs[bin] += Math.cos(hue * Math.PI / 180) * wgt; ys[bin] += Math.sin(hue * Math.PI / 180) * wgt;
      }
      // 이웃 칸까지 합쳐 가장 큰 색조 덩어리
      let best = -1, bestW = 0;
      for (let i = 0; i < BINS; i++) {
        const v = wsum[i] + 0.5 * (wsum[(i + 1) % BINS] + wsum[(i + BINS - 1) % BINS]);
        if (v > bestW) { bestW = v; best = i; }
      }
      if (best >= 0 && wsum[best] / total > 0.03) {
        const hue = (Math.atan2(ys[best], xs[best]) * 180 / Math.PI + 360) % 360;
        tint = { h: hue, s: ss[best] / wsum[best] };
      }
    }
  } catch { tint = null; } // CORS 등으로 픽셀을 못 읽으면 기본 흑연색
  tintCache.set(img, tint);
  return tint;
}

// 포스터 크게 흐린 배경 (작게 줄였다 키우는 방식 — 모든 브라우저에서 동작)
function drawBlurredCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = 10;
  const c = document.createElement('canvas');
  const sr = img.width / img.height, tr = w / h;
  c.width = s; c.height = Math.max(1, Math.round(s / tr));
  const cx = c.getContext('2d');
  if (!cx) return;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (sr > tr) { sw = img.height * tr; sx = (img.width - sw) / 2; }
  else { sh = img.width / tr; sy = (img.height - sh) / 2; }
  cx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, x, y, w, h);
  ctx.fillStyle = 'rgba(10,12,16,0.35)';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}


// 등급 표시: 일반 ● / 레어 ★ / 플래티넘 ★★
const RARITY_MARK: Record<Rarity, string> = { normal: '●', rare: '★', platinum: '★★' };
const RARITY_MARK_COLOR: Record<Rarity, string> = { normal: 'rgba(255,255,255,0.35)', rare: '#f2c75c', platinum: '#d9ccff' };

// 트레이딩 카드: 테두리 → 포스터 창(+종류 배지) → 아래 이름판(제목 · 날짜/장소 · 카드 번호 · 등급)
export function drawPhotoCard(
  ctx: CanvasRenderingContext2D,
  s: RecapSchedule,
  poster: HTMLImageElement | null,
  x: number, y: number, w: number,
  info: { no: number; total: number; year: number } = { no: 1, total: 1, year: new Date().getFullYear() },
) {
  const h = w / CARD_RATIO;
  const rarity = rarityOf(s);
  const r = w * 0.06;
  const t = Math.max(5, w * (rarity === 'platinum' ? 0.06 : 0.045)); // 바깥 테두리 두께 (플래티넘은 두껍게)

  // 그림자 + 바깥 테두리
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = w * 0.09;
  ctx.shadowOffsetY = w * 0.03;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = frameFill(ctx, rarity, x, y, w, h);
  ctx.fill();
  ctx.restore();

  // 테두리 재질 (테두리 띠 안에서만): 플래티넘 = 은박 + 얇은 무지개 줄무늬 + 반짝이 + 광택 한 줄,
  // 레어 = 금박 + 광택 한 줄, 일반 = 무광
  const bx = x + t, by = y + t, bw = w - t * 2, bh = h - t * 2, br = Math.max(3, r * 0.7);
  if (rarity !== 'normal') {
    ctx.save();
    // roundRectPath는 매번 beginPath를 해서 두 도형을 합칠 수 없으므로 Path2D로 테두리 띠를 만든다
    const ring = new Path2D();
    addRoundRect(ring, x, y, w, h, r);
    addRoundRect(ring, bx, by, bw, bh, br);
    ctx.clip(ring, 'evenodd');
    if (rarity === 'platinum') drawPlatinumSheen(ctx, x, y, w, h);
    drawGlare(ctx, x, y, w, h, glareOf(info.no, s.id), rarity === 'platinum' ? 0.85 : 0.6);
    ctx.restore();
  }

  // 카드 몸체: 차가운 흑연색 바탕 + 포스터 대표 색조를 위쪽에 살짝 물들임 (밝기·채도 고정 → 어떤 포스터든 같은 무게감)
  ctx.save();
  roundRectPath(ctx, bx, by, bw, bh, br);
  ctx.clip();
  ctx.fillStyle = '#16181d';
  ctx.fillRect(bx, by, bw, bh);
  const tint = posterTint(poster);
  if (tint) {
    const hs = `${Math.round(tint.h)} ${Math.round(Math.min(tint.s, 0.55) * 100)}%`;
    const tg = ctx.createLinearGradient(bx, by, bx, by + bh);
    tg.addColorStop(0, `hsl(${hs} 30% / 0.55)`);
    tg.addColorStop(0.7, `hsl(${hs} 24% / 0.18)`);
    tg.addColorStop(1, `hsl(${hs} 20% / 0.12)`);
    ctx.fillStyle = tg;
    ctx.fillRect(bx, by, bw, bh);
  }

  // 아래 정보 영역 높이를 먼저 재서, 포스터 창이 남는 공간을 다 쓰게 (정보가 아래에 붙고 빈 공간 없음)
  const m = bw * 0.05;
  const pad = m;
  const titleFs = Math.max(12, Math.round(bw * 0.078));
  const metaFs = Math.max(9, Math.round(bw * 0.052));
  const smallFs = Math.max(8, Math.round(bw * 0.046));
  const textW = bw - pad * 2;
  const lineH = titleFs * 1.18;
  ctx.font = `700 ${titleFs}px ${KR}`;
  const lines = wrap2(ctx, s.title, textW); // 원래 제목 그대로, 최대 2줄
  const rareSong = rareSongOf(s); // 레어곡이 나온 공연이면 ✨ 표시 + 곡명 한 줄
  const footY = by + bh - pad - smallFs;
  const rareY = footY - smallFs * 1.25 - metaFs;
  const metaY = rareSong ? rareY - metaFs * 1.4 : rareY;
  const plateTop = metaY - titleFs * 0.2 - lines.length * lineH;

  // 포스터 창: 같은 포스터를 흐리게 꽉 깔고, 원본은 비율이 많이 다르면 잘리지 않게 contain
  const wx = bx + m, wy = by + m, ww = bw - m * 2, wh = plateTop - m * 0.9 - wy;
  const wr = Math.max(2, bw * 0.03);
  ctx.save();
  roundRectPath(ctx, wx, wy, ww, wh, wr);
  ctx.clip();
  if (poster) {
    const sr = poster.width / poster.height;
    const tr = ww / wh;
    if (Math.abs(sr / tr - 1) < 0.12) {
      let sx = 0, sy = 0, sw = poster.width, sh = poster.height;
      if (sr > tr) { sw = poster.height * tr; sx = (poster.width - sw) / 2; }
      else { sh = poster.width / tr; sy = (poster.height - sh) * 0.25; }
      ctx.drawImage(poster, sx, sy, sw, sh, wx, wy, ww, wh);
    } else {
      drawBlurredCover(ctx, poster, wx, wy, ww, wh);
      let dw = ww, dh = ww / sr;
      if (dh > wh) { dh = wh; dw = wh * sr; }
      ctx.drawImage(poster, wx + (ww - dw) / 2, wy + (wh - dh) / 2, dw, dh);
    }
  } else {
    const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
    g.addColorStop(0, '#2a2a2a');
    g.addColorStop(1, '#151515');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(ww * 0.3)}px sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(s.typeIcon ?? '🎵', wx + ww / 2, wy + wh / 2);
  }

  // 왼쪽 위: 공연 종류 작은 배지 (등급 색과 안 섞이게 유리 질감)
  if (s.typeName) {
    const bfs = Math.max(8, Math.round(bw * 0.048));
    ctx.font = `700 ${bfs}px ${KR}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const label = s.typeName;
    const bwid = ctx.measureText(label).width + bfs * 1.1;
    const bhgt = bfs * 1.7;
    const bxp = wx + bfs * 0.55, byp = wy + bfs * 0.55;
    roundRectPath(ctx, bxp, byp, bwid, bhgt, bhgt / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; // 밝은 포스터 위에서도 글씨가 보이게 어둡게 한 겹
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, bxp + bfs * 0.55, byp + bhgt / 2 + 0.5);
  }

  // 레어곡 공연: 오른쪽 위 구석에 은은한 빛 + 반짝이 (테두리 등급과 별개)
  if (rareSong) {
    const cx = wx + ww - ww * 0.12, cy = wy + ww * 0.12;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, ww * 0.45);
    glow.addColorStop(0, 'rgba(255,236,170,0.45)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = glow;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.restore();
    drawSparkle(ctx, cx, cy, ww * 0.075, '#fff6d6');
    drawSparkle(ctx, cx - ww * 0.11, cy + ww * 0.08, ww * 0.035, '#fff6d6');
    drawSparkle(ctx, cx + ww * 0.03, cy + ww * 0.12, ww * 0.025, '#fff6d6');
  }
  ctx.restore();

  // 창 테두리: 인쇄된 그림처럼 아주 얇게
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, wx + 0.5, wy + 0.5, ww - 1, wh - 1, wr);
  ctx.stroke();

  // 이름판
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 ${titleFs}px ${KR}`;
  ctx.fillStyle = '#ffffff';
  lines.forEach((line, i) => ctx.fillText(line, bx + pad, plateTop + i * lineH));

  ctx.font = `500 ${metaFs}px ${KR}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(ellipsize(ctx, `${formatDot(s.date)} · ${s.venue}`, textW), bx + pad, metaY);

  if (rareSong) {
    const fs = Math.round(metaFs * 0.95);
    const star = fs * 0.42;
    drawSparkle(ctx, bx + pad + star, rareY + fs * 0.55, star, '#ffe39a');
    ctx.font = `700 ${fs}px ${KR}`;
    ctx.fillStyle = '#ffe39a';
    ctx.textBaseline = 'top';
    ctx.fillText(ellipsize(ctx, `레어곡 · ${rareSong}`, textW - star * 2.6), bx + pad + star * 2.6, rareY);
  }

  // 맨 아래 줄: 카드 번호 / 등급 표시
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + pad, footY - smallFs * 0.6);
  ctx.lineTo(bx + bw - pad, footY - smallFs * 0.6);
  ctx.stroke();

  ctx.font = `500 ${smallFs}px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText(`No.${String(info.no).padStart(2, '0')}/${info.total}`, bx + pad, footY);

  ctx.textAlign = 'right';
  ctx.font = `700 ${rarity === 'normal' ? smallFs * 0.8 : smallFs * 1.15}px sans-serif`;
  ctx.fillStyle = RARITY_MARK_COLOR[rarity];
  ctx.fillText(RARITY_MARK[rarity], bx + bw - pad, footY + (rarity === 'normal' ? smallFs * 0.12 : -smallFs * 0.12));
  ctx.restore();

  // 안쪽 얇은 선 (일반: 진회색 / 레어: 진한 금 / 플래티넘: 흰색)
  ctx.strokeStyle = rarity === 'rare' ? 'rgba(122,88,24,0.9)' : rarity === 'platinum' ? 'rgba(255,255,255,0.75)' : 'rgba(70,70,78,0.9)';
  ctx.lineWidth = Math.max(1.2, w * 0.007);
  roundRectPath(ctx, bx - 0.5, by - 0.5, bw + 1, bh + 1, br);
  ctx.stroke();
  // 패널 안쪽 하이라이트 1px
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, bx + 1, by + 1, bw - 2, bh - 2, br);
  ctx.stroke();
  // 바깥 1px 외곽선
  ctx.strokeStyle = rarity === 'platinum' ? '#5b606a' : 'rgba(30,30,36,0.85)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.stroke();
}

// ── 카드팩 개봉 연출용 낱장 카드 ─────────────────────────────
export interface RevealCard {
  id: string;
  url: string;
  rarity: Rarity;
}

// 함께한 스케줄 전부, 시간 순서(1월 → 12월)
export async function renderRevealCards(
  result: RecapResult,
  opts: { year: number },
): Promise<RevealCard[]> {
  await ensureFonts();
  const all = result.attended.map((s, i) => ({ s, no: i + 1, rarity: rarityOf(s) }));
  const picked = all;

  const posters = await Promise.all(picked.map(c => loadPoster(c.s.posterUrl)));
  const cw = 300, ch = cw / CARD_RATIO, m = 20;
  return picked.map((c, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = cw + m * 2;
    canvas.height = ch + m * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스 초기화 실패');
    drawPhotoCard(ctx, c.s, posters[i], m, m, cw, { no: c.no, total: all.length, year: opts.year });
    return { id: c.s.id, url: canvas.toDataURL('image/png'), rarity: c.rarity };
  });
}

// ── 바인더 페이지 ────────────────────────────────────────────
export async function renderBinderPages(result: RecapResult, opts: { year: number }): Promise<string[]> {
  await ensureFonts();
  const cards = result.attended;
  const [logo, ...posters] = await Promise.all([loadPoster(LOGO_URL), ...cards.map(c => loadPoster(c.posterUrl))]);

  const pages: { start: number; items: RecapSchedule[] }[] = [];
  for (let i = 0; i < cards.length; i += BINDER_PAGE_SIZE) pages.push({ start: i, items: cards.slice(i, i + BINDER_PAGE_SIZE) });
  if (pages.length === 0) pages.push({ start: 0, items: [] });

  return pages.map((page, pageIdx) => {
    const { canvas, ctx } = newCanvas();
    const cols = 4;
    const rows = 3;

    // 바인더 속지 배경 (차분한 회색)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#3a3a3f');
    bg.addColorStop(1, '#2a2a2f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 좌우 대칭 여백 (링 구멍 없이 가운데 정렬)
    const left = 40;
    const right = W - 40;

    // 상단 빨간 띠 (통계 이미지와 동일)
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, W, 6);

    // 헤더: RECAP. / TOUCHED 2026
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    // 첫 장(통계)과 같은 크기
    ctx.font = `800 88px ${MONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RECAP', left, 36);
    const rw = ctx.measureText('RECAP').width;
    ctx.fillStyle = RED;
    ctx.fillText('.', left + rw + 2, 36);
    drawTouchedLogo(ctx, logo, right, 44);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.font = `500 26px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(pages.length > 1 ? `${opts.year} · ${pageIdx + 1}/${pages.length}` : String(opts.year), right, 92);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, 146); ctx.lineTo(right, 146); ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(left, 146); ctx.lineTo(left + 52, 146); ctx.stroke();

    // 포켓 그리드
    const gridTop = 162, gridBottom = H - 60;
    const gap = 10;
    const pocketPad = 6;
    let cellH = (gridBottom - gridTop - gap * (rows - 1)) / rows;
    let cardH = cellH - pocketPad * 2;
    let cardW = cardH * CARD_RATIO;
    let cellW = cardW + pocketPad * 2;
    const maxGridW = right - left;
    if (cellW * cols + gap * (cols - 1) > maxGridW) {
      cellW = (maxGridW - gap * (cols - 1)) / cols;
      cardW = cellW - pocketPad * 2;
      cardH = cardW / CARD_RATIO;
      cellH = cardH + pocketPad * 2;
    }
    const gridW = cellW * cols + gap * (cols - 1);
    const gridH = cellH * rows + gap * (rows - 1);
    const gx = left + (maxGridW - gridW) / 2;
    const gy = gridTop + (gridBottom - gridTop - gridH) / 2;

    for (let i = 0; i < cols * rows; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const px = gx + col * (cellW + gap);
      const py = gy + row * (cellH + gap);

      // 포켓 (비닐) 바탕
      roundRectPath(ctx, px, py, cellW, cellH, 10);
      const pocketBg = ctx.createLinearGradient(0, py, 0, py + cellH);
      pocketBg.addColorStop(0, 'rgba(255,255,255,0.05)');
      pocketBg.addColorStop(1, 'rgba(255,255,255,0.025)');
      ctx.fillStyle = pocketBg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const item = page.items[i];
      if (item) {
        // 카드마다 ±0.5~1° 랜덤 회전 (id 기반이라 다시 만들어도 같은 각도)
        const seed = Array.from(item.id).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7 + i);
        const mag = 0.5 + ((seed % 1000) / 1000) * 0.5;
        const angle = ((seed >> 10) & 1 ? 1 : -1) * mag * Math.PI / 180;
        const ccx = px + cellW / 2, ccy = py + cellH / 2;
        ctx.save();
        ctx.translate(ccx, ccy);
        ctx.rotate(angle);
        ctx.translate(-ccx, -ccy);
        drawPhotoCard(ctx, item, posters[page.start + i], px + pocketPad, py + pocketPad, cardW, {
          no: page.start + i + 1, total: cards.length, year: opts.year,
        });
        ctx.restore();
      }

      // 비닐 광택: 위에서 아래로 흐려지는 흰 그라데이션 + 대각선 반사
      ctx.save();
      roundRectPath(ctx, px, py, cellW, cellH, 10);
      ctx.clip();
      const sheen = ctx.createLinearGradient(0, py, 0, py + cellH * 0.45);
      sheen.addColorStop(0, 'rgba(255,255,255,0.13)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(px, py, cellW, cellH * 0.45);
      const glare = ctx.createLinearGradient(px, py, px + cellW, py + cellH);
      glare.addColorStop(0, 'rgba(255,255,255,0)');
      glare.addColorStop(0.55, 'rgba(255,255,255,0)');
      glare.addColorStop(0.62, 'rgba(255,255,255,0.05)');
      glare.addColorStop(0.7, 'rgba(255,255,255,0)');
      ctx.fillStyle = glare;
      ctx.fillRect(px, py, cellW, cellH);
      ctx.restore();

      // 포켓 입구 선 (위 테두리)
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + 10, py + 1);
      ctx.lineTo(px + cellW - 10, py + 1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 10, py + 3);
      ctx.lineTo(px + cellW - 10, py + 3);
      ctx.stroke();
    }

    drawFooter(ctx, opts.year);
    return canvas.toDataURL('image/png');
  });
}

// ── 통계 페이지 ─────────────────────────────────────────────
export async function renderStatsImage(result: RecapResult, opts: { year: number; showMoney: boolean }): Promise<string> {
  await ensureFonts();
  const logo = await loadPoster(LOGO_URL);
  // 칭호 이모지는 기기마다 캔버스 이모지 글꼴이 달라 안 나오는 경우가 있어 이미지로 그린다
  const emojis = [result.title.emoji, ...result.badges.map(b => b.emoji)];
  const emojiImgs = new Map<string, HTMLImageElement | null>();
  await Promise.all(emojis.map(async e => { emojiImgs.set(e, await loadPoster(twemojiUrl(e))); }));
  const { canvas, ctx } = newCanvas();

  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, W, H);

  const pX = 48, pY = 48, pW = W - 96, pH = H - 96, pR = 28;
  const grad = ctx.createLinearGradient(0, pY, 0, pY + pH);
  grad.addColorStop(0, '#161616');
  grad.addColorStop(1, '#0d0d0d');
  ctx.fillStyle = grad;
  roundRectPath(ctx, pX, pY, pW, pH, pR);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, pX, pY, pW, pH, pR);
  ctx.stroke();
  ctx.save();
  roundRectPath(ctx, pX, pY, pW, pH, pR);
  ctx.clip();
  ctx.fillStyle = RED;
  ctx.fillRect(pX, pY, pW, 6);
  ctx.restore();

  const left = pX + 64;
  const right = pX + pW - 64;
  const innerW = right - left;
  ctx.textBaseline = 'top';

  const divider = (yy: number) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(right, yy); ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(left + 52, yy); ctx.stroke();
  };
  const sectionLabel = (text: string, yy: number) => {
    ctx.textAlign = 'left';
    ctx.font = `600 24px ${KR}`;
    ctx.fillStyle = 'rgba(240,90,90,0.85)';
    ctx.fillText(text, left, yy);
  };

  // 헤더
  let y = pY + 70;
  ctx.textAlign = 'left';
  ctx.font = `800 88px ${MONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('RECAP', left, y);
  const rw = ctx.measureText('RECAP').width;
  ctx.fillStyle = RED;
  ctx.fillText('.', left + rw + 2, y);
  drawTouchedLogo(ctx, logo, right, y + 8);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `500 26px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText(String(opts.year), right, y + 56);

  y += 118;
  divider(y);

  // ── 세로 배치 계산: 각 섹션 높이를 먼저 정하고, 남는 공간을 섹션 간격(g)과 월별 그래프 높이에 나눈다
  const STATS_H = 110;
  // 칭호 박스 안쪽: 위아래 패딩 / 줄 위치 (설명과 뱃지 사이를 가장 넓게)
  const BOX_PAD = 36;
  const T_LABEL = BOX_PAD;                // "2026 나의 칭호" (20px)
  const T_NAME = T_LABEL + 24 + 12;       // 칭호 이름 (44px)
  const T_DESC = T_NAME + 52 + 10;        // 설명 (22px)
  const T_BADGE = T_DESC + 28 + 16;       // 뱃지 줄 (32px)
  const hasBadges = result.badges.length > 0;
  const boxH = (hasBadges ? T_BADGE + 32 : T_DESC + 28) + BOX_PAD;
  const CHART_TOP = 48;                   // 섹션 제목 → 그래프
  const CHART_BOTTOM = 34;                // 그래프 아래 월 숫자
  const LEGEND_ROW = 46;
  const legendRows = Math.max(1, Math.ceil(Math.min(6, result.byType.length) / 3));
  const TYPE_H = 44 + 18 + 30 + legendRows * LEGEND_ROW - (LEGEND_ROW - 28);
  const contentBottom = pY + pH - 26 - 24; // 푸터 글자 윗선
  const avail = contentBottom - y;
  const fixed = STATS_H + boxH + CHART_TOP + CHART_BOTTOM + TYPE_H;
  const GAPS = 7; // 헤더선→통계, 통계→칭호, 칭호→구분선, 구분선→월별, 월별→구분선, 구분선→종류, 종류→푸터
  let g = 34;
  let chartH = avail - fixed - GAPS * g;
  if (chartH > 320) { g += (chartH - 320) / GAPS; chartH = 320; }
  if (chartH < 200) { g = Math.max(24, (avail - fixed - 200) / GAPS); chartH = avail - fixed - GAPS * g; }

  // 숫자 요약
  y += g;
  const stats: { label: string; value: string; unit: string }[] = [
    { label: '모은 카드', value: String(result.attendedCount), unit: '장' },
    { label: '도감 완성도', value: String(result.attendedCount), unit: `/ ${result.totalSchedules} (${result.attendRate}%)` },
  ];
  if (opts.showMoney) stats.push({ label: '얼마나 썼지?', value: result.totalSpent.toLocaleString('ko-KR'), unit: '원' });

  const colW = innerW / stats.length;
  stats.forEach((s, i) => {
    const x = left + colW * i;
    ctx.textAlign = 'left';
    ctx.font = `500 24px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillText(s.label, x, y);
    ctx.font = `500 26px ${KR}`;
    const unitW = ctx.measureText(s.unit).width;
    const size = fitFont(ctx, s.value, sz => `800 ${sz}px ${MONT}`, colW - unitW - 36, 68, 36);
    ctx.fillStyle = '#ffffff';
    const valueY = y + 38 + (68 - size) * 0.8;
    ctx.fillText(s.value, x, valueY);
    const vw = ctx.measureText(s.value).width;
    ctx.font = `500 26px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(s.unit, x + vw + 6, valueY + size - 30);
  });

  y += STATS_H + g;

  // 칭호 카드
  {
    const boxR = 20;
    roundRectPath(ctx, left, y, innerW, boxH, boxR);
    const tg = ctx.createLinearGradient(left, y, left + innerW, y + boxH);
    tg.addColorStop(0, 'rgba(230,45,45,0.16)');
    tg.addColorStop(1, 'rgba(230,45,45,0.03)');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,45,45,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const ex = left + 36;
    // 이모지는 칭호 글자 묶음(라벨~설명) 가운데에 맞춤
    drawEmoji(ctx, result.title.emoji, emojiImgs.get(result.title.emoji) ?? null, ex, y + (T_LABEL + T_DESC + 28) / 2 - 32, 64);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const tx = ex + 96;
    ctx.font = `600 20px ${KR}`;
    ctx.fillStyle = 'rgba(240,90,90,0.9)';
    ctx.fillText(`${opts.year} 나의 칭호`, tx, y + T_LABEL);
    ctx.font = `800 44px ${KR}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ellipsize(ctx, result.title.name, innerW - (tx - left) - 32), tx, y + T_NAME);
    ctx.font = `500 22px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(ellipsize(ctx, result.title.desc, innerW - (tx - left) - 32), tx, y + T_DESC);

    if (hasBadges) {
      let cx = tx;
      const cy = y + T_BADGE;
      ctx.font = `600 20px ${KR}`;
      result.badges.forEach(b => {
        const es = 20; // 이모지 크기
        const cw = es + 6 + ctx.measureText(b.name).width + 28;
        if (cx + cw > left + innerW - 24) return;
        roundRectPath(ctx, cx, cy, cw, 32, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fill();
        drawEmoji(ctx, b.emoji, emojiImgs.get(b.emoji) ?? null, cx + 14, cy + 6, es);
        ctx.font = `600 20px ${KR}`;
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.name, cx + 14 + es + 6, cy + 17);
        ctx.textBaseline = 'top';
        cx += cw + 10;
      });
    }
    y += boxH + g;
  }
  divider(y);

  // 월별 그래프
  y += g;
  sectionLabel('월별 공연', y);
  const maxMonth = Math.max(...result.byMonth);
  if (maxMonth > 0) {
    const busiest = result.byMonth.indexOf(maxMonth) + 1;
    ctx.textAlign = 'right';
    ctx.font = `500 22px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`가장 바빴던 달  `, right - ctx.measureText(`${busiest}월 · ${maxMonth}회`).width - 4, y + 1);
    ctx.font = `700 22px ${KR}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${busiest}월 · ${maxMonth}회`, right, y + 1);
  }
  y += CHART_TOP;
  {
    const slot = innerW / 12;
    const barW = Math.min(44, slot * 0.58);
    // 가이드 선
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, y + chartH + 0.5); ctx.lineTo(right, y + chartH + 0.5); ctx.stroke();
    result.byMonth.forEach((n, i) => {
      const cx = left + slot * i + slot / 2;
      const isMax = n > 0 && n === maxMonth;
      const bh = n > 0 ? Math.max(14, (n / Math.max(1, maxMonth)) * (chartH - 30)) : 5;
      const bx0 = cx - barW / 2, by0 = y + chartH - bh;
      roundRectPath(ctx, bx0, by0, barW, bh, Math.min(barW / 2, 10));
      if (n === 0) ctx.fillStyle = 'rgba(255,255,255,0.06)';
      else if (isMax) {
        const g = ctx.createLinearGradient(0, by0, 0, by0 + bh);
        g.addColorStop(0, '#ff5a5a');
        g.addColorStop(1, '#b81f1f');
        ctx.fillStyle = g;
      } else {
        const g = ctx.createLinearGradient(0, by0, 0, by0 + bh);
        g.addColorStop(0, 'rgba(255,255,255,0.38)');
        g.addColorStop(1, 'rgba(255,255,255,0.14)');
        ctx.fillStyle = g;
      }
      ctx.fill();
      if (n > 0) {
        ctx.textAlign = 'center';
        ctx.font = `700 20px ${MONO}`;
        ctx.fillStyle = isMax ? '#ff6b6b' : 'rgba(255,255,255,0.6)';
        ctx.fillText(String(n), cx, by0 - 26);
      }
      ctx.textAlign = 'center';
      ctx.font = `500 19px ${MONO}`;
      ctx.fillStyle = isMax ? '#ffffff' : 'rgba(255,255,255,0.38)';
      ctx.fillText(String(i + 1), cx, y + chartH + 12);
    });
    y += chartH + CHART_BOTTOM + g;
  }
  divider(y);

  // 공연 종류
  y += g;
  sectionLabel('공연 종류', y);
  y += 44;
  const total = Math.max(1, result.attendedCount);
  const barH = 18;
  let bx = left;
  ctx.save();
  roundRectPath(ctx, left, y, innerW, barH, barH / 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(left, y, innerW, barH);
  result.byType.forEach(t => {
    const w = (t.count / total) * innerW;
    ctx.fillStyle = typeColor(t.typeName);
    ctx.fillRect(bx, y, w, barH);
    bx += w;
  });
  ctx.restore();
  y += barH + 30;

  // 범례 (3열)
  const legendCols = 3;
  const legendW = innerW / legendCols;
  result.byType.slice(0, 6).forEach((t, i) => {
    const lx = left + (i % legendCols) * legendW;
    const ly = y + Math.floor(i / legendCols) * LEGEND_ROW;
    ctx.beginPath();
    ctx.arc(lx + 8, ly + 13, 7, 0, Math.PI * 2);
    ctx.fillStyle = typeColor(t.typeName);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `500 23px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(ellipsize(ctx, t.typeName, legendW - 90), lx + 24, ly);
    ctx.textAlign = 'right';
    ctx.font = `500 22px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`${t.count}`, lx + legendW - 28, ly + 2);
  });

  drawFooter(ctx, opts.year, pY + pH - 26);
  return canvas.toDataURL('image/png');
}

