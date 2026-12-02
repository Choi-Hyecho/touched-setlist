'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader, Download, RotateCcw, Lock, ChevronLeft, ChevronRight, Sparkles, Share2, Copy, ExternalLink } from 'lucide-react';
import PackOpening from '@/components/recap/PackOpening';
import {
  computeRecap, typeColor, formatMdWeekday, formatWon,
  EMPTY_RECAP_STATE,
  type RecapSchedule, type RecapState, type RecapResult,
} from '@/lib/recap/compute';
import { renderBinderPages, renderStatsImage, renderRevealCards, type RevealCard } from '@/lib/recap/recapImage';

type Step = 'check' | 'result';

const STEPS: { key: Step; label: string }[] = [
  { key: 'check', label: '함께한 스케줄 체크' },
  { key: 'result', label: '결산 이미지' },
];

function storageKey(year: number) {
  return `touched-recap-${year}`;
}

function loadState(year: number): RecapState {
  try {
    const raw = window.localStorage.getItem(storageKey(year));
    if (!raw) return EMPTY_RECAP_STATE;
    const parsed = JSON.parse(raw) as Partial<RecapState>;
    return {
      attended: parsed.attended && typeof parsed.attended === 'object' ? parsed.attended : {},
      trackMoney: parsed.trackMoney === true,
    };
  } catch {
    return EMPTY_RECAP_STATE;
  }
}

function saveState(year: number, state: RecapState) {
  try {
    window.localStorage.setItem(storageKey(year), JSON.stringify(state));
  } catch {
    // 저장 불가 환경(시크릿 모드 등) — 화면에서는 계속 동작
  }
}

// ── 공유 ─────────────────────────────────────────────────────
const hashtags = (year: number) => `#터치드${year}결산 #TOUCHED_RECAP${year} #터치드 #TOUCHED`;

function isMobileDevice() {
  const ua = navigator.userAgent;
  return /Android|iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
}

// X·카카오톡·인스타 등 앱 안 브라우저: 사진 저장이 잘 안 되고, 체크 기록도 그 브라우저에만 남는다
function detectInApp(): 'android' | 'ios' | null {
  const ua = navigator.userAgent;
  if (!/Twitter|FBAN|FBAV|Instagram|KAKAOTALK|Line\/|NAVER\(inapp|DaumApps|everytimeApp|; wv\)/i.test(ua)) return null;
  return /Android/i.test(ua) ? 'android' : 'ios';
}

function InAppNotice() {
  const [env, setEnv] = useState<'android' | 'ios' | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setEnv(detectInApp()); }, []);
  if (!env) return null;
  const href = window.location.href;
  const copy = async () => {
    try { await navigator.clipboard.writeText(href); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { window.prompt('주소를 복사해 주세요', href); }
  };
  return (
    <div className="rounded-xl px-4 py-3 border space-y-2" style={{ background: 'rgba(230,45,45,0.07)', borderColor: 'rgba(230,45,45,0.3)' }}>
      <p className="text-sm font-semibold text-white/90">{env === 'android' ? '크롬' : '사파리'}에서 열면 저장·공유가 더 잘 돼요</p>
      <p className="text-[11px] text-white/50 leading-relaxed">
        앱 안 브라우저에서는 이미지 저장이 안 될 수 있고, 체크한 기록도 이 화면에만 남아요.
        {env === 'ios' && ' 오른쪽 아래(또는 위) 메뉴에서 "Safari로 열기"를 눌러 주세요.'}
      </p>
      <div className="flex gap-2">
        {env === 'android' && (
          <a
            href={`intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=https;package=com.android.chrome;end`}
            className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 크롬으로 열기
          </a>
        )}
        <button type="button" onClick={copy} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? '복사됨' : '주소 복사'}
        </button>
      </div>
    </div>
  );
}

export default function RecapClient({ year, schedules }: { year: number; schedules: RecapSchedule[] }) {
  const [state, setState] = useState<RecapState>(EMPTY_RECAP_STATE);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState<Step>('check');

  useEffect(() => {
    setState(loadState(year));
    setLoaded(true);
  }, [year]);

  useEffect(() => {
    if (loaded) saveState(year, state);
  }, [loaded, year, state]);

  const result = useMemo(() => computeRecap(schedules, state), [schedules, state]);

  const goStep = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReset = () => {
    if (!window.confirm('체크한 공연을 모두 지울까요?')) return;
    setState(EMPTY_RECAP_STATE);
  };

  return (
    <div className="space-y-5 pb-28">
      {/* 타이틀 */}
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold text-white" style={{ fontFamily: 'Montserrat, sans-serif' }}>
          {year} RECAP<span className="text-touched-primary">.</span>
        </h1>
        <p className="text-sm text-white/55 leading-relaxed">
          올해 터치드와 함께한 스케줄을 체크하면, 포스터로 만든 나만의 포토카드 바인더와 연말 결산 이미지를 만들어 드려요.
        </p>
        <p className="text-[11px] text-white/35 flex items-center gap-1">
          <Lock className="w-3 h-3" /> 입력한 내용은 이 기기 브라우저에만 저장되고 서버로 전송되지 않아요.
        </p>
      </div>

      <InAppNotice />

      {/* 공연비 기록 여부 */}
      <label
        className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 border cursor-pointer transition-colors"
        style={{
          background: state.trackMoney ? 'rgba(230,45,45,0.07)' : 'rgba(255,255,255,0.03)',
          borderColor: state.trackMoney ? 'rgba(230,45,45,0.3)' : 'rgba(255,255,255,0.07)',
        }}
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white/90">공연비도 기록하기</span>
          <span className="block text-[11px] text-white/40 mt-0.5">
            켜면 공연마다 티켓 금액을 입력할 수 있고 결산 이미지에 쓴 돈이 표시돼요.
          </span>
          <span className="block text-[11px] text-white/40 mt-0.5">
            티켓 값은 현장 구매 제일 좋은 자리 기준으로 미리 들어가 있어요. 내가 간 좌석·등급에 맞춰 수정할 수 있어요.
          </span>
        </span>
        <span
          className="relative w-11 h-6 rounded-full flex-shrink-0 transition-colors"
          style={{ background: state.trackMoney ? '#E62D2D' : 'rgba(255,255,255,0.15)' }}
        >
          <span
            className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all"
            style={{ left: state.trackMoney ? 22 : 2 }}
          />
        </span>
        <input
          type="checkbox"
          className="sr-only"
          checked={state.trackMoney}
          onChange={e => setState(prev => ({ ...prev, trackMoney: e.target.checked }))}
        />
      </label>

      {/* 단계 탭 */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-white/[0.06]" style={{ background: 'rgba(255,255,255,0.03)' }}>
        {STEPS.map((s, i) => {
          const active = step === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => goStep(s.key)}
              className="py-2 rounded-lg text-xs font-semibold transition-all"
              style={{
                background: active ? 'rgba(230,45,45,0.14)' : 'transparent',
                color: active ? '#F05A5A' : 'rgba(255,255,255,0.45)',
              }}
            >
              <span className="mr-1" style={{ fontFamily: 'JetBrains Mono, monospace' }}>{i + 1}</span>
              {s.label}
            </button>
          );
        })}
      </div>

      {step === 'check' && <CheckStep schedules={schedules} state={state} setState={setState} />}
      {step === 'result' && <ResultStep year={year} result={result} showMoney={state.trackMoney} />}

      <button
        type="button"
        onClick={handleReset}
        className="w-full flex items-center justify-center gap-1.5 text-xs text-white/30 hover:text-white/60 py-2 transition"
      >
        <RotateCcw className="w-3 h-3" /> 처음부터 다시 하기
      </button>

      {/* 하단 고정 바 */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.08]" style={{ background: 'rgba(15,15,15,0.95)', backdropFilter: 'blur(8px)' }}>
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0 text-xs text-white/60 leading-snug">
            <span className="text-white font-semibold">{result.attendedCount}개</span> 공연
            {state.trackMoney && (
              <>
                <span className="text-white/25 mx-1.5">·</span>
                <span className="text-white font-semibold">{formatWon(result.totalSpent)}</span>
              </>
            )}
          </div>
          {step === 'check' ? (
            <button
              type="button"
              onClick={() => goStep('result')}
              disabled={result.attendedCount === 0}
              className="btn-primary text-sm px-5 disabled:opacity-40"
            >
              결산 보기
            </button>
          ) : (
            <button type="button" onClick={() => goStep('check')} className="btn-secondary text-sm px-4">
              공연 수정
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 1단계: 다녀온 공연 체크 + 공연비 ──────────────────────────────
function CheckStep({
  schedules, state, setState,
}: { schedules: RecapSchedule[]; state: RecapState; setState: React.Dispatch<React.SetStateAction<RecapState>> }) {
  const byMonth = useMemo(() => {
    const map = new Map<number, RecapSchedule[]>();
    for (const s of schedules) {
      const m = Number(s.date.slice(5, 7));
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(s);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [schedules]);

  const toggle = (s: RecapSchedule) => {
    setState(prev => {
      const attended = { ...prev.attended };
      if (s.id in attended) delete attended[s.id];
      else attended[s.id] = s.ticketPrice ?? null;
      return { ...prev, attended };
    });
  };

  const setPrice = (id: string, value: string) => {
    const digits = value.replace(/[^0-9]/g, '');
    setState(prev => ({ ...prev, attended: { ...prev.attended, [id]: digits ? Number(digits) : null } }));
  };

  if (schedules.length === 0) {
    return <p className="text-sm text-white/40 text-center py-16">등록된 공연이 없어요.</p>;
  }

  return (
    <div className="space-y-6">
      <p className="text-[11px] text-white/45 rounded-lg px-3 py-2 border border-white/[0.06]" style={{ background: 'rgba(59,130,246,0.06)' }}>
        📺 방송 녹화 · 📻 라디오 일정은 <span className="text-white/75 font-semibold">공개 방청이 가능했던 일정만</span> 있어요.
      </p>
      {byMonth.map(([month, list]) => (
        <section key={month} className="space-y-2">
          <h2 className="text-xs font-semibold text-white/40 px-1" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
            {month}월
          </h2>
          <ul className="space-y-2">
            {list.map(s => {
              const checked = s.id in state.attended;
              const price = state.attended[s.id];
              const color = typeColor(s.typeName);
              return (
                <li
                  key={s.id}
                  className="rounded-xl border transition-colors overflow-hidden"
                  style={{
                    background: checked ? 'rgba(230,45,45,0.07)' : 'rgba(255,255,255,0.03)',
                    borderColor: checked ? 'rgba(230,45,45,0.3)' : 'rgba(255,255,255,0.07)',
                    borderLeft: `3px solid ${color}`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggle(s)}
                    className="w-full flex items-center gap-3 px-3 py-3 text-left"
                    aria-pressed={checked}
                  >
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 border transition-all"
                      style={{
                        background: checked ? '#E62D2D' : 'transparent',
                        borderColor: checked ? '#E62D2D' : 'rgba(255,255,255,0.2)',
                      }}
                    >
                      {checked && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 text-[11px] flex-wrap">
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', color: 'rgba(240,90,90,0.8)' }}>
                          {formatMdWeekday(s.date)}
                        </span>
                        {s.typeName && (
                          <span style={{ color }}>{s.typeIcon ? `${s.typeIcon} ` : ''}{s.typeName}</span>
                        )}
                      </span>
                      <span className="block text-sm font-semibold text-white/90 truncate mt-0.5">{s.title}</span>
                      <span className="block text-[11px] text-white/35 truncate mt-0.5">
                        {[s.venue, s.city].filter(Boolean).join(' · ')}
                        {s.setlist.length > 0 && <span className="ml-1.5">· {s.setlist.length}곡</span>}
                      </span>
                    </span>
                  </button>

                  {checked && state.trackMoney && (
                    <div className="px-3 pb-3 -mt-1 pl-11 flex items-center gap-2">
                      <input
                        value={price ?? ''}
                        onChange={e => setPrice(s.id, e.target.value)}
                        inputMode="numeric"
                        placeholder="얼마? (무료면 비워두기)"
                        className="input-field text-sm py-1.5 flex-1"
                        aria-label={`${s.title} 티켓 값`}
                      />
                      <span className="text-xs text-white/40 w-24 text-right">{price ? formatWon(price) : '0원'}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ── 2단계: 결산 이미지 (통계 + 포토카드 바인더) ─────────────────────
function ResultStep({ year, result, showMoney }: { year: number; result: RecapResult; showMoney: boolean }) {
  const [statsImage, setStatsImage] = useState<string | null>(null);
  const [binderImages, setBinderImages] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealCards, setRevealCards] = useState<RevealCard[]>([]);
  // 카드팩 개봉 연출 ('동작 줄이기' 설정이면 생략)
  const [showPack, setShowPack] = useState(() => {
    try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
  });

  useEffect(() => {
    let cancelled = false;
    setGenerating(true);
    setError(null);
    Promise.all([
      renderStatsImage(result, { year, showMoney }),
      renderBinderPages(result, { year }),
      renderRevealCards(result, { year }).catch(() => [] as RevealCard[]),
    ])
      .then(([stats, binder, reveal]) => {
        if (cancelled) return;
        setStatsImage(stats);
        setBinderImages(binder);
        setRevealCards(reveal);
        if (reveal.length === 0) setShowPack(false);
      })
      .catch(() => { if (!cancelled) { setError('이미지 생성 중 오류가 발생했어요.'); setShowPack(false); } })
      .finally(() => { if (!cancelled) setGenerating(false); });
    return () => { cancelled = true; };
  }, [result, year, showMoney]);

  const images = useMemo(
    () => [
      ...(statsImage ? [{ url: statsImage, name: `touched-recap-${year}-stats.png`, label: '통계' }] : []),
      ...binderImages.map((url, i) => ({
        url,
        name: `touched-recap-${year}-photocard${binderImages.length > 1 ? `-${i + 1}` : ''}.png`,
        label: binderImages.length > 1 ? `포토카드 ${i + 1}/${binderImages.length}` : '포토카드',
      })),
    ],
    [statsImage, binderImages, year],
  );

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el || !el.clientWidth) return;
    setCurrent(Math.round(el.scrollLeft / (el.clientWidth + 12)));
  };
  const goTo = (i: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    const idx = Math.max(0, Math.min(images.length - 1, i));
    el.scrollTo({ left: idx * (el.clientWidth + 12), behavior: 'smooth' });
  };

  const download = (url: string, name: string) => {
    const link = document.createElement('a');
    link.download = name;
    link.href = url;
    link.click();
  };

  const downloadAll = () => {
    images.forEach((img, i) => setTimeout(() => download(img.url, img.name), i * 300));
  };

  // 공유 문구 (X 글쓰기 창에 미리 채움)
  const shareText = useMemo(() => {
    const url = typeof window === 'undefined' ? '' : `${window.location.origin}/recap/${year}`;
    return [
      `${year} 터치드 연말 결산 🎴`,
      `모은 카드 ${result.attendedCount}장 · 도감 완성도 ${result.attendRate}%`,
      `칭호 「${result.title.name}」`,
      '',
      hashtags(year),
      url,
    ].join('\n');
  }, [year, result]);

  // 공유 창은 버튼을 누른 그 순간에 열어야 해서, 이미지 파일을 미리 만들어 둔다
  const [shareFiles, setShareFiles] = useState<File[] | null>(null);
  useEffect(() => {
    setShareFiles(null);
    if (generating || images.length === 0) return;
    let cancelled = false;
    Promise.all(images.map(async img => new File([await (await fetch(img.url)).blob()], img.name, { type: 'image/png' })))
      .then(files => { if (!cancelled) setShareFiles(files); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [images, generating]);

  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('아래 문구를 복사해 주세요', shareText);
    }
  };

  const shareToX = async () => {
    setShareNotice(null);
    // 앱이 사진만 받고 글을 빼먹는 경우를 대비해 문구도 복사해 둔다
    navigator.clipboard?.writeText(shareText).catch(() => {});
    if (isMobileDevice() && shareFiles && navigator.canShare?.({ files: shareFiles })) {
      try {
        await navigator.share({ files: shareFiles, text: shareText });
        setShareNotice('글이 비어 있으면 붙여넣기 해 주세요. 공유 문구를 복사해 뒀어요.');
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    // PC 등 공유 창이 없는 곳: 문구가 채워진 X 글쓰기 창 + 이미지 저장
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
    downloadAll();
    setShareNotice('이미지를 저장했어요. 열린 X 글쓰기 창에 저장한 사진을 첨부해 주세요.');
  };

  if (result.attendedCount === 0) {
    return <p className="text-sm text-white/40 text-center py-16">1단계에서 함께한 스케줄을 먼저 체크해 주세요.</p>;
  }

  return (
    <div className="space-y-4">
      {showPack && result.attendedCount > 0 && (
        <PackOpening
          ready={!generating && revealCards.length > 0}
          cards={revealCards}
          total={result.attendedCount}
          year={year}
          onDone={() => setShowPack(false)}
        />
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}

      {images.length === 0 && generating && (
        <div
          className="w-full rounded-xl flex flex-col items-center justify-center gap-3 border border-white/[0.06]"
          style={{ aspectRatio: '4 / 5', background: 'rgba(255,255,255,0.03)' }}
        >
          <Loader className="w-7 h-7 animate-spin text-[#E62D2D]" />
          <p className="text-sm font-semibold text-white/80">결산 이미지 만드는 중이에요…</p>
          <p className="text-[11px] text-white/40 text-center px-6">
            포스터 {result.attendedCount}장을 불러와서 포토카드로 만들고 있어요.<br />잠시만 기다려 주세요.
          </p>
        </div>
      )}

      {images.length > 0 && generating && (
        <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/70 border border-white/[0.06]" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <Loader className="w-3.5 h-3.5 animate-spin text-[#E62D2D]" /> 이미지를 다시 만드는 중이에요…
        </div>
      )}

      {images.length > 0 && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowPack(true)}
              disabled={generating || revealCards.length === 0}
              className="flex items-center gap-1 text-xs text-white/60 hover:text-white transition disabled:opacity-30"
            >
              <Sparkles className="w-3.5 h-3.5" /> 카드팩 다시 개봉
            </button>
            <button
              type="button"
              onClick={() => { const img = images[Math.min(current, images.length - 1)]; if (img) download(img.url, img.name); }}
              className="flex items-center gap-1 text-xs text-white/60 hover:text-white transition"
            >
              <Download className="w-3.5 h-3.5" /> 이 장 저장
            </button>
          </div>

          <div className="relative">
            <div
              ref={scrollerRef}
              onScroll={onScroll}
              className="flex overflow-x-auto snap-x snap-mandatory gap-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map(img => (
                <div key={img.name} className="relative snap-center flex-shrink-0 w-full">
                  <img
                    src={img.url}
                    alt={`${year} 터치드 연말 결산 ${img.label}`}
                    className="w-full h-auto rounded-xl border border-white/[0.08]"
                    style={{ WebkitTouchCallout: 'default', opacity: generating ? 0.5 : 1 }}
                  />
                  {generating && <Loader className="w-5 h-5 animate-spin text-white/60 absolute inset-0 m-auto" />}
                </div>
              ))}
            </div>
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="이전 이미지"
                  onClick={() => goTo(current - 1)}
                  disabled={current === 0}
                  className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full items-center justify-center bg-black/60 text-white disabled:opacity-0 transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="다음 이미지"
                  onClick={() => goTo(current + 1)}
                  disabled={current >= images.length - 1}
                  className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full items-center justify-center bg-black/60 text-white disabled:opacity-0 transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex justify-center gap-1.5">
              {images.map((img, i) => (
                <button
                  key={img.name}
                  type="button"
                  aria-label={`${i + 1}번째 이미지`}
                  onClick={() => goTo(i)}
                  className="h-1.5 rounded-full transition-all"
                  style={{ width: i === current ? 18 : 6, background: i === current ? '#E62D2D' : 'rgba(255,255,255,0.2)' }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {images.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={shareToX}
            disabled={generating}
            className="btn-primary w-full flex items-center justify-center gap-2 text-sm disabled:opacity-40"
          >
            <Share2 className="w-4 h-4" /> X에 올리기 ({images.length}장)
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={downloadAll}
              disabled={generating}
              className="btn-secondary w-full flex items-center justify-center gap-1.5 text-sm disabled:opacity-40"
            >
              <Download className="w-4 h-4" /> 전체 저장
            </button>
            <button
              type="button"
              onClick={copyText}
              className="btn-secondary w-full flex items-center justify-center gap-1.5 text-sm"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? '복사됨' : '문구 복사'}
            </button>
          </div>
          {shareNotice && <p className="text-[11px] text-white/60 text-center">{shareNotice}</p>}
          <div className="rounded-xl px-4 py-3 border border-white/[0.06]" style={{ background: 'rgba(255,255,255,0.03)' }}>
            <p className="text-[11px] text-white/40 mb-1.5">공유 문구</p>
            <p className="text-[12px] text-white/75 whitespace-pre-wrap leading-relaxed break-all">{shareText}</p>
          </div>
        </div>
      )}
      <p className="text-[11px] text-white/30 text-center">모바일에서는 이미지를 길게 눌러 저장할 수도 있어요.</p>
    </div>
  );
}
