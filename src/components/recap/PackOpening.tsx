'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { RevealCard } from '@/lib/recap/recapImage';

// 카드팩 개봉 연출
// packing(이미지 만드는 중) → ready(탭해서 개봉) → opening(팩 찢김 + 카드 뒷면이 올라옴)
// → flipping(뒷면이 뒤집힘) → reveal(한 장씩 차르르) → finale(N장 획득)
type Phase = 'packing' | 'ready' | 'opening' | 'flipping' | 'reveal' | 'finale';

function CardBack({ year, className }: { year: number; className: string }) {
  return (
    <div className={`po-back ${className}`}>
      <div className="po-back-panel">
        <div className="po-back-pattern" />
        <div className="po-back-recap">RECAP<span>.</span></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/recap/touched-logo.png" alt="TOUCHED" className="po-back-logo" width={300} height={47} loading="eager" decoding="sync" draggable={false} />
        <div className="po-back-year">{year}</div>
      </div>
      <div className="po-back-sheen" />
    </div>
  );
}

const RARE_COLORS = ['#ffd76a', '#fff3c4', '#f5b638', '#ffffff'];
const PLAT_COLORS = ['#ff4fa3', '#ffd700', '#3cf2d0', '#8b74ff', '#ffffff', '#7fd3ff'];

function holdMs(card: RevealCard, normalIndex: number, count: number) {
  if (card.rarity === 'platinum') return 2100;
  if (card.rarity === 'rare') return 1500;
  // 일반 카드는 점점 빨라지게 (차르르) — 카드가 많으면 더 빠르게
  return Math.max(count > 30 ? 110 : 170, 520 - normalIndex * 45);
}

function Burst({ colors, count, distance }: { colors: string[]; count: number; distance: number }) {
  return (
    <div className="po-burst" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = (360 / count) * i + (i % 2 ? 8 : -6);
        const d = distance * (0.7 + ((i * 37) % 30) / 100);
        const star = i % 3 === 0;
        return (
          <span
            key={i}
            className={star ? 'po-spark po-star' : 'po-spark'}
            style={{ '--a': `${a}deg`, '--d': `${d}px`, '--c': colors[i % colors.length], animationDelay: `${(i % 4) * 25}ms` } as CSSProperties}
          >
            {star ? '✦' : ''}
          </span>
        );
      })}
    </div>
  );
}

export default function PackOpening({
  ready, cards, total, year, onDone, debugIdx,
}: {
  ready: boolean;
  cards: RevealCard[];
  total: number;
  year: number;
  onDone: () => void;
  debugIdx?: number; // 미리보기 확인용: 해당 카드에서 멈춤
}) {
  const [phase, setPhase] = useState<Phase>('packing');
  const [idx, setIdx] = useState(-1);
  useEffect(() => {
    if (debugIdx === undefined || !cards.length) return;
    setPhase(debugIdx >= cards.length ? 'finale' : 'reveal');
    setIdx(Math.min(debugIdx, cards.length - 1));
  }, [debugIdx, cards.length]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };

  // 스크롤 잠금
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; clear(); };
  }, []);

  useEffect(() => {
    if (debugIdx !== undefined) return;
    if (ready && phase === 'packing') setPhase(cards.length ? 'ready' : 'packing');
  }, [ready, phase, cards.length, debugIdx]);

  const next = useCallback(() => {
    clear();
    setIdx(i => {
      if (i + 1 >= cards.length) { setPhase('finale'); return i; }
      return i + 1;
    });
  }, [cards.length]);

  // 한 장씩 자동 진행
  useEffect(() => {
    if (phase !== 'reveal' || idx < 0 || debugIdx !== undefined) return;
    const card = cards[idx];
    const normalIndex = cards.slice(0, idx).filter(c => c.rarity === 'normal').length;
    timer.current = setTimeout(next, holdMs(card, normalIndex, cards.length));
    return clear;
  }, [phase, idx, cards, next, debugIdx]);

  const open = () => {
    if (phase !== 'ready') return;
    setPhase('opening');
    timer.current = setTimeout(() => {
      setPhase('flipping');
      timer.current = setTimeout(() => { setPhase('reveal'); setIdx(0); }, 800);
    }, 1000);
  };

  const onStageTap = () => {
    if (phase === 'ready') open();
    else if (phase === 'reveal') next();
  };

  const current = idx >= 0 ? cards[idx] : null;
  const pile = idx > 0 ? cards.slice(Math.max(0, idx - 3), idx) : [];

  // 사이트 레이아웃(transform 등) 영향을 받지 않도록 body에 바로 띄운다
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="po-root" role="dialog" aria-label="카드팩 개봉">
      <style>{CSS}</style>

      <button type="button" className="po-skip" onClick={() => { clear(); onDone(); }}>
        건너뛰기
      </button>

      {phase !== 'finale' && (
      <div className="po-stage" onClick={onStageTap}>
        {/* 카드팩 */}
        {(phase === 'packing' || phase === 'ready' || phase === 'opening') && (
          <div className={`po-pack po-pack-${phase}`}>
            <div className="po-pack-top" />
            <div className="po-pack-body">
              <div className="po-pack-inner">
                <div className="po-pack-logo">RECAP<span>.</span></div>
                <div className="po-pack-sub">TOUCHED <b>{year}</b></div>
                <div className="po-pack-count">{total} CARDS</div>
              </div>
              <div className="po-pack-sheen" />
            </div>
          </div>
        )}
        {/* 팩에서 올라오는 카드 뒷면 → 뒤집히면서 첫 카드.
            처음부터 숨겨서 만들어 두어 로고를 미리 불러오고, 같은 요소를 계속 써서 다시 로딩되지 않게 */}
        {(phase === 'packing' || phase === 'ready' || phase === 'opening' || phase === 'flipping') && (
          <CardBack
            year={year}
            className={phase === 'opening' ? 'po-back-rise' : phase === 'flipping' ? 'po-back-flip' : 'po-back-wait'}
          />
        )}

        {/* 한 장씩 */}
        {phase === 'reveal' && (
          <>
            {/* 이미 나온 카드: 뒤에 불투명하게 차곡차곡 (살짝 어긋나게) */}
            {pile.map((c, j) => {
              const k = pile.length - j; // 1 = 바로 직전 카드
              const side = (c.id.charCodeAt(c.id.length - 1) % 2) ? 1 : -1;
              return (
                <img
                  key={c.id}
                  src={c.url}
                  alt=""
                  className="po-pile"
                  style={{
                    transform: `translate(${side * k * 3}px, ${k * 4}px) rotate(${side * (1.5 + k)}deg)`,
                    filter: `brightness(${1 - k * 0.12})`,
                    zIndex: 10 - k,
                  }}
                />
              );
            })}
            {current && (
              <div key={current.id + idx} className={`po-card po-card-${current.rarity}${idx === 0 ? ' po-card-first' : ''}`}>
                {current.rarity === 'platinum' && <div className="po-halo" />}
                {current.rarity !== 'normal' && <div className="po-orb" />}
                <img src={current.url} alt="" className="po-card-img" />
                {current.rarity !== 'normal' && <div className="po-card-sweep" />}
                {current.rarity === 'rare' && (
                  <>
                    <div className="po-ring" style={{ '--c': '#ffd76a' } as CSSProperties} />
                    <Burst colors={RARE_COLORS} count={18} distance={190} />
                  </>
                )}
                {current.rarity === 'platinum' && (
                  <>
                    <div className="po-ring" style={{ '--c': '#ffffff' } as CSSProperties} />
                    <div className="po-ring po-ring-2" style={{ '--c': '#8b74ff' } as CSSProperties} />
                    <Burst colors={PLAT_COLORS} count={28} distance={240} />
                  </>
                )}
              </div>
            )}
          </>
        )}

      </div>
      )}

      {/* 획득: 나온 카드를 손으로 옆으로 넘겨보기 */}
      {phase === 'finale' && (
        <div className="po-strip" aria-label="획득한 카드">
          {cards.map((c, i) => (
            <img
              key={c.id}
              src={c.url}
              alt=""
              className="po-strip-card"
              style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
              draggable={false}
            />
          ))}
        </div>
      )}

      {/* 아래 문구 */}
      <div className="po-caption">
        {phase === 'packing' && <p className="po-dim">카드 포장 중<span className="po-dots" /></p>}
        {phase === 'ready' && <p className="po-cta">탭해서 개봉하기</p>}
        {phase === 'reveal' && current && (
          <>
            {current.rarity === 'rare' && <p key={`r${idx}`} className="po-badge po-badge-rare">RARE!</p>}
            {current.rarity === 'platinum' && <p key={`p${idx}`} className="po-badge po-badge-plat">PLATINUM!!</p>}
            <p className="po-dim po-mono">{idx + 1} / {cards.length}</p>
          </>
        )}
        {phase === 'finale' && (
          <>
            <p className="po-got"><b>{total}</b>장 획득!</p>            <button type="button" className="po-done" onClick={onDone}>결과 보기</button>
          </>
        )}
      </div>

      {phase === 'reveal' && current?.rarity === 'platinum' && <div key={`f${idx}`} className="po-flash" />}
    </div>,
    document.body,
  );
}

const CSS = `
.po-root{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;
  background:radial-gradient(circle at 50% 40%,rgba(230,45,45,.16),rgba(0,0,0,.94) 60%),#050505;overflow:hidden;touch-action:manipulation;user-select:none}
.po-skip{position:absolute;top:16px;right:16px;padding:6px 14px;border-radius:999px;font-size:12px;color:rgba(255,255,255,.7);
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)}
.po-stage{position:relative;width:min(68vw,280px);aspect-ratio:340/500;display:flex;align-items:center;justify-content:center;cursor:pointer;perspective:900px}

/* 팩 */
.po-pack{position:absolute;inset:4% 6%;z-index:5;display:flex;flex-direction:column;filter:drop-shadow(0 24px 40px rgba(0,0,0,.6))}
.po-pack-top,.po-pack-body{background:linear-gradient(125deg,#e9edf2 0%,#9aa3ad 18%,#f7f9ff 34%,#c7b8e6 50%,#a9d6e5 66%,#eef1f5 82%,#9aa3ad 100%);background-size:100% 100%}
.po-pack-top{height:13%;border-radius:10px 10px 0 0;clip-path:polygon(0 0,100% 0,100% 80%,95% 100%,90% 80%,85% 100%,80% 80%,75% 100%,70% 80%,65% 100%,60% 80%,55% 100%,50% 80%,45% 100%,40% 80%,35% 100%,30% 80%,25% 100%,20% 80%,15% 100%,10% 80%,5% 100%,0 80%)}
.po-pack-top{position:relative;z-index:3}
.po-pack-body{position:relative;z-index:2;flex:1;margin-top:-1px;border-radius:0 0 12px 12px;overflow:hidden}
.po-pack-inner{position:absolute;inset:7% 8%;border-radius:10px;background:linear-gradient(160deg,#1a1a1c,#0b0b0c);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
  box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}
.po-pack-logo{font:800 42px Montserrat,sans-serif;color:#fff;line-height:1}
.po-pack-logo span{color:#E62D2D}
.po-pack-sub{font:800 15px Montserrat,sans-serif;color:rgba(255,255,255,.9);letter-spacing:.06em}
.po-pack-sub b{color:rgba(255,255,255,.45);font-weight:500;font-family:'JetBrains Mono',monospace;margin-left:4px}
.po-pack-count{margin-top:14px;padding:4px 10px;border-radius:999px;font:700 11px 'JetBrains Mono',monospace;color:#fff;background:#E62D2D}
.po-pack-sheen{position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.55) 45%,transparent 60%);transform:translateX(-120%);animation:po-sheen 2.2s ease-in-out infinite}
.po-pack-packing{animation:po-float 2.4s ease-in-out infinite}
.po-pack-ready{animation:po-bounce 1.1s ease-in-out infinite}
.po-pack-opening .po-pack-top{animation:po-tear .5s cubic-bezier(.3,.7,.4,1) forwards}
.po-pack-opening .po-pack-body{animation:po-drop .6s .35s ease-in forwards}

/* 카드 뒷면 */
.po-back{position:absolute;inset:3.5% 6%;border-radius:16px;padding:4.5%;box-sizing:border-box;overflow:hidden;
  background:linear-gradient(135deg,#e2e2e7 0%,#cfcfd4 45%,#bdbdc4 100%);
  box-shadow:0 26px 50px rgba(0,0,0,.6),inset 0 0 0 1px rgba(30,30,36,.85),inset 0 0 0 3px rgba(255,255,255,.35)}
.po-back-panel{position:relative;height:100%;border-radius:11px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;
  background:radial-gradient(ellipse at 50% 46%,#2c2c33 0%,#17171b 62%,#0f0f12 100%);box-shadow:inset 0 0 0 1.5px rgba(70,70,78,.95),inset 0 0 0 7px #141417,inset 0 0 0 8px rgba(255,255,255,.08)}
.po-back-pattern{position:absolute;inset:0;opacity:.9;
  background:repeating-linear-gradient(45deg,rgba(255,255,255,.03) 0 1px,transparent 1px 11px),repeating-linear-gradient(-45deg,rgba(255,255,255,.03) 0 1px,transparent 1px 11px)}
.po-back-recap{position:relative;font:800 30px Montserrat,sans-serif;color:#fff;letter-spacing:.06em;line-height:1}
.po-back-recap span{color:#E62D2D}
.po-back-logo{position:relative;width:76%;height:auto;aspect-ratio:300/47;flex:none;filter:drop-shadow(0 2px 10px rgba(0,0,0,.6))}
.po-back-year{position:relative;font:500 18px 'JetBrains Mono',monospace;color:rgba(255,255,255,.55);letter-spacing:.35em;padding-left:.35em;line-height:1}
.po-back-sheen{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;
  background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.32) 47%,transparent 58%);background-size:250% 100%;animation:po-back-sheen 2.8s ease-in-out infinite}
.po-back-wait{z-index:1;opacity:0}
.po-back-rise{z-index:1;animation:po-rise .8s .15s cubic-bezier(.3,.7,.3,1) both}
.po-back-flip{animation:po-flip .55s .22s cubic-bezier(.5,0,.75,0) forwards}
/* 카드 */
.po-card{position:absolute;inset:0;z-index:20;animation:po-pop .32s cubic-bezier(.2,.9,.3,1.25) both}
.po-card-img{position:relative;width:100%;height:100%;object-fit:contain;z-index:2}
.po-card-rare,.po-card-platinum{animation:po-pop-special .6s .38s cubic-bezier(.2,.9,.3,1.3) both}
.po-root .po-card.po-card-first{animation:po-unflip .35s cubic-bezier(.2,.8,.3,1) both}
.po-card-rare .po-card-img{animation:po-glow-gold 1.4s .38s ease-out both}
.po-card-platinum .po-card-img{animation:po-glow-plat 2s .38s ease-out both}
.po-card-sweep{position:absolute;inset:5%;z-index:3;border-radius:14px;overflow:hidden;pointer-events:none;
  background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.65) 48%,transparent 60%);background-size:250% 100%;animation:po-sweep 1s .7s ease-out both;mix-blend-mode:overlay}
.po-orb{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;z-index:1;
  background:radial-gradient(circle,#fff,rgba(255,215,120,.6) 40%,transparent 70%);animation:po-orb .55s ease-in both}
.po-card-platinum .po-orb{background:radial-gradient(circle,#fff,rgba(160,140,255,.7) 40%,transparent 70%)}
.po-halo{position:absolute;inset:-25%;border-radius:50%;z-index:0;background:conic-gradient(from 0deg,#ff0080,#ffd700,#00ffd5,#7b61ff,#ff0080);
  filter:blur(34px);opacity:0;animation:po-halo-in .6s .38s ease-out forwards,po-spin 3s linear infinite}
.po-ring{position:absolute;left:50%;top:50%;width:100%;aspect-ratio:1;margin-left:-50%;transform:translateY(-50%) scale(.2);border-radius:50%;
  border:3px solid var(--c);z-index:1;opacity:0;animation:po-ring .8s .4s ease-out forwards}
.po-ring-2{animation-delay:.55s;border-width:2px}
.po-burst{position:absolute;left:50%;top:50%;z-index:4;pointer-events:none}
.po-spark{position:absolute;left:0;top:0;width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c);opacity:0;
  transform:translate(-50%,-50%) rotate(var(--a)) translateY(0);animation:po-spark 1s .4s cubic-bezier(.15,.7,.3,1) forwards}
.po-star{background:none;box-shadow:none;width:auto;height:auto;color:var(--c);font-size:20px;line-height:1;text-shadow:0 0 12px var(--c)}
.po-pile{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:transform .25s ease,opacity .25s ease}

/* 마무리: 가로로 넘기는 카드 줄 */
.po-strip{width:100%;display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;
  padding:12px calc(50% - min(31vw,130px));box-sizing:border-box}
.po-strip::-webkit-scrollbar{display:none}
.po-strip-card{flex:0 0 min(62vw,260px);width:min(62vw,260px);height:auto;scroll-snap-align:center;user-select:none;animation:po-fan-in .5s cubic-bezier(.2,.9,.3,1.2) both}

/* 문구 */
.po-caption{min-height:74px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.po-dim{font-size:13px;color:rgba(255,255,255,.55)}
.po-mono{font-family:'JetBrains Mono',monospace}
.po-cta{font-size:15px;font-weight:700;color:#fff;animation:po-blink 1.1s ease-in-out infinite}
.po-badge{font:900 30px Montserrat,sans-serif;letter-spacing:.04em;animation:po-badge .5s .4s cubic-bezier(.2,.9,.3,1.4) both}
.po-badge-rare{color:#ffd76a;text-shadow:0 0 18px rgba(255,200,60,.8)}
.po-badge-plat{background:linear-gradient(90deg,#ff4fa3,#ffd700,#3cf2d0,#8b74ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 12px rgba(160,140,255,.8))}
.po-got{font-size:22px;font-weight:800;color:#fff;animation:po-badge .5s cubic-bezier(.2,.9,.3,1.4) both}
.po-got b{color:#E62D2D;font-family:Montserrat,sans-serif;font-size:30px;margin-right:2px}
.po-done{padding:10px 22px;border-radius:999px;background:#E62D2D;color:#fff;font-weight:700;font-size:14px;animation:po-badge .5s .25s both}
.po-dots::after{content:'';animation:po-dots 1.2s steps(4) infinite}

.po-flash{position:fixed;inset:0;z-index:70;background:#fff;pointer-events:none;opacity:0;animation:po-flash .7s .38s ease-out}
.po-flash-soft{animation:po-flash-soft .6s .3s ease-out}

@keyframes po-back-sheen{0%{background-position:150% 0}60%,100%{background-position:-60% 0}}
@keyframes po-flip{0%{transform:rotateY(0) scale(1)}100%{transform:rotateY(90deg) scale(1.08)}}
@keyframes po-float{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-12px) rotate(1.5deg)}}
@keyframes po-bounce{0%,100%{transform:translateY(0) scale(1)}30%{transform:translateY(-16px) scale(1.03) rotate(-2deg)}60%{transform:translateY(0) scale(.98) rotate(1.5deg)}}
@keyframes po-sheen{0%{transform:translateX(-120%)}60%,100%{transform:translateX(120%)}}
@keyframes po-tear{to{transform:translate(40%,-260%) rotate(28deg);opacity:0}}
@keyframes po-drop{0%{transform:translateY(0);opacity:1}20%{transform:translateY(-4%);opacity:1}70%{opacity:1}100%{transform:translateY(120%) rotate(-6deg);opacity:0}}
@keyframes po-rise{0%{transform:translateY(6%) scale(.76)}45%{transform:translateY(-16%) scale(.8)}100%{transform:none}}
@keyframes po-unflip{0%{transform:rotateY(-90deg) scale(1.08)}100%{transform:none}}
@keyframes po-pop{0%{transform:translateY(45%) scale(.8) rotateY(70deg)}65%{transform:translateY(-3%) scale(1.04) rotateY(-5deg)}100%{transform:none}}
@keyframes po-pop-special{0%{transform:translateY(45%) scale(.6) rotateY(80deg);opacity:0}1%{opacity:1}65%{transform:translateY(-3%) scale(1.06) rotateY(-6deg);opacity:1}100%{transform:none;opacity:1}}
@keyframes po-orb{0%{transform:scale(.2);opacity:0}70%{transform:scale(5);opacity:1}100%{transform:scale(9);opacity:0}}
@keyframes po-halo-in{to{opacity:.45}}
@keyframes po-spin{to{rotate:360deg}}
@keyframes po-ring{0%{transform:translateY(-50%) scale(.2);opacity:1}100%{transform:translateY(-50%) scale(1.9);opacity:0}}
@keyframes po-spark{0%{opacity:1;transform:translate(-50%,-50%) rotate(var(--a)) translateY(0) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) rotate(var(--a)) translateY(calc(var(--d) * -1)) scale(.4)}}
@keyframes po-glow-gold{0%{filter:drop-shadow(0 0 0 rgba(255,200,60,0))}25%{filter:drop-shadow(0 0 34px rgba(255,200,60,.95))}100%{filter:drop-shadow(0 0 14px rgba(255,200,60,.45))}}
@keyframes po-glow-plat{0%{filter:drop-shadow(0 0 0 rgba(160,140,255,0))}20%{filter:drop-shadow(0 0 44px rgba(200,180,255,1))}100%{filter:drop-shadow(0 0 18px rgba(140,200,255,.55))}}
@keyframes po-sweep{0%{background-position:150% 0}100%{background-position:-60% 0}}
@keyframes po-fan-in{0%{transform:translateY(40px) scale(.6);opacity:0}}
@keyframes po-badge{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes po-blink{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes po-dots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
@keyframes po-flash{0%{opacity:.5}100%{opacity:0}}
@keyframes po-flash-soft{0%{opacity:.5}100%{opacity:0}}
`;
