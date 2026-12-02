-- ============================================
-- 2026 공홈 스케줄 반영 — 2) 적용
-- 이 파일 전체를 그대로 실행하세요 (Ctrl+A → Run). 마지막에 2026년 전체 일정이 나와요.
--   · 기존 공연과 같은 날짜: 해외/레어 표시만 업데이트 (제목·세트리스트 유지)
--   · 같은 날짜에 공연이 없음: 새로 추가
--   · 방송/라디오: 사이트 비공개(is_public = false)로 추가, 이미 있으면 건너뜀
-- 여러 번 실행해도 중복으로 들어가지 않아요.
-- ============================================

DROP TABLE IF EXISTS import_2026_official;
CREATE TEMP TABLE import_2026_official (
  performancedate DATE NOT NULL,
  kind            TEXT NOT NULL,     -- performance | broadcast
  type_name       TEXT NOT NULL,     -- schedule_types.type_name
  title           TEXT NOT NULL,
  titleeng        TEXT,
  venue           TEXT NOT NULL,
  city            TEXT,
  remarks         TEXT,              -- 공연 상세 페이지에 "비고"로 공개 표시됨 (내부 메모는 제외함)
  is_overseas     BOOLEAN NOT NULL DEFAULT FALSE,
  is_major        BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO import_2026_official
  (performancedate, kind, type_name, title, titleeng, venue, city, remarks, is_overseas, is_major)
VALUES
  ('2026-01-10', 'performance', '단독 콘서트', '터치드(TOUCHED) 단독 콘서트 ''HIGHLIGHT Ⅳ''', 'TOUCHED Solo Concert ''HIGHLIGHT Ⅳ''', '티켓링크 라이브 아레나', '서울', '1일차', FALSE, FALSE),
  ('2026-01-11', 'performance', '단독 콘서트', '터치드(TOUCHED) 단독 콘서트 ''HIGHLIGHT Ⅳ''', 'TOUCHED Solo Concert ''HIGHLIGHT Ⅳ''', '티켓링크 라이브 아레나', '서울', '2일차', FALSE, FALSE),
  ('2026-02-01', 'performance', '페스티벌', '2026 FIRST MUSIC STATION', '2026 FIRST MUSIC STATION', 'KINTEX', '고양', NULL, FALSE, FALSE),
  ('2026-02-08', 'performance', '특별 공연', 'MPMG WEEK 2026 - 리미티드 에디션 ''BACK TO 2019''', 'MPMG WEEK 2026 - Limited Edition ''BACK TO 2019''', 'SPACE BRICK', NULL, '승1빈·채도현만 출연', FALSE, FALSE),
  ('2026-02-10', 'performance', '특별 공연', 'MPMG WEEK 2026 - 리미티드 에디션 ''B.에 관한 고찰 2''', 'MPMG WEEK 2026 - Limited Edition ''B.에 관한 고찰 2''', 'LOUNGE M.', NULL, '존비킴 단독', FALSE, FALSE),
  ('2026-02-12', 'performance', '특별 공연', 'MPMG WEEK 2026 - 리미티드 에디션 ''엠피엠집 집들이''', 'MPMG WEEK 2026 - Limited Edition ''MPM House Warming''', 'SPACE BRICK', NULL, '윤민 단독', FALSE, FALSE),
  ('2026-02-20', 'performance', '페스티벌', '2026 경록절 로큰롤다이너마이트 with 29CM STAGE', '2026 Gyeongrokjeol Rock''n''Roll Dynamite with 29CM STAGE', '무신사 개러지', '서울', NULL, FALSE, FALSE),
  ('2026-02-28', 'performance', '페스티벌', 'EMERGE FEST 2026', 'EMERGE FEST 2026', '대만 타이중 아우퐁산 스포츠 공원', 'Taichung', NULL, TRUE, FALSE),
  ('2026-03-21', 'broadcast', '방송 녹화', '불후의 명곡 - 故 김광석 30주기 추모 특집', 'Immortal Songs - Kim Kwang-seok 30th Memorial Special', 'KBS', NULL, '방영일 기준', FALSE, FALSE),
  ('2026-03-22', 'performance', '페스티벌', 'THEGLOW2026', 'THEGLOW2026', 'KINTEX', '고양', NULL, FALSE, FALSE),
  ('2026-03-27', 'performance', '페스티벌', 'CJ문화재단 20주년 기념 라이브클럽데이', 'CJ Cultural Foundation 20th Anniversary Live Club Day', '무신사 개러지', '서울', '터치드 공연 22시 시작', FALSE, FALSE),
  ('2026-04-03', 'performance', '특별 공연', 'KIA TIGERS OPENING SERIES', 'KIA TIGERS OPENING SERIES', '광주-기아 챔피언스필드', '광주', 'KIA 홈 개막전', FALSE, FALSE),
  ('2026-04-12', 'performance', '페스티벌', '2026 LOVESOME – 조선미술관', '2026 LOVESOME', '연세대학교 노천극장', '서울', NULL, FALSE, FALSE),
  ('2026-04-19', 'performance', '페스티벌', 'GREENCAMP FESTIVAL 2026', 'GREENCAMP FESTIVAL 2026', '지산 포레스트 리조트', '이천', NULL, FALSE, FALSE),
  ('2026-05-02', 'performance', '페스티벌', 'KBS 2026 한강 대학가요제', 'KBS 2026 Hangang University Song Festival', '잠원한강공원 다목적운동장', '서울', NULL, FALSE, TRUE),
  ('2026-05-28', 'performance', '페스티벌', '연세대학교 개교 제141주년 무악대동제', 'Yonsei University 141st Anniversary Muak Festival', '연세대학교 노천극장', '서울', NULL, FALSE, FALSE),
  ('2026-05-30', 'performance', '페스티벌', 'Beautiful Mint Life 2026', 'Beautiful Mint Life 2026', '문화비축기지', '서울', NULL, FALSE, TRUE),
  ('2026-06-07', 'performance', '페스티벌', '2026 Weverse Con Festival', '2026 Weverse Con Festival', '올림픽공원 (KSPO DOME / 88잔디마당)', '서울', NULL, FALSE, TRUE),
  ('2026-06-13', 'performance', '콜라보레이션', 'TOUCHED X DRAGON PONY : MINTPAPER 20th SPECIAL LIVE', 'TOUCHED X DRAGON PONY : MINTPAPER 20th SPECIAL LIVE', '올림픽공원 올림픽홀', '서울', NULL, FALSE, FALSE),
  ('2026-07-10', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '1주차 1일', FALSE, FALSE),
  ('2026-07-11', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '1주차 2일', FALSE, FALSE),
  ('2026-07-12', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '1주차 3일', FALSE, FALSE),
  ('2026-07-16', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '2주차 1일', FALSE, FALSE),
  ('2026-07-17', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '2주차 2일', FALSE, FALSE),
  ('2026-07-18', 'performance', '단독 콘서트', '터치드(TOUCHED) ACOUSTIC CONCERT ''at HOME''', 'TOUCHED ACOUSTIC CONCERT ''at HOME''', '마포아트센터 아트홀맥', '서울', '2주차 3일', FALSE, FALSE),
  ('2026-08-02', 'performance', '페스티벌', '인천펜타포트 락 페스티벌 2026', 'INCHEON PENTAPORT ROCK FESTIVAL 2026', '송도 달빛축제공원', '인천', NULL, FALSE, TRUE),
  ('2026-08-22', 'performance', '페스티벌', '2026 CassCool Festival', '2026 CassCool Festival', '서울랜드', '과천', NULL, FALSE, FALSE),
  ('2026-09-12', 'performance', '페스티벌', '2026 이슬라이브 페스티벌', '2026 Iseul Live Festival', '송도 달빛축제공원', '인천', NULL, FALSE, FALSE),
  ('2026-09-26', 'performance', '페스티벌', 'KOREA SPOTLIGHT @MEXICO CITY 2026', 'KOREA SPOTLIGHT @MEXICO CITY 2026', 'Pepsi Center WTC', 'Mexico City', NULL, TRUE, FALSE),
  ('2026-10-03', 'performance', '페스티벌', '2026 부산국제록페스티벌', '2026 Busan International Rock Festival', '삼락생태공원', '부산', NULL, FALSE, TRUE),
  ('2026-10-04', 'performance', '특별 공연', 'MINT FESTA vol.87', 'MINT FESTA vol.87', 'KT&G 상상마당 라이브홀', '서울', NULL, FALSE, FALSE),
  ('2026-10-09', 'performance', '페스티벌', '2026 GHOST FESTIVAL', '2026 GHOST FESTIVAL', '임진각 평화누리', '파주', NULL, FALSE, FALSE),
  ('2026-10-17', 'performance', '페스티벌', 'Grand Mint Festival 2026', 'Grand Mint Festival 2026', '올림픽공원', '서울', NULL, FALSE, TRUE),
  ('2026-10-19', 'broadcast', '라디오', '오마이걸 효정의 볼륨을 높여요', 'KBS Cool FM Volume Up', 'KBS', NULL, NULL, FALSE, FALSE),
  ('2026-10-21', 'broadcast', '라디오', '배철수의 음악캠프', 'Bae Chul-soo''s Music Camp', 'MBC', NULL, NULL, FALSE, FALSE),
  ('2026-10-24', 'performance', '페스티벌', 'K-LIVE FESTIVAL <BAND:AGE> IN HANOI', 'K-LIVE FESTIVAL <BAND:AGE> IN HANOI', 'Hanoi Outdoor Stage', 'Hanoi', NULL, TRUE, FALSE),
  ('2026-10-30', 'performance', '페스티벌', '넾페스타', 'NEP FESTA', '미정', NULL, NULL, FALSE, FALSE),
  ('2026-10-31', 'performance', '페스티벌', '2026 세종보헤미안뮤직페스티벌', '2026 Sejong Bohemian Music Festival', '세종중앙공원 도시축제마당', '세종', NULL, FALSE, FALSE),
  ('2026-11-03', 'broadcast', '라디오', '두시탈출컬투쇼', 'Cultwo Show', 'SBS', NULL, NULL, FALSE, FALSE),
  ('2026-11-05', 'broadcast', '라디오', '오마이걸 효정의 볼륨을 높여요', 'KBS Cool FM Volume Up', 'KBS', NULL, '채도현 단독 출연', FALSE, FALSE),
  ('2026-11-06', 'broadcast', '방송 녹화', 'JTBC 비긴어게인', 'JTBC Begin Again', 'JTBC', NULL, NULL, FALSE, FALSE),
  ('2026-11-08', 'broadcast', '방송 녹화', '2026 KGMA', '2026 KGMA', '고척스카이돔', '서울', NULL, FALSE, TRUE),
  ('2026-11-08', 'broadcast', '라디오', '박명수의 라디오쇼', 'Park Myung-soo''s Radio Show', 'KBS', NULL, NULL, FALSE, FALSE),
  ('2026-11-13', 'performance', '특별 공연', '여전히 소란스럽게 vol.3 노브레인', 'Still Noisy vol.3 with No Brain', '무신사 개러지', '서울', NULL, FALSE, FALSE),
  ('2026-11-14', 'performance', '페스티벌', '2026 한수원뮤직페스티벌', '2026 KHNP Music Festival', '경주예술의전당 화랑홀', '경주', NULL, FALSE, FALSE),
  ('2026-11-18', 'performance', '특별 공연', 'DIVE Thru #6 터치드의 틀다', 'DIVE Thru #6 TOUCHED', '현대카드 언더스테이지', '서울', NULL, FALSE, FALSE),
  ('2026-11-19', 'broadcast', '라디오', '경인방송 박현준의 라디오가가', 'iFM Park Hyun-jun''s Radio Gaga', '경인방송', NULL, NULL, FALSE, FALSE),
  ('2026-12-05', 'performance', '특별 공연', '2026 청춘사운드 콘서트', '2026 Youth Sound Concert', '대덕문화전당 드림홀', '대전', NULL, FALSE, FALSE),
  ('2026-12-19', 'performance', '특별 공연', '토요콘서트 밴드특집', 'Saturday Concert Band Special', '성산아트홀 대극장', '창원', NULL, FALSE, FALSE),
  ('2026-12-20', 'performance', '페스티벌', '2026 히어로 락 페스티벌-인천', '2026 Hero Rock Festival Incheon', '송도컨벤시아', '인천', NULL, FALSE, FALSE),
  ('2026-12-31', 'performance', '페스티벌', 'COUNTDOWN FANTASY 2026-2027', 'COUNTDOWN FANTASY 2026-2027', 'KINTEX HALL 7·8', '고양', NULL, FALSE, TRUE);

BEGIN;

-- 2-1) 기존 공연과 매칭된 건: 해외/레어 표시만 반영 (제목·세트리스트는 그대로)
UPDATE schedules s
SET is_overseas = o.is_overseas,
    is_major    = o.is_major,
    updated_at  = CURRENT_TIMESTAMP
FROM import_2026_official o
WHERE o.kind = 'performance'
  AND s.performancedate = o.performancedate
  AND s.is_public = TRUE;

-- 2-2) 같은 날짜에 공개 일정이 없는 공연 → 새로 추가
INSERT INTO schedules (title, titleeng, performancedate, venue, city, remarks, schedule_type_id, is_public, is_overseas, is_major)
SELECT o.title, o.titleeng, o.performancedate, o.venue, o.city, o.remarks, st.id, TRUE, o.is_overseas, o.is_major
FROM import_2026_official o
JOIN schedule_types st ON st.type_name = o.type_name
WHERE o.kind = 'performance'
  AND NOT EXISTS (
    SELECT 1 FROM schedules s WHERE s.performancedate = o.performancedate AND s.is_public = TRUE
  );

-- 2-3) 방송/라디오 → 사이트 비공개로 추가 (같은 날짜·같은 제목이 이미 있으면 건너뜀)
INSERT INTO schedules (title, titleeng, performancedate, venue, city, remarks, schedule_type_id, is_public, is_overseas, is_major)
SELECT o.title, o.titleeng, o.performancedate, o.venue, o.city, o.remarks, st.id, FALSE, o.is_overseas, o.is_major
FROM import_2026_official o
JOIN schedule_types st ON st.type_name = o.type_name
WHERE o.kind = 'broadcast'
  AND NOT EXISTS (
    SELECT 1 FROM schedules s WHERE s.performancedate = o.performancedate AND s.title = o.title
  );

COMMIT;

-- 결과 확인: 2026년 전체 일정
SELECT s.performancedate, st.type_name, s.title, s.is_public, s.is_overseas, s.is_major
FROM schedules s
LEFT JOIN schedule_types st ON st.id = s.schedule_type_id
WHERE s.performancedate BETWEEN '2026-01-01' AND '2026-12-31'
ORDER BY s.performancedate, s.title;