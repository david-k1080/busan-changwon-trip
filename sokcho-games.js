/* ============================================================
   2027 속초 겨울 가족 여행 플래너 — 미니 게임 & 가족 체스 대결
   - Per-stop mini games: 맞춤 퀴즈 / 시간 멈추기 / 가위바위보
   - Family Chess Duel: full legal 8x8 chess, 20-level AI (4 tiers), 2P family mode
   ============================================================ */
(function () {
  'use strict';

  var GAME_KEY = 'sokcho27_games_v1';
  // Original <script src> of this file, captured while it is executing (used to
  // locate the same-origin Stockfish Web Worker next to this script).
  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // ------------------------------------------------------------
  // Persistent data (timer best, RPS stats, chess records, prefs)
  // ------------------------------------------------------------
  function defaultData() {
    return {
      timer: {},
      rps: {
        '보성': { w: 0, d: 0, l: 0, streak: 0, best: 0 },
        '아라': { w: 0, d: 0, l: 0, streak: 0, best: 0 },
        '온유': { w: 0, d: 0, l: 0, streak: 0, best: 0 }
      },
      rpsWho: '온유',
      chess: {
        ai: { w: 0, d: 0, l: 0 },
        family: { '보성': 0, '아라': 0, '온유': 0, draw: 0 },
        prefs: { mode: 'ai', aiLevel: 3, playerColor: 'w', white: '보성', black: '아라', flipTurn: false }
      }
    };
  }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }
  function normalizeRps(r) {
    r = r && typeof r === 'object' ? r : {};
    return { w: num(r.w), d: num(r.d), l: num(r.l), streak: num(r.streak), best: num(r.best) };
  }
  function loadData() {
    var d = defaultData();
    try {
      var raw = safeGet(GAME_KEY);
      if (!raw) return d;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return d;
      if (o.timer && typeof o.timer === 'object') {
        ['3', '5'].forEach(function (k) {
          var t = o.timer[k];
          if (t && typeof t === 'object' && typeof t.err === 'number' && isFinite(t.err)) {
            d.timer[k] = { err: Math.abs(t.err), time: num(t.time) };
          }
        });
      }
      if (o.rps && typeof o.rps === 'object') {
        ['보성', '아라', '온유'].forEach(function (who) { d.rps[who] = normalizeRps(o.rps[who]); });
      }
      if (o.rpsWho === '보성' || o.rpsWho === '아라' || o.rpsWho === '온유') d.rpsWho = o.rpsWho;
      if (o.chess && typeof o.chess === 'object') {
        if (o.chess.ai && typeof o.chess.ai === 'object') {
          d.chess.ai = { w: num(o.chess.ai.w), d: num(o.chess.ai.d), l: num(o.chess.ai.l) };
        }
        if (o.chess.family && typeof o.chess.family === 'object') {
          ['보성', '아라', '온유', 'draw'].forEach(function (k) { d.chess.family[k] = num(o.chess.family[k]); });
        }
        if (o.chess.prefs && typeof o.chess.prefs === 'object') {
          var p = o.chess.prefs;
          var pr = d.chess.prefs;
          if (p.mode === 'ai' || p.mode === '2p') pr.mode = p.mode;
          if (typeof p.aiLevel === 'number') pr.aiLevel = clamp(Math.round(p.aiLevel), 1, 20);
          if (p.playerColor === 'w' || p.playerColor === 'b') pr.playerColor = p.playerColor;
          if (['보성', '아라', '온유'].indexOf(p.white) >= 0) pr.white = p.white;
          if (['보성', '아라', '온유'].indexOf(p.black) >= 0) pr.black = p.black;
          if (pr.white === pr.black) pr.black = pr.white === '아라' ? '보성' : '아라';
          pr.flipTurn = !!p.flipTurn;
        }
      }
    } catch (e) { /* corrupted or unavailable storage -> defaults */ }
    return d;
  }
  var data = loadData();
  function saveData() { safeSet(GAME_KEY, JSON.stringify(data)); }

  // ------------------------------------------------------------
  // Quiz banks (2-3 accurate questions per stop, based on planner facts)
  // Correct answer is always options[0]; options are shuffled at runtime.
  // ------------------------------------------------------------
  function Q(q, o, a, e) { return { q: q, o: o, a: a, e: e }; }
  var QUIZ_BANKS = [
    { keys: ['속초중앙시장'], qs: [
      Q('속초중앙시장 대표 먹거리로 알맞지 않은 것은?', ['설악케이블카', '닭강정', '오징어순대', '씨앗호떡'], 0, '설악케이블카는 3일차 설악동 코스! 중앙시장에서는 닭강정·오징어순대·씨앗호떡이 대표 먹거리예요.'),
      Q('속초중앙시장이 있는 곳은?', ['속초시 중앙로 147 일대', '속초시 청호동 바닷가', '속초시 노학동 설악산 입구', '속초시 영랑동 해변'], 0, '중앙로 147 일대! 1일차 14:00 점심 코스로 잡아 둔 곳이에요.'),
      Q('겨울에 속초중앙시장을 점심 코스로 넣은 가장 큰 이유는?', ['실내 시장이라 추위를 피하며 구경하고 먹을 수 있어서', '여름에만 문을 열어서', '밤에만 영업해서', '주차장이 없어서'], 0, '겨울엔 실내 시장 안이 따뜻하고 구경거리가 많아요!')
    ] },
    { keys: ['카센'], qs: [
      Q('카센은 속초중앙시장 옆 건물 몇 층에 있을까요?', ['2층 다다미방', '1층 편의점 옆', '3층 옥상', '지하 1층'], 0, '2층 다다미방! 시장 구경 끝에 앉아서 쉬기 좋아요.'),
      Q('카센에서 먹는 대표 디저트는?', ['홋카이도 스타일 우유 아이스크림', '딸기 생크림 케이크', '단팥빵', '씨앗호떡'], 0, '홋카이도 스타일 우유 아이스크림 한 그릇!'),
      Q('카센의 위치는?', ['속초중앙시장 바로 옆', '설악산 케이블카 앞', '청호동 갯배 선착장', '속초해수욕장 남문'], 0, '중앙시장 바로 옆이라 점심 먹고 들르기 딱 좋아요.')
    ] },
    { keys: ['승진호'], qs: [
      Q('승진호 홍게 무한리필 3인(성인 2 + 초등 1) 요금은?', ['99,000원', '88,000원', '111,000원', '75,000원'], 0, '성인 37,000원×2 + 초등 25,000원 = 99,000원!'),
      Q('승진호 홍게 무한리필 제한 시간은?', ['100분', '60분', '120분', '제한 없음'], 0, '100분 제한! 12:00에 시작하면 13:40까지 여유 있게 먹어요.'),
      Q('승진호 웨이팅이 있을 때 줄 서는 방법은?', ['캐치테이블로 웨이팅 등록', '전화 예약만 가능', '현장에서만 3시간 대기', '예약은 불가능'], 0, '캐치테이블! 11:40~11:50쯤 도착해 이름을 올려두면 돼요.'),
      Q('승진호 홍게 고정 점심 시간은?', ['12:00', '11:00', '13:00', '14:00'], 0, '1/8(금) 12:00 고정!')
    ] },
    { keys: ['아바이', '갯배'], qs: [
      Q('아바이마을 갯배는 어떻게 움직일까요?', ['손으로 줄을 당겨서', '모터로 자동으로', '노를 저어서', '돛을 펼쳐서'], 0, '손으로 줄을 당겨 건너는 속초 명물 갯배예요!'),
      Q('갯배 편도 요금(대인/초등)은?', ['대인 500원 / 초등 300원', '대인 1,000원 / 초등 500원', '대인 2,000원 / 초등 1,000원', '무료'], 0, '대인 500원, 초등 300원! 3인 왕복 2,600원이에요.'),
      Q('갯배는 어떤 결제 수단만 쓸 수 있을까요?', ['신용카드 전용', '현금만 가능', '교통카드만 가능', '상품권만 가능'], 0, '신용카드 전용! 현금·교통카드가 아니라 카드 꼭 챙기세요.'),
      Q('갯배는 겨울(11~4월)에 몇 시부터 몇 시까지 운행할까요?', ['05:30~22:30', '09:00~18:00', '10:00~20:00', '24시간 운행'], 0, '11~4월 05:30~22:30 운행!')
    ] },
    { keys: ['설악케이블카', '권금성', '설악동'], qs: [
      Q('설악케이블카 왕복 요금(대인/초등)은?', ['대인 16,000원 / 초등 12,000원', '대인 12,000원 / 초등 6,000원', '대인 20,000원 / 초등 15,000원', '대인 8,000원 / 초등 5,000원'], 0, '대인 16,000원 / 초등 12,000원 · 3인 44,000원!'),
      Q('설악케이블카 캐빈 안의 난방은?', ['난방이 없다', '항상 25도로 따뜻하다', '바닥 난방이 있다', '온풍기가 있다'], 0, '캐빈 내 난방 없음 → 핫팩·방한 필수!'),
      Q('설악케이블카는 미리 예약할 수 있을까요?', ['사전예약 불가 · 현장 발권', '네이버 예약만 가능', '전화 예약 가능', '한 달 전부터 예약 가능'], 0, '사전예약 불가! 현장에서 발권하고, 기상 통제 여부를 당일 아침 확인하세요.'),
      Q('설악케이블카를 타고 오르는 곳은?', ['권금성', '울산바위 정상', '청초호', '속초아이'], 0, '권금성 설경을 보러 가는 케이블카예요.')
    ] },
    { keys: ['감자옹심이'], qs: [
      Q('동명동 감자옹심이 영업시간은?', ['월~토 10:00~15:00 (일 휴무)', '매일 09:00~21:00', '화~일 17:00~23:00', '월~금 07:00~19:00'], 0, '점심 장사만! 월~토 10:00~15:00, 일요일 휴무예요.'),
      Q('감자옹심이 한 그릇 가격은?', ['11,000원', '9,000원', '13,000원', '7,000원'], 0, '감자옹심이 11,000원 · 감자옹심이칼국수 10,000원 · 감자전 9,000원!'),
      Q('3인 추천 조합(감자옹심이 3그릇 + 감자전 1)의 총액은?', ['42,000원', '39,000원', '45,000원', '36,000원'], 0, '11,000×3 + 9,000 = 42,000원!'),
      Q('동명동 감자옹심이의 전통은 몇 년 됐을까요?', ['1999년부터 28년 전통', '2005년부터 21년 전통', '1985년부터 40년 전통', '2020년부터 6년 전통'], 0, '1999년에 문을 열어 28년 전통 · 2025.12 모범음식점이에요!')
    ] },
    { keys: ['빛의 바다'], qs: [
      Q('동절기(11~2월) 빛의 바다는 언제 상영할까요?', ['금·토 19:00 / 20:00', '매일 19:00', '토·일 20:00 / 21:00', '월·화 18:00'], 0, '동절기엔 금·토 19:00, 20:00만 상영! 그래서 1/8(금) 저녁이 기회예요.'),
      Q('빛의 바다 입장료는?', ['무료', '성인 5,000원', '3인 10,000원', '성인 10,000원'], 0, '무료 대형 미디어아트예요!'),
      Q('빛의 바다가 펼쳐지는 크기는?', ['가로 70m × 세로 15m', '가로 30m × 세로 10m', '가로 100m × 세로 20m', '가로 50m × 세로 5m'], 0, '가로 70m × 세로 15m 대형 미디어아트, 1·2부 합쳐 40분이에요.'),
      Q('빛의 바다가 상영되는 장소는?', ['속초해수욕장 남문 모래사장', '청초호 수변 무대', '속초중앙시장 광장', '설악동 케이블카 앞'], 0, '속초해수욕장 남문 모래사장(속초시 해오름로 190)!')
    ] },
    { keys: ['속초아이'], qs: [
      Q('속초아이 대관람차 3인 요금(대인 2 + 초등 1)은?', ['30,000원', '24,000원', '36,000원', '18,000원'], 0, '대인 12,000×2 + 초등 6,000 = 30,000원!'),
      Q('속초아이는 어디에 있을까요?', ['청초호변', '속초해수욕장', '설악산 입구', '속초중앙시장'], 0, '청초호변에 있어요! 호텔에서 가깝고 온풍기도 가동해요.'),
      Q('속초아이 대관람차의 초등 요금은?', ['6,000원', '12,000원', '9,000원', '4,000원'], 0, '대인 12,000원 / 초등 6,000원!')
    ] },
    { keys: ['척산온천', '척산족욕'], qs: [
      Q('12~1월 겨울에 휴장하는 곳은?', ['척산족욕공원', '척산온천휴양촌', '르컬렉티브 속초중앙', '국립산악박물관'], 0, '척산족욕공원은 12~1월 겨울 휴장! 대신 실내 척산온천휴양촌을 이용해요.'),
      Q('척산온천휴양촌 실내 사우나 대인 요금은?', ['11,000원', '8,000원', '15,000원', '6,000원'], 0, '대인 11,000원! (초등 요금은 현장 확인)'),
      Q('척산온천이 있는 동네는?', ['노학동', '청호동', '교동', '동명동'], 0, '노학동 척산온천! 설악동에서 차로 가까워 귀가 길에 들르기 좋아요.')
    ] },
    { keys: ['코에오'], qs: [
      Q('코에오는 어느 동네에 있을까요?', ['교동', '청호동', '노학동', '동명동'], 0, '교동에 있어요! 숙소와 가까운 로스터리 카페예요.'),
      Q('코에오의 시그니처는?', ['유키와 푸딩', '소금빵과 커피', '감자전', '홍게라면'], 0, '시그니처 유키와 푸딩! (영업시간은 현장 확인)'),
      Q('코에오 로스터리는 어디 출신일까요?', ['이태원·성수 출신', '부산 해운대 출신', '제주 애월 출신', '강릉 안목 출신'], 0, '이태원·성수 출신 로스터리예요!')
    ] },
    { keys: ['청초수물회'], qs: [
      Q('청초수물회의 대표 메뉴는?', ['물회 · 전복죽 · 오징어순대', '홍게 무한리필', '감자옹심이', '짚불구이 우대갈비'], 0, '시원한 물회, 전복죽, 오징어순대! 홍게 뒤 저녁으로 딱이에요.'),
      Q('청초수물회 속초본점 주소는?', ['속초시 엑스포로 12-36', '속초시 중앙로 147', '속초시 번영로105번길 30', '속초시 청호해안길 97'], 0, '엑스포로 12-36!'),
      Q('청초수물회를 홍게 다음 저녁으로 고른 이유는?', ['뜨끈한 홍게 뒤 시원한 물회가 잘 어울려서', '물회가 따뜻한 국물이라서', '홍게집과 같은 건물이라서', '저녁엔 다른 식당이 다 문을 닫아서'], 0, '홍게 뒤엔 시원한 물회가 딱! 이라고 플래너 메모에 적어 뒀죠.')
    ] },
    { keys: ['뮤지엄엑스'], qs: [
      Q('뮤지엄엑스는 몇 층 규모일까요?', ['4층', '2층', '1층', '5층'], 0, '4층 규모 AI·VR 미디어아트 공간이에요.'),
      Q('뮤지엄엑스 미끄럼틀을 타려면 키가 몇 cm 이상이어야 할까요?', ['130cm 이상', '100cm 이상', '150cm 이상', '키 제한 없음'], 0, '키 130cm 이상! 온유가 탈 수 있는지 현장에서 확인해 보세요.'),
      Q('뮤지엄엑스에서 즐길 수 있는 것은?', ['AI·VR 미디어아트', '실내 사우나', '대관람차', '케이블카'], 0, '실내 AI·VR 미디어아트! 추위·눈을 피해 놀기 좋아요.')
    ] },
    { keys: ['국립산악박물관'], qs: [
      Q('국립산악박물관 입장료는?', ['무료', '성인 3,000원', '초등 2,000원', '성인 5,000원'], 0, '무료예요!'),
      Q('국립산악박물관에서 체험할 수 있는 것은?', ['3m 암벽체험 · 고산체험실', '미끄럼틀 · VR', '사우나 · 족욕', '대관람차'], 0, '3m 암벽체험과 고산체험실 — 에너지 넘치는 온유에게 추천!'),
      Q('국립산악박물관이 있는 동네는?', ['노학동', '교동', '청호동', '동명동'], 0, '속초시 노학동에 있어요.')
    ] },
    { keys: ['설악젤라또'], qs: [
      Q('설악젤라또는 감자옹심이에서 걸어서 몇 분 거리일까요?', ['도보 1분', '차로 5분', '도보 15분', '도보 30분'], 0, '같은 길(번영로105번길) 바로 옆, 도보 1분!'),
      Q('설악젤라또 추천 맛은?', ['초당옥수수 · 메밀리조', '바닐라 빈 · 초코', '홍게 · 물회', '단호박 · 고구마'], 0, '초당옥수수·메밀리조 젤라또! (아침 영업 여부는 현장에서 확인)'),
      Q('설악젤라또 주소는?', ['번영로105번길 13', '중앙로 147', '엑스포로 12-36', '청호해안길 97'], 0, '속초시 번영로105번길 13!')
    ] },
    { keys: ['도천'], qs: [
      Q('도천 짚불구이 대표 메뉴는?', ['우대갈비 · 숙성 삼겹살 짚불구이', '물회 · 전복죽', '감자옹심이', '홍게 무한리필'], 0, '우대갈비와 숙성 삼겹살을 짚불로 구워요!'),
      Q('도천 짚불구이 영업시간은?', ['12:00~23:00', '10:00~15:00', '17:00~22:00', '09:00~18:00'], 0, '12:00~23:00! 네이버 예약도 가능해요.'),
      Q('도천 짚불구이 본점 주소는?', ['속초시 청초호반로 60', '속초시 중앙로 147', '속초시 설악금강대교로 105-1', '속초시 해오름로 190'], 0, '청초호반로 60! 청초호변 산책 동선이에요.')
    ] },
    { keys: ['해수욕장', '밤바다'], qs: [
      Q('빛의 바다가 열리는 속초해수욕장 남문 모래사장 주소는?', ['속초시 해오름로 190', '속초시 중앙로 147', '속초시 청초호반로 60', '속초시 번영로105번길 30'], 0, '해오름로 190! 주차는 공영주차장(유료)을 이용해요.'),
      Q('밤바다 산책은 몇 분을 넘기지 않는 게 좋을까요?', ['30분', '2시간', '1시간', '제한 없음'], 0, '체감 온도가 낮으니 30분을 넘기지 않기!'),
      Q('밤바다 산책 때 챙겨야 할 필수템은?', ['핫팩 · 목도리', '수영복', '선글라스', '샌들'], 0, '바닷바람이 차니 핫팩·목도리 필수!')
    ] },
    { keys: ['르컬렉티브', '체스터톤스', '호텔 체크인', '호텔 체크아웃', '체크아웃', '호텔 휴식', '기상 · 짐'], qs: [
      Q('르컬렉티브 속초중앙 체크인 시간은?', ['15:00', '11:00', '12:00', '17:00'], 0, '체크인 15:00 · 체크아웃 11:00!'),
      Q('르컬렉티브 속초중앙 2박 합계 금액은?', ['135,972원', '112,000원', '150,000원', '99,000원'], 0, '1박차 57,222원 + 2박차 78,750원 = 135,972원 (1박 평균 67,986원)!'),
      Q('르컬렉티브 속초중앙이 있는 건물은?', ['체스터톤스 속초 건물', '속초아이 타워', '청초호 호텔', '아바이마을 상가'], 0, '교동 1024-1, 체스터톤스 속초 건물이에요!'),
      Q('2박차 객실 타입은?', ['룸온리', '객실 업그레이드 제공', '풀보드', '패밀리 스위트'], 0, '1박차는 [객실 업그레이드 제공], 2박차는 [룸온리]! 연박 요청 완료 상태예요.')
    ] },
    { keys: ['서울 출발', '서울양양고속도로'], qs: [
      Q('서울에서 속초까지 거리는 약 몇 km일까요?', ['약 190km', '약 90km', '약 320km', '약 500km'], 0, '약 190km, 2시간 20분 정도 걸려요!'),
      Q('서울에서 속초로 갈 때 이용하는 고속도로는?', ['서울양양고속도로', '경부고속도로', '서해안고속도로', '중부내륙고속도로'], 0, '서울양양고속도로를 타고 1/7(목) 11:00 출발!'),
      Q('1일차 서울 출발 시각은?', ['11:00', '09:00', '13:00', '15:00'], 0, '1/7(목) 11:00 출발! 온유 겨울방학 첫 여행이에요.')
    ] },
    { keys: ['귀가'], qs: [
      Q('3일차 서울 귀가 출발 시간은?', ['15:00', '11:00', '13:00', '17:30'], 0, '15:00 출발 → 17:20~17:40 서울 도착 예상!'),
      Q('3일차 서울 도착 예상 시각은?', ['17:20~17:40', '15:00~15:30', '19:00~20:00', '16:00~16:10'], 0, '약 190km · 2시간 20분 → 17:20~17:40 도착 예상!'),
      Q('귀가길에 정체가 있을 수 있는 방향은?', ['인제·홍천 방향', '부산·대구 방향', '강릉·동해 방향', '춘천·가평 방향'], 0, '인제·홍천 방향 토요일 오후 정체 가능 — 출발 전 교통 확인!')
    ] },
    { keys: ['칠성조선소'], qs: [
      Q('칠성조선소의 대표 간식은?', ['소금빵', '홍게라면', '닭강정', '감자전'], 0, '청초호변 소금빵! 저녁 산책 겸 포장하기 좋아요.'),
      Q('칠성조선소가 있는 곳은?', ['청초호변', '속초해수욕장', '설악동', '아바이마을'], 0, '청초호변에 있어요!'),
      Q('칠성조선소를 1일차 저녁 일정에 넣은 이유는?', ['청초호 야경 산책 겸 소금빵을 포장해 오려고', '아침 조식만 팔아서', '물회를 먹으려고', '대관람차를 타려고'], 0, '청초호 야경 산책 겸 소금빵 포장! 피곤하면 바로 숙소 복귀예요.')
    ] },
    { keys: ['셜터', 'SHLTR'], qs: [
      Q('카페 셜터의 위치는?', ['속초시 청호동 청호해안길 97', '속초시 교동', '속초시 노학동', '속초시 동명동'], 0, '청호동 청호해안길 97 · 바다 카페예요!'),
      Q('카페 셜터 영업시간은?', ['10:00~22:00', '08:00~18:00', '11:00~20:00', '09:00~15:00'], 0, '10:00~22:00! 갯배 후 승진호 전 워밍업 코스예요.'),
      Q('카페 셜터의 평점은?', ['★4.6', '★3.8', '★5.0', '★4.1'], 0, '★4.6 · 바다 보며 몸 녹이기 좋은 카페예요.')
    ] },
    { keys: ['원강희'], qs: [
      Q('원강희제과점의 대표 빵은?', ['쫄식빵 · 기둥빵', '소금빵 · 베이글', '단팥빵 · 호떡', '감자송편 · 젤라또'], 0, '쫄식빵 8,000원 · 기둥빵 10,000원!'),
      Q('원강희제과점 영업일은?', ['금~월 (화·수·목 휴무)', '매일 영업', '월~금 영업', '주말만 영업'], 0, '금~월 06:00~소진 · 화·수·목 휴무! 1/8(금)에 열려요.'),
      Q('원강희제과점 1인 구매 제한은?', ['3박스', '1박스', '5박스', '제한 없음'], 0, '1인 3박스 제한 · 무료 커피도 있어요!')
    ] },
    { keys: ['히응'], qs: [
      Q('히응커피 영업일은?', ['금~일 (수·목 휴무)', '월~금 영업', '매일 영업', '화~토 영업'], 0, '금~일 11:00~18:00 · 수·목 휴무! 1/7(목)은 쉬고 1/8(금)에 열려요.'),
      Q('히응커피의 평점은?', ['★4.6', '★5.0', '★4.2', '★3.9'], 0, '★4.6 · 소금빵·샌드위치로 유명해요.'),
      Q('히응커피는 어느 동에 있을까요?', ['교동', '청호동', '노학동', '동명동'], 0, '교동 945-4에 있어요!')
    ] },
    { keys: ['방앗간'], qs: [
      Q('방앗간베이글 영업일은?', ['목~일 10:00~19:00 (화·수 휴무)', '월~금 08:00~18:00', '매일 09:00~20:00', '주말만 12:00~18:00'], 0, '목~일 10:00~19:00 · 화·수 휴무 → 여행 기간 내내 열려요!'),
      Q('방앗간베이글의 평점은?', ['★5.0', '★4.5', '★4.8', '★4.2'], 0, '★5.0 · 중앙시장 옆 수복로187번길 3!'),
      Q('방앗간베이글은 어디에 있을까요?', ['속초중앙시장 바로 옆', '설악산 입구', '속초해수욕장 앞', '청초호변'], 0, '중앙시장 옆 수복로187번길 3에 있어요!')
    ] },
    { keys: ['옥수수소금빵'], qs: [
      Q('속초옥수수소금빵 영업시간은?', ['매일 09:00~19:00', '월~토 10:00~15:00', '금~일 11:00~18:00', '화~일 17:00~23:00'], 0, '매일 09:00~19:00! 주소는 수복로187번길 1(중앙시장 입구).'),
      Q('속초옥수수소금빵이 있는 곳은?', ['중앙시장 입구', '청호동 갯배 앞', '노학동 설악산 입구', '동명동 감자옹심이 옆'], 0, '중앙시장 입구 수복로187번길 1이에요!'),
      Q('속초옥수수소금빵의 대표 메뉴는?', ['옥수수소금빵 · 아이스크림', '쫄식빵 · 기둥빵', '베이글 · 크림치즈', '소금빵 · 샌드위치'], 0, '옥수수소금빵과 아이스크림이 시그니처예요!')
    ] },
    { keys: ['사잇베이커리'], qs: [
      Q('사잇베이커리의 대표 메뉴는?', ['즉석 그릴드치즈 샌드위치', '쫄식빵', '옥수수소금빵', '베이글'], 0, '즉석 그릴드치즈 샌드위치!'),
      Q('사잇베이커리는 어느 동에 있을까요?', ['교동', '청호동', '노학동', '동명동'], 0, '속초시 교동에 있어요! (영업시간 현장 확인)'),
      Q('사잇베이커리를 일정에 담을 때 추천된 시간대는?', ['2일차 오후 15:30~16:20', '1일차 오전 09:00', '3일차 새벽 05:00', '1일차 밤 23:00'], 0, '2일차 오후 코스로 담아두기 좋아요!')
    ] },
    { keys: ['카페너래'], qs: [
      Q('카페너래의 자랑은?', ['울산바위 설경이 보이는 통창', '바다가 보이는 루프탑', '미끄럼틀이 있는 4층', '사우나 시설'], 0, '울산바위 설경이 보이는 통창이 자랑이에요!'),
      Q('카페너래의 시그니처 음료는?', ['옥수수라테', '핫초코', '유키', '감자라테'], 0, '옥수수라테가 인기예요!'),
      Q('카페너래는 어느 동에 있을까요?', ['노학동', '교동', '청호동', '동명동'], 0, '속초시 노학동에 있어요!')
    ] },
    { keys: ['과자의성'], qs: [
      Q('과자의성에서 할 수 있는 체험은?', ['베이킹 체험', 'VR 미디어아트', '암벽체험', '사우나'], 0, '온유랑 달콤한 시간을 보내기 좋은 베이킹 체험이에요!'),
      Q('과자의성을 일정에 담을 때 추천된 날짜는?', ['2일차', '1일차', '3일차', '여행 후'], 0, '2일차 코스로 담아두면 좋아요! (예약·요금 현장 확인)'),
      Q('과자의성의 분류는?', ['체험', '식당', '카페', '디저트'], 0, '핫플 보관함의 체험 카테고리에 들어 있어요!')
    ] },
    { keys: ['88생선구이'], qs: [
      Q('88생선구이 모듬정식 가격은?', ['20,000원', '15,000원', '25,000원', '30,000원'], 0, '모듬정식 20,000원!'),
      Q('88생선구이 브레이크 타임은?', ['15:00~16:30', '14:00~15:00', '16:00~17:30', '브레이크 없음'], 0, '15:00~16:30 브레이크 타임이에요!'),
      Q('88생선구이는 어느 일차 대안 식당으로 적혀 있을까요?', ['2일차 저녁 대안', '1일차 점심', '3일차 아침', '3일차 저녁'], 0, '2일차 저녁 청초수물회의 대안으로 적혀 있어요!')
    ] },
    { keys: ['상남자'], qs: [
      Q('상남자스테이크 엑스포점의 파스타 가격은?', ['8,900원~', '12,000원~', '15,000원~', '6,000원~'], 0, '온유 취향 파스타 8,900원~!'),
      Q('상남자스테이크가 2일차 저녁 대안으로 추천된 이유는?', ['온유 취향 파스타가 있어서', '물회가 싫어서', '24시간 영업이라서', '무료라서'], 0, '온유가 좋아할 파스타 메뉴가 있는 곳이에요!'),
      Q('상남자스테이크는 어느 지점일까요?', ['엑스포점', '중앙시장점', '청호점', '설악점'], 0, '엑스포점이에요!')
    ] },
    { keys: ['얼라이브'], qs: [
      Q('얼라이브 하트 & 다이내믹 메이즈 액션패키지 가격은?', ['18,000원', '12,000원', '25,000원', '9,000원'], 0, '액션패키지 18,000원!'),
      Q('얼라이브 하트 & 다이내믹 메이즈가 있는 동은?', ['노학동', '교동', '청호동', '동명동'], 0, '속초시 노학동에 있어요!'),
      Q('얼라이브 하트 & 다이내믹 메이즈는 언제 추천되나요?', ['뮤지엄엑스 대신 시간이 남으면', '아침 식사로', '3일차 귀가 후', '척산온천 대신'], 0, '뮤지엄엑스 대신 시간이 남으면 가볼 만한 곳이에요!')
    ] },
    { keys: ['시립박물관'], qs: [
      Q('속초시립박물관 겨울 입장 마감 시간은?', ['16:00', '17:00', '18:00', '15:00'], 0, '겨울 입장 마감 16:00, 17:00 종료!'),
      Q('속초시립박물관은 몇 시에 문을 닫을까요?', ['17:00', '18:00', '20:00', '16:00'], 0, '17:00 종료예요!'),
      Q('속초시립박물관을 늦게 가면 생기는 일은?', ['입장 마감 시간이 지나 못 들어간다', '야간 개장을 한다', '무료 입장이 된다', '사우나를 무료로 준다'], 0, '오후 늦게 가면 못 들어가니 주의하세요!')
    ] }
  ];

  var GENERAL_QUIZ = [
    Q('이번 속초 겨울 가족 여행 날짜는?', ['1/7(목)~1/9(토) · 2박 3일', '1/1(금)~1/3(일) · 2박 3일', '1/10(일)~1/12(화) · 2박 3일', '2/7(일)~2/9(화) · 2박 3일'], 0, '2027년 1월 7일(목)~9일(토) 2박 3일 여행이에요!'),
    Q('이번 여행의 숙소 이름은?', ['르컬렉티브 속초중앙', '체스터톤스 속초', '속초아이 호텔', '설악 파크호텔'], 0, '교동 1024-1 · 르컬렉티브 속초중앙이에요!'),
    Q('속초가 속한 곳은?', ['강원특별자치도 속초시', '강원특별자치도 강릉시', '경상북도 포항시', '충청남도 태안군'], 0, '강원특별자치도 속초시!'),
    Q('속초 앞바다는 어느 바다일까요?', ['동해', '서해', '남해', '황해'], 0, '속초는 동해안 도시예요!'),
    Q('속초 근처의 유명한 국립공원 산은?', ['설악산', '지리산', '한라산', '태백산'], 0, '설악산 국립공원! 3일차에 설악케이블카를 타요.'),
    Q('설악산의 유명한 바위 봉우리 이름은?', ['울산바위', '독도바위', '코끼리바위', '촛대바위'], 0, '울산바위는 설악산의 대표 바위 봉우리예요!'),
    Q('속초해수욕장에서 열리는 겨울 미디어아트 이름은?', ['빛의 바다', '빛의 호수', '겨울 바다 불꽃', '설악 레이저쇼'], 0, '빛의 바다, 속초! 동절기 금·토 19:00/20:00 상영이에요.'),
    Q('속초 명물로, 손으로 줄을 당겨 건너는 배는?', ['갯배', '나룻배', '유람선', '돛단배'], 0, '아바이마을 갯배! 편도 대인 500원 · 초등 300원이에요.'),
    Q('청초호변에 있는 대관람차 이름은?', ['속초아이', '설악아이', '동해아이', '청초아이'], 0, '속초아이 대관람차! 대인 12,000원 / 초등 6,000원이에요.'),
    Q('감자옹심이는 무엇으로 만드는 음식일까요?', ['감자', '쌀', '도토리', '메밀'], 0, '감자를 갈아서 빚은 강원도 향토 음식이에요!'),
    Q('속초의 지역번호는?', ['033', '031', '032', '051'], 0, '강원도 지역번호는 033이에요!'),
    Q('이번 속초 여행을 함께 하는 가족은?', ['보성 · 아라 · 온유', '보성 · 성모 · 은수', '보성 · 아라 · 성모', '아라 · 온유 · 은수'], 0, '보성 · 아라 · 온유 3인 가족 여행이에요!'),
    Q('1/8(금) 12:00 고정 점심 식당은?', ['승진호 홍게 무한리필', '청초수물회', '도천 짚불구이', '감자옹심이'], 0, '승진호 홍게 무한리필 · 100분 · 3인 99,000원!'),
    Q('3일차 아침 10:00에 먹는 아점 메뉴는?', ['감자옹심이', '홍게 무한리필', '물회', '짚불구이'], 0, '동명동 감자옹심이 아점! 월~토 10:00~15:00이에요.'),
    Q('겨울 속초 여행 필수템으로 플래너가 강조하는 것은?', ['핫팩', '수영복', '샌들', '선풍기'], 0, '핫팩·장갑·목도리·모자! 설악케이블카와 빛의 바다에 필수예요.'),
    Q('서울에서 속초까지는 약 몇 km일까요?', ['약 190km', '약 90km', '약 290km', '약 450km'], 0, '약 190km · 2시간 20분 정도 걸려요!')
  ];

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function hashStr(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h * 31) + s.charCodeAt(i)) | 0; }
    return Math.abs(h);
  }
  function prepareQuestion(raw) {
    var correctText = raw.o[raw.a];
    var opts = raw.o.slice();
    shuffle(opts);
    return { q: raw.q, options: opts, correct: opts.indexOf(correctText), exp: raw.e };
  }
  function pickQuizQuestions(stopId, title, place) {
    var text = (title + ' ' + (place || '')).replace(/\s+/g, ' ');
    var bank = null;
    for (var i = 0; i < QUIZ_BANKS.length; i++) {
      var ks = QUIZ_BANKS[i].keys;
      for (var k = 0; k < ks.length; k++) {
        if (text.indexOf(ks[k]) >= 0) { bank = QUIZ_BANKS[i]; break; }
      }
      if (bank) break;
    }
    var src = bank ? bank.qs.slice() : null;
    if (!src) {
      src = [];
      var start = hashStr(String(stopId || '') + '|' + title) % GENERAL_QUIZ.length;
      for (var n = 0; n < 3; n++) src.push(GENERAL_QUIZ[(start + n) % GENERAL_QUIZ.length]);
    }
    shuffle(src);
    return src.slice(0, 3).map(prepareQuestion);
  }

  // ------------------------------------------------------------
  // Mini-game modal (Quiz / Time Stop / RPS)
  // ------------------------------------------------------------
  var gm = {
    open: false,
    stopId: '',
    title: '',
    place: '',
    tab: 'quiz',
    quiz: null,
    timer: { target: '3', phase: 'idle', startAt: 0, interval: null, result: null },
    rps: { who: data.rpsWho || '온유', animating: false, interval: null, pMove: '', cMove: '', result: '' }
  };

  function $id(id) { return document.getElementById(id); }

  function openGameModal(stopId, title, place) {
    gm.stopId = stopId || '';
    gm.title = title || '일정';
    gm.place = place || '';
    gm.open = true;
    var t = $id('gmStopTitle'); if (t) t.textContent = gm.title;
    var s = $id('gmStopSub'); if (s) s.textContent = gm.place ? ('📍 ' + gm.place) : '';
    // reset quiz for this stop
    gm.quiz = { qs: pickQuizQuestions(gm.stopId, gm.title, gm.place), idx: 0, score: 0, picked: -1, done: false };
    // reset timer
    stopTimerInterval();
    gm.timer.phase = 'idle'; gm.timer.result = null; gm.timer.startAt = 0;
    // reset rps round display
    cancelRpsAnim();
    gm.rps.result = ''; gm.rps.pMove = ''; gm.rps.cMove = '';
    switchGmTab('quiz', true);
    var modal = $id('gameModal');
    if (modal) modal.classList.add('open');
  }
  function closeGameModal() {
    gm.open = false;
    stopTimerInterval();
    gm.timer.phase = 'idle'; gm.timer.result = null;
    cancelRpsAnim();
    var modal = $id('gameModal');
    if (modal) modal.classList.remove('open');
  }
  function switchGmTab(tab, skipReset) {
    if (['quiz', 'timer', 'rps'].indexOf(tab) < 0) tab = 'quiz';
    gm.tab = tab;
    if (!skipReset) {
      if (tab !== 'timer') { stopTimerInterval(); if (gm.timer.phase === 'running') { gm.timer.phase = 'idle'; gm.timer.result = null; } }
      if (tab !== 'rps') cancelRpsAnim();
    }
    document.querySelectorAll('[data-gm-tab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-gm-tab') === tab);
    });
    var pq = $id('gmPanelQuiz'), pt = $id('gmPanelTimer'), pr = $id('gmPanelRps');
    if (pq) pq.style.display = tab === 'quiz' ? '' : 'none';
    if (pt) pt.style.display = tab === 'timer' ? '' : 'none';
    if (pr) pr.style.display = tab === 'rps' ? '' : 'none';
    if (tab === 'quiz') renderQuiz();
    else if (tab === 'timer') renderTimer(false);
    else renderRps();
  }

  // ----- Quiz -----
  function renderQuiz() {
    var panel = $id('gmPanelQuiz'); if (!panel) return;
    var qz = gm.quiz;
    if (!qz || !qz.qs || !qz.qs.length) { panel.innerHTML = '<div class="gm-empty">퀴즈를 불러오지 못했어요.</div>'; return; }
    if (qz.done) {
      var total = qz.qs.length;
      var emoji = qz.score === total ? '🏆' : (qz.score >= 2 ? '🎉' : (qz.score === 1 ? '💪' : '🌱'));
      var title = qz.score === total ? '만점! 속초 퀴즈 마스터!' : (qz.score >= 2 ? '굿! 아주 잘했어요!' : (qz.score === 1 ? '한 문제 더 풀면 완벽!' : '다시 한 번 도전해 볼까요?'));
      panel.innerHTML =
        '<div class="gm-result">' +
          '<div class="gm-result-emoji">' + emoji + '</div>' +
          '<div class="gm-result-title">' + qz.score + ' / ' + total + ' 정답!</div>' +
          '<div class="gm-result-sub">' + title + '</div>' +
        '</div>' +
        '<button class="gm-next" type="button" data-gm-quiz="restart">🔄 다시 풀기</button>';
      return;
    }
    var cur = qz.qs[qz.idx];
    var tags = ['A', 'B', 'C', 'D'];
    var optsHtml = cur.options.map(function (o, i) {
      var cls = 'gm-opt';
      if (qz.picked >= 0) {
        if (i === cur.correct) cls += ' correct';
        else if (i === qz.picked) cls += ' wrong';
        else cls += ' dim';
      }
      return '<button type="button" class="' + cls + '" data-gm-ans="' + i + '" ' + (qz.picked >= 0 ? 'disabled' : '') + '>' +
        '<span class="gm-opt-tag">' + tags[i] + '</span><span>' + escapeHtml(o) + '</span></button>';
    }).join('');
    var expHtml = '';
    if (qz.picked >= 0) {
      var ok = qz.picked === cur.correct;
      expHtml = '<div class="gm-exp">' +
        (ok ? '<b class="ok">✅ 정답!</b> ' : '<b class="no">❌ 아쉬워요!</b> 정답은 <b>' + escapeHtml(cur.options[cur.correct]) + '</b>. ') +
        escapeHtml(cur.exp) + '</div>' +
        '<button class="gm-next" type="button" data-gm-quiz="next">' + (qz.idx + 1 >= qz.qs.length ? '결과 보기 🏁' : '다음 문제 →') + '</button>';
    }
    panel.innerHTML =
      '<div class="gm-quiz-top">' +
        '<span class="gm-progress">문제 ' + (qz.idx + 1) + ' / ' + qz.qs.length + '</span>' +
        '<span class="gm-score">맞힌 개수 ' + qz.score + '</span>' +
      '</div>' +
      '<div class="gm-q">' + escapeHtml(cur.q) + '</div>' +
      '<div class="gm-opts">' + optsHtml + '</div>' + expHtml;
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ----- Time Stop -----
  function stopTimerInterval() {
    if (gm.timer.interval) { clearInterval(gm.timer.interval); gm.timer.interval = null; }
  }
  function renderTimer(isNewBest) {
    var panel = $id('gmPanelTimer'); if (!panel) return;
    var t = gm.timer;
    var targetSec = Number(t.target);
    var best = data.timer[String(t.target)];
    var bestHtml = best
      ? ('🏅 최고 기록 · ' + targetSec.toFixed(2) + '초 도전 → 실제 ' + best.time.toFixed(2) + '초 (오차 ±' + best.err.toFixed(2) + '초)')
      : '🏅 최고 기록이 아직 없어요 — 첫 도전!';
    var targetsHtml =
      '<div class="tm-targets">' +
        '<button type="button" class="tm-pick ' + (t.target === '3' ? 'active' : '') + '" data-tm-target="3">3.00초 도전</button>' +
        '<button type="button" class="tm-pick ' + (t.target === '5' ? 'active' : '') + '" data-tm-target="5">5.00초 도전</button>' +
      '</div>';
    if (t.phase === 'running') {
      panel.innerHTML = targetsHtml +
        '<div class="tm-display" id="tmDisplay">0.00초</div>' +
        '<div class="tm-hint" id="tmHint">잠시 후 시계가 숨겨져요! ' + targetSec.toFixed(2) + '초다 싶을 때 STOP!</div>' +
        '<button type="button" class="tm-btn stop" data-tm-act="stop">🛑 STOP!</button>' +
        '<div class="tm-best">' + bestHtml + '</div>';
      return;
    }
    if (t.phase === 'done' && t.result) {
      var r = t.result;
      var sign = r.diff >= 0 ? '+' : '-';
      panel.innerHTML = targetsHtml +
        '<div class="tm-display">' + r.el.toFixed(2) + '초</div>' +
        '<div class="tm-result-box">' +
          '<div class="tm-rank ' + r.cls + '">' + r.rank + '</div>' +
          '<div class="tm-detail">목표 ' + targetSec.toFixed(2) + '초 · 실제 ' + r.el.toFixed(2) + '초<br>오차 <b>' + sign + Math.abs(r.diff).toFixed(2) + '초</b> (정확히 ±0.00초면 전설!)</div>' +
          (isNewBest ? '<div class="tm-newbest">✨ 새 최고 기록!</div>' : '') +
        '</div>' +
        '<button type="button" class="tm-btn again" style="margin-top:10px;" data-tm-act="start">🔄 다시 도전</button>' +
        '<div class="tm-best">' + bestHtml + '</div>';
      return;
    }
    panel.innerHTML = targetsHtml +
      '<div class="tm-display">' + targetSec.toFixed(2) + '초</div>' +
      '<div class="tm-hint">▶ 시작을 누르면 시계가 잠깐 보이다 숨겨져요.<br>정확히 ' + targetSec.toFixed(2) + '초가 됐다 싶을 때 🛑 STOP!</div>' +
      '<button type="button" class="tm-btn" data-tm-act="start">▶ 시작</button>' +
      '<div class="tm-best">' + bestHtml + '</div>';
  }
  function timerStart() {
    var t = gm.timer;
    if (t.phase === 'running') return;
    stopTimerInterval();
    t.phase = 'running'; t.result = null; t.startAt = (window.performance && performance.now) ? performance.now() : Date.now();
    renderTimer(false);
    t.interval = setInterval(function () {
      if (t.phase !== 'running') return;
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      var el = (now - t.startAt) / 1000;
      var disp = $id('tmDisplay');
      var hint = $id('tmHint');
      if (!disp) return;
      if (el < 0.75) {
        disp.classList.remove('hidden-phase');
        disp.textContent = el.toFixed(2) + '초';
      } else {
        disp.classList.add('hidden-phase');
        disp.textContent = '🙈';
        if (hint) hint.textContent = '지금이 ' + Number(t.target).toFixed(2) + '초다 싶을 때 STOP!';
      }
    }, 30);
  }
  function timerStop() {
    var t = gm.timer;
    if (t.phase !== 'running') return;
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var el = (now - t.startAt) / 1000;
    stopTimerInterval();
    t.phase = 'done';
    var targetSec = Number(t.target);
    var diff = el - targetSec;
    var err = Math.abs(diff);
    var rank = '🐢 다시 도전!', cls = '';
    if (err <= 0.05) { rank = '🏆 전설의 스나이퍼'; cls = 'legend'; }
    else if (err <= 0.15) { rank = '⚡ 대박!'; cls = 'great'; }
    else if (err <= 0.35) { rank = '😆 아깝다!'; cls = 'close'; }
    else if (err <= 0.7) { rank = '😅 조금 아쉽지만 잘했어요'; cls = 'ok'; }
    t.result = { el: el, diff: diff, err: err, rank: rank, cls: cls };
    var key = String(t.target);
    var prevBest = data.timer[key];
    var isNewBest = false;
    if (!prevBest || err < prevBest.err) {
      data.timer[key] = { err: err, time: el };
      isNewBest = true;
      saveData();
    }
    renderTimer(isNewBest);
  }

  // ----- Rock Paper Scissors -----
  var RPS_HANDS = ['✊', '✌️', '✋'];
  var RPS_NAMES = { '✊': '바위', '✌️': '가위', '✋': '보' };
  function cancelRpsAnim() {
    if (gm.rps.interval) { clearInterval(gm.rps.interval); gm.rps.interval = null; }
    gm.rps.animating = false;
  }
  function rpsJudge(p, c) {
    if (p === c) return 'draw';
    if ((p === '✊' && c === '✌️') || (p === '✌️' && c === '✋') || (p === '✋' && c === '✊')) return 'win';
    return 'lose';
  }
  function renderRps() {
    var panel = $id('gmPanelRps'); if (!panel) return;
    var r = gm.rps;
    var rec = normalizeRps(data.rps[r.who]);
    var whoButtons = ['보성', '아라', '온유'].map(function (w) {
      return '<button type="button" class="rps-who-btn ' + (r.who === w ? 'active' : '') + '" data-rps-who="' + w + '">' + w + '</button>';
    }).join('');
    var myHand = r.pMove || '🙂';
    var compHand = r.cMove || '🤖';
    var resultText = '✊✌️✋ 하나를 골라 대결!';
    if (r.animating) resultText = '두구두구... 🤖';
    else if (r.result === 'win') resultText = '🎉 ' + r.who + ' 승리!';
    else if (r.result === 'draw') resultText = '🤝 무승부!';
    else if (r.result === 'lose') resultText = '😅 컴퓨터 승리!';
    var detail = '';
    if (!r.animating && r.result) {
      detail = '<div class="rps-best" style="margin-top:4px;">' + r.who + ' ' + RPS_NAMES[r.pMove] + ' vs 컴퓨터 ' + RPS_NAMES[r.cMove] + '</div>';
    }
    panel.innerHTML =
      '<div class="rps-who">' + whoButtons + '</div>' +
      '<div class="rps-arena">' +
        '<div><div class="rps-hand">' + myHand + '</div><div class="rps-name">' + r.who + '</div></div>' +
        '<div class="rps-vs">VS</div>' +
        '<div><div class="rps-hand" id="rpsCompHand">' + compHand + '</div><div class="rps-name">컴퓨터</div></div>' +
      '</div>' +
      '<div class="rps-result">' + resultText + '</div>' + detail +
      '<div class="rps-choices">' +
        '<button type="button" class="rps-choice" data-rps-move="✊" ' + (r.animating ? 'disabled' : '') + '>✊<span>바위</span></button>' +
        '<button type="button" class="rps-choice" data-rps-move="✌️" ' + (r.animating ? 'disabled' : '') + '>✌️<span>가위</span></button>' +
        '<button type="button" class="rps-choice" data-rps-move="✋" ' + (r.animating ? 'disabled' : '') + '>✋<span>보</span></button>' +
      '</div>' +
      '<div class="rps-stats">' +
        '<div class="rps-stat"><b>' + rec.w + '</b>승리</div>' +
        '<div class="rps-stat"><b>' + rec.d + '</b>무승부</div>' +
        '<div class="rps-stat"><b>' + rec.l + '</b>패배</div>' +
        '<div class="rps-stat"><b>' + rec.streak + '</b>연승</div>' +
      '</div>' +
      '<div class="rps-best">🔥 ' + r.who + ' 최고 ' + rec.best + '연승 기록</div>';
  }
  function rpsPick(who) {
    if (gm.rps.animating) return;
    if (['보성', '아라', '온유'].indexOf(who) < 0) return;
    gm.rps.who = who;
    data.rpsWho = who;
    saveData();
    gm.rps.pMove = ''; gm.rps.cMove = ''; gm.rps.result = '';
    renderRps();
  }
  function rpsChoose(pMove) {
    var r = gm.rps;
    if (r.animating) return;
    if (RPS_HANDS.indexOf(pMove) < 0) return;
    r.animating = true; r.pMove = pMove; r.cMove = ''; r.result = '';
    renderRps();
    var ticks = 0;
    r.interval = setInterval(function () {
      ticks++;
      var el = $id('rpsCompHand');
      if (el) {
        el.textContent = RPS_HANDS[ticks % 3];
        el.classList.remove('reveal');
        void el.offsetWidth;
        el.classList.add('reveal');
      }
      if (ticks >= 8) {
        clearInterval(r.interval); r.interval = null;
        var cMove = RPS_HANDS[Math.floor(Math.random() * 3)];
        r.cMove = cMove;
        var res = rpsJudge(pMove, cMove);
        r.result = res;
        var rec = data.rps[r.who] = normalizeRps(data.rps[r.who]);
        if (res === 'win') { rec.w++; rec.streak++; if (rec.streak > rec.best) rec.best = rec.streak; }
        else if (res === 'draw') { rec.d++; rec.streak = 0; }
        else { rec.l++; rec.streak = 0; }
        saveData();
        r.animating = false;
        renderRps();
      }
    }, 80);
  }

  // Bind mini-game modal events
  (function bindGameModal() {
    var modal = $id('gameModal');
    if (!modal) return;
    modal.addEventListener('click', function (e) {
      if (e.target === modal) { closeGameModal(); return; }
      var tabBtn = e.target.closest('[data-gm-tab]');
      if (tabBtn) { switchGmTab(tabBtn.getAttribute('data-gm-tab')); return; }
      if (e.target.closest('#gmClose')) { closeGameModal(); return; }
      // quiz
      var ans = e.target.closest('[data-gm-ans]');
      if (ans) {
        var qz = gm.quiz;
        if (!qz || qz.picked >= 0) return;
        var i = Number(ans.getAttribute('data-gm-ans'));
        var cur = qz.qs[qz.idx];
        if (!cur || isNaN(i)) return;
        qz.picked = i;
        if (i === cur.correct) qz.score++;
        renderQuiz();
        return;
      }
      var qAct = e.target.closest('[data-gm-quiz]');
      if (qAct) {
        var act = qAct.getAttribute('data-gm-quiz');
        var qz2 = gm.quiz; if (!qz2) return;
        if (act === 'next') {
          if (qz2.idx + 1 >= qz2.qs.length) { qz2.done = true; }
          else { qz2.idx++; qz2.picked = -1; }
          renderQuiz();
        } else if (act === 'restart') {
          gm.quiz = { qs: pickQuizQuestions(gm.stopId, gm.title, gm.place), idx: 0, score: 0, picked: -1, done: false };
          renderQuiz();
        }
        return;
      }
      // timer
      var tp = e.target.closest('[data-tm-target]');
      if (tp) {
        var tg = tp.getAttribute('data-tm-target');
        if (tg !== '3' && tg !== '5') return;
        if (gm.timer.phase === 'running') { stopTimerInterval(); }
        gm.timer.target = tg; gm.timer.phase = 'idle'; gm.timer.result = null;
        renderTimer(false);
        return;
      }
      var ta = e.target.closest('[data-tm-act]');
      if (ta) {
        var actT = ta.getAttribute('data-tm-act');
        if (actT === 'start') timerStart();
        else if (actT === 'stop') timerStop();
        return;
      }
      // rps
      var rw = e.target.closest('[data-rps-who]');
      if (rw) { rpsPick(rw.getAttribute('data-rps-who')); return; }
      var rm = e.target.closest('[data-rps-move]');
      if (rm) { rpsChoose(rm.getAttribute('data-rps-move')); return; }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && gm.open) closeGameModal();
    });
  })();

  // Open button delegate (timeline cards: 🎮 퀴즈·게임)
  document.addEventListener('click', function (e) {
    var gb = e.target.closest ? e.target.closest('[data-game]') : null;
    if (!gb) return;
    e.preventDefault();
    openGameModal(gb.getAttribute('data-game'), gb.getAttribute('data-game-title') || '', gb.getAttribute('data-game-place') || '');
  });

  // ============================================================
  // CHESS ENGINE — full legal 8x8 chess
  // Board index: 0 = a8 ... 63 = h1. Uppercase = white, lowercase = black.
  // ============================================================
  var FILES = 'abcdefgh';
  var VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  var KNIGHT_D = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  var KING_D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var BISHOP_D = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  var ROOK_D = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Piece-square tables (rank 8 at row 0 — matches board index for White)
  var PST = {
    P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
  };
  var _wpf = new Uint8Array(8);
  var _bpf = new Uint8Array(8);

  function rowOf(i) { return i >> 3; }
  function colOf(i) { return i & 7; }
  function idxRC(r, c) { return r * 8 + c; }
  function inBoard(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function sqName(i) { return FILES[i & 7] + (8 - (i >> 3)); }
  function pieceColor(p) { return p ? (p === p.toUpperCase() ? 'w' : 'b') : ''; }
  function mirrorSq(i) { return (7 - (i >> 3)) * 8 + (i & 7); }

  function initialState() {
    var board = new Array(64).fill('');
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (var c = 0; c < 8; c++) {
      board[c] = back[c];
      board[8 + c] = 'p';
      board[48 + c] = 'P';
      board[56 + c] = back[c].toUpperCase();
    }
    return { board: board, turn: 'w', castling: { wk: true, wq: true, bk: true, bq: true }, ep: -1, halfmove: 0, fullmove: 1 };
  }

  function parseFEN(fen) {
    var parts = String(fen || '').trim().split(/\s+/);
    var board = new Array(64).fill('');
    var rows = (parts[0] || '').split('/');
    for (var r = 0; r < 8 && r < rows.length; r++) {
      var c = 0;
      for (var k = 0; k < rows[r].length; k++) {
        var ch = rows[r][k];
        if (ch >= '1' && ch <= '8') { c += Number(ch); }
        else if (c < 8) { board[r * 8 + c] = ch; c++; }
      }
    }
    var cs = parts[2] || '-';
    var ep = -1;
    if (parts[3] && parts[3] !== '-') {
      var fc = FILES.indexOf(parts[3][0]);
      var rk = Number(parts[3][1]);
      if (fc >= 0 && rk >= 1 && rk <= 8) ep = (8 - rk) * 8 + fc;
    }
    return {
      board: board,
      turn: parts[1] === 'b' ? 'b' : 'w',
      castling: { wk: cs.indexOf('K') >= 0, wq: cs.indexOf('Q') >= 0, bk: cs.indexOf('k') >= 0, bq: cs.indexOf('q') >= 0 },
      ep: ep,
      halfmove: parts[4] ? Number(parts[4]) || 0 : 0,
      fullmove: parts[5] ? Number(parts[5]) || 1 : 1
    };
  }

  function findKing(board, color) {
    var k = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (board[i] === k) return i;
    return -1;
  }

  function isAttacked(board, sq, byColor) {
    var r = rowOf(sq), c = colOf(sq);
    // pawns
    var pr = byColor === 'w' ? r + 1 : r - 1;
    var pawn = byColor === 'w' ? 'P' : 'p';
    if (pr >= 0 && pr < 8) {
      if (c - 1 >= 0 && board[pr * 8 + c - 1] === pawn) return true;
      if (c + 1 < 8 && board[pr * 8 + c + 1] === pawn) return true;
    }
    // knights
    var kn = byColor === 'w' ? 'N' : 'n';
    for (var i = 0; i < KNIGHT_D.length; i++) {
      var nr = r + KNIGHT_D[i][0], nc = c + KNIGHT_D[i][1];
      if (inBoard(nr, nc) && board[nr * 8 + nc] === kn) return true;
    }
    // king
    var kg = byColor === 'w' ? 'K' : 'k';
    for (var j = 0; j < KING_D.length; j++) {
      var kr = r + KING_D[j][0], kc = c + KING_D[j][1];
      if (inBoard(kr, kc) && board[kr * 8 + kc] === kg) return true;
    }
    // rooks / queens
    var rq = byColor === 'w' ? 'R' : 'r';
    var qq = byColor === 'w' ? 'Q' : 'q';
    var bq = byColor === 'w' ? 'B' : 'b';
    for (var a = 0; a < ROOK_D.length; a++) {
      var rr = r + ROOK_D[a][0], cc = c + ROOK_D[a][1];
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        var p = board[rr * 8 + cc];
        if (p) { if (p === rq || p === qq) return true; break; }
        rr += ROOK_D[a][0]; cc += ROOK_D[a][1];
      }
    }
    // bishops / queens
    for (var b = 0; b < BISHOP_D.length; b++) {
      var br = r + BISHOP_D[b][0], bc = c + BISHOP_D[b][1];
      while (br >= 0 && br < 8 && bc >= 0 && bc < 8) {
        var p2 = board[br * 8 + bc];
        if (p2) { if (p2 === bq || p2 === qq) return true; break; }
        br += BISHOP_D[b][0]; bc += BISHOP_D[b][1];
      }
    }
    return false;
  }

  function isInCheck(st, color) {
    var ks = findKing(st.board, color);
    if (ks < 0) return false;
    return isAttacked(st.board, ks, color === 'w' ? 'b' : 'w');
  }

  function addPawnMove(out, from, to, piece, captured, capturedSq, ep, promo) {
    if (promo) {
      var promos = ['Q', 'R', 'B', 'N'];
      for (var i = 0; i < 4; i++) {
        out.push({ from: from, to: to, piece: piece, captured: captured, capturedSq: capturedSq, ep: ep, promo: piece === 'P' ? promos[i] : promos[i].toLowerCase(), castle: null, double: false });
      }
    } else {
      out.push({ from: from, to: to, piece: piece, captured: captured, capturedSq: capturedSq, ep: ep, promo: '', castle: null, double: false });
    }
  }

  function genPseudo(st) {
    var b = st.board;
    var us = st.turn;
    var out = [];
    for (var from = 0; from < 64; from++) {
      var p = b[from];
      if (!p) continue;
      var white = p === p.toUpperCase();
      if ((white ? 'w' : 'b') !== us) continue;
      var up = p.toUpperCase();
      var r = rowOf(from), c = colOf(from);
      if (up === 'P') {
        var dir = white ? -1 : 1;
        var promoRow = white ? 0 : 7;
        var r1 = r + dir;
        if (r1 >= 0 && r1 < 8) {
          var one = idxRC(r1, c);
          if (!b[one]) {
            if (r1 === promoRow) addPawnMove(out, from, one, p, '', -1, false, true);
            else out.push({ from: from, to: one, piece: p, captured: '', capturedSq: -1, ep: false, promo: '', castle: null, double: false });
            var startRow = white ? 6 : 1;
            if (r === startRow) {
              var two = idxRC(r + dir * 2, c);
              if (!b[two]) out.push({ from: from, to: two, piece: p, captured: '', capturedSq: -1, ep: false, promo: '', castle: null, double: true });
            }
          }
          for (var dc = -1; dc <= 1; dc += 2) {
            var nc = c + dc;
            if (nc < 0 || nc > 7) continue;
            var to = idxRC(r1, nc);
            var t = b[to];
            if (t && pieceColor(t) !== us) {
              if (r1 === promoRow) addPawnMove(out, from, to, p, t, to, false, true);
              else out.push({ from: from, to: to, piece: p, captured: t, capturedSq: to, ep: false, promo: '', castle: null, double: false });
            } else if (!t && to === st.ep) {
              var capSq = idxRC(r, nc);
              out.push({ from: from, to: to, piece: p, captured: b[capSq], capturedSq: capSq, ep: true, promo: '', castle: null, double: false });
            }
          }
        }
      } else if (up === 'N') {
        for (var n = 0; n < KNIGHT_D.length; n++) {
          var nr = r + KNIGHT_D[n][0], ncc = c + KNIGHT_D[n][1];
          if (!inBoard(nr, ncc)) continue;
          var nto = nr * 8 + ncc;
          var np = b[nto];
          if (!np || pieceColor(np) !== us) out.push({ from: from, to: nto, piece: p, captured: np || '', capturedSq: np ? nto : -1, ep: false, promo: '', castle: null, double: false });
        }
      } else if (up === 'K') {
        for (var k = 0; k < KING_D.length; k++) {
          var kr = r + KING_D[k][0], kc = c + KING_D[k][1];
          if (!inBoard(kr, kc)) continue;
          var kto = kr * 8 + kc;
          var kp = b[kto];
          if (!kp || pieceColor(kp) !== us) out.push({ from: from, to: kto, piece: p, captured: kp || '', capturedSq: kp ? kto : -1, ep: false, promo: '', castle: null, double: false });
        }
        // castling
        var opp = us === 'w' ? 'b' : 'w';
        if (us === 'w' && from === 60) {
          if (st.castling.wk && b[63] === 'R' && !b[61] && !b[62] && !isAttacked(b, 60, opp) && !isAttacked(b, 61, opp) && !isAttacked(b, 62, opp)) {
            out.push({ from: 60, to: 62, piece: 'K', captured: '', capturedSq: -1, ep: false, promo: '', castle: 'K', double: false });
          }
          if (st.castling.wq && b[56] === 'R' && !b[59] && !b[58] && !b[57] && !isAttacked(b, 60, opp) && !isAttacked(b, 59, opp) && !isAttacked(b, 58, opp)) {
            out.push({ from: 60, to: 58, piece: 'K', captured: '', capturedSq: -1, ep: false, promo: '', castle: 'Q', double: false });
          }
        } else if (us === 'b' && from === 4) {
          if (st.castling.bk && b[7] === 'r' && !b[5] && !b[6] && !isAttacked(b, 4, opp) && !isAttacked(b, 5, opp) && !isAttacked(b, 6, opp)) {
            out.push({ from: 4, to: 6, piece: 'k', captured: '', capturedSq: -1, ep: false, promo: '', castle: 'K', double: false });
          }
          if (st.castling.bq && b[0] === 'r' && !b[3] && !b[2] && !b[1] && !isAttacked(b, 4, opp) && !isAttacked(b, 3, opp) && !isAttacked(b, 2, opp)) {
            out.push({ from: 4, to: 2, piece: 'k', captured: '', capturedSq: -1, ep: false, promo: '', castle: 'Q', double: false });
          }
        }
      } else {
        var dirs = up === 'B' ? BISHOP_D : (up === 'R' ? ROOK_D : BISHOP_D.concat(ROOK_D));
        for (var d = 0; d < dirs.length; d++) {
          var sr = r + dirs[d][0], sc = c + dirs[d][1];
          while (sr >= 0 && sr < 8 && sc >= 0 && sc < 8) {
            var sto = sr * 8 + sc;
            var sp = b[sto];
            if (!sp) {
              out.push({ from: from, to: sto, piece: p, captured: '', capturedSq: -1, ep: false, promo: '', castle: null, double: false });
            } else {
              if (pieceColor(sp) !== us) out.push({ from: from, to: sto, piece: p, captured: sp, capturedSq: sto, ep: false, promo: '', castle: null, double: false });
              break;
            }
            sr += dirs[d][0]; sc += dirs[d][1];
          }
        }
      }
    }
    return out;
  }

  function makeMove(st, m) {
    var b = st.board;
    var color = pieceColor(m.piece);
    var opp = color === 'w' ? 'b' : 'w';
    var undo = {
      captured: m.captured,
      capturedSq: m.capturedSq,
      castling: { wk: st.castling.wk, wq: st.castling.wq, bk: st.castling.bk, bq: st.castling.bq },
      ep: st.ep,
      halfmove: st.halfmove,
      fullmove: st.fullmove,
      turn: st.turn
    };
    if (m.captured) {
      if (m.ep) b[m.capturedSq] = '';
      else b[m.to] = '';
    }
    b[m.from] = '';
    b[m.to] = m.promo || m.piece;
    if (m.castle === 'K') {
      if (color === 'w') { b[63] = ''; b[61] = 'R'; }
      else { b[7] = ''; b[5] = 'r'; }
    } else if (m.castle === 'Q') {
      if (color === 'w') { b[56] = ''; b[59] = 'R'; }
      else { b[0] = ''; b[3] = 'r'; }
    }
    var cst = st.castling;
    if (m.piece === 'K') { cst.wk = false; cst.wq = false; }
    if (m.piece === 'k') { cst.bk = false; cst.bq = false; }
    if (m.from === 63 || m.to === 63) cst.wk = false;
    if (m.from === 56 || m.to === 56) cst.wq = false;
    if (m.from === 7 || m.to === 7) cst.bk = false;
    if (m.from === 0 || m.to === 0) cst.bq = false;
    st.ep = -1;
    if (m.piece === 'P' || m.piece === 'p') {
      if (Math.abs(m.to - m.from) === 16) st.ep = (m.from + m.to) / 2;
    }
    st.halfmove = (m.piece === 'P' || m.piece === 'p' || m.captured) ? 0 : st.halfmove + 1;
    if (st.turn === 'b') st.fullmove++;
    st.turn = opp;
    return undo;
  }

  function undoMove(st, m, undo) {
    var b = st.board;
    var color = pieceColor(m.piece);
    b[m.to] = '';
    b[m.from] = m.piece;
    if (m.castle === 'K') {
      if (color === 'w') { b[61] = ''; b[63] = 'R'; }
      else { b[5] = ''; b[7] = 'r'; }
    } else if (m.castle === 'Q') {
      if (color === 'w') { b[59] = ''; b[56] = 'R'; }
      else { b[3] = ''; b[0] = 'r'; }
    }
    if (m.captured) {
      if (m.ep) b[m.capturedSq] = m.captured;
      else b[m.to] = m.captured;
    }
    st.castling = undo.castling;
    st.ep = undo.ep;
    st.halfmove = undo.halfmove;
    st.fullmove = undo.fullmove;
    st.turn = undo.turn;
  }

  function genLegal(st) {
    var pseudo = genPseudo(st);
    var us = st.turn;
    var opp = us === 'w' ? 'b' : 'w';
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      var undo = makeMove(st, m);
      var ks = findKing(st.board, us);
      if (ks < 0 || !isAttacked(st.board, ks, opp)) legal.push(m);
      undoMove(st, m, undo);
    }
    return legal;
  }

  function positionKey(st) {
    var b = st.board;
    var s = '';
    for (var i = 0; i < 64; i++) s += (b[i] || '.');
    return s + '|' + st.turn + '|' + (st.castling.wk ? 'K' : '') + (st.castling.wq ? 'Q' : '') + (st.castling.bk ? 'k' : '') + (st.castling.bq ? 'q' : '') + '|' + st.ep;
  }

  function insufficientMaterial(board) {
    var pieces = [];
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (p && p.toUpperCase() !== 'K') pieces.push({ p: p.toUpperCase(), i: i });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && (pieces[0].p === 'N' || pieces[0].p === 'B')) return true;
    if (pieces.length === 2 && pieces[0].p === 'B' && pieces[1].p === 'B') {
      var c1 = (rowOf(pieces[0].i) + colOf(pieces[0].i)) & 1;
      var c2 = (rowOf(pieces[1].i) + colOf(pieces[1].i)) & 1;
      if (c1 === c2) return true;
    }
    return false;
  }

  function toSAN(st, move, legalMoves) {
    var san;
    if (move.castle === 'K') san = 'O-O';
    else if (move.castle === 'Q') san = 'O-O-O';
    else {
      var p = move.piece.toUpperCase();
      if (p === 'P') {
        san = (move.captured ? FILES[colOf(move.from)] + 'x' : '') + sqName(move.to);
        if (move.promo) san += '=' + move.promo.toUpperCase();
      } else {
        var need = false, sameFile = false, sameRank = false;
        for (var i = 0; i < legalMoves.length; i++) {
          var o = legalMoves[i];
          if (o.from !== move.from && o.to === move.to && o.piece === move.piece) {
            need = true;
            if (colOf(o.from) === colOf(move.from)) sameFile = true;
            if (rowOf(o.from) === rowOf(move.from)) sameRank = true;
          }
        }
        var dis = '';
        if (need) {
          if (!sameFile) dis = FILES[colOf(move.from)];
          else if (!sameRank) dis = String(8 - rowOf(move.from));
          else dis = sqName(move.from);
        }
        san = p + dis + (move.captured ? 'x' : '') + sqName(move.to);
      }
    }
    var undo = makeMove(st, move);
    var opp = st.turn;
    var oppMoves = genLegal(st);
    var chk = isInCheck(st, opp);
    if (oppMoves.length === 0 && chk) san += '#';
    else if (chk) san += '+';
    undoMove(st, move, undo);
    return san;
  }

  // ----- Evaluation -----
  function pstVal(up, i, white) {
    var tbl = PST[up];
    return tbl[white ? i : mirrorSq(i)];
  }
  function evaluateWhite(st, cfg) {
    var b = st.board;
    var score = 0;
    var wB = 0, bB = 0;
    var wKing = -1, bKing = -1;
    _wpf[0] = _wpf[1] = _wpf[2] = _wpf[3] = _wpf[4] = _wpf[5] = _wpf[6] = _wpf[7] = 0;
    _bpf[0] = _bpf[1] = _bpf[2] = _bpf[3] = _bpf[4] = _bpf[5] = _bpf[6] = _bpf[7] = 0;
    for (var i = 0; i < 64; i++) {
      var p = b[i];
      if (!p) continue;
      var up = p.toUpperCase();
      var white = p === up;
      var v = VAL[up];
      if (cfg.pst) v += pstVal(up, i, white);
      if (white) {
        score += v;
        if (up === 'P') _wpf[i & 7]++;
        else if (up === 'B') wB++;
        else if (up === 'K') wKing = i;
      } else {
        score -= v;
        if (up === 'P') _bpf[i & 7]++;
        else if (up === 'B') bB++;
        else if (up === 'K') bKing = i;
      }
    }
    if (cfg.bishopPair) {
      if (wB >= 2) score += 30;
      if (bB >= 2) score -= 30;
    }
    if (cfg.pawnStructure) {
      for (var f = 0; f < 8; f++) {
        if (_wpf[f] > 1) score -= 12 * (_wpf[f] - 1);
        if (_bpf[f] > 1) score += 12 * (_bpf[f] - 1);
        var wIso = _wpf[f] > 0 && (f === 0 || !_wpf[f - 1]) && (f === 7 || !_wpf[f + 1]);
        var bIso = _bpf[f] > 0 && (f === 0 || !_bpf[f - 1]) && (f === 7 || !_bpf[f + 1]);
        if (wIso) score -= 10;
        if (bIso) score += 10;
      }
    }
    if (cfg.kingSafety) {
      if (wKing >= 0) { var wr = rowOf(wKing), wc = colOf(wKing); if (wr === 7 && (wc === 6 || wc === 2)) score += 25; }
      if (bKing >= 0) { var br = rowOf(bKing), bc = colOf(bKing); if (br === 0 && (bc === 6 || bc === 2)) score -= 25; }
    }
    if (cfg.tempo) score += (st.turn === 'w' ? 8 : -8);
    return score;
  }
  function evalForTurn(st, cfg) {
    var w = evaluateWhite(st, cfg);
    return st.turn === 'w' ? w : -w;
  }

  function levelConfig(level) {
    var lv = clamp(Math.round(Number(level) || 1), 1, 20);
    var cfg = {
      lv: lv,
      tier: lv <= 5 ? '초급' : (lv <= 10 ? '중급' : (lv <= 15 ? '고급' : '마스터')),
      type: 'search', depth: 1, timeLimit: 400, nodeLimit: 30000,
      pst: false, bishopPair: false, pawnStructure: false, kingSafety: false,
      quiesce: 0, rand: 0, blunder: 0, tempo: true
    };
    if (lv <= 5) { cfg.type = 'beginner'; return cfg; }
    if (lv <= 7) {
      cfg.depth = 1; cfg.timeLimit = 300; cfg.nodeLimit = 20000;
      cfg.blunder = lv === 6 ? 0.12 : 0.04;
      cfg.rand = lv === 6 ? 40 : 20;
      cfg.pst = lv === 7;
    } else if (lv <= 10) {
      cfg.depth = 2; cfg.timeLimit = lv <= 8 ? 350 : 450; cfg.nodeLimit = 30000;
      cfg.pst = lv >= 9; cfg.rand = lv === 8 ? 25 : (lv === 9 ? 12 : 6);
    } else if (lv <= 15) {
      cfg.depth = 2; cfg.pst = true;
      cfg.quiesce = lv >= 14 ? 2 : (lv === 13 ? 1 : 0);
      cfg.bishopPair = lv >= 13; cfg.pawnStructure = lv >= 14; cfg.kingSafety = lv >= 15;
      cfg.timeLimit = lv <= 12 ? 500 : 650; cfg.nodeLimit = lv <= 12 ? 40000 : 60000;
      cfg.rand = lv === 11 ? 6 : (lv === 12 ? 3 : 0);
    } else {
      cfg.depth = 3; cfg.pst = true; cfg.bishopPair = true; cfg.pawnStructure = lv >= 18; cfg.kingSafety = lv >= 17;
      cfg.quiesce = lv >= 17 ? (lv >= 20 ? 3 : 2) : (lv === 16 ? 0 : 1);
      cfg.timeLimit = lv === 16 ? 750 : (lv === 17 ? 850 : (lv === 18 ? 950 : (lv === 19 ? 1100 : 1250)));
      cfg.nodeLimit = lv === 16 ? 45000 : (lv === 17 ? 65000 : (lv === 18 ? 85000 : (lv === 19 ? 110000 : 140000)));
    }
    return cfg;
  }

  function orderMoves(moves) {
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var s = 0;
      if (m.captured) s += 100000 + VAL[m.captured.toUpperCase()] * 10 - VAL[m.piece.toUpperCase()];
      if (m.promo) s += 80000 + VAL[m.promo.toUpperCase()];
      if (m.castle) s += 5000;
      m._o = s;
    }
    moves.sort(function (a, b) { return b._o - a._o; });
    return moves;
  }

  function pickBeginner(st, legal, lv) {
    var blunderRate = [1, 1.0, 0.85, 0.68, 0.5, 0.3][lv];
    if (Math.random() < blunderRate) return legal[Math.floor(Math.random() * legal.length)];
    var us = st.turn;
    var opp = us === 'w' ? 'b' : 'w';
    var bestScore = -Infinity;
    var bestList = [];
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      var sc = 0;
      if (m.captured) sc += VAL[m.captured.toUpperCase()] + 10;
      if (m.promo) sc += VAL[m.promo.toUpperCase()] - 100;
      var undo = makeMove(st, m);
      var movedVal = VAL[(m.promo || m.piece).toUpperCase()];
      var risk = 0;
      if (isAttacked(st.board, m.to, opp)) {
        var defended = isAttacked(st.board, m.to, us);
        risk = defended ? Math.floor(movedVal / 2) : movedVal;
      }
      undoMove(st, m, undo);
      sc -= risk;
      if (sc > bestScore) { bestScore = sc; bestList = [m]; }
      else if (sc === bestScore) bestList.push(m);
    }
    if (!bestList.length) return legal[Math.floor(Math.random() * legal.length)];
    return bestList[Math.floor(Math.random() * bestList.length)];
  }

  function quiesce(st, alpha, beta, cfg, ctx, qd) {
    ctx.nodes++;
    if ((ctx.nodes & 127) === 0) {
      if (ctx.nodes > ctx.nodeLimit || (window.performance && performance.now() > ctx.deadline)) { ctx.aborted = true; return 0; }
    }
    var stand = evalForTurn(st, cfg);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return alpha;
    var all = genLegal(st);
    var caps = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].captured || all[i].promo) caps.push(all[i]);
    }
    if (!caps.length) return alpha;
    orderMoves(caps);
    for (var j = 0; j < caps.length; j++) {
      var m = caps[j];
      var undo = makeMove(st, m);
      var sc = -quiesce(st, -beta, -alpha, cfg, ctx, qd - 1);
      undoMove(st, m, undo);
      if (ctx.aborted) return alpha;
      if (sc >= beta) return beta;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function negamax(st, depth, alpha, beta, cfg, ctx) {
    ctx.nodes++;
    if (ctx.nodes > ctx.nodeLimit) { ctx.aborted = true; return 0; }
    if ((ctx.nodes & 127) === 0) {
      if (window.performance && performance.now() > ctx.deadline) { ctx.aborted = true; return 0; }
    }
    var moves = genLegal(st);
    if (moves.length === 0) {
      if (isInCheck(st, st.turn)) return -(100000 + depth * 100);
      return 0;
    }
    if (depth <= 0) {
      if (cfg.quiesce > 0) return quiesce(st, alpha, beta, cfg, ctx, cfg.quiesce);
      return evalForTurn(st, cfg);
    }
    orderMoves(moves);
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = makeMove(st, m);
      var sc = -negamax(st, depth - 1, -beta, -alpha, cfg, ctx);
      undoMove(st, m, undo);
      if (ctx.aborted) return 0;
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function chooseAIMove(st, level) {
    var cfg = levelConfig(level);
    var legal = genLegal(st);
    if (!legal.length) return null;
    if (cfg.type === 'beginner') return pickBeginner(st, legal, cfg.lv);
    if (cfg.blunder > 0 && Math.random() < cfg.blunder) {
      return legal[Math.floor(Math.random() * legal.length)];
    }
    orderMoves(legal);
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var ctx = { nodes: 0, nodeLimit: cfg.nodeLimit, deadline: now + cfg.timeLimit, aborted: false };
    var bestScore = -Infinity;
    var bestMoves = [];
    var alpha = -Infinity;
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      var undo = makeMove(st, m);
      var sc = -negamax(st, cfg.depth - 1, -Infinity, -alpha, cfg, ctx);
      undoMove(st, m, undo);
      if (ctx.aborted) break;
      m._sc = sc;
      if (sc > bestScore) { bestScore = sc; bestMoves = [m]; }
      else if (sc === bestScore) bestMoves.push(m);
      if (sc > alpha) alpha = sc;
    }
    if (!bestMoves.length) return legal[0];
    if (ctx.aborted) return bestMoves[0];
    if (cfg.rand > 0) {
      var near = [];
      for (var j = 0; j < legal.length; j++) {
        if (typeof legal[j]._sc === 'number' && legal[j]._sc >= bestScore - cfg.rand) near.push(legal[j]);
      }
      if (near.length) return near[Math.floor(Math.random() * near.length)];
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function perft(st, depth) {
    if (depth === 0) return 1;
    var moves = genLegal(st);
    if (depth === 1) return moves.length;
    var n = 0;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = makeMove(st, m);
      n += perft(st, depth - 1);
      undoMove(st, m, undo);
    }
    return n;
  }

  // ============================================================
  // STOCKFISH (real UCI engine in a Web Worker — pure-JS asm.js single file,
  // no SharedArrayBuffer / COOP / COEP required; silent JS fallback if it fails)
  // ============================================================
  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }
  function sqFromName(name) {
    if (!name || name.length < 2) return -1;
    var c = FILES.indexOf(name.charAt(0));
    var r = Number(name.charAt(1));
    if (c < 0 || !(r >= 1 && r <= 8)) return -1;
    return (8 - r) * 8 + c;
  }

  // FEN from the live chess.st (piece placement, side to move, castling, ep, clocks)
  function buildFEN(st) {
    var b = st.board;
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var s = '', empty = 0;
      for (var c = 0; c < 8; c++) {
        var p = b[r * 8 + c];
        if (!p) { empty++; continue; }
        if (empty) { s += String(empty); empty = 0; }
        s += p;
      }
      if (empty) s += String(empty);
      rows.push(s);
    }
    var cas = '';
    if (st.castling.wk && b[60] === 'K' && b[63] === 'R') cas += 'K';
    if (st.castling.wq && b[60] === 'K' && b[56] === 'R') cas += 'Q';
    if (st.castling.bk && b[4] === 'k' && b[7] === 'r') cas += 'k';
    if (st.castling.bq && b[4] === 'k' && b[0] === 'r') cas += 'q';
    if (!cas) cas = '-';
    var ep = '-';
    if (st.ep >= 0 && st.ep < 64) ep = sqName(st.ep);
    var hm = (typeof st.halfmove === 'number' && isFinite(st.halfmove)) ? Math.max(0, Math.round(st.halfmove)) : 0;
    var fm = (typeof st.fullmove === 'number' && isFinite(st.fullmove) && st.fullmove > 0) ? Math.round(st.fullmove) : 1;
    return rows.join('/') + ' ' + (st.turn === 'b' ? 'b' : 'w') + ' ' + cas + ' ' + ep + ' ' + hm + ' ' + fm;
  }

  // Map Lv 1–20 to Stockfish UCI strength settings.
  // 초급 1–5 / 중급 6–10 / 고급 11–15 / 마스터 16–20 (20 = 최대 강도)
  var SF_LEVEL_TABLE = [
    { skill: 0,  depth: 1,  movetime: 120 },   // Lv 1  초급
    { skill: 1,  depth: 1,  movetime: 150 },   // Lv 2
    { skill: 2,  depth: 2,  movetime: 180 },   // Lv 3
    { skill: 3,  depth: 2,  movetime: 220 },   // Lv 4
    { skill: 5,  depth: 3,  movetime: 250 },   // Lv 5
    { skill: 7,  depth: 5,  movetime: 400 },   // Lv 6  중급
    { skill: 9,  depth: 5,  movetime: 450 },   // Lv 7
    { skill: 10, depth: 6,  movetime: 520 },   // Lv 8
    { skill: 11, depth: 7,  movetime: 600 },   // Lv 9
    { skill: 12, depth: 8,  movetime: 700 },   // Lv 10
    { skill: 14, depth: 10, movetime: 900 },   // Lv 11 고급
    { skill: 15, depth: 10, movetime: 1000 },  // Lv 12
    { skill: 16, depth: 11, movetime: 1100 },  // Lv 13
    { skill: 17, depth: 12, movetime: 1250 },  // Lv 14
    { skill: 18, depth: 13, movetime: 1400 },  // Lv 15
    { skill: 19, depth: 14, movetime: 1700 },  // Lv 16 마스터
    { skill: 19, depth: 15, movetime: 1900 },  // Lv 17
    { skill: 20, depth: 16, movetime: 2100 },  // Lv 18
    { skill: 20, depth: 17, movetime: 2300 },  // Lv 19
    { skill: 20, depth: 0,  movetime: 2500 }   // Lv 20 = MAX (Skill 20, UCI_LimitStrength false, 2.5s deep search)
  ];
  function stockfishLevelConfig(level) {
    var lv = clamp(Math.round(Number(level) || 1), 1, 20);
    var c = SF_LEVEL_TABLE[lv - 1];
    return { lv: lv, skill: c.skill, depth: c.depth, movetime: c.movetime, limitStrength: false };
  }

  // UCI bestmove (e2e4, e7e8q, ...) -> legal move object from our own generator
  function uciToLegalMove(st, uci) {
    if (!uci) return null;
    uci = String(uci).trim();
    if (uci.length < 4 || uci === '(none)') return null;
    var from = sqFromName(uci.slice(0, 2));
    var to = sqFromName(uci.slice(2, 4));
    var promo = uci.length > 4 ? uci.charAt(4).toUpperCase() : '';
    if (from < 0 || to < 0) return null;
    var legal = genLegal(st);
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      var mp = m.promo ? m.promo.toUpperCase() : '';
      if (m.from === from && m.to === to && mp === promo) return m;
    }
    return null;
  }

  function stockfishCandidates() {
    var out = [];
    function add(u) { if (u && out.indexOf(u) < 0) out.push(u); }
    try {
      if (SCRIPT_SRC) {
        var u = new URL(SCRIPT_SRC, location.href);
        var file = u.pathname.split('/').pop() || '';
        var dir = u.pathname.slice(0, u.pathname.length - file.length);
        var isSokchoBundle = file.indexOf('sokcho') === 0;
        add(dir + (isSokchoBundle ? 'sokcho-stockfish.js' : 'stockfish.js'));
        add(dir + (isSokchoBundle ? 'stockfish.js' : 'sokcho-stockfish.js'));
      }
    } catch (e) { /* ignore URL errors */ }
    add('sokcho-stockfish.js');
    add('stockfish.js');
    return out;
  }

  var sf = {
    state: 'idle',        // idle | loading | ready | failed
    worker: null,
    version: '',
    lastDepth: 0,
    readyPromise: null,
    current: null,        // active search request
    queue: null,          // next search request waiting for bestmove/stop
    probeIdx: 0,
    initTimer: null
  };
  var SF_UCI_TIMEOUT = 10000;

  function updateEngineBadge() {
    var el = $id('chessEngineStatus');
    if (!el) return;
    if (sf.state === 'idle') { el.hidden = true; return; }
    el.hidden = false;
    el.setAttribute('data-engine-state', sf.state);
    if (sf.state === 'loading') {
      el.textContent = '⚡ Stockfish 준비 중...';
      el.className = 'chess-engine-badge is-loading';
    } else if (sf.state === 'ready') {
      el.textContent = '⚡ Stockfish 엔진 활성';
      el.className = 'chess-engine-badge is-ready';
      el.title = sf.version ? (sf.version + ' · Web Worker에서 실행 중') : 'Web Worker 엔진';
    } else {
      el.textContent = '내장 AI 모드';
      el.className = 'chess-engine-badge is-fallback';
      el.title = 'Stockfish를 불러오지 못해 내장 AI 엔진으로 둬요';
    }
  }

  function sfHandleLine(line) {
    if (!line) return;
    if (line.indexOf('id name ') === 0) {
      sf.version = line.slice(8).trim();
      return;
    }
    if (line.indexOf('info ') === 0) {
      var dm = /\bdepth (\d+)/.exec(line);
      if (dm) sf.lastDepth = Number(dm[1]);
      return;
    }
    if (line.indexOf('bestmove') === 0) {
      var parts = line.split(/\s+/);
      var best = parts[1] || '';
      var cur = sf.current;
      sf.current = null;
      if (cur) {
        if (cur.timer) { clearTimeout(cur.timer); cur.timer = null; }
        if (!cur.canceled && cur.cb) {
          var cb = cur.cb; cur.cb = null;
          cb(best === '(none)' ? '' : best);
        }
      }
      if (sf.queue) {
        var q = sf.queue; sf.queue = null;
        sfBeginSearch(q);
      }
    }
  }

  function sfHandleMessage(e) {
    var data = e && e.data;
    var text = '';
    if (typeof data === 'string') text = data;
    else if (data && typeof data === 'object') text = String(data.data != null ? data.data : data);
    else text = String(data);
    var lines = text.split(/[\r\n]+/);
    for (var i = 0; i < lines.length; i++) sfHandleLine(lines[i]);
  }

  function sfFailCurrent() {
    var cur = sf.current;
    sf.current = null;
    if (cur) {
      if (cur.timer) { clearTimeout(cur.timer); cur.timer = null; }
      if (!cur.canceled && cur.cb) {
        var cb = cur.cb; cur.cb = null;
        cb(null);
      }
    }
    var q = sf.queue;
    sf.queue = null;
    if (q && !q.canceled && q.cb) { var qcb = q.cb; q.cb = null; qcb(null); }
  }

  function sfMarkFailed(worker) {
    if (worker && sf.worker !== worker) return;
    if (sf.state === 'failed') return;
    sf.state = 'failed';
    if (sf.initTimer) { clearTimeout(sf.initTimer); sf.initTimer = null; }
    try { if (sf.worker) sf.worker.terminate(); } catch (e) { /* ignore */ }
    sf.worker = null;
    sfFailCurrent();
    updateEngineBadge();
  }

  function sfBootWorker() {
    return new Promise(function (resolve) {
      var cands = stockfishCandidates();
      if (sf.probeIdx >= cands.length) { sf.state = 'failed'; updateEngineBadge(); resolve(false); return; }
      var url = cands[sf.probeIdx++];
      var worker;
      try {
        worker = new Worker(url);
      } catch (e) {
        resolve(sfBootWorker());
        return;
      }
      sf.worker = worker;
      var gotUci = false, gotReady = false, settled = false;
      var startedAt = nowMs();
      var finish = function (ok, tryNext) {
        if (settled) return;
        settled = true;
        if (sf.initTimer) { clearTimeout(sf.initTimer); sf.initTimer = null; }
        if (ok) {
          sf.state = 'ready';
          try { worker.postMessage('setoption name Hash value 16'); } catch (e2) { /* ignore */ }
          updateEngineBadge();
          resolve(true);
        } else {
          try { worker.terminate(); } catch (e3) { /* ignore */ }
          if (sf.worker === worker) sf.worker = null;
          // Fast failures (bad URL / throw) move on to the next candidate path;
          // a full 10s timeout means the engine itself is unusable -> fallback.
          if (tryNext !== false && sf.probeIdx < stockfishCandidates().length) {
            sfBootWorker().then(resolve);
          } else {
            sf.state = 'failed';
            updateEngineBadge();
            resolve(false);
          }
        }
      };
      worker.onmessage = function (e) {
        var data = e && e.data;
        var text = typeof data === 'string' ? data : (data && typeof data === 'object' && data.data != null ? String(data.data) : String(data));
        if (!gotUci && text.indexOf('id name ') >= 0) {
          var m = /id name ([^\r\n]+)/.exec(text);
          if (m) sf.version = m[1].trim();
        }
        if (!gotUci && text.indexOf('uciok') >= 0) {
          gotUci = true;
          try { worker.postMessage('isready'); } catch (e4) { finish(false, true); return; }
          if (sf.initTimer) clearTimeout(sf.initTimer);
          sf.initTimer = setTimeout(function () { if (!gotReady) finish(false, false); }, SF_UCI_TIMEOUT);
          return;
        }
        if (gotUci && !gotReady && text.indexOf('readyok') >= 0) {
          gotReady = true;
          finish(true);
          return;
        }
        if (gotReady) sfHandleMessage(e);
      };
      worker.onerror = function () { finish(false, (nowMs() - startedAt) < 1500); };
      worker.onmessageerror = function () { finish(false, true); };
      sf.initTimer = setTimeout(function () { if (!gotUci) finish(false, false); }, SF_UCI_TIMEOUT);
      try { worker.postMessage('uci'); } catch (e5) { finish(false, true); }
    });
  }

  function ensureStockfish() {
    if (sf.state === 'ready') return Promise.resolve(true);
    if (sf.state === 'failed') return Promise.resolve(false);
    if (sf.readyPromise) return sf.readyPromise;
    sf.state = 'loading';
    updateEngineBadge();
    sf.readyPromise = sfBootWorker().then(function (ok) {
      sf.readyPromise = null;
      return ok;
    });
    return sf.readyPromise;
  }

  function sfBeginSearch(req) {
    if (sf.state !== 'ready' || !sf.worker) {
      if (req.cb) { var c = req.cb; req.cb = null; c(null); }
      return;
    }
    sf.current = req;
    req.canceled = false;
    var cfg = req.cfg || stockfishLevelConfig(req.level);
    sf.lastDepth = 0;
    try {
      sf.worker.postMessage('setoption name Skill Level value ' + cfg.skill);
      sf.worker.postMessage('setoption name UCI_LimitStrength value ' + (cfg.limitStrength ? 'true' : 'false'));
      sf.worker.postMessage('position fen ' + (req.fen || buildFEN(chess.st)));
      var go = cfg.depth > 0
        ? ('go depth ' + cfg.depth + ' movetime ' + cfg.movetime)
        : ('go movetime ' + cfg.movetime);
      sf.worker.postMessage(go);
    } catch (e) {
      sf.current = null;
      if (req.cb) { var cb2 = req.cb; req.cb = null; cb2(null); }
      return;
    }
    var guard = cfg.movetime + 8000;
    req.timer = setTimeout(function () {
      if (sf.current !== req) return;
      req.canceled = true;
      req.timer = null;
      try { if (sf.worker) sf.worker.postMessage('stop'); } catch (e2) { /* ignore */ }
      if (req.cb) { var cb3 = req.cb; req.cb = null; cb3(null); }
    }, guard);
  }

  function sfRequestSearch(req) {
    if (sf.state !== 'ready' || !sf.worker) {
      if (req.cb) { var c = req.cb; req.cb = null; c(null); }
      return;
    }
    if (sf.current) {
      // Stop the in-flight search first; the new request starts when its bestmove arrives.
      if (!sf.current.canceled) {
        sf.current.canceled = true;
        if (sf.current.timer) { clearTimeout(sf.current.timer); sf.current.timer = null; }
        try { sf.worker.postMessage('stop'); } catch (e) { /* ignore */ }
      }
      if (sf.queue && sf.queue.cb) { var qc = sf.queue.cb; sf.queue.cb = null; qc(null); }
      sf.queue = req;
      return;
    }
    sfBeginSearch(req);
  }

  function cancelStockfishSearch() {
    if (sf.queue) {
      if (sf.queue.cb) { var qc = sf.queue.cb; sf.queue.cb = null; qc(null); }
      sf.queue = null;
    }
    if (sf.current) {
      sf.current.canceled = true;
      if (sf.current.timer) { clearTimeout(sf.current.timer); sf.current.timer = null; }
      if (sf.worker && sf.state === 'ready') {
        try { sf.worker.postMessage('stop'); } catch (e) { /* ignore */ }
      }
    }
  }

  // Direct test/debug helper: search any FEN at a given level with real Stockfish
  function stockfishSearchFEN(fen, level) {
    return ensureStockfish().then(function (ok) {
      if (!ok) return null;
      return new Promise(function (resolve) {
        var t0 = nowMs();
        var cfg = stockfishLevelConfig(level);
        sfRequestSearch({
          fen: fen, level: cfg.lv, cfg: cfg, cb: function (uci) {
            if (!uci) { resolve(null); return; }
            resolve({
              move: uci,
              ms: Math.round(nowMs() - t0),
              depth: sf.lastDepth,
              level: cfg.lv,
              skill: cfg.skill,
              movetime: cfg.movetime,
              version: sf.version
            });
          }
        });
      });
    });
  }

  // ============================================================
  // CHESS UI
  // ============================================================
  var PIECE_SHAPES = {
    P: '<circle cx="22.5" cy="13" r="5.5"/><path d="M18 19h9c-.3 3.6 1.2 7.6 3.5 11H14.5c2.3-3.4 3.8-7.4 3.5-11z"/><rect x="10" y="31" width="25" height="7" rx="2.2"/>',
    R: '<path d="M10 10h5v4h4v-4h7v4h4v-4h5v10l-3 2.5V31l4 3v5H9v-5l4-3V22.5L10 20z"/>',
    N: '<path d="M22 9.6c9.6 1 15 7.4 13.4 22.2H15.6c0-8.6 9.4-6.2 7.4-20.6"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><path d="M25.4 12.6c1.9 1.4 3.3 3.4 4.1 5.7M29.2 17.8c1.4 1.7 2.5 3.7 3.1 6.1M32.2 24.4c.5 1.8.8 3.7.9 5.8" fill="none"/>__KNIGHT_DETAIL__<rect x="10" y="31.6" width="25.6" height="6.9" rx="2.2"/>',
    B: '<circle cx="22.5" cy="7.5" r="2.6"/><path d="M22.5 11C28 15 31 19.5 31 24c0 3.5-3.5 5.5-8.5 5.5S14 27.5 14 24c0-4.5 3-9 8.5-13z"/><path d="M22.5 15.5v9M18.5 20.5h8" fill="none"/><rect x="12" y="29.5" width="21" height="3.6" rx="1.5"/><path d="M10.5 33.2h24l2 5.8H8.5z"/>',
    Q: '<circle cx="8.5" cy="14.5" r="3"/><circle cx="16" cy="9.5" r="3"/><circle cx="22.5" cy="7" r="3.3"/><circle cx="29" cy="9.5" r="3"/><circle cx="36.5" cy="14.5" r="3"/><path d="M8.5 15.5l4.2 13h19.6l4.2-13-7.2 5.6-6.8-9.6-6.8 9.6z"/><rect x="11.5" y="29" width="22" height="3.6" rx="1.5"/><path d="M10.5 33h24l2 5.8H8.5z"/>',
    K: '<path d="M22.5 3.5v9M18 6.5h9" fill="none" stroke-width="2.8"/><path d="M12 29.5c0-4.2 2.2-7.2 5.3-9.2L15 15.5l4.8 3.4L22.5 12l2.7 6.9 4.8-3.4-2.3 4.8c3.1 2 5.3 5 5.3 9.2z"/><rect x="11.5" y="29.5" width="22" height="3.6" rx="1.5"/><path d="M10.5 33.5h24l2 5.5H8.5z"/>'
  };
  var pieceSvgCache = {};
  function pieceSVG(piece) {
    if (!piece) return '';
    if (pieceSvgCache[piece]) return pieceSvgCache[piece];
    var up = piece.toUpperCase();
    var white = piece === up;
    var fill = white ? '#FFFDF8' : '#2B211A';
    var stroke = white ? '#2B211A' : '#F8EEDB';
    var sw = white ? '1.6' : '1.4';
    var shape = PIECE_SHAPES[up] || '';
    if (up === 'N') {
      shape = shape.replace('__KNIGHT_DETAIL__',
        '<ellipse cx="14.7" cy="15.6" rx="0.85" ry="1.55" transform="rotate(30 14.7 15.6)" fill="' + stroke + '" stroke="none"/>' +
        '<circle cx="8.9" cy="24.9" r="0.8" fill="' + stroke + '" stroke="none"/>');
    }
    var svg = '<svg class="chess-piece" viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round">' + shape + '</svg>';
    pieceSvgCache[piece] = svg;
    return svg;
  }
  var PIECE_KO = { Q: '퀸', R: '룩', B: '비숍', N: '나이트', P: '폰', K: '킹' };
  var PLAYER_OPTIONS = [['보성', '보성 (아빠)'], ['아라', '아라 (엄마)'], ['온유', '온유 (아들)']];

  var chess = {
    st: initialState(),
    history: [],
    selected: -1,
    legal: [],
    lastMove: null,
    gameOver: null,
    mode: 'ai',
    aiLevel: 3,
    playerColor: 'w',
    aiColor: 'b',
    whitePlayer: '보성',
    blackPlayer: '아라',
    flip: false,
    flipTurn: false,
    aiThinking: false,
    aiTimer: null,
    gameToken: 0,
    recorded: false,
    recordInfo: null,
    posCounts: {},
    promo: null,
    capturedW: [],
    capturedB: [],
    initialized: false
  };

  function chessInited() { return chess.initialized; }

  function showChessToast(msg) {
    var el = $id('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showChessToast._t);
    showChessToast._t = setTimeout(function () { el.classList.remove('show'); }, 2100);
  }

  function playerLabel(color) {
    if (chess.mode === 'ai') {
      return color === chess.playerColor ? '내 기물' : ('AI(Lv ' + chess.aiLevel + ')');
    }
    var name = color === 'w' ? chess.whitePlayer : chess.blackPlayer;
    return name;
  }
  function playerFullLabel(name) {
    for (var i = 0; i < PLAYER_OPTIONS.length; i++) if (PLAYER_OPTIONS[i][0] === name) return PLAYER_OPTIONS[i][1];
    return name;
  }
  function turnColorLabel(color) { return color === 'w' ? '백' : '흑'; }

  function resetPositionCounts() {
    chess.posCounts = {};
    chess.posCounts[positionKey(chess.st)] = 1;
  }

  function startNewChessGame(silent) {
    chess.gameToken++;
    if (chess.aiTimer) { clearTimeout(chess.aiTimer); chess.aiTimer = null; }
    cancelStockfishSearch();
    chess.aiThinking = false;
    chess.st = initialState();
    chess.history = [];
    chess.selected = -1;
    chess.legal = [];
    chess.lastMove = null;
    chess.gameOver = null;
    chess.recorded = false;
    chess.recordInfo = null;
    chess.promo = null;
    chess.capturedW = [];
    chess.capturedB = [];
    resetPositionCounts();
    if (chess.mode === 'ai') {
      chess.aiColor = chess.playerColor === 'w' ? 'b' : 'w';
      chess.flip = chess.playerColor === 'b';
    } else {
      if (!chess.flipTurn) chess.flip = false;
      updateFlipForTurn();
    }
    renderChessAll();
    if (!silent && chess.mode === 'ai') showChessToast(chess.playerColor === 'w' ? '⚪ 백으로 새 게임 시작!' : '⚫ 흑으로 새 게임 시작! AI가 먼저 둬요!');
    if (chess.mode === 'ai' && chess.st.turn === chess.aiColor) scheduleAIMove();
  }

  function updateFlipForTurn() {
    if (chess.mode === '2p' && chess.flipTurn) chess.flip = (chess.st.turn === 'b');
  }

  function evaluateGameStatus(st) {
    var moves = genLegal(st);
    var chk = isInCheck(st, st.turn);
    if (moves.length === 0) {
      if (chk) return { result: st.turn === 'w' ? 'b' : 'w', reason: 'checkmate' };
      return { result: 'draw', reason: 'stalemate' };
    }
    if (st.halfmove >= 100) return { result: 'draw', reason: '50move' };
    if (insufficientMaterial(st.board)) return { result: 'draw', reason: 'insufficient' };
    var key = positionKey(st);
    if ((chess.posCounts[key] || 0) >= 3) return { result: 'draw', reason: 'threefold' };
    return null;
  }

  function applyChessMove(move, isAI) {
    var st = chess.st;
    var legalBefore = genLegal(st);
    var san = toSAN(st, move, legalBefore);
    var color = st.turn;
    var undo = makeMove(st, move);
    if (move.captured) {
      if (color === 'w') chess.capturedW.push(move.captured);
      else chess.capturedB.push(move.captured);
    }
    var keyAfter = positionKey(st);
    chess.posCounts[keyAfter] = (chess.posCounts[keyAfter] || 0) + 1;
    chess.history.push({ move: move, undo: undo, san: san, color: color, keyAfter: keyAfter });
    chess.lastMove = { from: move.from, to: move.to };
    chess.selected = -1;
    chess.legal = [];
    chess.promo = null;
    var status = evaluateGameStatus(st);
    if (status) {
      chess.gameOver = status;
      recordChessResult(status);
    }
    updateFlipForTurn();
    renderChessAll();
    if (!chess.gameOver && chess.mode === 'ai' && st.turn === chess.aiColor) {
      scheduleAIMove();
    }
  }

  function popLastMove() {
    var entry = chess.history.pop();
    if (!entry) return false;
    undoMove(chess.st, entry.move, entry.undo);
    if (entry.keyAfter && chess.posCounts[entry.keyAfter]) {
      chess.posCounts[entry.keyAfter]--;
      if (chess.posCounts[entry.keyAfter] <= 0) delete chess.posCounts[entry.keyAfter];
    }
    if (entry.move.captured) {
      if (entry.color === 'w') chess.capturedW.pop();
      else chess.capturedB.pop();
    }
    chess.lastMove = chess.history.length ? { from: chess.history[chess.history.length - 1].move.from, to: chess.history[chess.history.length - 1].move.to } : null;
    return true;
  }

  function revertChessRecord() {
    if (!chess.recorded || !chess.recordInfo) return;
    var info = chess.recordInfo;
    if (info.type === 'ai') {
      data.chess.ai[info.field] = Math.max(0, num(data.chess.ai[info.field]) - 1);
    } else if (info.type === 'family') {
      data.chess.family[info.field] = Math.max(0, num(data.chess.family[info.field]) - 1);
    }
    chess.recorded = false;
    chess.recordInfo = null;
    saveData();
  }

  function recordChessResult(status) {
    if (chess.recorded) return;
    if (chess.mode === 'ai') {
      var field = status.result === 'draw' ? 'd' : (status.result === chess.playerColor ? 'w' : 'l');
      data.chess.ai[field] = num(data.chess.ai[field]) + 1;
      chess.recordInfo = { type: 'ai', field: field };
    } else {
      var fField = status.result === 'draw' ? 'draw' : (status.result === 'w' ? chess.whitePlayer : chess.blackPlayer);
      data.chess.family[fField] = num(data.chess.family[fField]) + 1;
      chess.recordInfo = { type: 'family', field: fField };
    }
    chess.recorded = true;
    saveData();
  }

  function chessUndo() {
    if (chess.aiThinking) return;
    if (chess.mode === 'ai') {
      var hasPlayerMove = false;
      for (var i = 0; i < chess.history.length; i++) if (chess.history[i].color === chess.playerColor) { hasPlayerMove = true; break; }
      if (!hasPlayerMove) return;
      while (chess.history.length && chess.history[chess.history.length - 1].color === chess.aiColor) popLastMove();
      if (chess.history.length && chess.history[chess.history.length - 1].color === chess.playerColor) popLastMove();
    } else {
      if (!chess.history.length) return;
      popLastMove();
    }
    if (chess.recorded) revertChessRecord();
    chess.gameOver = null;
    chess.selected = -1;
    chess.legal = [];
    chess.promo = null;
    updateFlipForTurn();
    renderChessAll();
    if (chess.mode === 'ai' && chess.st.turn === chess.aiColor && !chess.gameOver) scheduleAIMove();
  }

  function finishAIMove(token, mv, elapsed) {
    if (token !== chess.gameToken) return;
    var finish = function () {
      if (token !== chess.gameToken) return;
      chess.aiTimer = null;
      chess.aiThinking = false;
      if (!mv) { chess.gameOver = evaluateGameStatus(chess.st) || { result: 'draw', reason: 'stalemate' }; renderChessAll(); return; }
      applyChessMove(mv, true);
    };
    var minWait = 260;
    if (elapsed < minWait) chess.aiTimer = setTimeout(finish, minWait - elapsed);
    else finish();
  }

  // Silent fallback: existing built-in JS minimax engine
  function fallbackAIMove(token, startedAt) {
    if (token !== chess.gameToken) return;
    chess.aiTimer = setTimeout(function () {
      if (token !== chess.gameToken) return;
      chess.aiTimer = null;
      var t0 = nowMs();
      var mv = null;
      try { mv = chooseAIMove(chess.st, chess.aiLevel); } catch (e) { mv = null; }
      if (!mv) {
        try { var all = genLegal(chess.st); mv = all.length ? all[0] : null; } catch (e2) { mv = null; }
      }
      var elapsed = (nowMs() - t0) + 40;
      finishAIMove(token, mv, elapsed);
    }, 40);
  }

  function scheduleAIMove() {
    if (chess.mode !== 'ai' || chess.gameOver || chess.st.turn !== chess.aiColor) return;
    var token = chess.gameToken;
    chess.aiThinking = true;
    chess.selected = -1;
    chess.legal = [];
    renderChessAll();
    cancelStockfishSearch();
    var startedAt = nowMs();
    ensureStockfish().then(function (ok) {
      if (token !== chess.gameToken || !chess.aiThinking) return;
      if (!ok || sf.state !== 'ready') { fallbackAIMove(token, startedAt); return; }
      var cfg = stockfishLevelConfig(chess.aiLevel);
      sfRequestSearch({
        fen: buildFEN(chess.st),
        level: cfg.lv,
        cfg: cfg,
        cb: function (uci) {
          if (token !== chess.gameToken) return;
          var mv = null;
          if (uci) {
            try { mv = uciToLegalMove(chess.st, uci); } catch (e) { mv = null; }
          }
          if (!mv) { fallbackAIMove(token, startedAt); return; }
          finishAIMove(token, mv, nowMs() - startedAt);
        }
      });
    }).catch(function () {
      if (token === chess.gameToken) fallbackAIMove(token, startedAt);
    });
  }

  function onAILevelChanged() {
    if (chess.mode === 'ai' && chess.aiThinking && !chess.gameOver && chess.st.turn === chess.aiColor) {
      // Level changed mid-thought: stop the in-flight search and think again at the new level.
      chess.gameToken++;
      if (chess.aiTimer) { clearTimeout(chess.aiTimer); chess.aiTimer = null; }
      chess.aiThinking = false;
      cancelStockfishSearch();
      scheduleAIMove();
      return;
    }
    renderChessPanels();
    renderChessStatus();
  }

  function handleChessSquare(sq) {
    if (chess.gameOver || chess.promo) return;
    if (chess.mode === 'ai' && (chess.aiThinking || chess.st.turn === chess.aiColor)) return;
    var st = chess.st;
    if (chess.selected >= 0) {
      if (sq === chess.selected) { chess.selected = -1; chess.legal = []; renderChessBoard(); return; }
      var targets = [];
      for (var i = 0; i < chess.legal.length; i++) {
        var m = chess.legal[i];
        if (m.from === chess.selected && m.to === sq) targets.push(m);
      }
      if (targets.length) {
        if (targets.length > 1 || targets[0].promo) {
          openPromotion(targets);
        } else {
          applyChessMove(targets[0], false);
        }
        return;
      }
    }
    var p = st.board[sq];
    if (p && pieceColor(p) === st.turn) {
      chess.selected = sq;
      chess.legal = genLegal(st).filter(function (m) { return m.from === sq; });
      renderChessBoard();
    } else {
      chess.selected = -1; chess.legal = [];
      renderChessBoard();
    }
  }

  function openPromotion(moves) {
    chess.promo = { moves: moves };
    var box = $id('chessPromo');
    var btns = $id('chessPromoBtns');
    if (!box || !btns) return;
    var color = chess.st.turn;
    var order = ['Q', 'R', 'B', 'N'];
    var html = '';
    for (var i = 0; i < order.length; i++) {
      var t = order[i];
      var mv = null;
      for (var j = 0; j < moves.length; j++) {
        if (moves[j].promo && moves[j].promo.toUpperCase() === t) { mv = moves[j]; break; }
      }
      if (!mv) continue;
      var pc = color === 'w' ? t : t.toLowerCase();
      html += '<button type="button" class="chess-promo-btn" data-chess-promo="' + i + '">' + pieceSVG(pc) + PIECE_KO[t] + '</button>';
    }
    btns.innerHTML = html;
    box.hidden = false;
  }
  function closePromotion() {
    chess.promo = null;
    var box = $id('chessPromo');
    if (box) box.hidden = true;
  }

  function renderChessBoard() {
    var boardEl = $id('chessBoard');
    if (!boardEl) return;
    var st = chess.st;
    var b = st.board;
    var inCheck = isInCheck(st, st.turn);
    var chkColor = inCheck ? st.turn : (chess.gameOver && chess.gameOver.reason === 'checkmate' ? (chess.gameOver.result === 'w' ? 'b' : 'w') : '');
    var chkSq = chkColor ? findKing(b, chkColor) : -1;
    var targetSet = {};
    for (var i = 0; i < chess.legal.length; i++) {
      var lm = chess.legal[i];
      if (lm.from === chess.selected) targetSet[lm.to] = true;
    }
    var order = [];
    if (chess.flip) { for (var q = 63; q >= 0; q--) order.push(q); }
    else { for (var q2 = 0; q2 < 64; q2++) order.push(q2); }
    var html = '';
    for (var pos = 0; pos < 64; pos++) {
      var sq = order[pos];
      var r = rowOf(sq), c = colOf(sq);
      var isLight = ((r + c) % 2) === 0;
      var cls = 'chess-sq ' + (isLight ? 'light' : 'dark');
      if (sq === chkSq) cls += ' check';
      if (chess.lastMove && (chess.lastMove.from === sq || chess.lastMove.to === sq)) cls += ' last';
      if (sq === chess.selected) cls += ' sel';
      if (targetSet[sq]) cls += b[sq] ? ' cap' : ' move';
      var dispRow = pos >> 3, dispCol = pos & 7;
      var coord = '';
      if (dispRow === 7) coord += FILES[c];
      if (dispCol === 0) coord += String(8 - r);
      var coordHtml = coord ? '<span class="chess-coord">' + coord + '</span>' : '';
      html += '<button type="button" class="' + cls + '" data-chess-sq="' + sq + '" aria-label="' + sqName(sq) + (b[sq] ? ' ' + PIECE_KO[b[sq].toUpperCase()] : '') + '">' + pieceSVG(b[sq]) + coordHtml + '</button>';
    }
    boardEl.innerHTML = html;
  }

  function renderChessStatus() {
    var el = $id('chessStatus');
    if (!el) return;
    el.className = 'chess-status';
    var st = chess.st;
    var text = '';
    if (chess.gameOver) {
      el.classList.add('is-over');
      var g = chess.gameOver;
      if (g.reason === 'checkmate') {
        if (chess.mode === 'ai') {
          text = g.result === chess.playerColor ? ('🏆 체크메이트! 내 승리! (AI Lv ' + chess.aiLevel + ' 격파)') : ('🤖 체크메이트! AI(Lv ' + chess.aiLevel + ') 승리');
        } else {
          var wn = g.result === 'w' ? chess.whitePlayer : chess.blackPlayer;
          text = '🏆 체크메이트! ' + playerFullLabel(wn) + ' (' + turnColorLabel(g.result) + ') 승리!';
        }
      } else if (g.reason === 'stalemate') text = '🤝 스테일메이트 — 무승부';
      else if (g.reason === '50move') text = '🤝 50수 규칙 — 무승부';
      else if (g.reason === 'insufficient') text = '🤝 기물 부족 — 무승부';
      else if (g.reason === 'threefold') text = '🤝 3회 반복 — 무승부';
      else text = '🤝 무승부';
    } else if (chess.aiThinking) {
      el.classList.add('is-thinking');
      var engTag = (sf.state === 'ready' && chess.mode === 'ai') ? '⚡ Stockfish' : '🤖 AI';
      text = engTag + '(Lv ' + chess.aiLevel + ' · ' + levelConfig(chess.aiLevel).tier + ') 생각 중...';
    } else {
      var chk = isInCheck(st, st.turn);
      if (chk) el.classList.add('is-check');
      if (chess.mode === 'ai') {
        var who = st.turn === chess.playerColor ? ((st.turn === 'w' ? '⚪' : '⚫') + ' 내 차례 · ' + turnColorLabel(st.turn)) : ('🤖 AI(Lv ' + chess.aiLevel + ') 차례 · ' + turnColorLabel(st.turn));
        text = (chk ? '⚠️ 체크! ' : '') + who;
      } else {
        var nm = st.turn === 'w' ? chess.whitePlayer : chess.blackPlayer;
        text = (chk ? '⚠️ 체크! ' : '') + (st.turn === 'w' ? '⚪ ' : '⚫ ') + playerFullLabel(nm) + ' 차례 · ' + turnColorLabel(st.turn);
      }
    }
    el.textContent = text;
  }

  function renderChessCaptured() {
    var wEl = $id('chessCapByW'), bEl = $id('chessCapByB');
    var sortFn = function (a, b) { return VAL[b.toUpperCase()] - VAL[a.toUpperCase()]; };
    if (wEl) {
      var cw = chess.capturedW.slice().sort(sortFn);
      wEl.innerHTML = cw.length ? cw.map(function (p) { return pieceSVG(p); }).join('') : '<span class="chess-cap-empty">없음</span>';
    }
    if (bEl) {
      var cb = chess.capturedB.slice().sort(sortFn);
      bEl.innerHTML = cb.length ? cb.map(function (p) { return pieceSVG(p); }).join('') : '<span class="chess-cap-empty">없음</span>';
    }
  }

  function renderChessHistory() {
    var el = $id('chessHistory');
    if (!el) return;
    if (!chess.history.length) {
      el.innerHTML = '아직 둔 수가 없어요. 백(⚪)부터 시작!';
      return;
    }
    var html = '';
    var moveNo = 1;
    var i = 0;
    if (chess.history[0].color === 'b') {
      html += '<span class="h-num">' + moveNo + '...</span> <span class="h-mv">' + escapeHtml(chess.history[0].san) + '</span> ';
      i = 1; moveNo = 2;
    }
    for (; i < chess.history.length; i += 2) {
      var w = chess.history[i];
      var bl = chess.history[i + 1];
      html += '<span class="h-num">' + moveNo + '.</span> <span class="h-mv">' + escapeHtml(w.san) + '</span> ';
      if (bl) html += '<span class="h-mv">' + escapeHtml(bl.san) + '</span> ';
      moveNo++;
    }
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
  }

  function renderChessPanels() {
    var badge = $id('chessBadge');
    var aiPanel = $id('chessAiPanel'), p2Panel = $id('chess2pPanel');
    var cfg = levelConfig(chess.aiLevel);
    if (badge) badge.textContent = chess.mode === 'ai' ? (cfg.tier + ' · Lv ' + chess.aiLevel) : '가족 2인 대결';
    if (aiPanel) aiPanel.style.display = chess.mode === 'ai' ? '' : 'none';
    if (p2Panel) p2Panel.style.display = chess.mode === '2p' ? '' : 'none';
    document.querySelectorAll('[data-chess-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-chess-mode') === chess.mode);
    });
    // level UI
    var pill = $id('chessTierPill'), rng = $id('chessLevel'), lvlNum = $id('chessLvlNum');
    if (pill) {
      pill.textContent = cfg.tier;
      pill.className = 'chess-tier-pill' + (chess.aiLevel <= 5 ? '' : (chess.aiLevel <= 10 ? ' t-mid' : (chess.aiLevel <= 15 ? ' t-high' : ' t-master')));
    }
    if (rng && Number(rng.value) !== chess.aiLevel) rng.value = String(chess.aiLevel);
    if (lvlNum) lvlNum.textContent = 'Lv ' + chess.aiLevel;
    document.querySelectorAll('[data-chess-tier]').forEach(function (b) {
      var tv = Number(b.getAttribute('data-chess-tier'));
      var active = (tv === 3 && chess.aiLevel <= 5) || (tv === 8 && chess.aiLevel >= 6 && chess.aiLevel <= 10) || (tv === 13 && chess.aiLevel >= 11 && chess.aiLevel <= 15) || (tv === 18 && chess.aiLevel >= 16);
      b.classList.toggle('active', active);
    });
    document.querySelectorAll('[data-chess-side]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-chess-side') === chess.playerColor);
    });
    var wSel = $id('chessWhitePlayer'), bSel = $id('chessBlackPlayer');
    if (wSel) wSel.value = chess.whitePlayer;
    if (bSel) bSel.value = chess.blackPlayer;
    var ft = $id('chessFlipTurn');
    if (ft) ft.checked = !!chess.flipTurn;
    // records
    var aiRec = $id('chessAiRecord');
    if (aiRec) {
      var a = data.chess.ai;
      aiRec.textContent = '🤖 AI 전적: 🏆 ' + num(a.w) + '승 · 😅 ' + num(a.l) + '패 · 🤝 ' + num(a.d) + '무';
    }
    var famRec = $id('chessFamilyRecord');
    if (famRec) {
      var f = data.chess.family;
      var total = num(f['보성']) + num(f['아라']) + num(f['온유']) + num(f.draw);
      famRec.textContent = total > 0
        ? ('🏆 가족 전적: 보성 ' + num(f['보성']) + '승 · 아라 ' + num(f['아라']) + '승 · 온유 ' + num(f['온유']) + '승 · 🤝 무승부 ' + num(f.draw))
        : '🏆 가족 전적: 아직 대결 기록이 없어요! 첫 대결을 시작해 보세요.';
    }
    var undoBtn = $id('chessUndo');
    if (undoBtn) {
      var canUndo = false;
      if (chess.mode === 'ai') {
        canUndo = !chess.aiThinking && chess.history.some(function (h) { return h.color === chess.playerColor; });
      } else {
        canUndo = chess.history.length > 0;
      }
      undoBtn.disabled = !canUndo;
    }
  }

  function renderChessAll() {
    renderChessPanels();
    renderChessStatus();
    renderChessBoard();
    if (chess.promo) {
      // keep promo overlay visible only if still valid
      if (!chess.promo.moves || !chess.promo.moves.length) closePromotion();
    } else {
      var box = $id('chessPromo');
      if (box) box.hidden = true;
    }
    renderChessCaptured();
    renderChessHistory();
  }

  function initChess() {
    if (!document.getElementById('chess')) return;
    var prefs = data.chess.prefs;
    chess.mode = prefs.mode === '2p' ? '2p' : 'ai';
    chess.aiLevel = clamp(Math.round(prefs.aiLevel || 3), 1, 20);
    chess.playerColor = prefs.playerColor === 'b' ? 'b' : 'w';
    chess.aiColor = chess.playerColor === 'w' ? 'b' : 'w';
    chess.whitePlayer = prefs.white || '보성';
    chess.blackPlayer = prefs.black || '아라';
    if (chess.whitePlayer === chess.blackPlayer) chess.blackPlayer = chess.whitePlayer === '보성' ? '아라' : '보성';
    chess.flipTurn = !!prefs.flipTurn;
    // fill selects
    var wSel = $id('chessWhitePlayer'), bSel = $id('chessBlackPlayer');
    var optsHtml = PLAYER_OPTIONS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('');
    if (wSel) wSel.innerHTML = optsHtml;
    if (bSel) bSel.innerHTML = optsHtml;
    if (wSel) wSel.value = chess.whitePlayer;
    if (bSel) bSel.value = chess.blackPlayer;

    var sec = document.getElementById('chess');
    sec.addEventListener('click', function (e) {
      var modeBtn = e.target.closest('[data-chess-mode]');
      if (modeBtn) {
        var m = modeBtn.getAttribute('data-chess-mode');
        if (m !== 'ai' && m !== '2p') return;
        if (chess.mode === m) return;
        chess.mode = m;
        data.chess.prefs.mode = m;
        saveData();
        startNewChessGame(true);
        showChessToast(m === 'ai' ? '🤖 AI 대결 모드!' : '👥 가족 2인 대결 모드!');
        return;
      }
      var tierBtn = e.target.closest('[data-chess-tier]');
      if (tierBtn) {
        var lv = Number(tierBtn.getAttribute('data-chess-tier'));
        if (isNaN(lv)) return;
        chess.aiLevel = clamp(lv, 1, 20);
        data.chess.prefs.aiLevel = chess.aiLevel;
        saveData();
        onAILevelChanged();
        return;
      }
      var sideBtn = e.target.closest('[data-chess-side]');
      if (sideBtn) {
        var sd = sideBtn.getAttribute('data-chess-side');
        if (sd !== 'w' && sd !== 'b') return;
        if (chess.playerColor === sd) return;
        chess.playerColor = sd;
        data.chess.prefs.playerColor = sd;
        saveData();
        startNewChessGame(false);
        return;
      }
      var sqBtn = e.target.closest('[data-chess-sq]');
      if (sqBtn) {
        handleChessSquare(Number(sqBtn.getAttribute('data-chess-sq')));
        return;
      }
      var promBtn = e.target.closest('[data-chess-promo]');
      if (promBtn) {
        var pi = Number(promBtn.getAttribute('data-chess-promo'));
        if (!chess.promo) return;
        var moves = chess.promo.moves;
        var chosen = null;
        var order = ['Q', 'R', 'B', 'N'];
        for (var i = 0; i < moves.length; i++) {
          if (moves[i].promo && moves[i].promo.toUpperCase() === order[pi]) { chosen = moves[i]; break; }
        }
        if (chosen) { closePromotion(); applyChessMove(chosen, false); }
        return;
      }
      if (e.target.closest('#chessUndo')) { chessUndo(); return; }
      if (e.target.closest('#chessNew')) { startNewChessGame(true); showChessToast('🔄 새 게임 시작!'); return; }
      if (e.target.closest('#chessFlip')) {
        chess.flip = !chess.flip;
        if (chess.mode === '2p' && chess.flipTurn) {
          chess.flipTurn = false;
          data.chess.prefs.flipTurn = false;
          var ftEl = $id('chessFlipTurn'); if (ftEl) ftEl.checked = false;
          saveData();
        }
        renderChessBoard();
        return;
      }
    });
    // promo backdrop cancel
    var promoBox = $id('chessPromo');
    if (promoBox) {
      promoBox.addEventListener('click', function (e) {
        if (e.target === promoBox) { closePromotion(); renderChessBoard(); }
      });
    }
    var rng = $id('chessLevel');
    if (rng) {
      rng.addEventListener('input', function () {
        chess.aiLevel = clamp(Math.round(Number(rng.value) || 1), 1, 20);
        data.chess.prefs.aiLevel = chess.aiLevel;
        saveData();
        onAILevelChanged();
      });
    }
    function bindPlayerSelect(sel, key) {
      if (!sel) return;
      sel.addEventListener('change', function () {
        var val = sel.value;
        if (['보성', '아라', '온유'].indexOf(val) < 0) return;
        if (key === 'white') {
          if (val === chess.blackPlayer) chess.blackPlayer = chess.whitePlayer;
          chess.whitePlayer = val;
        } else {
          if (val === chess.whitePlayer) chess.whitePlayer = chess.blackPlayer;
          chess.blackPlayer = val;
        }
        data.chess.prefs.white = chess.whitePlayer;
        data.chess.prefs.black = chess.blackPlayer;
        saveData();
        renderChessPanels();
        renderChessStatus();
      });
    }
    bindPlayerSelect(wSel, 'white');
    bindPlayerSelect(bSel, 'black');
    var ft = $id('chessFlipTurn');
    if (ft) {
      ft.addEventListener('change', function () {
        chess.flipTurn = !!ft.checked;
        data.chess.prefs.flipTurn = chess.flipTurn;
        saveData();
        updateFlipForTurn();
        renderChessBoard();
      });
    }
    chess.initialized = true;
    updateEngineBadge();
    startNewChessGame(true);
    // Lazy-load Stockfish only when the Chess section is about to enter view
    try {
      if (typeof IntersectionObserver === 'function') {
        var io = new IntersectionObserver(function (entries) {
          for (var k = 0; k < entries.length; k++) {
            if (entries[k].isIntersecting) { io.disconnect(); ensureStockfish(); break; }
          }
        }, { rootMargin: '400px 0px' });
        io.observe(sec);
      } else if (typeof window.addEventListener === 'function') {
        window.addEventListener('load', function () { setTimeout(function () { ensureStockfish(); }, 600); });
      }
    } catch (eIo) { /* lazy init is optional */ }
  }

  // Expose for debugging / verification
  window.SokchoGames = {
    open: openGameModal,
    close: closeGameModal,
    state: function () { return { chess: chess, gm: gm, data: data }; },
    engine: {
      initialState: initialState, parseFEN: parseFEN, genLegal: genLegal, genPseudo: genPseudo,
      makeMove: makeMove, undoMove: undoMove, isAttacked: isAttacked, isInCheck: isInCheck,
      findKing: findKing, toSAN: toSAN, positionKey: positionKey, perft: perft,
      evaluateWhite: evaluateWhite, levelConfig: levelConfig, chooseAIMove: chooseAIMove,
      sqName: sqName, insufficientMaterial: insufficientMaterial, buildFEN: buildFEN,
      uciToLegalMove: uciToLegalMove, stockfishLevelConfig: stockfishLevelConfig
    },
    stockfish: {
      status: function () { return sf.state; },
      version: function () { return sf.version; },
      ensure: ensureStockfish,
      fen: function () { return buildFEN(chess.st); },
      configForLevel: stockfishLevelConfig,
      cancel: cancelStockfishSearch,
      searchFEN: stockfishSearchFEN
    },
    startNewChessGame: startNewChessGame,
    pickQuizQuestions: pickQuizQuestions
  };

  // Init
  try { initChess(); } catch (e) { /* keep page alive even if chess init fails */ }
})();
