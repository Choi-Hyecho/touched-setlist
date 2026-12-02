'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar, Music, Plus, X, ChevronDown,
  CheckCircle, AlertCircle, Loader, MapPin, Copy, Check,
  GalleryHorizontal, ChevronLeft, ChevronRight, Send,
} from 'lucide-react';
import { SITE_URL } from '@/lib/constants';
import { renderSetlistPoster, type PosterSongInput } from '@/lib/setlistPoster';
import { createYoutubeSlides, YOUTUBE_SLIDE_SUFFIXES } from '@/lib/youtubeSlides';
import { countTweetLength, TWEET_MAX_LENGTH } from '@/lib/tweetLength';

// ── Types ─────────────────────────────────────────────────────
interface SongOption { id: string; title: string; album_title?: string | null }
interface EntryState  { rowId: number; song_id: string; encore: boolean; notes: string | null }
interface ScheduleInfo { id: string; title: string; venue: string; city: string | null; posterurl: string | null }
interface ScheduleType { id: number; type_name: string; icon: string | null }

async function loadImageForTweet(url: string): Promise<HTMLImageElement | null> {
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = `/api/poster-proxy?url=${encodeURIComponent(url)}&t=${Date.now()}`;
    });
  } catch {
    return null;
  }
}

// ── Tweet text builder ───────────────────────────────────────
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function buildTweetText(
  scheduleTitle: string,
  dateStr: string,
  entries: EntryState[],
  songs: SongOption[],
) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  const dateLine = `${String(y).slice(2)}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')} (${weekday})`;

  const songTitle = (id: string) => songs.find(s => s.id === id)?.title ?? '';
  const main   = entries.filter(e => !e.encore);
  const encore = entries.filter(e => e.encore);

  return [
    dateLine,
    '',
    '@band_touched',
    '',
    scheduleTitle,
    '',
    '#터치드 #TOUCHED',
    '',
    'SETLIST.',
    '',
    ...main.map((e, i) => `${i + 1}. ${songTitle(e.song_id)}`),
    ...encore.map((e, i) => `E${i + 1}. ${songTitle(e.song_id)}`),
    '',
    SITE_URL,
  ].join('\n');
}

// ── SongCombobox ──────────────────────────────────────────────
function SongCombobox({
  songs, value, onChange,
}: { songs: SongOption[]; value: string; onChange: (id: string) => void }) {
  const [search, setSearch]   = useState('');
  const [open, setOpen]       = useState(false);
  const ref      = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => songs.find(s => s.id === value), [songs, value]);
  const filtered = useMemo(() => {
    if (!search.trim()) return songs;
    const q = search.toLowerCase();
    return songs.filter(s => s.title.toLowerCase().includes(q));
  }, [songs, search]);

  useEffect(() => {
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false); setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('touchstart', handler);
    };
  }, []);

  const handleOpen = () => {
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div ref={ref} className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={handleOpen}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm text-left border transition-colors"
        style={{
          background: 'rgba(255,255,255,0.05)',
          borderColor: open ? 'rgba(230,45,45,0.4)' : 'rgba(255,255,255,0.08)',
        }}
      >
        <span className={`truncate ${selected ? 'text-white' : 'text-white/30'}`}>
          {selected?.title ?? '곡 선택...'}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-muted flex-shrink-0" />
      </button>

      {open && (
        <div
          className="absolute z-50 top-full mt-1 left-0 right-0 rounded-xl border border-white/[0.08] overflow-hidden"
          style={{ background: '#202020', boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}
        >
          <div className="p-2 border-b border-white/[0.06]">
            <input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="검색..."
              className="w-full bg-transparent text-sm text-white placeholder-white/30 outline-none px-1"
            />
          </div>
          <div className="max-h-44 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="text-center text-muted text-xs py-4">없음</p>
            ) : (
              filtered.map(song => (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => { onChange(song.id); setOpen(false); setSearch(''); }}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                    song.id === value ? 'bg-touched-primary/15' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <span className={song.id === value ? 'text-touched-primary' : 'text-white/80'}>{song.title}</span>
                  {song.album_title && <span className="text-white/30 text-xs ml-2">{song.album_title}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── EntryRow ──────────────────────────────────────────────────
function EntryRow({
  entry, order, songs, onChange, onRemove, canRemove, encoreIndex,
}: {
  entry: EntryState;
  order: number;
  songs: SongOption[];
  onChange: (patch: Partial<EntryState>) => void;
  onRemove: () => void;
  canRemove: boolean;
  encoreIndex: number;
}) {
  const handleEncoreToggle = () => {
    const on = !entry.encore;
    onChange({ encore: on, notes: on ? `앵콜${encoreIndex}` : null });
  };

  return (
    <div className="flex items-center gap-2">
      <span className="w-5 text-xs font-mono text-touched-primary text-right flex-shrink-0">{order}</span>

      <SongCombobox songs={songs} value={entry.song_id} onChange={id => onChange({ song_id: id })} />

      <button
        type="button"
        onClick={handleEncoreToggle}
        className="flex-shrink-0 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-all"
        style={
          entry.encore
            ? { background: 'rgba(230,45,45,0.15)', borderColor: 'rgba(230,45,45,0.35)', color: '#F05A5A' }
            : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.25)' }
        }
      >
        앵콜
      </button>

      {entry.encore && (
        <input
          value={entry.notes ?? ''}
          onChange={e => onChange({ notes: e.target.value || null })}
          className="w-14 px-2 py-1.5 rounded-lg text-xs text-white outline-none border border-white/[0.08]"
          style={{ background: 'rgba(255,255,255,0.05)' }}
          placeholder="앵콜1"
        />
      )}

      <button
        type="button"
        onClick={onRemove}
        disabled={!canRemove}
        className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-0 disabled:pointer-events-none text-white/20 hover:text-red-400 hover:bg-red-400/10"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ── NewSongSection ────────────────────────────────────────────
const CATEGORIES = ['미발매곡', '커버곡', '기타'] as const;
type Category = typeof CATEGORIES[number];

function NewSongSection({ onAdded }: { onAdded: (song: SongOption) => void }) {
  const [title, setTitle]       = useState('');
  const [artist, setArtist]     = useState('TOUCHED');
  const [category, setCategory] = useState<Category>('미발매곡');
  const [state, setState]       = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [msg, setMsg]           = useState('');

  const handleAdd = async () => {
    if (!title.trim()) return;
    setState('loading');
    try {
      const res  = await fetch('/api/admin/songs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), artist: artist.trim() || 'TOUCHED', category }),
      });
      const json = await res.json();
      if (!res.ok) { setState('error'); setMsg(json.error ?? '오류'); return; }
      setState('success');
      setMsg(`"${json.title}" 추가 완료`);
      onAdded({ id: json.id, title: json.title, album_title: (json as any).albums?.title ?? null });
      setTitle('');
      setArtist('TOUCHED');
      setTimeout(() => { setState('idle'); setMsg(''); }, 2500);
    } catch {
      setState('error');
      setMsg('네트워크 오류');
    }
  };

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Plus className="w-4 h-4 text-touched-primary" />
        <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
          New Song
        </h2>
      </div>
      <p className="text-muted text-xs">DB에 없는 새 곡을 추가합니다.</p>

      <input
        value={title}
        onChange={e => { setTitle(e.target.value); if (state !== 'idle') { setState('idle'); setMsg(''); } }}
        placeholder="곡 제목"
        className="input-field text-sm"
        onKeyDown={e => e.key === 'Enter' && handleAdd()}
      />
      <input
        value={artist}
        onChange={e => setArtist(e.target.value)}
        placeholder="아티스트 (기본값: TOUCHED)"
        className="input-field text-sm"
      />

      <div className="flex gap-2">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className="flex-1 py-1.5 rounded-full text-xs font-semibold border transition-all"
            style={
              category === cat
                ? { background: 'rgba(230,45,45,0.15)', borderColor: 'rgba(230,45,45,0.35)', color: '#F05A5A' }
                : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)' }
            }
          >
            {cat}
          </button>
        ))}
      </div>

      {msg && (
        <p className={`text-xs ${state === 'success' ? 'text-green-400' : 'text-red-400'}`}>{msg}</p>
      )}

      <button
        onClick={handleAdd}
        disabled={!title.trim() || state === 'loading'}
        className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {state === 'loading' && <Loader className="w-4 h-4 animate-spin" />}
        곡 DB에 추가
      </button>
    </div>
  );
}

// ── NewScheduleSection ────────────────────────────────────────
function NewScheduleSection() {
  const [scheduleTypes, setScheduleTypes] = useState<ScheduleType[]>([]);
  const [title, setTitle]                 = useState('');
  const [titleeng, setTitleeng]           = useState('');
  const [performancedate, setPerformancedate] = useState('');
  const [venue, setVenue]                 = useState('');
  const [city, setCity]                   = useState('');
  const [scheduleTypeId, setScheduleTypeId] = useState<number | null>(null);
  const [posterurl, setPosterurl]         = useState('');
  const [description, setDescription]     = useState('');
  const [remarks, setRemarks]             = useState('');
  const [isPublic, setIsPublic]           = useState(true);
  const [isOverseas, setIsOverseas]       = useState(false);
  const [isMajor, setIsMajor]             = useState(false);
  const [ticketPrice, setTicketPrice]     = useState('');
  const [state, setState]                 = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [msg, setMsg]                     = useState('');

  useEffect(() => {
    fetch('/api/schedule-types')
      .then(r => r.json())
      .then(setScheduleTypes)
      .catch(() => {});
  }, []);

  const reset = () => {
    setTitle(''); setTitleeng(''); setPerformancedate('');
    setVenue(''); setCity(''); setScheduleTypeId(null);
    setPosterurl(''); setDescription(''); setRemarks('');
    setIsPublic(true); setIsOverseas(false); setIsMajor(false); setTicketPrice('');
  };

  // 방송 녹화·라디오는 기본적으로 사이트에 노출하지 않음 (연말 결산에만 표시)
  const handleSelectType = (t: ScheduleType) => {
    setScheduleTypeId(t.id);
    setIsPublic(!/방송|라디오/.test(t.type_name));
  };

  const handleAdd = async () => {
    if (!title.trim() || !performancedate || !venue.trim() || scheduleTypeId === null) return;
    setState('loading');
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        performancedate,
        venue: venue.trim(),
        schedule_type_id: scheduleTypeId,
        is_public: isPublic,
        is_overseas: isOverseas,
        is_major: isMajor,
      };
      const price = Number(ticketPrice.replace(/[^0-9]/g, ''));
      if (ticketPrice.trim() && Number.isFinite(price)) body.ticket_price = price;
      if (titleeng.trim()) body.titleeng = titleeng.trim();
      if (city.trim()) body.city = city.trim();
      if (posterurl.trim()) body.posterurl = posterurl.trim();
      if (description.trim()) body.description = description.trim();
      if (remarks.trim()) body.remarks = remarks.trim();

      const res  = await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) { setState('error'); setMsg(json.error ?? '오류'); return; }
      setState('success');
      setMsg(`"${json.title}" 공연 추가 완료`);
      reset();
      setTimeout(() => { setState('idle'); setMsg(''); }, 3000);
    } catch {
      setState('error');
      setMsg('네트워크 오류');
    }
  };

  const canSubmit = !!title.trim() && !!performancedate && !!venue.trim() && scheduleTypeId !== null && state !== 'loading';

  return (
    <div className="space-y-4">
      {/* 기본 정보 */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <Calendar className="w-4 h-4 text-touched-primary" />
          <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
            기본 정보
          </h2>
        </div>

        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="공연명 *"
          className="input-field text-sm"
        />
        <input
          value={titleeng}
          onChange={e => setTitleeng(e.target.value)}
          placeholder="영문 공연명"
          className="input-field text-sm"
        />
        <input
          type="date"
          value={performancedate}
          onChange={e => setPerformancedate(e.target.value)}
          className="input-field text-sm"
          style={{ colorScheme: 'dark' }}
        />

        {scheduleTypes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {scheduleTypes.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectType(t)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border transition-all"
                style={
                  scheduleTypeId === t.id
                    ? { background: 'rgba(230,45,45,0.15)', borderColor: 'rgba(230,45,45,0.35)', color: '#F05A5A' }
                    : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)' }
                }
              >
                {t.icon && <span className="mr-1">{t.icon}</span>}{t.type_name}
              </button>
            ))}
          </div>
        )}

        {/* 사이트 노출 여부 */}
        <label className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 border border-white/[0.08] cursor-pointer" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <span className="min-w-0">
            <span className="block text-sm text-white/85">사이트에 표시</span>
            <span className="block text-[11px] text-white/35 mt-0.5">
              끄면 캘린더·공연 페이지·통계에 안 나오고 연말 결산에만 나와요 (방송 녹화 등)
            </span>
          </span>
          <input
            type="checkbox"
            checked={isPublic}
            onChange={e => setIsPublic(e.target.checked)}
            className="w-4 h-4 accent-[#E62D2D] flex-shrink-0"
          />
        </label>

        {/* 연말 결산 포토카드 등급 */}
        {([
          { label: '해외 공연', desc: '연말 결산 포토카드가 플래티넘 등급으로 나와요', checked: isOverseas, set: setIsOverseas },
          { label: '굵직한 행사', desc: '대형 페스티벌·국가 행사·시상식 → 레어 등급', checked: isMajor, set: setIsMajor },
        ] as const).map(o => (
          <label key={o.label} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 border border-white/[0.08] cursor-pointer" style={{ background: 'rgba(255,255,255,0.03)' }}>
            <span className="min-w-0">
              <span className="block text-sm text-white/85">{o.label}</span>
              <span className="block text-[11px] text-white/35 mt-0.5">{o.desc}</span>
            </span>
            <input
              type="checkbox"
              checked={o.checked}
              onChange={e => o.set(e.target.checked)}
              className="w-4 h-4 accent-[#E62D2D] flex-shrink-0"
            />
          </label>
        ))}
      </div>

      {/* 장소 */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <MapPin className="w-4 h-4 text-touched-primary" />
          <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
            장소
          </h2>
        </div>
        <input
          value={venue}
          onChange={e => setVenue(e.target.value)}
          placeholder="공연장 *"
          className="input-field text-sm"
        />
        <input
          value={city}
          onChange={e => setCity(e.target.value)}
          placeholder="도시"
          className="input-field text-sm"
        />
      </div>

      {/* 추가 정보 */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <Plus className="w-4 h-4 text-touched-primary" />
          <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
            추가 정보
          </h2>
        </div>
        <input
          value={posterurl}
          onChange={e => setPosterurl(e.target.value)}
          placeholder="포스터 URL"
          className="input-field text-sm"
        />
        <input
          value={ticketPrice}
          onChange={e => setTicketPrice(e.target.value.replace(/[^0-9]/g, ''))}
          inputMode="numeric"
          placeholder="기본 티켓 가격 (원, 연말 결산 기본값)"
          className="input-field text-sm"
        />
        {ticketPrice && (
          <p className="text-[11px] text-white/35 -mt-1.5 px-1">{Number(ticketPrice).toLocaleString('ko-KR')}원</p>
        )}
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="설명"
          rows={3}
          className="input-field text-sm resize-none"
        />
        <input
          value={remarks}
          onChange={e => setRemarks(e.target.value)}
          placeholder="비고"
          className="input-field text-sm"
        />
      </div>

      {/* 결과 + 버튼 */}
      <div className="space-y-2">
        {msg && (
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${
            state === 'success'
              ? 'text-green-400 bg-green-400/10 border border-green-400/20'
              : 'text-red-400 bg-red-400/10 border border-red-400/20'
          }`}>
            {state === 'success'
              ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
              : <AlertCircle className="w-4 h-4 flex-shrink-0" />
            }
            {msg}
          </div>
        )}
        <button
          onClick={handleAdd}
          disabled={!canSubmit}
          className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {state === 'loading' && <Loader className="w-4 h-4 animate-spin" />}
          공연 추가
        </button>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────
type Tab = 'setlist' | 'schedule';

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<Tab>('setlist');

  const [date, setDate]               = useState('');
  const [schedule, setSchedule]       = useState<ScheduleInfo | null>(null);
  const [scheduleOptions, setScheduleOptions] = useState<(ScheduleInfo & { setlists: any[] })[]>([]);
  const [scheduleState, setScheduleState] = useState<'idle' | 'loading' | 'notfound' | 'multiple'>('idle');

  const [songs, setSongs]           = useState<SongOption[]>([]);
  const [songsLoading, setSongsLoading] = useState(false);

  const nextRowId = useRef(3);
  const [entries, setEntries] = useState<EntryState[]>([
    { rowId: 1, song_id: '', encore: false, notes: null },
    { rowId: 2, song_id: '', encore: false, notes: null },
  ]);

  const [submitState, setSubmitState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [resultMsg, setResultMsg]     = useState('');
  const [tweetText, setTweetText]     = useState('');
  const [copied, setCopied]           = useState(false);
  const [copyError, setCopyError]     = useState('');
  const [postState, setPostState]     = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [postMsg, setPostMsg]         = useState('');
  const [tweetImageDataUrl, setTweetImageDataUrl] = useState<string | null>(null);
  const [imageGenerating, setImageGenerating]     = useState(false);
  const [submittedSongs, setSubmittedSongs]       = useState<PosterSongInput[]>([]);
  const tweetLength = useMemo(() => countTweetLength(tweetText), [tweetText]);
  const [ytSlides, setYtSlides]         = useState<string[] | null>(null);
  const [ytIndex, setYtIndex]           = useState(0);
  const [ytGenerating, setYtGenerating] = useState(false);
  const [ytError, setYtError]           = useState<string | null>(null);

  useEffect(() => {
    if (!ytSlides) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [ytSlides]);

  useEffect(() => {
    setSongsLoading(true);
    fetch('/api/admin/songs')
      .then(r => r.json())
      .then((data: any[]) =>
        setSongs(data.map(s => ({ id: s.id, title: s.title, album_title: s.albums?.title ?? null })))
      )
      .catch(() => {})
      .finally(() => setSongsLoading(false));
  }, []);

  const loadSchedule = (data: any) => {
    setSchedule({ id: data.id, title: data.title, venue: data.venue, city: data.city, posterurl: data.posterurl ?? null });
    setScheduleState('idle');
    const existing: any[] = data.setlists ?? [];
    if (existing.length > 0) {
      const sorted = [...existing].sort((a: any, b: any) => a.order - b.order);
      let id = 1;
      setEntries(sorted.map((s: any) => ({
        rowId: id++,
        song_id: s.song_id,
        encore: !!s.notes,
        notes: s.notes ?? null,
      })));
      nextRowId.current = id;
    } else {
      setEntries([
        { rowId: 1, song_id: '', encore: false, notes: null },
        { rowId: 2, song_id: '', encore: false, notes: null },
      ]);
      nextRowId.current = 3;
    }
  };

  const handleDateChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const d = e.target.value;
    setDate(d);
    setSubmitState('idle');
    setResultMsg('');
    setTweetText('');
    setCopied(false);
    setCopyError('');
    setPostState('idle');
    setPostMsg('');
    setTweetImageDataUrl(null);
    setImageGenerating(false);
    setSubmittedSongs([]);
    setYtSlides(null);
    setYtIndex(0);
    setYtGenerating(false);
    setYtError(null);
    setSchedule(null);
    setScheduleOptions([]);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      setScheduleState('idle');
      return;
    }

    setScheduleState('loading');
    try {
      const res = await fetch(`/api/admin/schedule?date=${d}`);
      if (!res.ok) { setScheduleState('notfound'); return; }

      const data = await res.json();
      if (data.length === 1) {
        loadSchedule(data[0]);
      } else {
        setScheduleOptions(data);
        setScheduleState('multiple');
      }
    } catch { setScheduleState('notfound'); }
  };

  const encoreIndexMap = useMemo(() => {
    const map = new Map<number, number>();
    let count = 0;
    for (const e of entries) { if (e.encore) { count++; map.set(e.rowId, count); } }
    return map;
  }, [entries]);

  const updateEntry = (rowId: number, patch: Partial<EntryState>) =>
    setEntries(prev => prev.map(e => e.rowId === rowId ? { ...e, ...patch } : e));

  const removeEntry = (rowId: number) =>
    setEntries(prev => prev.filter(e => e.rowId !== rowId));

  const addEntry = () =>
    setEntries(prev => [...prev, { rowId: nextRowId.current++, song_id: '', encore: false, notes: null }]);

  const handleSongAdded = (song: SongOption) =>
    setSongs(prev => [...prev, song].sort((a, b) => a.title.localeCompare(b.title, 'ko')));

  const generateTweetImage = async (title: string, songInputs: PosterSongInput[], posterurl: string | null) => {
    setImageGenerating(true);
    try {
      const img = posterurl ? await loadImageForTweet(posterurl) : null;
      const dataUrl = renderSetlistPoster(img, {
        performanceTitle: title,
        performanceDate: date,
        songs: songInputs,
      });
      setTweetImageDataUrl(dataUrl);
    } catch {
      setTweetImageDataUrl(null);
    } finally {
      setImageGenerating(false);
    }
  };

  const handleSubmit = async () => {
    const valid = entries.filter(e => e.song_id);
    if (!schedule || valid.length === 0) return;
    setSubmitState('loading');
    try {
      const res  = await fetch('/api/admin/setlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schedule_id: schedule.id,
          entries: valid.map((e, i) => ({ song_id: e.song_id, order: i + 1, notes: e.notes })),
        }),
      });
      const json = await res.json();
      if (!res.ok) { setSubmitState('error'); setResultMsg(json.error ?? '오류'); return; }
      const songInputs: PosterSongInput[] = valid.map(e => ({
        title: songs.find(s => s.id === e.song_id)?.title ?? '',
        albumTitle: songs.find(s => s.id === e.song_id)?.album_title ?? null,
        notes: e.notes,
      }));

      setSubmitState('success');
      setResultMsg(`${json.schedule.title} — ${json.inserted}곡 등록 완료`);
      setTweetText(buildTweetText(json.schedule.title, date, valid, songs));
      setCopied(false);
      setCopyError('');
      setPostState('idle');
      setPostMsg('');
      setTweetImageDataUrl(null);
      setSubmittedSongs(songInputs);
      setYtSlides(null);
      setYtIndex(0);
      setYtError(null);
      void generateTweetImage(json.schedule.title, songInputs, schedule.posterurl);
      setEntries([
        { rowId: 1, song_id: '', encore: false, notes: null },
        { rowId: 2, song_id: '', encore: false, notes: null },
      ]);
      nextRowId.current = 3;
    } catch { setSubmitState('error'); setResultMsg('네트워크 오류'); }
  };

  const handleCopyTweet = async () => {
    try {
      await navigator.clipboard.writeText(tweetText);
      setCopied(true);
      setCopyError('');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('클립보드 복사에 실패했습니다.');
    }
  };

  const handlePostTweet = async () => {
    if (!tweetText.trim() || postState === 'loading') return;
    setPostState('loading');
    setPostMsg('');
    try {
      const res = await fetch('/api/admin/tweet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: tweetText, image: tweetImageDataUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPostState('error');
        setPostMsg(json.error ?? '게시 실패');
        return;
      }
      setPostState('success');
      setPostMsg('트위터에 게시되었습니다.');
    } catch {
      setPostState('error');
      setPostMsg('네트워크 오류');
    }
  };

  const handleOpenYoutubePreview = async () => {
    if (!schedule) return;
    setYtError(null);
    setYtGenerating(true);
    try {
      const slides = await createYoutubeSlides({
        performanceTitle: schedule.title,
        performanceDate: date,
        venue: schedule.venue,
        city: schedule.city,
        posterurl: schedule.posterurl,
        songs: submittedSongs,
      });
      setYtSlides(slides);
      setYtIndex(0);
    } catch {
      setYtError('이미지 생성 중 오류가 발생했습니다.');
    } finally {
      setYtGenerating(false);
    }
  };

  const triggerImageDownload = (dataUrl: string, index: number) => {
    const safeTitle = (schedule?.title ?? 'performance').replace(/[\\/:*?"<>|]/g, '').slice(0, 30);
    const suffix = `${index + 1}-${YOUTUBE_SLIDE_SUFFIXES[index] ?? index + 1}`;
    const link = document.createElement('a');
    link.download = `setlist-yt-${date.replace(/-/g, '')}-${safeTitle}-${suffix}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleDownloadCurrentYoutube = () => {
    if (!ytSlides) return;
    triggerImageDownload(ytSlides[ytIndex], ytIndex);
  };

  const handleDownloadAllYoutube = () => {
    if (!ytSlides) return;
    ytSlides.forEach((dataUrl, i) => {
      setTimeout(() => triggerImageDownload(dataUrl, i), i * 300);
    });
  };

  const handleCloseYoutubePreview = () => {
    setYtSlides(null);
    setYtIndex(0);
    setYtError(null);
  };

  const validCount = entries.filter(e => e.song_id).length;
  const canSubmit  = !!schedule && validCount > 0 && submitState !== 'loading';

  return (
    <div className="page-container max-w-2xl space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h1 className="text-sm font-bold uppercase tracking-[0.3em] text-white" style={{ fontFamily: 'Montserrat, sans-serif' }}>
          Admin<span className="text-touched-primary">.</span>
        </h1>
      </div>

      {/* 탭 */}
      <div
        className="flex gap-1 p-1 rounded-xl"
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
      >
        {([
          { key: 'setlist', label: 'Setlist', icon: <Music className="w-3.5 h-3.5" /> },
          { key: 'schedule', label: '공연 추가', icon: <Plus className="w-3.5 h-3.5" /> },
        ] as { key: Tab; label: string; icon: React.ReactNode }[]).map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all"
            style={
              activeTab === tab.key
                ? { background: 'rgba(230,45,45,0.15)', color: '#F05A5A' }
                : { color: 'rgba(255,255,255,0.3)' }
            }
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Setlist 탭 */}
      {activeTab === 'setlist' && (
        <>
          {/* 날짜 */}
          <div className="card space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-touched-primary" />
              <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
                공연 날짜
              </h2>
            </div>
            <input
              type="date"
              value={date}
              onChange={handleDateChange}
              className="input-field"
              style={{ colorScheme: 'dark' }}
            />
            {scheduleState === 'loading' && (
              <p className="text-xs text-muted flex items-center gap-1.5">
                <Loader className="w-3 h-3 animate-spin" /> 공연 조회 중...
              </p>
            )}
            {scheduleState === 'notfound' && (
              <p className="text-xs text-red-400">해당 날짜의 공연을 찾을 수 없습니다.</p>
            )}
            {scheduleState === 'multiple' && (
              <div className="space-y-2">
                <p className="text-xs text-white/40">해당 날짜에 공연이 {scheduleOptions.length}개 있습니다. 선택하세요.</p>
                {scheduleOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => loadSchedule(opt)}
                    className="w-full text-left flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm border transition-all"
                    style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(230,45,45,0.35)')}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)')}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-semibold truncate">{opt.title}</p>
                      <p className="text-muted text-xs">{opt.venue}{opt.city ? ` · ${opt.city}` : ''}</p>
                    </div>
                    <span className="text-white/20 text-sm flex-shrink-0">›</span>
                  </button>
                ))}
              </div>
            )}
            {schedule && (
              <div
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm"
                style={{ background: 'rgba(230,45,45,0.08)', border: '1px solid rgba(230,45,45,0.2)' }}
              >
                <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
                <div>
                  <p className="text-white font-semibold text-sm">{schedule.title}</p>
                  <p className="text-muted text-xs">{schedule.venue}{schedule.city ? ` · ${schedule.city}` : ''}</p>
                </div>
              </div>
            )}
          </div>

          {/* 세트리스트 */}
          <div className="card space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <Music className="w-4 h-4 text-touched-primary" />
              <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
                Setlist
              </h2>
              {songsLoading && <Loader className="w-3.5 h-3.5 text-muted animate-spin ml-auto" />}
            </div>

            {entries.map((entry, idx) => (
              <EntryRow
                key={entry.rowId}
                entry={entry}
                order={idx + 1}
                songs={songs}
                onChange={patch => updateEntry(entry.rowId, patch)}
                onRemove={() => removeEntry(entry.rowId)}
                canRemove={entries.length > 1}
                encoreIndex={encoreIndexMap.get(entry.rowId) ?? 1}
              />
            ))}

            <button
              type="button"
              onClick={addEntry}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm text-white/30 hover:text-white/60 border border-dashed border-white/10 hover:border-white/20 transition-all mt-1"
            >
              <Plus className="w-4 h-4" />
              곡 추가
            </button>
          </div>

          {/* 등록 */}
          <div className="space-y-2">
            {resultMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${
                  submitState === 'success'
                    ? 'text-green-400 bg-green-400/10 border border-green-400/20'
                    : 'text-red-400 bg-red-400/10 border border-red-400/20'
                }`}
              >
                {submitState === 'success'
                  ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
                  : <AlertCircle className="w-4 h-4 flex-shrink-0" />
                }
                {resultMsg}
              </div>
            )}
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitState === 'loading' && <Loader className="w-4 h-4 animate-spin" />}
              {validCount > 0 ? `${validCount}곡 등록하기` : '등록하기'}
            </button>
          </div>

          {/* 트윗 텍스트 */}
          {submitState === 'success' && tweetText && (
            <div className="card space-y-2">
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
                  트윗 텍스트
                </h2>
                <button
                  type="button"
                  onClick={handleCopyTweet}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                  style={
                    copied
                      ? { background: 'rgba(34,197,94,0.15)', color: '#4ADE80' }
                      : { background: 'rgba(230,45,45,0.15)', color: '#F05A5A' }
                  }
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '복사됨' : '복사하기'}
                </button>
              </div>
              <textarea
                value={tweetText}
                onChange={e => { setTweetText(e.target.value); setPostState('idle'); setPostMsg(''); }}
                rows={Math.max(tweetText.split('\n').length, 6)}
                className="w-full text-sm text-white/80 bg-transparent border border-white/[0.08] rounded-xl p-3 resize-y outline-none focus:border-touched-primary/40"
              />
              <p className={`text-xs text-right ${tweetLength > TWEET_MAX_LENGTH ? 'text-red-400' : 'text-muted'}`}>
                {tweetLength} / {TWEET_MAX_LENGTH}
                {tweetLength > TWEET_MAX_LENGTH && ` · ${tweetLength - TWEET_MAX_LENGTH}자 초과 (한글은 2자, 링크는 23자로 계산돼요)`}
              </p>
              {copyError && <p className="text-xs text-red-400">{copyError}</p>}

              <div className="flex items-center gap-3 pt-1">
                {imageGenerating ? (
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Loader className="w-3.5 h-3.5 animate-spin" /> 첨부 이미지 생성 중...
                  </div>
                ) : tweetImageDataUrl ? (
                  <>
                    <img
                      src={tweetImageDataUrl}
                      alt=""
                      className="w-14 h-[84px] object-cover rounded-lg border border-white/[0.08] flex-shrink-0"
                    />
                    <p className="text-xs text-muted">이 이미지가 트윗에 함께 첨부됩니다.</p>
                  </>
                ) : (
                  <p className="text-xs text-muted">첨부 이미지 없음 (텍스트만 게시됩니다)</p>
                )}
              </div>

              {postMsg && (
                <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${
                  postState === 'success'
                    ? 'text-green-400 bg-green-400/10 border border-green-400/20'
                    : 'text-red-400 bg-red-400/10 border border-red-400/20'
                }`}>
                  {postState === 'success'
                    ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
                    : <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  }
                  {postMsg}
                </div>
              )}
              <button
                type="button"
                onClick={handlePostTweet}
                disabled={
                  !tweetText.trim() || tweetLength > TWEET_MAX_LENGTH || postState === 'loading' ||
                  postState === 'success' || imageGenerating
                }
                className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {postState === 'loading' && <Loader className="w-4 h-4 animate-spin" />}
                {postState === 'loading'
                  ? null
                  : <Send className="w-4 h-4" />}
                {postState === 'success' ? '게시 완료' : '트위터에 게시하기'}
              </button>
            </div>
          )}

          {/* 유튜브 게시글용 */}
          {submitState === 'success' && submittedSongs.length > 0 && (
            <div className="card space-y-2">
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-bold text-white text-sm uppercase tracking-widest" style={{ fontFamily: 'Montserrat, sans-serif' }}>
                  유튜브 게시글용
                </h2>
              </div>
              <p className="text-muted text-xs">
                정방형 이미지 3장(커버 · 세트리스트 · 사이트 안내)을 생성합니다. (관리자만 볼 수 있어요)
              </p>
              {ytError && <p className="text-xs text-red-400">{ytError}</p>}
              <button
                type="button"
                onClick={handleOpenYoutubePreview}
                disabled={ytGenerating}
                className="btn-secondary w-full flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {ytGenerating
                  ? <Loader className="w-4 h-4 animate-spin" />
                  : <GalleryHorizontal className="w-4 h-4" />
                }
                {ytGenerating ? '생성 중...' : '이미지 만들기'}
              </button>
            </div>
          )}

          {/* 새로운 곡 */}
          <NewSongSection onAdded={handleSongAdded} />
        </>
      )}

      {/* 공연 추가 탭 */}
      {activeTab === 'schedule' && <NewScheduleSection />}

      {ytSlides && ytSlides.length > 0 && (
        <>
          <div
            className="fixed inset-0 z-50"
            style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
            onClick={handleCloseYoutubePreview}
          />

          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div
              className="w-full sm:max-w-sm rounded-2xl border border-white/[0.1] flex flex-col"
              style={{ background: '#181818', maxHeight: '85dvh' }}
              onClick={e => e.stopPropagation()}
            >
              {/* 헤더 */}
              <div className="flex items-center justify-between px-4 pt-3 pb-3 border-b border-white/[0.08] flex-shrink-0">
                <p className="text-sm font-semibold text-white">
                  유튜브 게시글용 <span className="text-muted font-normal">({ytIndex + 1}/{ytSlides.length})</span>
                </p>
                <button
                  type="button"
                  onClick={handleCloseYoutubePreview}
                  className="p-2 rounded-full text-white/40 hover:text-white hover:bg-white/5 transition"
                  aria-label="닫기"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 이미지 + 좌우 이동 */}
              <div className="p-4 relative">
                <img
                  src={ytSlides[ytIndex]}
                  alt=""
                  className="block mx-auto h-auto rounded-xl border border-white/[0.08]"
                  style={{ maxHeight: '50dvh', maxWidth: '100%', WebkitTouchCallout: 'default' }}
                />
                {ytIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setYtIndex(i => i - 1)}
                    className="absolute left-6 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-white bg-black/50 hover:bg-black/70 transition"
                    aria-label="이전"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                {ytIndex < ytSlides.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setYtIndex(i => i + 1)}
                    className="absolute right-6 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-white bg-black/50 hover:bg-black/70 transition"
                    aria-label="다음"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 도트 인디케이터 */}
              <div className="flex items-center justify-center gap-1.5 pb-1">
                {ytSlides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setYtIndex(i)}
                    aria-label={`${i + 1}번째 이미지`}
                    className="w-1.5 h-1.5 rounded-full transition-all"
                    style={{ background: i === ytIndex ? '#E62D2D' : 'rgba(255,255,255,0.2)' }}
                  />
                ))}
              </div>

              {/* 저장 버튼 */}
              <div className="px-4 pt-3 pb-5 flex-shrink-0 flex gap-2">
                <button type="button" onClick={handleDownloadCurrentYoutube} className="btn-secondary flex-1 text-sm">
                  이 이미지 저장
                </button>
                <button type="button" onClick={handleDownloadAllYoutube} className="btn-primary flex-1 text-sm">
                  전체 저장 ({ytSlides.length}장)
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
