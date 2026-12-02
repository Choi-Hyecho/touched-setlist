-- ============================================
-- 연말결산 카드 표기 점검 (2026)
-- 1) 장소에 영문이 섞인 일정 → 결산에서 한글로 바꿔야 할 공연장 확인용
--    (자주 쓰는 곳은 코드에서 자동 변환: 무신사 개러지, 티켓링크 라이브 아레나, 킨텍스 N홀,
--     YES24 라이브홀, 올림픽홀, 롤링홀, 블루스퀘어, KT&G 상상마당 / 해외 공연은 그대로)
-- 2) 카드 이름 바(한 줄)에 쓰일 짧은 이름: aliases 첫 항목 → 제목의 [ ] 안 내용 → 제목
-- ============================================

-- 1) 영문이 들어간 장소 목록
SELECT DISTINCT venue
FROM schedules
WHERE performancedate BETWEEN '2026-01-01' AND '2026-12-31'
  AND is_overseas = FALSE
  AND venue ~ '[A-Za-z]'
ORDER BY venue;

-- 2) 제목이 긴데 aliases가 비어 있는 일정 (카드에서 말줄임될 수 있음)
SELECT id, performancedate, title, aliases
FROM schedules
WHERE performancedate BETWEEN '2026-01-01' AND '2026-12-31'
  AND length(title) > 14
ORDER BY performancedate;

-- 짧은 이름 넣기 예시 (aliases가 text 컬럼일 때 / text[] 컬럼이면 ARRAY['...'])
-- UPDATE schedules SET aliases = 'B.에 관한 고찰 2' WHERE id = '...';
