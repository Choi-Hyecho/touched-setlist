import type { Metadata } from 'next';
import { supabaseServer } from '@/lib/supabase';
import RecapClient from '@/components/recap/RecapClient';
import type { RecapSchedule } from '@/lib/recap/compute';

const YEAR = 2026;

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `${YEAR} TOUCHED RECAP — Setlist.Touched`,
  description: `올해 터치드와 함께한 스케쥴을 체크하고, 나만의 포토카드 바인더와 연말결산 이미지를 만들어보세요.`,
  openGraph: {
    title: `${YEAR} TOUCHED RECAP`,
    description: '올해 함께한 터치드 스케쥴 체크하고 나만의 연말결산 만들기',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${YEAR} TOUCHED RECAP`,
    description: '올해 함께한 터치드 스케쥴 체크하고 나만의 연말결산 만들기',
  },
};

// 카드 이름 바용 짧은 이름: aliases 첫 항목 → 제목의 [ ] 안 내용 → 없으면 null(원래 제목 사용)
function shortTitleOf(s: { title: string; aliases?: unknown }): string | null {
  const list = Array.isArray(s.aliases)
    ? (s.aliases as unknown[]).map(String)
    : typeof s.aliases === 'string' ? s.aliases.split(',') : [];
  const alias = list.map(a => a.trim()).find(Boolean);
  if (alias) return alias;
  const m = s.title.match(/\[([^\]]+)\]/);
  return m ? m[1].trim() : null;
}

// 국내 공연장 영문 표기를 한글로 통일 (해외 공연은 그대로)
const VENUE_KO: [RegExp, string][] = [
  [/musinsa\s*garage/i, '무신사 개러지'],
  [/ticket\s*link\s*live\s*arena/i, '티켓링크 라이브 아레나'],
  [/kintex\s*hall\s*([\d\s\-~·,]+)/i, '킨텍스 $1홀'],
  [/^kintex$/i, '킨텍스'],
  [/yes24\s*live\s*hall/i, 'YES24 라이브홀'],
  [/olympic\s*hall/i, '올림픽홀'],
  [/rolling\s*hall/i, '롤링홀'],
  [/blue\s*square/i, '블루스퀘어'],
  [/kt&g\s*sangsangmadang/i, 'KT&G 상상마당'],
];
function normalizeVenue(venue: string): string {
  const v = (venue ?? '').trim();
  for (const [re, ko] of VENUE_KO) {
    if (re.test(v)) return v.replace(re, ko).replace(/\s+홀/, '홀').replace(/\s{2,}/g, ' ').trim();
  }
  return v;
}

export default async function RecapPage() {
  // 결산은 사이트 비공개 일정(방송 녹화 등)까지 포함한다
  const [{ data: schedulesRaw }] = await Promise.all([
    supabaseServer
      .from('schedules')
      .select(`
        id, title, titleeng, aliases, performancedate, venue, city, posterurl,
        is_public, is_overseas, is_major, ticket_price,
        schedule_types(type_name, icon),
        setlists(song_id, order, songs(id, title))
      `)
      .gte('performancedate', `${YEAR}-01-01`)
      .lte('performancedate', `${YEAR}-12-31`)
      .order('performancedate', { ascending: true }),
  ]) as any;

  // 여러 날 하는 공연은 날짜별로 행이 따로라 포스터가 한 날짜에만 있는 경우가 많다
  // → 포스터 없는 일정은 제목이 같은(Day 표기 제외) 다른 일정의 포스터를 빌려 쓴다
  const titleKey = (t: string | null | undefined) =>
    (t ?? '')
      .toLowerCase()
      .replace(/day\s*\d+|\d+\s*일\s*차|\d+\s*일째|[\[\]()\-–·:]/g, '')
      .replace(/\s+/g, '');
  const posterByTitle = new Map<string, string>();
  for (const s of (schedulesRaw ?? []) as any[]) {
    if (!s.posterurl) continue;
    for (const k of [titleKey(s.title), titleKey(s.titleeng)]) {
      if (k && !posterByTitle.has(k)) posterByTitle.set(k, s.posterurl);
    }
  }
  const findPoster = (s: any): string | null =>
    s.posterurl ?? posterByTitle.get(titleKey(s.title)) ?? posterByTitle.get(titleKey(s.titleeng)) ?? null;

  const schedules: RecapSchedule[] = ((schedulesRaw ?? []) as any[]).map(s => ({
    id: s.id,
    title: s.title,
    shortTitle: shortTitleOf(s),
    date: String(s.performancedate).slice(0, 10),
    venue: s.is_overseas ? s.venue : normalizeVenue(s.venue),
    city: s.city ?? null,
    posterUrl: findPoster(s),
    isPublic: s.is_public !== false,
    isOverseas: !!s.is_overseas,
    isMajor: !!s.is_major,
    ticketPrice: s.ticket_price ?? null,
    typeName: s.schedule_types?.type_name ?? null,
    typeIcon: s.schedule_types?.icon ?? null,
    setlist: ((s.setlists ?? []) as any[])
      .filter(sl => sl.songs)
      .sort((a, b) => a.order - b.order)
      .map(sl => ({
        songId: sl.song_id,
        title: sl.songs.title,
        order: sl.order,
      })),
  }));

  return (
    <div className="page-container max-w-2xl">
      <RecapClient year={YEAR} schedules={schedules} />
    </div>
  );
}
