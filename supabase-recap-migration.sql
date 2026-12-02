-- ============================================
-- 연말 결산(포토카드) 대비 마이그레이션
-- 1) schedules.is_public    : false면 사이트(캘린더·공연 페이지·검색·통계·곡 공연 기록)에 노출하지 않음
--                             (방송 녹화·라디오 등). 연말 결산 체크 목록에는 노출됨.
-- 2) schedules.ticket_price : 공연별 기본 티켓 가격(원). 결산에서 기본값으로 채워지고 각자 수정 가능.
-- 3) schedules.is_overseas  : 해외 공연 → 포토카드 '플래티넘' 등급
-- 4) schedules.is_major     : 굵직한 페스티벌·국가 행사·시상식 → 포토카드 '레어' 등급
-- 5) schedule_types 에 '라디오' 추가 (방청은 기존 '방송 녹화' 사용)
-- 6) 공연 날짜 UNIQUE 제약 제거 : 같은 날 여러 일정 등록 가능하게
-- ============================================

ALTER TABLE schedules ADD COLUMN IF NOT EXISTS is_public    BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS ticket_price INTEGER CHECK (ticket_price IS NULL OR ticket_price >= 0);
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS is_overseas  BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS is_major     BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_schedules_public_date ON schedules(is_public, performancedate DESC);

INSERT INTO schedule_types (type_name, icon) VALUES
  ('라디오', '📻')
ON CONFLICT (type_name) DO NOTHING;

-- performancedate UNIQUE 제약이 남아 있으면 제거 (이름이 달라도 찾아서 제거)
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY (con.conkey)
    WHERE rel.relname = 'schedules'
      AND con.contype = 'u'
      AND array_length(con.conkey, 1) = 1
      AND att.attname = 'performancedate'
  LOOP
    EXECUTE format('ALTER TABLE schedules DROP CONSTRAINT %I', c.conname);
    RAISE NOTICE 'dropped constraint %', c.conname;
  END LOOP;
END $$;

-- (선택) 기존 '방송 녹화' 타입 일정을 사이트에서 숨기려면 아래 주석을 풀고 실행
-- UPDATE schedules SET is_public = FALSE
-- WHERE schedule_type_id IN (SELECT id FROM schedule_types WHERE type_name IN ('방송 녹화', '라디오'));

-- 확인용: 현재 공연 종류 목록 (카드 테두리 색은 이 type_name 기준)
SELECT id, type_name, icon FROM schedule_types ORDER BY id;
