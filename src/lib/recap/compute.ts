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

export interface RecapTitle {
  emoji: string;
  name: string;
  desc: string;
}

export interface RecapResult {
  attended: RecapSchedule[]; // 날짜순
  attendedCount: number;
  totalSchedules: number;    // 오늘까지 있었던 올해 일정 수 (출석률 분모)
  attendRate: number;        // 0~100
  byMonth: number[];         // 1~12월 다녀온 공연 수 (index 0 = 1월)
  title: RecapTitle;         // 대표 칭호
  badges: RecapTitle[];      // 그 밖에 해당하는 칭호 (최대 3개)
  totalSpent: number;
  totalHeard: number;
  uniqueSongs: number;
  heard: HeardSong[];
  mostHeard: HeardSong[];    // 공동 1위 포함
  byType: TypeCount[];
  rareCount: number;
  platinumCount: number;
}

// 레어곡 (이 중 하나라도 들으면 '레어곡 사냥꾼') — 제목이 정확히 같은 곡만 (멤버 버전 등은 제외)
const RARE_SONGS = ['눈덩이', 'Regret', 'Fix You'];
// 요즘 페스티벌에서 자주 하는 극야 수록곡 (전부 들으면 '극야와 친해지는 중')
const NEW_ALBUM_SONGS = ['Fallen Angel', 'Liar', '이 별', 'Save Me', '미아', 'Stay by My Side', '영혼의 밤'];
const songKey = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');

// 서울·수도권 (그 밖이면 '서울 밖으로'). '광주'는 광주광역시로 보고 경기 광주시만 수도권
const CAPITAL_AREA = /서울|인천|경기|수원|성남|분당|고양|일산|용인|부천|안산|안양|남양주|화성|평택|의정부|시흥|파주|김포|광명|광주시|하남|군포|오산|이천|구리|안성|의왕|양주|포천|여주|동두천|과천|가평|연천|seoul|incheon|gyeonggi|goyang|ilsan|suwon|seongnam|bucheon/i;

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

  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const s of attended) byMonth[Number(s.date.slice(5, 7)) - 1] += 1;

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const pastSchedules = schedules.filter(s => s.date <= today);
  const totalSchedules = Math.max(pastSchedules.length, attended.length);
  const attendRate = totalSchedules ? Math.round((attended.length / totalSchedules) * 100) : 0;

  // 올해 셋리스트에 몇 번 나온 곡인지
  const songAppear = new Map<string, number>();
  const withSetlist = schedules.filter(s => s.setlist.length > 0);
  for (const s of withSetlist) {
    for (const id of new Set(s.setlist.map(i => i.songId))) songAppear.set(id, (songAppear.get(id) ?? 0) + 1);
  }
  const appear = (id: string) => songAppear.get(id) ?? 0;
  // 장인 곡: 셋리스트 절반 이상에 나오는 곡(매번 하는 곡)은 빼고 내가 제일 많이 들은 곡
  const topSongRaw = heard.find(h => withSetlist.length > 0 && appear(h.songId) / withSetlist.length < 0.5) ?? null;

  const heardTitles = new Set(heard.map(h => songKey(h.title)));
  const rareSong = RARE_SONGS.find(t => heardTitles.has(songKey(t))) ?? null;
  const newAlbumComplete = NEW_ALBUM_SONGS.every(t => heardTitles.has(songKey(t)));

  // 계절 (봄 3~5 / 여름 6~8 / 가을 9~11 / 겨울 12·1·2)
  const seasons = new Set(attended.map(s => {
    const m = Number(s.date.slice(5, 7));
    return m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3;
  })).size;

  // 올해 첫 일정과 (오늘까지) 마지막 일정
  const firstLast = pastSchedules.length >= 2
    && pastSchedules[0].id in state.attended
    && pastSchedules[pastSchedules.length - 1].id in state.attended;

  // 일정이 있던 달 중 몇 달을 만났는지
  const scheduleMonths = new Set(pastSchedules.map(s => s.date.slice(5, 7)));
  const attendedMonths = new Set(attended.map(s => s.date.slice(5, 7)));
  const monthRate = scheduleMonths.size ? attendedMonths.size / scheduleMonths.size : 0;

  const outsideSeoul = attended.filter(s => !s.isOverseas && (s.city ?? '').trim() && !CAPITAL_AREA.test(s.city ?? '')).length;

  const { title, badges } = pickTitles({
    topSong: topSongRaw ? { title: topSongRaw.title, count: topSongRaw.count } : null,
    uniqueSongs: heardMap.size,
    rareSong,
    newAlbumComplete,
    seasons,
    firstLast,
    monthRate,
    scheduleMonths: scheduleMonths.size,
    outsideSeoul,
    count: attended.length,
    attendRate,
    overseas: attended.filter(s => s.isOverseas).length,
    rare: attended.filter(s => rarityOf(s) === 'rare').length,
    concertAttended: attended.filter(s => CONCERT.test(s.typeName ?? '')).length,
    concertTotal: pastSchedules.filter(s => CONCERT.test(s.typeName ?? '')).length,
    festival: attended.filter(s => FESTIVAL.test(s.typeName ?? '')).length,
    broadcast: attended.filter(s => BROADCAST.test(s.typeName ?? '')).length,
    cities: new Set(attended.map(s => (s.city ?? '').trim()).filter(Boolean)).size,
  });

  return {
    attended,
    attendedCount: attended.length,
    totalSchedules,
    attendRate,
    byMonth,
    title,
    badges,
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

// ── 칭호 ─────────────────────────────────────────────────────
// 위에서부터 차례로 검사해서 처음 맞는 게 대표 칭호, 나머지 맞는 것들은 뱃지(최대 3개)
const CONCERT = /단독|콘서트/;
const FESTIVAL = /페스티벌|페벌/;
const BROADCAST = /방송|라디오/;

interface TitleStats {
  topSong: { title: string; count: number } | null;
  uniqueSongs: number;
  rareSong: string | null; // 들은 레어곡 이름
  newAlbumComplete: boolean;
  seasons: number;
  firstLast: boolean;
  monthRate: number;
  scheduleMonths: number;
  outsideSeoul: number;
  count: number;
  attendRate: number;
  overseas: number;
  rare: number;
  concertAttended: number;
  concertTotal: number;
  festival: number;
  broadcast: number;
  cities: number;
}

// title은 고정값이거나, 곡명·곡 수처럼 기록에 따라 바뀌는 경우 함수
const TITLE_RULES: { title: RecapTitle | ((t: TitleStats) => RecapTitle); test: (t: TitleStats) => boolean; badge?: boolean }[] = [
  { title: { emoji: '👑', name: '터치드 그 자체', desc: '올해 거의 모든 순간을 함께했어요' },
    test: t => t.count >= 1 && t.attendRate >= 95 },
  { title: { emoji: '🏅', name: '프로 출석러', desc: '거의 모든 스케줄에 함께했어요' },
    test: t => t.attendRate >= 80 && t.attendRate < 95 },
  { title: { emoji: '✈️', name: '국경 없는 터치드 사랑', desc: '국경도 우리 사랑을 막을 순 없어요' },
    test: t => t.overseas >= 2 },
  { title: { emoji: '🌙', name: '극야와 친해지는 중', desc: '극야 앨범의 대부분을 라이브로 들었어요' },
    test: t => t.newAlbumComplete },
  { title: { emoji: '🎫', name: '단콘 개근러', desc: '단콘을 하나도 놓치지 않았어요' },
    test: t => t.concertTotal >= 2 && t.concertAttended >= t.concertTotal },
  { title: t => ({ emoji: '🔁', name: `${t.topSong!.title} 장인`, desc: `이 곡만 ${t.topSong!.count}번 들었어요` }),
    test: t => !!t.topSong && t.topSong.count >= 8 },
  { title: t => ({ emoji: '🦄', name: '레어곡 사냥꾼', desc: `「${t.rareSong}」까지 들었어요` }),
    test: t => !!t.rareSong },
  { title: { emoji: '🎪', name: '페스티벌 헌터', desc: '잔디밭과 스탠딩의 주인' },
    test: t => t.festival >= 5 || (t.festival >= 3 && t.festival / Math.max(1, t.count) >= 0.5) },
  { title: { emoji: '💎', name: '레어 컬렉터', desc: '굵직한 무대는 다 챙겼어요' },
    test: t => t.rare >= 3 },
  { title: { emoji: '📺', name: '방청 마스터', desc: '카메라 너머 무대까지 함께했어요' },
    test: t => t.broadcast >= 3 },
  { title: { emoji: '🌅', name: '처음과 끝', desc: '한 해의 시작과 끝을 함께했어요' },
    test: t => t.firstLast },
  { title: { emoji: '🌸', name: '사계절 터치드', desc: '봄부터 겨울까지 함께했어요' },
    test: t => t.seasons >= 4 },
  { title: { emoji: '📅', name: '매달 만나요', desc: '매달 한 번은 꼭 만났어요' },
    test: t => t.scheduleMonths >= 6 && t.monthRate >= 0.8 },
  { title: { emoji: '🗺️', name: '동에 번쩍 서에 번쩍', desc: '여러 도시를 누볐어요' },
    test: t => t.cities >= 5 },
  { title: { emoji: '🚄', name: '서울 밖으로', desc: '지방 무대도 찾아갔어요' },
    test: t => t.outsideSeoul >= 3 },
  { title: t => ({ emoji: '📖', name: '셋리스트 박사', desc: `올해 ${t.uniqueSongs}곡을 라이브로 들었어요` }),
    test: t => t.uniqueSongs >= 35 },
  { title: { emoji: '🔥', name: '열정 만렙', desc: '올해도 쉬지 않고 달렸어요' },
    test: t => t.count >= 15 },
  { title: { emoji: '🌱', name: '새싹 샛별이', desc: '내년이 더 기대되는 한 해' },
    test: t => t.count >= 1 && t.count <= 3, badge: false },
  { title: { emoji: '💌', name: '우리 자주 봐요', desc: '내년엔 더 자주 만나요' },
    test: () => true, badge: false },
];

function pickTitles(t: TitleStats): { title: RecapTitle; badges: RecapTitle[] } {
  const matched = TITLE_RULES.filter(r => r.test(t));
  const [main, ...rest] = matched;
  const resolve = (r: (typeof TITLE_RULES)[number]) => (typeof r.title === 'function' ? r.title(t) : r.title);
  return {
    title: resolve(main),
    badges: rest.filter(r => r.badge !== false).slice(0, 3).map(resolve),
  };
}

// ── 공연 종류별 카드 테두리 색 ─────────────────────────────────
// 채도를 낮추고 밝기 차이를 둬서 색 구분이 어려운 사람도 구분되게 (카드 배지·통계 공통)
const TYPE_COLORS: { match: RegExp; color: string }[] = [
  { match: /단독|콘서트/, color: '#A8483F' },   // 어두운 벽돌 레드
  { match: /페스티벌|페벌/, color: '#E2B862' }, // 밝은 머스터드
  { match: /방송/, color: '#4E77A6' },          // 중간 블루
  { match: /라디오/, color: '#B8A7DF' },        // 밝은 라벤더
  { match: /특별/, color: '#C2668A' },          // 중간 로즈
  { match: /콜라보/, color: '#6FB7AE' },        // 중간 밝은 민트
  { match: /온라인/, color: '#7C8590' },        // 회색
];

export function typeColor(typeName: string | null): string {
  if (!typeName) return '#8A8F98';
  return TYPE_COLORS.find(t => t.match.test(typeName))?.color ?? '#8A8F98';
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
