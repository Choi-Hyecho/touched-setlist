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

// 글자 단위로 최대 2줄 (넘치면 말줄임)
function wrap2(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (ctx.measureText(text).width <= maxW) return [text];
  let l1 = '';
  const chars = Array.from(text);
  let i = 0;
  for (; i < chars.length; i++) {
    if (ctx.measureText(l1 + chars[i]).width > maxW) break;
    l1 += chars[i];
  }
  // 가능하면 공백에서 끊기
  const sp = l1.lastIndexOf(' ');
  if (sp > l1.length * 0.5) { i = Array.from(l1.slice(0, sp)).length + 1; l1 = l1.slice(0, sp); }
  return [l1, ellipsize(ctx, chars.slice(i).join(''), maxW)];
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
function frameFill(ctx: CanvasRenderingContext2D, rarity: Rarity, color: string, x: number, y: number, w: number, h: number) {
  if (rarity === 'platinum') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#f4f6f8');
    g.addColorStop(0.22, '#9aa3ad');
    g.addColorStop(0.42, '#eef3ff');
    g.addColorStop(0.58, '#c7b8e6');
    g.addColorStop(0.74, '#a9d6e5');
    g.addColorStop(1, '#e6e9ee');
    return g;
  }
  if (rarity === 'rare') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#f7e3a1');
    g.addColorStop(0.35, '#c9962e');
    g.addColorStop(0.6, '#fbe9a8');
    g.addColorStop(1, '#a8771f');
    return g;
  }
  return color;
}

function drawShine(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, strength: number) {
  // 대각선 광택 띠
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, `rgba(255,255,255,${strength})`);
  g.addColorStop(0.52, 'rgba(255,255,255,0)');
  g.addColorStop(0.62, `rgba(255,255,255,${strength * 0.6})`);
  g.addColorStop(0.66, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

const STARS: Record<Rarity, number> = { normal: 1, rare: 2, platinum: 3 };

// 트레이딩 카드: 테두리 → 포스터 창 → 아래 이름판(제목 · 날짜/장소 · 카드 번호 · 등급 별)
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
  const t = Math.max(5, w * 0.045); // 바깥 테두리 두께

  // 그림자 + 바깥 테두리
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = w * 0.08;
  ctx.shadowOffsetY = w * 0.025;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = frameFill(ctx, rarity, color, x, y, w, h);
  ctx.fill();
  ctx.restore();

  // 카드 몸체 (어두운 판)
  const bx = x + t, by = y + t, bw = w - t * 2, bh = h - t * 2, br = Math.max(2, r - t * 0.6);
  ctx.save();
  roundRectPath(ctx, bx, by, bw, bh, br);
  ctx.clip();
  const body = ctx.createLinearGradient(bx, by, bx, by + bh);
  body.addColorStop(0, '#1d1d1f');
  body.addColorStop(1, '#0f0f10');
  ctx.fillStyle = body;
  ctx.fillRect(bx, by, bw, bh);

  // 포스터 창
  const m = bw * 0.05;
  const wx = bx + m, wy = by + m, ww = bw - m * 2, wh = bh * 0.66;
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
  // 등급별 홀로/광택 (포스터 창)
  if (rarity === 'platinum') {
    ctx.globalCompositeOperation = 'overlay';
    const holo = ctx.createLinearGradient(wx, wy + wh, wx + ww, wy);
    holo.addColorStop(0, 'rgba(120,200,255,0.45)');
    holo.addColorStop(0.35, 'rgba(255,170,230,0.4)');
    holo.addColorStop(0.65, 'rgba(255,240,150,0.35)');
    holo.addColorStop(1, 'rgba(180,255,220,0.45)');
    ctx.fillStyle = holo;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.globalCompositeOperation = 'source-over';
    drawShine(ctx, wx, wy, ww, wh, 0.3);
  } else if (rarity === 'rare') {
    drawShine(ctx, wx, wy, ww, wh, 0.2);
  } else {
    drawShine(ctx, wx, wy, ww, wh, 0.07);
  }
  ctx.restore();
  // 창 테두리
  ctx.strokeStyle = rarity === 'normal' ? color : 'rgba(255,255,255,0.55)';
  ctx.globalAlpha = rarity === 'normal' ? 0.85 : 1;
  ctx.lineWidth = Math.max(1, bw * 0.008);
  roundRectPath(ctx, wx, wy, ww, wh, wr);
  ctx.stroke();
  ctx.globalAlpha = 1;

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
  const lines = wrap2(ctx, s.title, textW);
  const lineH = titleFs * 1.18;
  lines.forEach((line, i) => ctx.fillText(line, bx + pad, plateTop + i * lineH));

  ctx.font = `500 ${metaFs}px ${KR}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  const metaY = plateTop + lines.length * lineH + titleFs * 0.2;
  ctx.fillText(ellipsize(ctx, `${formatDot(s.date)} · ${s.venue}`, textW), bx + pad, metaY);

  // 맨 아래 줄: 카드 번호 / 등급 별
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

  const starColor = rarity === 'platinum' ? '#cfe3ff' : rarity === 'rare' ? '#f5c84c' : color;
  ctx.textAlign = 'right';
  ctx.font = `700 ${smallFs * 1.15}px sans-serif`;
  ctx.fillStyle = starColor;
  ctx.fillText('★'.repeat(STARS[rarity]), bx + bw - pad, footY - smallFs * 0.12);

  // 몸체 전체 은은한 광택 (레어 이상)
  if (rarity !== 'normal') drawShine(ctx, bx, by, bw, bh, rarity === 'platinum' ? 0.1 : 0.06);
  ctx.restore();

  // 테두리 안쪽 하이라이트
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, bx, by, bw, bh, br);
  ctx.stroke();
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

    // 바인더 속지 배경
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#161616');
    bg.addColorStop(1, '#0b0b0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 왼쪽 바인더 링 구멍
    const spineW = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, spineW, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.moveTo(spineW, 0); ctx.lineTo(spineW, H); ctx.stroke();
    [0.2, 0.4, 0.6, 0.8].forEach(p => {
      const hy = H * p;
      ctx.beginPath();
      ctx.arc(spineW / 2, hy, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#050505';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    const left = spineW + 16;
    const right = W - 18;

    // 상단 빨간 띠 (통계 이미지와 동일)
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, W, 6);

    // 헤더: RECAP. / TOUCHED 2026
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 60px ${MONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RECAP', left, 40);
    const rw = ctx.measureText('RECAP').width;
    ctx.fillStyle = RED;
    ctx.fillText('.', left + rw + 2, 40);
    ctx.textAlign = 'right';
    ctx.font = `800 26px ${MONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('TOUCHED', right, 44);
    ctx.font = `500 22px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(pages.length > 1 ? `${opts.year} · ${pageIdx + 1}/${pages.length}` : String(opts.year), right, 78);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, 122); ctx.lineTo(right, 122); ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(left, 122); ctx.lineTo(left + 52, 122); ctx.stroke();

    // 포켓 그리드
    const gridTop = 140, gridBottom = H - 64;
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

      // 포켓 (비닐)
      roundRectPath(ctx, px, py, cellW, cellH, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const item = page.items[i];
      if (item) {
        drawPhotoCard(ctx, item, posters[page.start + i], px + pocketPad, py + pocketPad, cardW, {
          no: page.start + i + 1, total: cards.length, year: opts.year,
        });
      }

      // 비닐 반사광
      ctx.save();
      roundRectPath(ctx, px, py, cellW, cellH, 10);
      ctx.clip();
      const glare = ctx.createLinearGradient(px, py, px + cellW, py + cellH);
      glare.addColorStop(0, 'rgba(255,255,255,0.07)');
      glare.addColorStop(0.3, 'rgba(255,255,255,0)');
      glare.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glare;
      ctx.fillRect(px, py, cellW, cellH);
      ctx.restore();
    }

    drawFooter(ctx, opts.year);
    return canvas.toDataURL('image/png');
  });
}

// ── 통계 페이지 ─────────────────────────────────────────────
export async function renderStatsImage(result: RecapResult, opts: { year: number; showMoney: boolean }): Promise<string> {
  await ensureFonts();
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
    { label: '함께한 스케쥴', value: String(result.attendedCount), unit: '개' },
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
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `64px sans-serif`;
    ctx.fillText(result.title.emoji, ex, y + 68);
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
        const label = `${b.emoji} ${b.name}`;
        const cw = ctx.measureText(label).width + 28;
        if (cx + cw > left + innerW - 24) return;
        roundRectPath(ctx, cx, cy, cw, 32, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx + 14, cy + 17);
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

