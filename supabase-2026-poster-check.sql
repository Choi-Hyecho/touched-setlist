-- ============================================
-- 2026 일정 중 포스터(posterurl)가 비어 있는 일정 확인
-- 결산 포토카드에 포스터가 안 나오는 일정 = 아래 목록
-- (같은 제목의 다른 날짜에 포스터가 있으면 결산에서는 자동으로 빌려 씀)
-- ============================================
SELECT s.id, s.performancedate, s.title, st.type_name, s.is_public,
       CASE WHEN s.posterurl IS NULL OR s.posterurl = '' THEN '❌ 없음' ELSE '✅' END AS poster
FROM schedules s
LEFT JOIN schedule_types st ON st.id = s.schedule_type_id
WHERE s.performancedate BETWEEN '2026-01-01' AND '2026-12-31'
ORDER BY (s.posterurl IS NULL OR s.posterurl = '') DESC, s.performancedate;

-- 포스터 채우기 예시 (id와 주소를 바꿔서 실행)
-- UPDATE schedules SET posterurl = 'https://...' WHERE id = '...';
