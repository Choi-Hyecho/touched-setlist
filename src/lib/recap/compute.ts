// 연말 결산 계산 로직 (순수 함수 — 화면/이미지에서 공통 사용)

export interface RecapSetlistItem {
  songId: string;
  title: string;
  order: number;
}

export interface RecapSchedule {
  id: string;
  title: string;
  date: string;          // yyyy-MM-dd
  venue: string;
  city: string | null;
  posterUrl: string | null;
  isPublic: boolean;
  isOverseas: boolean;
  isMajor: boolean;
  ticketPrice: number | null;
  typeName: string | null;
  typeIcon: string | null;
  setlist: RecapSetlistItem[];
}

// 브라우저(localStorage)에 저장되는 개인 기록
export interface RecapState {
  attended: Record<string, number | null>; // scheduleId → 티켓 금액(원, 미입력 null)
  trackMoney: boolean;                      // 공연비 기록·표시 여부
}

export const EMPTY_RECAP_STATE: RecapState = { attended: {}, trackMoney: false };

// 포토카드 등급: 해외 공연 > 굵직한 행사 > 일반
export type Rarity = 'platinum' | 'rare' | 'normal';

export function rarityOf(s: Pick<RecapSchedule, 'isOverseas' | 'isMajor'>): Rarity {
  if (s.isOverseas) return 'platinum';
  if (s.isMajor) return 'rare';
  return 'normal';
}

export interface HeardSong {
  songId: string;
  title: string;
  count: number;
  lastDate: string;
}

export interface TypeCount {
  typeName: string;
  icon: string | null;
  count: number;
}

export interface RecapResult {
  attended: RecapSchedule[]; // 날짜순
  attendedCount: number;
  totalSpent: number;
  totalHeard: number;
  uniqueSongs: number;
  heard: HeardSong[];
  mostHeard: HeardSong[];    // 공동 1위 포함
  byType: TypeCount[];
  rareCount: number;
  platinumCount: number;
}

export function computeRecap(schedules: RecapSchedule[], state: RecapState): RecapResult {
  const attended = schedules
    .filter(s => s.id in state.attended)
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalSpent = attended.reduce((sum, s) => sum + (state.attended[s.id] ?? 0), 0);

  const heardMap = new Map<string, HeardSong>();
  let totalHeard = 0;
  for (const s of attended) {
    for (const item of s.setlist) {
      totalHeard += 1;
      const prev = heardMap.get(item.songId);
      if (prev) {
        prev.count += 1;
        if (s.date > prev.lastDate) prev.lastDate = s.date;
      } else {
        heardMap.set(item.songId, { songId: item.songId, title: item.title, count: 1, lastDate: s.date });
      }
    }
  }

  const heard = Array.from(heardMap.values()).sort(
    (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate) || a.title.localeCompare(b.title, 'ko'),
  );
  const top = heard[0]?.count ?? 0;
  const mostHeard = top > 0 ? heard.filter(h => h.count === top) : [];

  const typeMap = new Map<string, TypeCount>();
  for (const s of attended) {
    const name = s.typeName ?? '기타';
    const prev = typeMap.get(name);
    if (prev) prev.count += 1;
    else typeMap.set(name, { typeName: name, icon: s.typeIcon, count: 1 });
  }
  const byType = Array.from(typeMap.values()).sort((a, b) => b.count - a.count);

  return {
    attended,
    attendedCount: attended.length,
    totalSpent,
    totalHeard,
    uniqueSongs: heardMap.size,
    heard,
    mostHeard,
    byType,
    rareCount: attended.filter(s => rarityOf(s) === 'rare').length,
    platinumCount: attended.filter(s => rarityOf(s) === 'platinum').length,
  };
}

// ── 공연 종류별 카드 테두리 색 ─────────────────────────────────
const TYPE_COLORS: { match: RegExp; color: string }[] = [
  { match: /단독|콘서트/, color: '#E62D2D' },
  { match: /페스티벌|페벌/, color: '#F59E0B' },
  { match: /방송/, color: '#3B82F6' },
  { match: /라디오/, color: '#A855F7' },
  { match: /특별/, color: '#EC4899' },
  { match: /콜라보/, color: '#22D3EE' },
  { match: /온라인/, color: '#94A3B8' },
];

export function typeColor(typeName: string | null): string {
  if (!typeName) return '#9CA3AF';
  return TYPE_COLORS.find(t => t.match.test(typeName))?.color ?? '#9CA3AF';
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

export function formatDot(date: string) {
  const [y, m, d] = date.split('-');
  return `${y}.${m}.${d}`;
}

export function formatMdWeekday(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEKDAYS_KO[new Date(y, m - 1, d).getDay()];
  return `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')} (${wd})`;
}

export function formatWon(n: number) {
  return `${n.toLocaleString('ko-KR')}원`;
}
