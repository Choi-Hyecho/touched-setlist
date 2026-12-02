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
const BINDER_PAGE_SIZE = 16;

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
      return (await tryLoad(`/api/poster-proxy?url=${encodeURIComponent(abs)}`)) ?? tryLoad(abs);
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
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 18px ${MONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillText('SETLIST.TOUCHED', W / 2, y - 24);
  ctx.font = `400 17px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillText(`${SITE_LABEL}/recap/${year}`, W / 2, y);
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

export function drawPhotoCard(
  ctx: CanvasRenderingContext2D,
  s: RecapSchedule,
  poster: HTMLImageElement | null,
  x: number, y: number, w: number,
) {
  const h = w / CARD_RATIO;
  const rarity = rarityOf(s);
  const color = typeColor(s.typeName);
  const r = w * 0.06;
  const t = Math.max(4, w * 0.04); // 테두리 두께

  // 그림자 + 테두리
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = w * 0.08;
  ctx.shadowOffsetY = w * 0.025;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = frameFill(ctx, rarity, color, x, y, w, h);
  ctx.fill();
  ctx.restore();

  // 안쪽 사진 영역
  const ix = x + t, iy = y + t, iw = w - t * 2, ih = h - t * 2, ir = Math.max(2, r - t * 0.6);
  ctx.save();
  roundRectPath(ctx, ix, iy, iw, ih, ir);
  ctx.clip();

  if (poster) {
    const sr = poster.width / poster.height;
    const tr = iw / ih;
    let sx = 0, sy = 0, sw = poster.width, sh = poster.height;
    if (sr > tr) { sw = poster.height * tr; sx = (poster.width - sw) / 2; }
    else { sh = poster.width / tr; sy = (poster.height - sh) * 0.3; }
    ctx.drawImage(poster, sx, sy, sw, sh, ix, iy, iw, ih);
  } else {
    const g = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
    g.addColorStop(0, '#242424');
    g.addColorStop(1, '#121212');
    ctx.fillStyle = g;
    ctx.fillRect(ix, iy, iw, ih);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(iw * 0.28)}px sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(s.typeIcon ?? '🎵', ix + iw / 2, iy + ih * 0.36);
  }

  // 하단 어둡게 (글자 가독성)
  const og = ctx.createLinearGradient(0, iy + ih * 0.5, 0, iy + ih);
  og.addColorStop(0, 'rgba(0,0,0,0)');
  og.addColorStop(0.55, 'rgba(0,0,0,0.7)');
  og.addColorStop(1, 'rgba(0,0,0,0.92)');
  ctx.fillStyle = og;
  ctx.fillRect(ix, iy + ih * 0.5, iw, ih * 0.5);

  // 등급별 광택
  if (rarity === 'platinum') {
    ctx.globalCompositeOperation = 'overlay';
    const ir2 = ctx.createLinearGradient(ix, iy + ih, ix + iw, iy);
    ir2.addColorStop(0, 'rgba(120,200,255,0.35)');
    ir2.addColorStop(0.5, 'rgba(255,170,230,0.3)');
    ir2.addColorStop(1, 'rgba(180,255,220,0.35)');
    ctx.fillStyle = ir2;
    ctx.fillRect(ix, iy, iw, ih);
    ctx.globalCompositeOperation = 'source-over';
    drawShine(ctx, ix, iy, iw, ih, 0.28);
  } else if (rarity === 'rare') {
    drawShine(ctx, ix, iy, iw, ih, 0.16);
  }

  // 텍스트
  const pad = iw * 0.075;
  const titleFs = Math.max(13, Math.round(iw * 0.088));
  const metaFs = Math.max(11, Math.round(iw * 0.058));
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  ctx.font = `500 ${metaFs}px ${KR}`;
  const meta = ellipsize(ctx, `${formatDot(s.date)} · ${s.venue}`, iw - pad * 2);
  const metaY = iy + ih - pad;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText(meta, ix + pad, metaY);

  ctx.font = `700 ${titleFs}px ${KR}`;
  const lines = wrap2(ctx, s.title, iw - pad * 2);
  ctx.fillStyle = '#ffffff';
  const lineH = titleFs * 1.22;
  lines.forEach((line, i) => {
    ctx.fillText(line, ix + pad, metaY - metaFs * 0.9 - (lines.length - 1 - i) * lineH - titleFs * 0.25);
  });

  // 좌상단: 종류 칩
  const chipFs = Math.max(10, Math.round(iw * 0.055));
  ctx.font = `700 ${chipFs}px ${KR}`;
  const chipText = s.typeName ?? '기타';
  const chipW = ctx.measureText(chipText).width + chipFs * 1.2;
  const chipH = chipFs * 1.75;
  const cx = ix + pad * 0.8, cy = iy + pad * 0.8;
  roundRectPath(ctx, cx, cy, chipW, chipH, chipH / 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(chipText, cx + chipFs * 0.6, cy + chipH / 2 + 0.5);

  // 우상단: 등급 표시
  if (rarity !== 'normal') {
    const label = rarity === 'platinum' ? 'PLATINUM' : 'RARE';
    ctx.font = `800 ${chipFs}px ${MONT}`;
    const lw = ctx.measureText(label).width + chipFs * 1.2;
    const lx = ix + iw - pad * 0.8 - lw;
    roundRectPath(ctx, lx, cy, lw, chipH, chipH / 2);
    ctx.fillStyle = frameFill(ctx, rarity, color, lx, cy, lw, chipH);
    ctx.fill();
    ctx.fillStyle = rarity === 'platinum' ? '#2b2f36' : '#3a2600';
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + chipFs * 0.6, cy + chipH / 2 + 0.5);
  }
  ctx.restore();

  // 테두리 안쪽 하이라이트
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, ix, iy, iw, ih, ir);
  ctx.stroke();
}

// ── 바인더 페이지 ────────────────────────────────────────────
export async function renderBinderPages(result: RecapResult, opts: { year: number }): Promise<string[]> {
  await ensureFonts();
  const cards = result.attended;
  const posters = await Promise.all(cards.map(c => loadPoster(c.posterUrl)));

  const pages: { start: number; items: RecapSchedule[] }[] = [];
  if (cards.length <= 9) pages.push({ start: 0, items: cards });
  else for (let i = 0; i < cards.length; i += BINDER_PAGE_SIZE) pages.push({ start: i, items: cards.slice(i, i + BINDER_PAGE_SIZE) });

  return pages.map((page, pageIdx) => {
    const { canvas, ctx } = newCanvas();
    const cols = cards.length <= 9 ? 3 : 4;
    const rows = cols;

    // 바인더 속지 배경
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#161616');
    bg.addColorStop(1, '#0b0b0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 왼쪽 바인더 링 구멍
    const spineW = 64;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, spineW, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.moveTo(spineW, 0); ctx.lineTo(spineW, H); ctx.stroke();
    [0.2, 0.4, 0.6, 0.8].forEach(p => {
      const hy = H * p;
      ctx.beginPath();
      ctx.arc(spineW / 2, hy, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#050505';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    const left = spineW + 52;
    const right = W - 56;

    // 헤더
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 58px ${MONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PHOTOCARD', left, 62);
    const pw = ctx.measureText('PHOTOCARD').width;
    ctx.fillStyle = RED;
    ctx.fillText('.', left + pw + 2, 62);

    ctx.textAlign = 'right';
    ctx.font = `500 24px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(pages.length > 1 ? `${opts.year}  ${pageIdx + 1}/${pages.length}` : String(opts.year), right, 62);
    ctx.font = `600 28px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`내가 간 터치드 · ${cards.length}장`, right, 96);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, 150); ctx.lineTo(right, 150); ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(left, 150); ctx.lineTo(left + 52, 150); ctx.stroke();

    // 포켓 그리드
    const gridTop = 182, gridBottom = H - 96;
    const gap = cols === 3 ? 18 : 14;
    const pocketPad = cols === 3 ? 12 : 9;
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
        drawPhotoCard(ctx, item, posters[page.start + i], px + pocketPad, py + pocketPad, cardW);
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
  ctx.font = `500 26px ${MONO}`;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText(String(opts.year), right, y + 8);
  ctx.font = `600 32px ${KR}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('터치드 연말결산', right, y + 46);

  y += 118;
  divider(y);

  // 숫자 요약
  y += 40;
  const stats: { label: string; value: string; unit: string }[] = [
    { label: '다녀온 공연', value: String(result.attendedCount), unit: '회' },
    { label: '들은 라이브', value: String(result.totalHeard), unit: '곡' },
  ];
  if (opts.showMoney) stats.push({ label: '공연비', value: result.totalSpent.toLocaleString('ko-KR'), unit: '원' });
  else stats.push({ label: '들은 곡 종류', value: String(result.uniqueSongs), unit: '곡' });

  const colW = innerW / stats.length;
  stats.forEach((s, i) => {
    const x = left + colW * i;
    ctx.textAlign = 'left';
    ctx.font = `500 24px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillText(s.label, x, y);
    ctx.font = `500 26px ${KR}`;
    const unitW = ctx.measureText(s.unit).width;
    const size = fitFont(ctx, s.value, sz => `800 ${sz}px ${MONT}`, colW - unitW - 36, 72, 36);
    ctx.fillStyle = '#ffffff';
    const valueY = y + 40 + (72 - size) * 0.8;
    ctx.fillText(s.value, x, valueY);
    const vw = ctx.measureText(s.value).width;
    ctx.font = `500 26px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(s.unit, x + vw + 6, valueY + size - 30);
  });

  y += 138;
  divider(y);

  // 공연 종류
  y += 36;
  sectionLabel('공연 종류', y);
  y += 46;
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
  y += barH + 24;

  // 범례 (2열)
  const legendCols = 2;
  const legendW = innerW / legendCols;
  result.byType.slice(0, 6).forEach((t, i) => {
    const lx = left + (i % legendCols) * legendW;
    const ly = y + Math.floor(i / legendCols) * 40;
    ctx.beginPath();
    ctx.arc(lx + 8, ly + 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = typeColor(t.typeName);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `500 26px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(t.typeName, lx + 26, ly);
    ctx.textAlign = 'right';
    ctx.font = `500 24px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`${t.count}`, lx + legendW - 40, ly + 2);
  });
  const legendRows = Math.max(1, Math.ceil(Math.min(6, result.byType.length) / legendCols));
  y += legendRows * 40 + 8;

  // 등급 요약
  if (result.platinumCount || result.rareCount) {
    ctx.textAlign = 'left';
    ctx.font = `500 22px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    const parts = [];
    if (result.platinumCount) parts.push(`플래티넘 ${result.platinumCount}장`);
    if (result.rareCount) parts.push(`레어 ${result.rareCount}장`);
    ctx.fillText(`포토카드 ${parts.join(' · ')}`, left, y);
    y += 36;
  }

  y += 24;
  divider(y);

  // 가장 많이 들은 곡
  y += 36;
  sectionLabel('공연에서 제일 많이 들은 곡', y);
  y += 50;
  if (result.mostHeard.length === 0) {
    ctx.textAlign = 'left';
    ctx.font = `500 30px ${KR}`;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillText('세트리스트가 있는 공연을 체크해 주세요', left, y);
  } else {
    const top = result.heard[0];
    ctx.textAlign = 'right';
    ctx.font = `600 30px ${KR}`;
    const ct = `${top.count}회`;
    const ctW = ctx.measureText(ct).width;
    ctx.fillStyle = 'rgba(255,190,50,0.9)';
    ctx.fillText(ct, right, y + 14);
    ctx.textAlign = 'left';
    const fs = fitFont(ctx, top.title, sz => `700 ${sz}px ${KR}`, innerW - ctW - 40, 56, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(top.title, left, y + (56 - fs) * 0.5);
    y += 86;

    const listBottom = pY + pH - 110;
    const rest = result.heard.slice(1, 5);
    const rowH = 46;
    rest.forEach((h, i) => {
      const ry = y + i * rowH;
      if (ry + rowH > listBottom) return;
      ctx.textAlign = 'left';
      ctx.font = `500 24px ${MONO}`;
      ctx.fillStyle = 'rgba(230,45,45,0.7)';
      ctx.fillText(String(i + 2), left, ry + 2);
      ctx.font = `500 28px ${KR}`;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(ellipsize(ctx, h.title, innerW - 160), left + 44, ry);
      ctx.textAlign = 'right';
      ctx.font = `500 24px ${KR}`;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText(`${h.count}회`, right, ry + 2);
    });
  }

  drawFooter(ctx, opts.year, pY + pH - 26);
  return canvas.toDataURL('image/png');
}

