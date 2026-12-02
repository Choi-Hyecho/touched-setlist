import { SITE_LABEL, roundRectPath } from '@/lib/setlistPoster';
import {
  rarityOf, typeColor, formatDot,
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
    // 은박 바탕 (위에 무지개 줄무늬·광택·반짝이를 따로 얹음)
    g.addColorStop(0, '#eceef2');
    g.addColorStop(0.45, '#a9adb6');
    g.addColorStop(0.6, '#f4f5f7');
    g.addColorStop(1, '#9097a2');
    return g;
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

// 얇은 무지개 줄무늬 (110°, 색당 1.5%) — overlay로 은박에 얹기
function drawRainbowStripes(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const colors = ['#ff8fc7', '#ffd977', '#8dffcf', '#84c2ff', '#c7a2ff'];
  const band = 0.02;
  const g = angledGradient(ctx, x, y, w, h, 110);
  let p = 0, i = 0;
  while (p < 1) {
    const c = colors[i % colors.length];
    const end = Math.min(1, p + band);
    g.addColorStop(p, c);
    g.addColorStop(end, c);
    p = end + 0.0001;
    i++;
  }
  ctx.save();
  // 얇게 색을 한 번 깔고(normal) overlay로 금속 질감과 섞기 — overlay만으로는 은박 위에서 너무 옅음
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 1;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// 반짝이: 9px 간격 작은 흰 점 (overlay, 50%)
function drawSparkles(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const step = 7;
  for (let yy = y + step / 2; yy < y + h; yy += step) {
    for (let xx = x + step / 2; xx < x + w; xx += step) {
      ctx.beginPath();
      ctx.arc(xx, yy, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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

// 포스터 대표색 (작게 줄여 평균) → 카드 바탕색으로 사용
const toneCache = new WeakMap<HTMLImageElement, [number, number, number] | null>();
function posterTone(img: HTMLImageElement | null): [number, number, number] | null {
  if (!img) return null;
  if (toneCache.has(img)) return toneCache.get(img)!;
  let tone: [number, number, number] | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const cx = c.getContext('2d');
    if (cx) {
      cx.drawImage(img, 0, 0, 8, 8);
      const d = cx.getImageData(0, 0, 8, 8).data;
      let r = 0, g = 0, b = 0, wsum = 0;
      for (let p = 0; p < d.length; p += 4) {
        // 채도 높은 픽셀에 가중치 (회색·흰색에 묻히지 않게)
        const mx = Math.max(d[p], d[p + 1], d[p + 2]), mn = Math.min(d[p], d[p + 1], d[p + 2]);
        const wgt = 0.25 + (mx - mn) / 255;
        r += d[p] * wgt; g += d[p + 1] * wgt; b += d[p + 2] * wgt; wsum += wgt;
      }
      tone = [r / wsum, g / wsum, b / wsum];
    }
  } catch { tone = null; } // CORS 등으로 픽셀을 못 읽으면 기본색
  toneCache.set(img, tone);
  return tone;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// 색을 검정 쪽으로 섞기 (k=0 원색, 1 검정)
function darken([r, g, b]: [number, number, number], k: number) {
  return `rgb(${Math.round(r * (1 - k))},${Math.round(g * (1 - k))},${Math.round(b * (1 - k))})`;
}

function luminance([r, g, b]: [number, number, number]) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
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
  const color = typeColor(s.typeName);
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
    if (rarity === 'platinum') {
      drawRainbowStripes(ctx, x, y, w, h);
      drawSparkles(ctx, x, y, w, h);
    }
    drawGlare(ctx, x, y, w, h, glareOf(info.no, s.id), rarity === 'platinum' ? 0.75 : 0.6);
    ctx.restore();
  }

  // 카드 몸체: 포스터 대표색(없으면 공연 종류 색)을 어둡게
  ctx.save();
  roundRectPath(ctx, bx, by, bw, bh, br);
  ctx.clip();
  // 포스터 대표색을 밝게 쓰되, 흰 글씨가 읽히도록 밝기 상한(위 0.38 / 아래 0.26)을 둔다
  const tone = posterTone(poster) ?? hexToRgb(color);
  const lum = Math.max(0.01, luminance(tone));
  const body = ctx.createLinearGradient(bx, by, bx, by + bh);
  body.addColorStop(0, darken(tone, Math.max(0.12, 1 - 0.38 / lum)));
  body.addColorStop(1, darken(tone, Math.max(0.3, 1 - 0.26 / lum)));
  ctx.fillStyle = body;
  ctx.fillRect(bx, by, bw, bh);

  // 포스터 창
  const m = bw * 0.05;
  const wx = bx + m, wy = by + m, ww = bw - m * 2, wh = bh * 0.64;
  const wr = Math.max(2, bw * 0.03);
  ctx.save();
  roundRectPath(ctx, wx, wy, ww, wh, wr);
  ctx.clip();
  if (poster) {
    const sr = poster.width / poster.height;
    const tr = ww / wh;
    let sx = 0, sy = 0, sw = poster.width, sh = poster.height;
    if (sr > tr) { sw = poster.height * tr; sx = (poster.width - sw) / 2; }
    else { sh = poster.width / tr; sy = (poster.height - sh) * 0.25; }
    ctx.drawImage(poster, sx, sy, sw, sh, wx, wy, ww, wh);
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

  // 왼쪽 위: 공연 종류 작은 배지 (채도 낮춘 색 + 밝기에 맞춘 글자색)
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
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = luminance(hexToRgb(color)) > 0.55 ? '#1b1b1f' : '#ffffff';
    ctx.fillText(label, bxp + bfs * 0.55, byp + bhgt / 2 + 0.5);
  }
  ctx.restore();

  // 창 테두리
  ctx.strokeStyle = rarity === 'rare' ? 'rgba(242,199,92,0.7)' : rarity === 'platinum' ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, bw * 0.008);
  roundRectPath(ctx, wx, wy, ww, wh, wr);
  ctx.stroke();

  // 이름판
  const pad = m;
  const plateTop = wy + wh + m * 0.9;
  const titleFs = Math.max(12, Math.round(bw * 0.078));
  const metaFs = Math.max(9, Math.round(bw * 0.052));
  const smallFs = Math.max(8, Math.round(bw * 0.046));
  const textW = bw - pad * 2;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 ${titleFs}px ${KR}`;
  ctx.fillStyle = '#ffffff';
  // 원래 제목 그대로, 최대 2줄
  const lines = wrap2(ctx, s.title, textW);
  const lineH = titleFs * 1.18;
  lines.forEach((line, i) => ctx.fillText(line, bx + pad, plateTop + i * lineH));

  ctx.font = `500 ${metaFs}px ${KR}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  const metaY = plateTop + lines.length * lineH + titleFs * 0.2;
  ctx.fillText(ellipsize(ctx, `${formatDot(s.date)} · ${s.venue}`, textW), bx + pad, metaY);

  // 맨 아래 줄: 카드 번호 / 등급 표시
  const footY = by + bh - pad - smallFs;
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
  // 바깥 1px 진회색 외곽선
  ctx.strokeStyle = 'rgba(30,30,36,0.85)';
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

const RARITY_RANK: Record<Rarity, number> = { normal: 0, rare: 1, platinum: 2 };

// 일반 → 레어 → 플래티넘 순 (좋은 카드 마지막). 너무 많으면 레어 이상은 다 넣고 일반을 줄인다.
export async function renderRevealCards(
  result: RecapResult,
  opts: { year: number; max?: number },
): Promise<RevealCard[]> {
  await ensureFonts();
  const max = opts.max ?? 20;
  const all = result.attended.map((s, i) => ({ s, no: i + 1, rarity: rarityOf(s) }));
  const special = all.filter(c => c.rarity !== 'normal');
  const normal = all.filter(c => c.rarity === 'normal');
  let picked = all;
  if (all.length > max) {
    const keepSpecial = special.slice(-max);
    const room = Math.max(0, max - keepSpecial.length);
    // 일반 카드는 한 해 전체에서 고르게 뽑기
    const step = normal.length / Math.max(1, room);
    const keepNormal = Array.from({ length: Math.min(room, normal.length) }, (_, k) => normal[Math.floor(k * step)]);
    picked = [...keepNormal, ...keepSpecial];
  }
  picked = [...picked].sort((a, b) => RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity] || a.no - b.no);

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
  const posters = await Promise.all(cards.map(c => loadPoster(c.posterUrl)));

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
    ctx.textAlign = 'right';
    ctx.font = `800 34px ${MONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('TOUCHED', right, 48);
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
  ctx.textAlign = 'right';
  ctx.font = `800 34px ${MONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('TOUCHED', right, y + 12);
  ctx.font = `500 26px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText(String(opts.year), right, y + 56);

  y += 118;
  divider(y);

  // 숫자 요약
  y += 32;
  const stats: { label: string; value: string; unit: string }[] = [
    { label: '함께한 스케줄', value: String(result.attendedCount), unit: '개' },
    { label: '출석률', value: String(result.attendRate), unit: '%' },
  ];
  if (opts.showMoney) stats.push({ label: '공연비', value: result.totalSpent.toLocaleString('ko-KR'), unit: '원' });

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

  y += 140;

  // 칭호 카드
  {
    const boxH = result.badges.length ? 176 : 136;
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
    drawEmoji(ctx, result.title.emoji, emojiImgs.get(result.title.emoji) ?? null, ex, y + 36, 64);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const tx = ex + 96;
    ctx.font = `600 20px ${KR}`;
    ctx.fillStyle = 'rgba(240,90,90,0.9)';
    ctx.fillText(`${opts.year} 나의 칭호`, tx, y + 26);
    ctx.font = `800 44px ${KR}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ellipsize(ctx, result.title.name, innerW - (tx - left) - 32), tx, y + 54);
    ctx.font = `500 22px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(ellipsize(ctx, result.title.desc, innerW - (tx - left) - 32), tx, y + 104);

    if (result.badges.length) {
      let cx = tx;
      const cy = y + 132;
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
    y += boxH + 30;
  }
  divider(y);

  // 월별 그래프
  y += 30;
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
  y += 48;
  {
    const chartH = result.badges.length ? 220 : 260;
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
    y += chartH + 50;
  }
  divider(y);

  // 공연 종류
  y += 30;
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
  y += barH + 22;

  // 범례 (3열)
  const legendCols = 3;
  const legendW = innerW / legendCols;
  result.byType.slice(0, 6).forEach((t, i) => {
    const lx = left + (i % legendCols) * legendW;
    const ly = y + Math.floor(i / legendCols) * 38;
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
  const legendRows = Math.max(1, Math.ceil(Math.min(6, result.byType.length) / legendCols));
  y += legendRows * 38 + 6;


  drawFooter(ctx, opts.year, pY + pH - 26);
  return canvas.toDataURL('image/png');
}

