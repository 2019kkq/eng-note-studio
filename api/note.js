/* ============================================================
   /api/note — Vercel Serverless Function (Node 18+)
   POST { step: "review1" | "generate" | "review2", ... }

   · API 키는 process.env.GEMINI_API_KEY 에서만 읽습니다 (브라우저에 절대 노출 X)
   · 모델: process.env.GEMINI_MODEL || "gemini-helium" → 실패하면 자동으로 예비 모델로 전환
       기본 순서: gemini-helium → gemini-4-hydrogen → gemini-3.8-flash
       (GEMINI_MODEL 이 설정돼 있으면 그 모델을 먼저, 그다음 예비 모델들을 중복 없이 시도)
       · 시간차 병렬 경주(Staggered Hedge Race):
           - t=0 1순위 단독 출발(빠르면 여기서 끝 → 무료 한도 1회만 사용).
           - 1순위가 429·5xx·'high demand'·overloaded·timeout·not found/unsupported 처럼
             retryable 오류로 일찍 실패하면 기다리지 않고 즉시 다음 모델을 출발시킵니다.
           - 1순위가 아직 응답 중이면 HEDGE_DELAY_MS 뒤에 1순위를 끊지 않고 다음 모델을 병렬 출발.
           - 2×HEDGE_DELAY_MS 뒤에는 3순위(gemini-3.8-flash)까지 병렬 출발하므로,
             앞 모델들이 느릴 때도 세 번째 모델이 SKIPPED_NO_TIME 으로 건너뛰어지지 않습니다.
           - 승자는 HTTP 200이 아니라 extractJson + validateStep 검증까지 통과한 첫 번째 유효 응답.
             승자가 정해지면 나머지 진행 중인 시도는 AbortController.abort() 로 즉시 끊습니다.
       · 시도마다 AbortController 타임아웃을 두어, 한 모델이 멈춰도 Vercel 60초 안에
         예비 모델이 이어서 답할 수 있게 합니다 (전체 예산 57초).
   · thinking(추론) 설정: 정확도를 위해 추론을 끄지 않고 thinkingLevel 을 명시합니다.
       기본 LOW — 실측 결과 기본값(HIGH)·MEDIUM 은 814자 개념 1차 검토에서 25초 시도 타임아웃을 넘겼고,
       LOW 는 추론을 켠 채로 남겨 두면서 속도를 확보하는 단계입니다 (minimal/끄기는 쓰지 않음).
       · 모델이 thinking 설정을 400 으로 거부하면 같은 모델을 thinking 설정만 빼고 한 번 더 시도합니다.
       · 환경변수 GEMINI_THINKING_LEVEL(MEDIUM|HIGH|XHIGH)로 더 깊은 추론을 켤 수 있습니다.
   · 2차 검토(review2)는 노트 JSON 전체를 다시 출력하지 않고, 최소 변경 패치 배열
       (autoFixes: before → after · reason · 선택 path/section)만 받습니다. buildPlan 의 ctx3 에는
       원문 conceptText(상한 12,000자, 넘으면 명시적 안내 문구)가 함께 들어가 “원문에서 빠진 내용”
       검사가 실제로 가능합니다.
   · 키가 없으면 HTTP 200 + { ok:false, code:"NO_API_KEY", setup:[...] } 로
     친절한 설정 가이드를 돌려줍니다 (클라이언트가 안내 카드 + 복붙 모드 전환 버튼 표시)
   ============================================================ */
'use strict';

var DEFAULT_MODEL = 'gemini-helium';
var FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash'];
var API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
var MAX_CONCEPT = 18000;
var MAX_REVIEW2_CONCEPT = 12000;
var NOTE_JSON_MAX = 90000;
var MAX_HINTS = 10;
var MAX_IMAGES = 4;
var MAX_IMAGE_B64 = 3600000;
/* Vercel maxDuration 60초 안에서 JSON 응답을 끝까지 돌려주기 위한 시간 예산 */
var TOTAL_BUDGET_MS = 57000;
var DEADLINE_MARGIN_MS = 500;
var ATTEMPT_TIMEOUT_MS = { review1: 25000, review2: 25000, generate: 28000 };
var MIN_ATTEMPT_MS = 8000;
/* 시간차 병렬 경주(Staggered Hedge Race) 시차 간격(ms).
   t=0 1순위 → 시차 간격마다 다음 모델을 '앞 모델을 끊지 않고' 병렬 출발.
   기본값이면 review1/review2 는 0s·10s·20s, generate 는 0s·12s·24s 에 세 모델이 모두 출발한다. */
var HEDGE_DELAY_MS = { review1: 10000, review2: 10000, generate: 12000 };
var API_VERSION = 'hedge-race-1';
/* 정확도 우선: 추론은 끄지 않는다(minimal/끄기 안 씀).
   실측(2026-12-29 03:09 KST): MEDIUM 은 814자 1차 검토에서 helium·hydrogen 모두 25초 시도 타임아웃.
   LOW 는 추론을 켠 채로 속도를 확보하는 단계 — 기본값 HIGH/중간값 MEDIUM 보다 가볍지만 여전히 thinking 모드. */
var THINKING_LEVELS = { review1: 'LOW', review2: 'LOW', generate: 'LOW' };
var VALID_THINKING_LEVELS = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH'];
var RETRYABLE_HTTP = { 429: true, 500: true, 502: true, 503: true, 504: true };
var RETRYABLE_TEXT = /high demand|overload|temporarily|try again|timeout|timed? ?out|aborted|deadline|unavailable|not found|unsupported|not supported|resource_exhausted|internal error|service error/i;
var MAX_TOKENS = { review1: 8192, generate: 32768, review2: 12288 };

function buildModelChain(envModel) {
  var first = String(envModel == null ? '' : envModel).trim() || DEFAULT_MODEL;
  var list = [first].concat(FALLBACK_MODELS);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var m = String(list[i] == null ? '' : list[i]).trim();
    if (m && out.indexOf(m) < 0) out.push(m);
  }
  return out;
}

function resolveThinkingLevel(step, override) {
  var v = String(override || (typeof process !== 'undefined' && process.env && process.env.GEMINI_THINKING_LEVEL) || '').trim().toUpperCase();
  if (v && VALID_THINKING_LEVELS.indexOf(v) >= 0) return v;
  return THINKING_LEVELS[step] || 'LOW';
}

/* 시차 간격: 인자(테스트용) → 환경변수 GEMINI_HEDGE_DELAY_MS → 단계별 기본값 순으로 정한다. */
function resolveHedgeDelay(step, override) {
  var raw = override != null ? override : (typeof process !== 'undefined' && process.env && process.env.GEMINI_HEDGE_DELAY_MS);
  if (raw != null && raw !== '' && isFinite(Number(raw)) && Number(raw) >= 0) return Number(raw);
  return HEDGE_DELAY_MS[step] != null ? HEDGE_DELAY_MS[step] : 10000;
}

var SYSTEM = '너는 대한민국 고등학교 내신 영어 어법·문법 전문가이자 학습 노트 설계자다. 반드시 설명 문장이나 마크다운 코드펜스 없이, 요청한 스키마에 맞는 유효한 JSON 객체 하나만 출력한다.';

var SETUP_GUIDE = [
  { step: 1, text: 'aistudio.google.com 에 접속해 Google 계정으로 로그인하고 "API 키 만들기(Get API key)"를 눌러 무료 키를 발급받아요. 카드 등록은 필요 없어요.' },
  { step: 2, text: 'Vercel 프로젝트 → Settings → Environment Variables 에서 이름 GEMINI_API_KEY, 값에 방금 만든 키를 넣고 Save 해요.' },
  { step: 3, text: 'Deployments 탭에서 최신 배포의 ⋯ → Redeploy 를 한 번 누르면 자동 AI 모드가 켜져요. (기본 모델 gemini-helium · 원하면 GEMINI_MODEL 로 변경)' }
];

var COMMON_RULES = [
  '[필수 규칙]',
  '1. 응답은 반드시 JSON 객체 하나만 출력하세요. 마크다운 코드펜스(```)나 앞뒤 설명 문장을 붙이지 마세요.',
  '2. 모든 설명은 한국어로 쓰고, 영어 용어·예문은 원문 그대로 둡니다. 고등학생이 바로 읽을 수 있게 쉽고 정확하게 씁니다.',
  '3. 텍스트 강조는 세 가지만: **노랑 형광펜**(핵심 어구·공식), !!빨강!!(함정·오답 주의), ++민트++(정답 포인트). 그 외 마크다운(제목 #, 목록 -, 굵게 __ 등)은 쓰지 마세요.',
  '4. 원문에 없는 내용을 지어내지 말고, 문법 설명은 정확하게(틀린 규칙 금지) 씁니다.',
  '5. JSON 문자열 안의 큰따옴표는 반드시 \\" 로 이스케이프하세요.'
].join('\n');

var NOTE_SCHEMA = [
  '[노트 JSON 스키마 — NoteDoc]',
  '{',
  '  "version": 1,',
  '  "meta": { "title": "과목 큰제목(예: 영어 어법)", "subtitle": "부제(예: 필기노트)", "unit": "단원명", "subject": "영어 어법", "grade": "고1~3 전체", "source": "출처 한 줄(예: 학교·학년도·교재)", "tagline": "한 줄 소개" },',
  '  "corrections": [ { "label": "핵심 수정 한 줄", "sub": "짧은 보충(선택)" } ],  // 3~6개',
  '  "sections": [ { "badge": "PART 1", "title": "섹션 제목", "titleEn": "ENGLISH SUBTITLE(대문자, 선택)", "accent": "sky|mint|rose|lavender|amber", "blocks": [ Block, ... ] } ],',
  '  "final": {',
  '    "badge": "FINAL", "title": "시험 직전 10초 점검", "titleEn": "FINAL CHECK · 10 SECONDS",',
  '    "cheatRows": [ { "key": "핵심어", "value": "한 줄 정리" } ],   // 5~8줄',
  '    "ox": [ { "statement": "OX 진술문", "answer": "O 또는 X", "explain": "한 줄 해설" } ],   // 정확히 10개',
  '    "checklist": [ "핵심 수정 체크 항목" ],   // 4~6개',
  '    "checklistNote": "체크리스트 안내 한 줄"',
  '  }',
  '}',
  '',
  'Block 10종 (type 필수, 모든 필드는 문자열. 배열은 비워도 됨):',
  '1. formula — 핵심 공식·규칙 박스: { "type":"formula", "tag":"1-1", "title":"공식 제목", "formula":"**핵심** 공식 문장", "formulaNote":"보충 설명", "tone":"sky" }',
  '2. bullets — 목록: { "type":"bullets", "tag":"", "title":"제목", "badge":"수정|추가|예외|함정", "tone":"sky", "items":[ { "text":"본문", "sub":"하위 설명(선택)", "badge":"수정(선택)" } ] }',
  '3. cards — 2~3열 비교 카드: { "type":"cards", "tag":"", "title":"제목", "badge":"", "cols":2, "tone":"sky", "arrow":false, "cards":[ { "tone":"sky|mint|rose|lavender|amber|plain", "title":"카드 제목(작게)", "head":"큰 글씨 핵심(선택)", "lines":["본문 줄"], "sub":"보충 한 문장(선택)", "small":["작은 회색 보충"], "ex":"예문(선택)", "warn":"※ 주의 문장(선택)", "badge":"수정|추가|예외|함정" } ], "foot":"카드 아래 한 줄 요약(선택)" }',
  '4. table — 표(2~4열): { "type":"table", "tag":"함정", "title":"표 제목", "headers":["열1","열2"], "rows":[["값","값"]], "foot":"표 아래 한 줄(선택)", "tone":"sky" }',
  '5. flow — 순서·단계 알약 2~4개: { "type":"flow", "tag":"1-3", "title":"제목", "lead":"도입 문장", "steps":["① ...","② ...","③ ..."], "foot":"" }',
  '6. transform — 예문 변형(A → B): { "type":"transform", "tag":"5형식", "title":"제목", "tone":"rose", "from":"He makes me happy.", "fromBadge":"", "fromNote":"", "to":"I am made happy.", "toBadge":"형용사 유지!", "toNote":"happily X", "foot":"" }',
  '7. example — 예문 카드 1~3개: { "type":"example", "tag":"기본", "title":"제목", "items":[ { "en":"영어 예문", "sub":"설명", "tag":"오른쪽 라벨", "tone":"sky" } ] }',
  '8. tree — 판별 순서도: { "type":"tree", "tag":"판별 순서", "title":"제목", "question":"질문?", "branches":[ { "label":"YES", "head":"갈래 제목", "items":[ { "cond":"조건", "result":"결과", "ex":"예문" } ] }, { "label":"NO", "head":"갈래 제목", "items":[ ... ] } ] }',
  '9. check — 스스로 확인 문답: { "type":"check", "items":[ { "q":"질문", "a":"답" } ] }',
  '10. callout — 팁·주의 한 상자: { "type":"callout", "tone":"amber", "label":"제목", "text":"내용" }'
].join('\n');

/* 학년을 나누지 않고 항상 고등 전 범위 통합 기준(고1~3 전체)을 쓴다. */
var UNIFIED_GRADE = '고1~3 전체';
var GRADES = {
  '고1~3 전체': '고등 전 과정 통합 버전. 고1 기초부터 고2 빈출 변형, 고3 수능급 심화·예외까지 빠짐없이 한 노트에 계층적으로 정리(기초 → 빈출 → 심화 표시 권장).'
};
function normGrade(g) {
  /* 예전 호출·저장값('고1'·'고2'·'고3')이 들어와도 오류 없이 통합 기준으로 매핑한다. */
  return UNIFIED_GRADE;
}
var DESIGNS = {
  goodnote: { name: '굿노트 모눈종이', spec: '① 굿노트 모눈종이(손글씨 노트): 파트마다 accent 색을 다르게 하고, 공식은 formula, 개념 묶음은 cards, 예문 변형은 transform, 판별은 tree, 문답은 check로 풍부하게 구성. 섹션마다 check(스스로 확인) 1개 이상. 문장은 짧게 끊어 씀.' },
  textbook: { name: '깔끔 교과서 요약', spec: '② 깔끔 교과서 요약: 논리 순서대로 bullets와 table 위주, 핵심 규칙은 formula, 비교는 cards(cols 2), 예시는 example, 섹션 끝에 check 1개. 도식(transform/tree)은 꼭 필요한 곳에만.' },
  cheat: { name: '시험 직전 치트시트', spec: '③ 시험 직전 암기 치트시트(시험 10분 전 1초 스캔용): 핵심 키워드·공식·함정만 최대한 압축. 긴 설명 문장·서술형 문단 금지, 예문 해설·긴 보충 설명은 넣지 않음. table(2~3열)과 짧은 bullets 위주, transform·cards는 핵심만 한 줄씩. 문장은 20자 안팎으로 짧게. final.ox 정확히 10문항, final.checklist 4~6개, final.cheatRows 5~8줄을 꼭 채움.' },
  infographic: { name: '딥그린 인포그래픽', spec: '④ 딥그린 인포그래픽: 섹션마다 흰 카드에 짧은 핵심만 담아 또렷하게. 공식은 formula, 비교·정리는 cards(cols 2)와 table, 순서는 flow, 변형은 transform, 판별은 tree. 카드 warn에는 짧은 TIP 한 줄. 각 섹션에 check 1개.' },
  sage_grammar: { name: '세이지 어법 끝 정리', spec: '⑤ 세이지 어법 끝 정리(2단 손글씨 노트): 2단 칼럼에 들어가도록 한 블록을 길게 늘어뜨리지 말고 짧은 bullets·cards·table·tree로 잘게 나눠 배치. 핵심 규칙은 formula, 예외·함정은 짧은 callout이나 warn, 예문 변형은 transform. 각 섹션에 check 1개.' },
  core_point: { name: 'CORE POINT 2단', spec: '⑥ CORE POINT 2단(2단 손필기): 각 블록은 제목 + 짧은 내용으로 간결하게. 핵심 규칙은 formula, 비교는 table·cards(cols 2), 예외·함정은 짧은 callout·warn·foot, 예문 변형은 transform. 문장은 30자 안팎으로 짧게. 각 섹션에 check 1개, meta.tagline에 이 단원의 1줄 학습 목표(CORE POINT)를 적음.' },
  flowchart: { name: '플로우차트 손필기', spec: '⑦ 플로우차트 손필기: 도식 중심 구성 — 판별은 tree, 순서·변환은 transform·flow, 핵심 공식은 formula, 비교는 table·cards. 각 블록 제목은 짧게, formulaNote·foot에는 파란 주석처럼 한 줄 보충만. 각 섹션에 check 1개.' }
};
function normDesign(d) { return DESIGNS[d] ? d : 'goodnote'; }
var SEV = { error: '오류', caution: '주의', suggestion: '보완 제안' };

/* ---------------- 프롬프트 조립 (앱의 복붙 프롬프트와 같은 규칙) ---------------- */
function promptReview1(ctx) {
  return [
    '[역할] 너는 고등학교 내신 영어 어법·문법을 꼼꼼하게 검수하는 전문 교사다.',
    '',
    '[검사할 개념]',
    '- 단원: ' + ctx.unit,
    '- 학년 수준: ' + ctx.grade + ' (' + GRADES[ctx.grade] + ')',
    ctx.imageCount ? '- 사진 ' + ctx.imageCount + '장이 함께 첨부되어 있다(교과서·필기 사진). 사진 속 개념과 아래 원문을 함께 검토하라.' : '',
    '',
    '[개념 원문]',
    '<<<원문',
    ctx.conceptText || '(텍스트 없음 — 첨부된 사진을 읽어서 정리)',
    '원문끝>>>',
    (ctx.hints && ctx.hints.length ? [
      '',
      '[0원 사전 체크 참고 포인트 — 규칙 기반 의심 목록(오탐 가능). 원문에서 실제로 맞는지 확인하고 틀린 것만 issues에 넣어라]',
      ctx.hints.map(function (h, i) { return (i + 1) + '. ' + h; }).join('\n')
    ].join('\n') : ''),
    '',
    '[할 일 — 1차 개념 검토]',
    '원문에서 ① 사실과 다른 오류 ② 모호하거나 잘못된 표기 ③ 빠진 예외·조건 ④ 오탈자·어색한 설명을 찾아라.',
    '- 심각도: "error"(개념이 틀려 답이 달라짐) / "caution"(예외 누락·부정확한 표현) / "suggestion"(더 정확하게 다듬을 거리).',
    '- 원문에 실제로 있는 문제만 최대 8개. 억지로 만들지 말 것.',
    '- evidence에는 왜 그런지 한 줄 근거(문법 규칙·공식)를, corrected에는 고친 표현 예시를 적어라.',
    '- 문제가 없으면 issues는 빈 배열 []로.',
    '',
    '[출력 JSON 스키마]',
    '{ "summary": "전체 총평 2~3문장",',
    '  "issues": [ { "id": "r1-1", "severity": "error|caution|suggestion", "title": "지적 한 줄 제목", "location": "원문의 어느 부분", "problem": "무엇이 왜 문제인지 2~3문장", "evidence": "수정 근거 한 줄", "suggestion": "어떻게 고칠지", "corrected": "고친 표현 예시" } ] }',
    '',
    COMMON_RULES
  ].filter(function (l) { return l !== ''; }).join('\n');
}

function promptGenerate(ctx) {
  var acc = ctx.accepted || [], ign = ctx.ignored || [];
  var accLines = acc.length ? acc.map(function (a, i) {
    return (i + 1) + '. [' + (SEV[a.severity] || a.severity) + '] ' + (a.title || '') + ' → 고친 표현: ' + (a.corrected || a.suggestion || '');
  }).join('\n') : '없음';
  var ignLines = ign.length ? ign.map(function (a, i) {
    return (i + 1) + '. [' + (SEV[a.severity] || a.severity) + '] ' + (a.title || '') + ' — 원문대로 유지(수정하지 말 것)';
  }).join('\n') : '없음';
  return [
    '[역할] 너는 고등학교 내신 영어 학습 노트를 만드는 최고의 노트 설계자다.',
    '',
    '[재료]',
    '- 단원: ' + ctx.unit,
    '- 학년 수준: ' + ctx.grade + ' (' + GRADES[ctx.grade] + ')',
    '- 선택한 디자인: ' + DESIGNS[ctx.design].name,
    '- 디자인 지시: ' + DESIGNS[ctx.design].spec,
    '',
    '[확정된 개념 — 1차 검토 결과 반영]',
    '(1) 개념 원문:',
    '<<<원문',
    ctx.conceptText || '(원문 텍스트 없음 — 1차 검토 결과의 고친 표현을 기준으로 정리)',
    '원문끝>>>',
    '(2) 사용자가 반영하기로 한 수정 — 반드시 노트에 반영할 것:',
    accLines,
    "(3) 사용자가 '무시하고 유지'로 정한 항목 — 고치지 말고 원문대로 유지:",
    ignLines,
    '',
    '[할 일 — 노트 작성]',
    '확정된 개념으로 NoteDoc JSON을 만들어라.',
    '- sections는 단원(Part)별로 2~6개, accent는 sky/mint/rose/lavender/amber를 골고루.',
    '- 개념을 빠짐없이 담고, 각 섹션마다 check(스스로 확인 문답)를 1개 이상 넣어라.',
    '- corrections에는 반영한 핵심 수정 3~6개를 { label, sub }로 요약.',
    '- final에는 cheatRows(5~8), ox(정확히 10문항, answer는 "O" 또는 "X"), checklist(4~6)를 반드시 채워라.',
    '- meta.title은 과목명(예: 영어 어법), meta.subtitle는 노트 성격(예: 필기노트), meta.source에는 단원·출처를 적어라.',
    '- meta.grade에는 \'고1~3 전체\'를 그대로 적어라.',
    '- final에는 cheatRows(5~8), ox(정확히 10문항, answer는 "O" 또는 "X"), checklist(4~6)를 반드시 채워라.',
    '',
    NOTE_SCHEMA,
    '',
    COMMON_RULES,
    '',
    '[최종 출력] 위 NoteDoc JSON 객체 하나만 출력하라.'
  ].filter(function (l) { return l !== ''; }).join('\n');
}

function promptReview2(ctx) {
  var concept = String(ctx.conceptText || '');
  var conceptBlock = concept.trim()
    ? [
        '[개념 원문' + (ctx.conceptCut ? ' — 길어서 앞부분만 첨부' : '') + ']',
        '<<<원문',
        concept,
        '원문끝>>>',
        (ctx.conceptCut ? '- ※ 원문이 길어 일부만 첨부했다. 누락(missingFromConcept) 검사는 위에 보인 원문 범위 안에서만 판단하라.' : ''),
        ''
      ]
    : ['[개념 원문]', '(원문 없음 — NOTE_JSON만으로 검사)', ''];
  return [
    '[역할] 너는 완성된 학습 노트를 최종 검수하는 교정 교사다.',
    '',
    '[검사 대상]',
    '- 단원: ' + ctx.unit + ' / 학년 수준: ' + ctx.grade + ' (' + GRADES[ctx.grade] + ') / 디자인: ' + DESIGNS[ctx.design].name,
    '<<<NOTE_JSON',
    JSON.stringify(ctx.note),
    'NOTE_JSON끝>>>',
    '',
  ].concat(conceptBlock).concat([
    '[할 일 — 2차 전체 검토 (패치 전용 · 전체 노트 재출력 금지)]',
    '※ 가장 중요: 노트 JSON 전체를 다시 출력하지 마라. 응답에는 아래 “검토 + 최소 패치 JSON”만 담고, "note" 필드는 절대 넣지 마라.',
    '노트 전체와 원문을 비교하며 5개 영역을 검사하라.',
    '1. 누락 항목 — 원문 개념 중 노트에 빠진 것(있으면 missingFromConcept에 적어라)',
    '2. 앞뒤 용어 일관성 — 같은 개념을 다른 이름으로 쓴 곳',
    '3. 예외 누락 — 빠진 예외·조건',
    '4. 학년 수준 적합성 — ' + ctx.grade + ' 기준(' + GRADES[ctx.grade] + ')에 비해 너무 어렵거나 쉬운 설명',
    '5. 표기 오류 — 오탈자·문장부호·어색한 표현',
    '- 간단한 표기·문장·용어 문제는 네가 직접 고치되, 노트를 다시 쓰지 말고 autoFixes 배열에 “최소 변경 패치”로만 적어라.',
    '  · before: NOTE_JSON의 문자열 값 안에 지금 그대로 들어 있는 정확한 문장/구절(이스케이프 전 실제 텍스트). 짧고 고유하게(보통 4~40자). 말줄임(…, ...) 금지.',
    '  · after: before 자리에 그대로 바꿔 넣을 고친 텍스트.',
    '  · reason: 고친 이유 한 줄. where: 위치 설명(예: "Part 2 · formula 1-2"). section(선택): "PART 2" 또는 섹션 제목. path(선택): 예 "sections[1].blocks[0].formula".',
    '  · 한 패치 = 한 구절만. 전체 노트·전체 섹션·전체 블록을 before/after에 넣지 마라. 최대 10개, 정말 필요한 것만.',
    '  · 고칠 것이 없으면 autoFixes는 []로 둔다.',
    '- 개념 자체의 큰 오류처럼 구조를 바꿔야 하는 문제만 issues에 "fixed": false로 남겨라. 패치로 고친 항목은 "fixed": true와 fixNote.',
    '- 고친 내용이 없어도 verdict·score·summary·checks·issues·missingFromConcept·autoFixes는 항상 모두 포함하라.',
    '- verdict: 남은 큰 문제가 없으면 "pass", 있으면 "revise". score: 0~100.',
    '',
    '[출력 JSON 스키마 — 이 구조 하나만, note 필드 없음]',
    '{ "verdict": "pass 또는 revise", "score": 0~100, "summary": "총평 2문장",',
    '  "checks": [ { "area": "누락 항목|앞뒤 용어 일관성|예외 누락|학년 수준 적합성|표기 오류", "status": "ok|warn", "detail": "한 줄 설명" } ... 5개 영역 모두 ],',
    '  "issues": [ { "id": "r2-1", "severity": "error|caution|suggestion", "title": "...", "detail": "...", "fixed": true, "fixNote": "고친 내용" } ],',
    '  "autoFixes": [ { "where": "어느 위치", "section": "PART 2 (선택)", "path": "sections[1].blocks[0].formula (선택)", "before": "고치기 전 정확한 구절", "after": "고친 구절", "reason": "이유" } ],',
    '  "missingFromConcept": [ "원문에 있지만 노트에서 못 찾은 개념 (없으면 [])" ] }',
    '',
    COMMON_RULES
  ]).filter(function (l) { return l !== ''; }).join('\n');
}

/* ---------------- 요청 검증 ---------------- */
function bad(message, code) { var e = new Error(message); e.code = code || 'BAD_REQUEST'; e.httpStatus = 400; return e; }
function cleanStr(v, max) { return String(v == null ? '' : v).replace(/\u0000/g, '').slice(0, max || 200).trim(); }
function normImages(arr) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  for (var i = 0; i < arr.length && out.length < MAX_IMAGES; i++) {
    var im = arr[i]; if (!im || typeof im !== 'object') continue;
    var mime = cleanStr(im.mimeType || im.mime, 40).toLowerCase();
    var data = String(im.data || '');
    if (!/^image\/(png|jpe?g|webp|gif|heic|heif)$/.test(mime)) continue;
    if (!data || data.length > MAX_IMAGE_B64) continue;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(data.slice(0, 200)) || !/^[A-Za-z0-9+/=\s]+$/.test(data.slice(-200))) continue;
    out.push({ mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime, data: data });
  }
  return out;
}

/* 원문을 상한 안에서 자르되, 잘랐으면 반드시 명시적인 안내 문구를 붙인다 (조용한 절단 금지) */
function conceptWithNotice(raw, max) {
  var t = String(raw == null ? '' : raw).replace(/\u0000/g, '');
  if (t.length <= max) return { text: t, cut: false, length: t.length };
  var rest = t.length - max;
  return {
    text: t.slice(0, max) + '\n[…원문이 길어 여기서 ' + rest.toLocaleString() + '자가 잘렸어요. 파트별로 나눠 진행하면 빠짐없이 처리돼요.]',
    cut: true, length: t.length
  };
}

function cleanHints(arr) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  for (var i = 0; i < arr.length && out.length < MAX_HINTS; i++) {
    var h = cleanStr(arr[i], 220);
    if (h) out.push(h);
  }
  return out;
}

function truncateDeep(node, depth, maxStr) {
  if (depth > 12) return '';
  if (typeof node === 'string') return node.length > maxStr ? node.slice(0, maxStr) + '…' : node;
  if (Array.isArray(node)) return node.map(function (x) { return truncateDeep(x, depth + 1, maxStr); });
  if (node && typeof node === 'object') {
    var o = {};
    for (var k in node) { if (Object.prototype.hasOwnProperty.call(node, k)) o[k] = truncateDeep(node[k], depth + 1, maxStr); }
    return o;
  }
  return node;
}

/* 노트 JSON 이 상한보다 크면 중간을 잘라 JSON 이 깨지지 않게 “안전하게 압축”한다 */
function compactNoteForReview(note) {
  var full = null;
  try { full = JSON.parse(JSON.stringify(note)); } catch (e) { throw bad('검토할 노트(note)를 읽지 못했어요.'); }
  var len = JSON.stringify(full).length;
  if (len <= NOTE_JSON_MAX) return { note: full, compacted: false, length: len };
  var c = JSON.parse(JSON.stringify(full));
  if (Array.isArray(c.sections)) {
    c.sections = c.sections.slice(0, 8).map(function (s) {
      if (s && Array.isArray(s.blocks)) s.blocks = s.blocks.slice(0, 14).map(function (b) { return truncateDeep(b, 0, 500); });
      return s;
    });
  }
  if (c.final && typeof c.final === 'object') c.final = truncateDeep(c.final, 0, 500);
  if (c.corrections) c.corrections = truncateDeep(c.corrections.slice(0, 8), 0, 300);
  if (c.meta) c.meta = truncateDeep(c.meta, 0, 300);
  var len2 = JSON.stringify(c).length;
  if (len2 > NOTE_JSON_MAX) {
    c = truncateDeep(c, 0, 220);
    if (Array.isArray(c.sections)) c.sections = c.sections.map(function (s) { if (s && Array.isArray(s.blocks)) s.blocks = s.blocks.slice(0, 10); return s; });
    len2 = JSON.stringify(c).length;
  }
  return { note: c, compacted: true, length: len2 };
}

function buildPlan(step, body) {
  var unit = cleanStr(body.unit, 80) || '단원 미지정';
  var grade = normGrade(body.grade);
  var design = normDesign(body.design);
  var maxOut = MAX_TOKENS[step];
  if (step === 'review1') {
    var imgs = normImages(body.images);
    var c1 = conceptWithNotice(body.conceptText, MAX_CONCEPT);
    if (!c1.text.trim() && !imgs.length) throw bad('개념 텍스트나 사진이 필요해요.');
    var ctx = { unit: unit, grade: grade, design: design, conceptText: c1.text, imageCount: imgs.length, hints: cleanHints(body.hints) };
    var parts = [{ text: promptReview1(ctx) }];
    imgs.forEach(function (im) { parts.push({ inlineData: { mimeType: im.mimeType, data: im.data } }); });
    return { parts: parts, maxTokens: maxOut, meta: { conceptCut: c1.cut, conceptLength: c1.length } };
  }
  if (step === 'generate') {
    var r1 = (body.review1 && typeof body.review1 === 'object') ? body.review1 : null;
    var c2 = conceptWithNotice(body.conceptText, MAX_CONCEPT);
    if (!c2.text.trim() && !r1) throw bad('개념 텍스트 또는 1차 검토 결과가 필요해요.');
    var accepted = Array.isArray(body.accepted) ? body.accepted.slice(0, 12) : [];
    var ignored = Array.isArray(body.ignored) ? body.ignored.slice(0, 12) : [];
    var ctx2 = { unit: unit, grade: grade, design: design, conceptText: c2.text, accepted: accepted, ignored: ignored };
    return { parts: [{ text: promptGenerate(ctx2) }], maxTokens: maxOut, meta: { conceptCut: c2.cut, conceptLength: c2.length } };
  }
  // review2 — 원문(conceptText) + 노트 JSON 을 함께 넣고, 최소 패치(autoFixes)만 받는다
  var note = body.note;
  if (!note || typeof note !== 'object' || Array.isArray(note) || !Array.isArray(note.sections) || !note.sections.length) throw bad('검토할 노트(note.sections)가 필요해요.');
  var noteCheck = compactNoteForReview(note);
  var c3 = conceptWithNotice(body.conceptText, MAX_REVIEW2_CONCEPT);
  var ctx3 = {
    unit: unit, grade: grade, design: design, note: noteCheck.note,
    conceptText: c3.text, conceptCut: c3.cut, conceptLength: c3.length
  };
  return { parts: [{ text: promptReview2(ctx3) }], maxTokens: maxOut, meta: { conceptCut: c3.cut, conceptLength: c3.length, noteCompacted: noteCheck.compacted, noteLength: noteCheck.length } };
}

/* ---------------- JSON 추출 (코드펜스 제거 + 약한 구문 오류 보정) ---------------- */
function stripFences(text) {
  var t = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
  t = t.replace(/```[a-zA-Z0-9_-]*\s*/g, '').replace(/```/g, '');
  t = t.replace(/'''[a-zA-Z0-9_-]*\s*/g, '');
  return t.trim();
}
function sliceObject(t) {
  var start = t.indexOf('{'); if (start < 0) return null;
  var depth = 0, inStr = false, escp = false;
  for (var i = start; i < t.length; i++) {
    var ch = t[i];
    if (inStr) { if (escp) escp = false; else if (ch === '\\') escp = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return t.slice(start, i + 1); }
  }
  return null;
}
function repair(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\u00A0/g, ' ').replace(/,\s*([}\]])/g, '$1'); }
function extractJson(text) {
  var cleaned = stripFences(text);
  if (!cleaned) return null;
  var sliced = sliceObject(cleaned);
  var cands = [];
  if (sliced) cands.push(sliced);
  cands.push(cleaned);
  for (var i = 0; i < cands.length; i++) {
    try { return JSON.parse(cands[i]); } catch (e) {}
    try { return JSON.parse(repair(cands[i])); } catch (e2) {}
  }
  return null;
}

/* ---------------- Gemini 호출 (1회 시도) ---------------- */
function makeErr(msg, code, opts) {
  var e = new Error(msg);
  e.code = code;
  e.retryable = !!(opts && opts.retryable);
  e.upstreamStatus = opts && opts.upstreamStatus != null ? opts.upstreamStatus : null;
  e.thinkingIssue = !!(opts && opts.thinkingIssue);
  e.elapsedMs = opts && opts.elapsedMs != null ? opts.elapsedMs : null;
  return e;
}

/* 업스트림 오류를 '다음 모델로 넘어갈지(retryable)' 기준으로 분류한다. */
function classifyUpstream(status, statusText, baseMsg, model) {
  var s = String(statusText || '');
  var text = String(baseMsg || '');
  if (status === 400 && /thinking/i.test(text)) {
    return { code: 'THINKING_UNSUPPORTED', retryable: true, thinkingIssue: true, message: '모델(' + model + ')이 thinking 설정을 받지 않았어요: ' + text };
  }
  if (status === 429 || s === 'RESOURCE_EXHAUSTED') {
    return { code: 'RATE_LIMIT', retryable: true, message: '무료 사용량 한도에 닿았거나 요청이 잠시 몰렸어요. (' + model + ') ' + text };
  }
  if ((status === 400 || status === 401) && /api key/i.test(text)) {
    return { code: 'BAD_KEY', retryable: false, message: 'GEMINI_API_KEY가 올바르지 않아요. Vercel 환경변수 값을 다시 확인해 주세요.' };
  }
  if (status === 403) {
    return { code: 'BAD_KEY', retryable: false, message: 'API 키 권한이 없거나 Generative Language API가 꺼져 있어요.' };
  }
  if (status === 404 || /not found|not supported|unsupported/i.test(text)) {
    return { code: 'BAD_MODEL', retryable: true, message: '모델(' + model + ')을 이 API 주소에서 쓸 수 없어요: ' + text };
  }
  if (RETRYABLE_HTTP[status] || RETRYABLE_TEXT.test(text)) {
    var code = status === 503 ? 'OVERLOADED' : (status === 504 ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR');
    return { code: code, retryable: true, message: '모델(' + model + ')이 응답하지 못했어요 (HTTP ' + status + '): ' + text };
  }
  return { code: 'UPSTREAM_ERROR', retryable: false, message: '모델(' + model + ') API 오류 (HTTP ' + status + '): ' + text };
}

async function callGemini(apiKey, model, plan, retryNote, opts) {
  opts = opts || {};
  var timeoutMs = opts.timeoutMs || 25000;
  var parts = plan.parts.slice();
  if (retryNote) parts.push({ text: retryNote });
  var url = API_BASE + '/' + encodeURIComponent(model) + ':generateContent';
  var genConfig = { responseMimeType: 'application/json', maxOutputTokens: plan.maxTokens };
  var thinkingLevel = opts.useThinking === false ? null : (opts.thinkingLevel || null);
  if (thinkingLevel) genConfig.thinkingConfig = { thinkingLevel: thinkingLevel };
  var reqBody = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: parts }],
    generationConfig: genConfig
  };
  var ctrl = new AbortController();
  var timedOut = false;
  /* 경주(hedge race)에서 다른 모델이 먼저 유효한 답을 주면 바깥 AbortController 로 이 시도를 즉시 끊는다. */
  var outer = opts.signal || null;
  var onOuterAbort = null;
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else if (outer.addEventListener) {
      onOuterAbort = function () { ctrl.abort(); };
      outer.addEventListener('abort', onOuterAbort, { once: true });
    }
  }
  function detachOuter() {
    if (outer && onOuterAbort && outer.removeEventListener) { try { outer.removeEventListener('abort', onOuterAbort); } catch (e) {} }
    onOuterAbort = null;
  }
  var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, timeoutMs);
  var startedAt = Date.now();
  var resp = null, rawText = '';
  try {
    resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(reqBody), signal: ctrl.signal });
    rawText = await resp.text();
  } catch (e) {
    clearTimeout(timer);
    detachOuter();
    var isAbort = timedOut || (e && (e.name === 'AbortError' || e.code === 'ABORT_ERR'));
    var ne = makeErr(
      isAbort ? '모델(' + model + ') 응답이 ' + Math.round(timeoutMs / 1000) + '초 안에 오지 않아 시간 초과했어요.' : '모델(' + model + ') 서버에 연결하지 못했어요.',
      isAbort ? 'TIMEOUT' : 'NETWORK', { retryable: true, elapsedMs: Date.now() - startedAt });
    return { ok: false, error: ne, thinkingUsed: null };
  }
  clearTimeout(timer);
  detachOuter();
  var elapsed = Date.now() - startedAt;
  var thinkingUsed = thinkingLevel ? thinkingLevel : 'default';
  var json = null; try { json = JSON.parse(rawText); } catch (e) {}
  if (!resp.ok) {
    var apiErr = (json && json.error) ? json.error : {};
    var cls = classifyUpstream(resp.status, apiErr.status, apiErr.message || ('HTTP ' + resp.status), model);
    var ue = makeErr(cls.message, cls.code, { retryable: cls.retryable, thinkingIssue: cls.thinkingIssue, upstreamStatus: resp.status, elapsedMs: elapsed });
    return { ok: false, error: ue, thinkingUsed: thinkingUsed };
  }
  var pf = json && json.promptFeedback;
  if (pf && pf.blockReason) {
    return { ok: false, error: makeErr('입력 내용이 안전 필터에 걸려 답하지 못했어요 (' + pf.blockReason + ').', 'SAFETY', { retryable: false, elapsedMs: elapsed }), thinkingUsed: thinkingUsed };
  }
  var cand = json && json.candidates && json.candidates[0];
  if (cand && cand.finishReason === 'SAFETY') {
    return { ok: false, error: makeErr('AI가 안전 정책 때문에 답을 만들지 못했어요.', 'SAFETY', { retryable: false, elapsedMs: elapsed }), thinkingUsed: thinkingUsed };
  }
  var text = '';
  if (cand && cand.content && Array.isArray(cand.content.parts)) {
    text = cand.content.parts.filter(function (p) { return p && !p.thought && typeof p.text === 'string'; }).map(function (p) { return p.text; }).join('');
  }
  var usage = (json && json.usageMetadata) ? {
    promptTokens: json.usageMetadata.promptTokenCount || null,
    candidateTokens: json.usageMetadata.candidatesTokenCount || null,
    thoughtTokens: json.usageMetadata.thoughtsTokenCount || null,
    totalTokens: json.usageMetadata.totalTokenCount || null
  } : null;
  return {
    ok: true,
    thinkingUsed: thinkingUsed,
    elapsedMs: elapsed,
    out: { parsed: extractJson(text), text: text, finish: cand && cand.finishReason, truncated: !!(cand && cand.finishReason === 'MAX_TOKENS'), rawHead: String(text || '').slice(0, 500), usage: usage }
  };
}

/* ---------------- 단계별 응답 검증 ---------------- */
function validateStep(step, parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'JSON 객체를 찾지 못했어요', message: 'AI 응답에서 JSON 객체를 찾지 못했어요.' };
  if (step === 'review1') {
    var o = (parsed.review1 && typeof parsed.review1 === 'object') ? parsed.review1 : parsed;
    var issues = Array.isArray(o.issues) ? o.issues : (Array.isArray(o.problems) ? o.problems : null);
    if (!issues) return { ok: false, reason: 'issues 배열이 없어요', message: '1차 검토 응답에 issues 배열이 없어요.' };
    return { ok: true, data: { summary: String(o.summary || ''), issues: issues.filter(function (x) { return x && typeof x === 'object'; }) } };
  }
  if (step === 'generate') {
    var n = (parsed.note && typeof parsed.note === 'object') ? parsed.note : parsed;
    if (!Array.isArray(n.sections) || !n.sections.length) return { ok: false, reason: 'sections 배열이 없어요', message: '노트 응답에 sections 배열이 없어요.' };
    return { ok: true, data: n };
  }
  var r = (parsed.review2 && typeof parsed.review2 === 'object') ? parsed.review2 : parsed;
  var hasAny = r.verdict || r.checks || r.summary || Array.isArray(r.autoFixes) || Array.isArray(r.patches) || Array.isArray(r.issues) || Array.isArray(r.missingFromConcept) || r.note;
  if (!hasAny) return { ok: false, reason: '검토 항목이 없어요', message: '2차 검토 응답에 verdict·checks 같은 항목이 없어요.' };
  /* 2차 검토는 패치 전용(autoFixes) — patch 별칭도 받아 autoFixes로 통일한다 */
  var rawFixes = Array.isArray(r.autoFixes) ? r.autoFixes : (Array.isArray(r.patches) ? r.patches : []);
  var autoFixes = rawFixes.filter(function (f) { return f && typeof f === 'object'; }).slice(0, 20).map(function (f) {
    return {
      where: cleanStr(f.where || f.location || '', 120),
      section: cleanStr(f.section || '', 80),
      path: cleanStr(f.path || '', 120),
      before: String(f.before == null ? '' : f.before).slice(0, 2000),
      after: String(f.after == null ? '' : f.after).slice(0, 2000),
      reason: cleanStr(f.reason || '', 300)
    };
  }).filter(function (f) { return f.before.trim() && f.after !== f.before; });
  var issues = Array.isArray(r.issues) ? r.issues.filter(function (x) { return x && typeof x === 'object'; }).slice(0, 20) : [];
  var missing = Array.isArray(r.missingFromConcept) ? r.missingFromConcept.map(function (x) {
    return cleanStr(typeof x === 'string' ? x : ((x && (x.item || x.text || x.title || x.concept)) || ''), 240);
  }).filter(Boolean).slice(0, 12) : [];
  var data = {
    verdict: r.verdict === 'pass' ? 'pass' : (r.verdict ? 'revise' : undefined),
    score: r.score,
    summary: cleanStr(r.summary || '', 800),
    checks: Array.isArray(r.checks) ? r.checks.filter(function (x) { return x && typeof x === 'object'; }).slice(0, 12) : [],
    issues: issues,
    autoFixes: autoFixes,
    missingFromConcept: missing,
    legacyNote: !!(r.note && typeof r.note === 'object' && Array.isArray(r.note.sections))
  };
  if (data.legacyNote) data.note = r.note;
  return { ok: true, data: data };
}

/* ---------------- 모델 체인 실행: 시간차 병렬 경주(Staggered Hedge Race) ----------------
   t=0 1순위 단독 출발 →
     (a) retryable 오류(429/5xx/high demand/not found/timeout 등)면 기다리지 않고 즉시 다음 모델 출발.
     (b) 앞 모델이 아직 응답 중이면 hedgeDelay 마다 다음 모델을 '앞 모델을 끊지 않고' 병렬 출발
         (기본값이면 2×hedgeDelay 에 3순위까지 출발 → 세 번째 모델이 항상 실행 기회를 얻는다).
   승자는 HTTP 200이 아니라 extractJson + validateStep 검증까지 통과한 첫 번째 유효 응답이며,
   승자가 정해지면 나머지 진행 중인 시도는 AbortController.abort() 로 즉시 끊는다. */
async function generateValid(apiKey, chain, step, plan, opts) {
  opts = opts || {};
  chain = (Array.isArray(chain) && chain.length) ? chain.slice() : buildModelChain();
  var budgetMs = opts.totalBudgetMs || TOTAL_BUDGET_MS;
  var attemptCap = opts.attemptCapMs || ATTEMPT_TIMEOUT_MS[step] || 25000;
  var minAttempt = opts.minAttemptMs != null ? opts.minAttemptMs : MIN_ATTEMPT_MS;
  var baseLevel = resolveThinkingLevel(step, opts.thinkingLevel);
  var startedAt = Date.now();
  /* 전체 예산 안에서 JSON 응답까지 끝내기 위한 전역 마감 시각 (시도별 타임아웃도 이 안에서 자른다) */
  var deadline = startedAt + budgetMs - DEADLINE_MARGIN_MS;
  /* 시차 간격: 예산이 아주 작아도 마지막 모델이 출발 기회(최소 minAttempt)를 잃지 않게 예산 안으로 제한 */
  var hedgeRaw = resolveHedgeDelay(step, opts.hedgeDelayMs);
  var hedgeCap = chain.length > 1 ? Math.floor((budgetMs - 2 * minAttempt) / (chain.length - 1)) : hedgeRaw;
  var hedgeDelay = Math.max(0, Math.min(hedgeRaw, Math.max(hedgeCap, 0)));

  return await new Promise(function (resolve) {
    var records = [];          // { i: 체인 순서, order, rec } — 응답 attempts 는 체인 순서로 정렬해 돌려준다
    var noThinking = {};
    var active = {};           // i -> 진행 중인 시도 { i, model, trigger, launchedAt, ctrl, thinking }
    var nextIndex = 0;         // 아직 출발하지 않은 다음 모델의 체인 순서
    var hedgeTimer = null;
    var hedgesUsed = 0;
    var done = false;
    var lastErr = null;

    function remaining() { return budgetMs - (Date.now() - startedAt); }
    function activeCount() { return Object.keys(active).length; }
    function addRec(i, r) { records.push({ i: i, order: records.length, rec: r }); }
    function sortedAttempts() {
      return records.slice().sort(function (a, b) { return (a.i - b.i) || (a.order - b.order); })
        .map(function (x) { return x.rec; });
    }
    function clearHedge() { if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; } }
    function finish(payload) {
      done = true;
      clearHedge();
      payload.hedged = hedgesUsed > 0;
      payload.hedgeDelayMs = hedgeDelay;
      payload.elapsedMs = Date.now() - startedAt;
      payload.attempts = sortedAttempts();
      resolve(payload);
    }

    /* 진행 중인 다른 모델의 시도는 즉시 abort 하고 attempts 에 ABORTED 로 남긴다 */
    function abortOthers(keepIndex) {
      for (var k in active) {
        if (!Object.prototype.hasOwnProperty.call(active, k)) continue;
        var a = active[k];
        if (a.i === keepIndex) continue;
        delete active[k];
        addRec(a.i, { model: a.model, outcome: 'ABORTED', ms: Date.now() - a.launchedAt, thinking: a.thinking, startedAt: a.launchedAt - startedAt, trigger: a.trigger });
        try { a.ctrl.abort(); } catch (e) {}
      }
    }

    function declareWinner(keepIndex, model, out, check, thinkingUsed, trigger) {
      if (done) return;
      done = true;
      clearHedge();
      delete active[keepIndex];
      abortOthers(keepIndex);
      finish({ ok: true, model: model, trigger: trigger, index: keepIndex, out: out, check: check, thinkingUsed: thinkingUsed });
    }

    function declareFatal(keepIndex, err) {
      if (done) return;
      done = true;
      clearHedge();
      delete active[keepIndex];
      abortOthers(keepIndex);
      finish({ ok: false, error: err });
    }

    function markSkipped() {
      while (nextIndex < chain.length) {
        addRec(nextIndex, { model: chain[nextIndex], outcome: 'SKIPPED_NO_TIME', ms: 0, startedAt: Date.now() - startedAt, trigger: 'skipped' });
        nextIndex++;
      }
    }

    function launchNext(trigger) {
      if (done || nextIndex >= chain.length) return;
      if (remaining() < minAttempt) { markSkipped(); pump(); return; }
      var i = nextIndex++;
      if (trigger === 'hedge') hedgesUsed++;
      var launchedAt = Date.now();
      var model = chain[i];
      runModel(i, model, trigger, launchedAt).catch(function (e) {
        if (done || !active[i]) return;
        addRec(i, { model: model, outcome: 'INTERNAL', ms: Date.now() - launchedAt, startedAt: launchedAt - startedAt, trigger: trigger, reason: String((e && e.message) || e).slice(0, 200) });
        failAndPump(i, makeErr('AI 응답을 처리하다 문제가 생겼어요: ' + String((e && e.message) || e), 'UPSTREAM_ERROR', { retryable: true }));
      });
    }

    /* 진행 중인 시도가 없을 때만 다음 모델을 출발시킨다 (체인 예비 전환 또는 최종 실패) */
    function pump() {
      if (done || activeCount() > 0) return;
      if (nextIndex >= chain.length) { finish({ ok: false, error: lastErr }); return; }
      launchNext(nextIndex === 0 ? 'primary' : 'fallback');
    }

    /* 시차 출발: 앞 모델은 끊지 않고 다음 모델을 병렬로 출발시킨다 */
    function onHedge() {
      hedgeTimer = null;
      if (done || nextIndex >= chain.length) return;
      if (activeCount() === 0) { pump(); return; }
      launchNext('hedge');
    }

    function scheduleHedge() {
      clearHedge();
      if (done || nextIndex >= chain.length) return;
      hedgeTimer = setTimeout(onHedge, hedgeDelay);
    }

    function failAndPump(i, err) {
      delete active[i];
      lastErr = err;
      if (!err || !err.retryable) { declareFatal(i, err || makeErr('모델이 응답하지 못했어요.', 'UPSTREAM_ERROR', { retryable: false })); return; }
      pump();
    }

    async function runModel(i, model, trigger, launchedAt) {
      var ctrl = new AbortController();
      var useThinking = !noThinking[model];
      var thinking = useThinking ? baseLevel : null;
      active[i] = { i: i, model: model, trigger: trigger, launchedAt: launchedAt, ctrl: ctrl, thinking: thinking };
      scheduleHedge();
      function timeoutFor() { return Math.max(1, Math.min(attemptCap, deadline - Date.now())); }
      function rec(t0, extra) {
        var o = { model: model, startedAt: t0 - startedAt, trigger: trigger };
        for (var k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k]; }
        return o;
      }

      var t0 = Date.now();
      var r = await callGemini(apiKey, model, plan, null, { timeoutMs: timeoutFor(), thinkingLevel: thinking, signal: ctrl.signal });
      if (done) return;

      /* 모델이 thinking 설정을 거부(400)하면 추론을 끄는 대신 '설정 없음(모델 기본값)'으로 같은 모델을 한 번 더 시도 */
      if (!r.ok && r.error.thinkingIssue && useThinking) {
        noThinking[model] = true;
        active[i].thinking = null;
        addRec(i, rec(t0, { outcome: 'THINKING_RETRY', ms: Date.now() - t0, status: r.error.upstreamStatus, thinking: thinking }));
        if (remaining() < minAttempt) { failAndPump(i, r.error); return; }
        t0 = Date.now();
        r = await callGemini(apiKey, model, plan, null, { timeoutMs: timeoutFor(), thinkingLevel: null, signal: ctrl.signal });
        if (done) return;
      }

      if (!r.ok) {
        addRec(i, rec(t0, { outcome: r.error.code, status: r.error.upstreamStatus, ms: Date.now() - t0, thinking: r.thinkingUsed, reason: String(r.error.message || '').slice(0, 200) }));
        failAndPump(i, r.error);
        return;
      }

      var out = r.out;
      var check = validateStep(step, out.parsed);
      if (check.ok) {
        addRec(i, rec(t0, { outcome: 'OK', ms: Date.now() - t0, thinking: r.thinkingUsed }));
        declareWinner(i, model, out, check, r.thinkingUsed, trigger);
        return;
      }
      if (out.truncated) {
        addRec(i, rec(t0, { outcome: 'TRUNCATED', ms: Date.now() - t0, thinking: r.thinkingUsed }));
        failAndPump(i, makeErr('응답이 길어져 중간에 잘렸어요. 다시 시도해 주세요.', 'TRUNCATED', { retryable: true, elapsedMs: Date.now() - t0 }));
        return;
      }
      addRec(i, rec(t0, { outcome: 'BAD_JSON', ms: Date.now() - t0, thinking: r.thinkingUsed, reason: check.reason }));

      /* JSON 형식만 어긋난 경우: 같은 모델에 형식 교정을 붙여 한 번 더 (시간이 남을 때만) */
      if (remaining() >= minAttempt) {
        var t1 = Date.now();
        var r2 = await callGemini(apiKey, model, plan, '이전 응답을 JSON으로 읽지 못했거나 스키마가 맞지 않았습니다(' + check.reason + '). 설명·코드펜스 없이 스키마에 맞는 JSON 객체 하나만 다시 출력하세요.', { timeoutMs: timeoutFor(), thinkingLevel: noThinking[model] ? null : baseLevel, signal: ctrl.signal });
        if (done) return;
        if (r2.ok) {
          var check2 = validateStep(step, r2.out.parsed);
          if (check2.ok) {
            addRec(i, rec(t1, { outcome: 'OK_JSON_RETRY', ms: Date.now() - t1, thinking: r2.thinkingUsed }));
            declareWinner(i, model, r2.out, check2, r2.thinkingUsed, trigger);
            return;
          }
          addRec(i, rec(t1, { outcome: r2.out.truncated ? 'TRUNCATED' : 'BAD_JSON_RETRY', ms: Date.now() - t1, thinking: r2.thinkingUsed, reason: check2.reason }));
          failAndPump(i, makeErr(r2.out.truncated ? '응답이 길어져 중간에 잘렸어요. 다시 시도해 주세요.' : 'AI가 유효한 JSON을 돌려주지 않았어요.', r2.out.truncated ? 'TRUNCATED' : 'BAD_JSON', { retryable: true, elapsedMs: Date.now() - t1 }));
          return;
        }
        addRec(i, rec(t1, { outcome: r2.error.code, status: r2.error.upstreamStatus, ms: Date.now() - t1, thinking: r2.thinkingUsed, reason: String(r2.error.message || '').slice(0, 200) }));
        if (!r2.error.retryable) { declareFatal(i, r2.error); return; }
        failAndPump(i, r2.error);
        return;
      }
      /* 시간이 없어 교정 재시도도 못 하면 이 모델은 실패로 보고 다음 모델로 */
      failAndPump(i, makeErr('AI가 유효한 JSON을 돌려주지 않았어요.', 'BAD_JSON', { retryable: true }));
    }

    pump();   /* t=0: 1순위 단독 출발 */
  });
}

function failureHttpStatus(code) {
  if (code === 'RATE_LIMIT') return 429;
  if (code === 'OVERLOADED' || code === 'TIMEOUT' || code === 'UPSTREAM_TIMEOUT' || code === 'NETWORK') return 503;
  return 502;
}

function send(res, status, obj) {
  /* 어느 버전의 함수가 배포됐는지 응답만으로 확인할 수 있게 버전 표시를 붙인다 (배포 확인용). */
  if (obj && typeof obj === 'object' && !obj.apiVersion) obj.apiVersion = API_VERSION;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

/* ---------------- 핸들러 ---------------- */
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  if (req.method !== 'POST') return send(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'POST 요청만 받아요.' });

  var body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { ok: false, code: 'BAD_REQUEST', message: '요청 본문(JSON)을 읽지 못했어요.' });

  var step = body.step;
  if (['review1', 'generate', 'review2'].indexOf(step) < 0) return send(res, 400, { ok: false, code: 'BAD_STEP', message: 'step은 "review1", "generate", "review2" 중 하나여야 해요.' });

  var apiKey = process.env.GEMINI_API_KEY;
  var chain = buildModelChain(process.env.GEMINI_MODEL);
  var primary = chain[0];

  if (!apiKey) {
    return send(res, 200, {
      ok: false, code: 'NO_API_KEY',
      message: '자동 AI 모드를 쓰려면 Vercel 환경변수 GEMINI_API_KEY에 무료 Gemini API 키가 필요해요.',
      modelDefault: DEFAULT_MODEL, model: primary, models: chain, setup: SETUP_GUIDE,
      fallback: { mode: 'copy', label: '복붙 AI 모드로 바로 체험하기' }
    });
  }

  var plan;
  try { plan = buildPlan(step, body); }
  catch (err) { return send(res, err.httpStatus || 400, { ok: false, code: err.code || 'BAD_REQUEST', message: err.message }); }

  var result = await generateValid(apiKey, chain, step, plan);
  var hedgeInfo = {
    hedged: !!result.hedged,
    hedgeDelayMs: result.hedgeDelayMs != null ? result.hedgeDelayMs : resolveHedgeDelay(step),
    elapsedMs: result.elapsedMs != null ? result.elapsedMs : null
  };
  if (!result.ok) {
    var le = result.error || makeErr('모든 모델이 응답하지 못했어요.', 'UPSTREAM_ERROR', { retryable: false });
    var tried = result.attempts.filter(function (a) { return a.outcome !== 'SKIPPED_NO_TIME' && a.outcome !== 'ABORTED'; });
    var lastModel = tried.length ? tried[tried.length - 1].model : chain[chain.length - 1];
    var triedModels = [];
    tried.forEach(function (a) { if (triedModels.indexOf(a.model) < 0) triedModels.push(a.model); });
    var msg = triedModels.length > 1
      ? 'AI 모델 ' + triedModels.length + '개(' + triedModels.join(', ') + ')를 시차 병렬로 시도했지만 마무리하지 못했어요. 마지막 원인(' + lastModel + '): ' + (le.message || '알 수 없는 오류')
      : 'AI 호출을 마무리하지 못했어요 (' + lastModel + '): ' + (le.message || '알 수 없는 오류');
    return send(res, failureHttpStatus(le.code), {
      ok: false, code: le.code || 'UPSTREAM_ERROR', message: msg,
      detail: le.message || '', model: lastModel, modelsTried: triedModels,
      hedged: hedgeInfo.hedged, hedgeDelayMs: hedgeInfo.hedgeDelayMs, elapsedMs: hedgeInfo.elapsedMs,
      thinking: { requested: resolveThinkingLevel(step), level: null },
      attempts: result.attempts,
      meta: { race: 'staggered-hedge', winnerModel: null, winnerTrigger: null, hedgeDelayMs: hedgeInfo.hedgeDelayMs, elapsedMs: hedgeInfo.elapsedMs, budgetMs: TOTAL_BUDGET_MS }
    });
  }

  var usedModel = result.model;
  var requestedThinking = resolveThinkingLevel(step);
  return send(res, 200, {
    ok: true, step: step,
    model: usedModel,
    modelDefault: primary,
    fallbackUsed: usedModel !== primary,
    hedged: hedgeInfo.hedged,
    winnerTrigger: result.trigger || null,
    hedgeDelayMs: hedgeInfo.hedgeDelayMs,
    elapsedMs: hedgeInfo.elapsedMs,
    thinking: { requested: requestedThinking, level: result.thinkingUsed },
    attempts: result.attempts,
    meta: { race: 'staggered-hedge', winnerModel: usedModel, winnerTrigger: result.trigger || null, hedgeDelayMs: hedgeInfo.hedgeDelayMs, elapsedMs: hedgeInfo.elapsedMs, budgetMs: TOTAL_BUDGET_MS },
    data: result.check.data,
    usage: result.out.usage || null
  });
};

/* 테스트용 내보내기 (Vercel 런타임에는 영향 없음) */
module.exports._test = {
  buildPlan: buildPlan, validateStep: validateStep, extractJson: extractJson,
  promptReview1: promptReview1, promptGenerate: promptGenerate, promptReview2: promptReview2,
  GRADES: GRADES, normGrade: normGrade, DESIGNS: DESIGNS, normDesign: normDesign,
  DEFAULT_MODEL: DEFAULT_MODEL, FALLBACK_MODELS: FALLBACK_MODELS,
  ATTEMPT_TIMEOUT_MS: ATTEMPT_TIMEOUT_MS, TOTAL_BUDGET_MS: TOTAL_BUDGET_MS, THINKING_LEVELS: THINKING_LEVELS,
  MAX_CONCEPT: MAX_CONCEPT, MAX_REVIEW2_CONCEPT: MAX_REVIEW2_CONCEPT, NOTE_JSON_MAX: NOTE_JSON_MAX, MAX_TOKENS: MAX_TOKENS,
  conceptWithNotice: conceptWithNotice, compactNoteForReview: compactNoteForReview, cleanHints: cleanHints,
  buildModelChain: buildModelChain, resolveThinkingLevel: resolveThinkingLevel,
  HEDGE_DELAY_MS: HEDGE_DELAY_MS, resolveHedgeDelay: resolveHedgeDelay, DEADLINE_MARGIN_MS: DEADLINE_MARGIN_MS,
  MIN_ATTEMPT_MS: MIN_ATTEMPT_MS, API_VERSION: API_VERSION,
  callGemini: callGemini, generateValid: generateValid, classifyUpstream: classifyUpstream
};
