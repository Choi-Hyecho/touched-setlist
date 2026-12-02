-- ============================================
-- 2026 곡별 라이브 횟수 (칭호 기준 정하기용 — 조회만, 데이터는 안 바뀜)
-- 셋리스트가 입력된 일정 기준
-- ============================================

-- ① 요약: 셋리스트 있는 일정 수 / 올해 나온 서로 다른 곡 수
SELECT COUNT(DISTINCT sl.schedule_id) AS 셋리스트_있는_일정,
       COUNT(DISTINCT sl.song_id)     AS 올해_나온_곡_수
FROM setlists sl
JOIN schedules s ON s.id = sl.schedule_id
WHERE s.performancedate BETWEEN '2026-01-01' AND '2026-12-31';

-- ② 곡별 횟수 (적게 나온 순) — 위쪽 1~2회 곡이 레어곡 후보, 아래쪽이 매번 하는 곡
SELECT so.title                          AS 곡,
       COUNT(DISTINCT sl.schedule_id)    AS 나온_일정_수,
       ROUND(100.0 * COUNT(DISTINCT sl.schedule_id) / (
         SELECT COUNT(DISTINCT sl2.schedule_id) FROM setlists sl2
         JOIN schedules s2 ON s2.id = sl2.schedule_id
         WHERE s2.performancedate BETWEEN '2026-01-01' AND '2026-12-31'
       ))                                AS 비율_퍼센트,
       STRING_AGG(DISTINCT TO_CHAR(s.performancedate, 'MM-DD') || ' ' || s.title, ' / ') AS 나온_일정
FROM setlists sl
JOIN schedules s ON s.id = sl.schedule_id
JOIN songs so ON so.id = sl.song_id
WHERE s.performancedate BETWEEN '2026-01-01' AND '2026-12-31'
GROUP BY so.title
ORDER BY 나온_일정_수, so.title;
