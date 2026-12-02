import type { Metadata } from 'next';
import { supabaseServer } from '@/lib/supabase';
import RecapClient from '@/components/recap/RecapClient';
import type { RecapSchedule } from '@/lib/recap/compute';

const YEAR = 2026;

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `${YEAR} TOUCHED RECAP — Setlist.Touched`,
  description: `올해 다녀온 터치드 일정을 체크하고, 나만의 포토카드 바인더와 연말결산 이미지를 만들어보세요.`,
  openGraph: {
    title: `${YEAR} TOUCHED RECAP`,
    description: '올해 다녀온 터치드 일정 체크하고 나만의 연말결산 만들기',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${YEAR} TOUCHED RECAP`,
    description: '올해 다녀온 터치드 일정 체크하고 나만의 연말결산 만들기',
  },
};

export default async function RecapPage() {
  // 결산은 사이트 비공개 일정(방송 녹화 등)까지 포함한다
  const [{ data: schedulesRaw }] = await Promise.all([
    supabaseServer
      .from('schedules')
      .select(`
        id, title, performancedate, venue, city, posterurl,
        is_public, is_overseas, is_major, ticket_price,
        schedule_types(type_name, icon),
        setlists(song_id, order, songs(id, title))
      `)
      .gte('performancedate', `${YEAR}-01-01`)
      .lte('performancedate', `${YEAR}-12-31`)
      .order('performancedate', { ascending: true }),
  ]) as any;

  const schedules: RecapSchedule[] = ((schedulesRaw ?? []) as any[]).map(s => ({
    id: s.id,
    title: s.title,
    date: String(s.performancedate).slice(0, 10),
    venue: s.venue,
    city: s.city ?? null,
    posterUrl: s.posterurl ?? null,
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
