/* ============================================================
   app.js — 영어 AI 노트 스튜디오 7단계 흐름 제어
   복붙 AI 전용 — 정밀 프롬프트 복사(+ ChatGPT/Claude 열기) → JSON 붙여넣기
   · 입력 글 실시간 분석(ai_reco.js) → 단계별 추천 AI · 끊김 진단 · 이어 쓰기
   · 서버(/api/note) 호출 없음 (api/note.js는 비활성 보존)
   보너스: 샘플로 7단계 바로 체험
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = NoteRender.escHtml;
  var fmt = NoteRender.fmtText;
  var TONES = NoteRender.TONES;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  var LS_MODE = 'engNoteStudio.mode';
  var LS_PREFS = 'engNoteStudio.prefs.v1';
  var LS_LIB = 'engNoteStudio.library.v1';
  var SAMPLE = window.SAMPLE;

  var SEV = { error: '오류', caution: '주의', suggestion: '보완 제안' };
  var BLOCK_TYPES = { formula: 1, bullets: 1, cards: 1, table: 1, flow: 1, transform: 1, example: 1, tree: 1, check: 1, callout: 1 };
  var CHECK_AREAS = ['누락 항목', '앞뒤 용어 일관성', '예외 누락', '학년 수준 적합성', '표기 오류'];
  /* 한 번에 생성(oneshot) 프롬프트에 원문을 자르지 않고 그대로 넣을 수 있는 최대 글자 수.
     이 한도를 넘으면 원문을 몰래 자르지 않고, 명확히 경고한 뒤 단계별 자동 분할로 유도한다. */
  var ONESHOT_CHAR_LIMIT = 18000;
  var TIP_JSON = '```json 코드블록과 앞뒤 설명은 자동으로 지워요. AI 답변은 코드박스 오른쪽 위 복사 버튼 한 번으로 복사해 오세요. 그래도 안 되면 AI에게 “설명 없이 ```json 코드블록 안에 JSON 객체 하나만 다시 출력해 줘”라고 부탁해 보세요.';

  var AI = window.AIRecommend || null;
  var CONTINUE_PROMPT_DEFAULT = '[이어 쓰기 요청]\n위 JSON이 중간에 끊겼습니다. 끊긴 지점부터 끝까지 이어서 출력하되, 복사 버튼이 생기도록 반드시 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에 이어지는 JSON만 출력하세요. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.';

  var state = {
    mode: 'copy', /* 복붙 AI 전용 — 고정값 (예전 localStorage에 \'auto\'가 있어도 loadPrefs에서 강제로 copy로 바꾼다) */
    step: 1, maxStep: 1,
    unit: '', grade: '고1~3 전체', conceptText: '',
    design: 'goodnote', designPurpose: 'auto', sample: false,
    review1: null, decisions: {}, note: null, review2: null,
    loading: null, copyTab: 'one', zoom: 'fit',
    confirmCopy: null, inspectOpen: {}, promptOpen: {},
    library: [], currentId: null, autoPlaying: false,
    trapFindings: [], trapPick: {}, trapOpen: true,
    progress: null, copyPart: 1, copyPartNotes: {}, copyR1Parts: {},
    review2Undo: null,
    s5Folded: false, s5Reopen: false,
    lnPreviewOpen: false,
    editMode: false, editOrig: {}, editUndo: [], examMode: false, guard: null, guardApplied: []
  };

  /* ============================================================
     유틸
     ============================================================ */
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  function savePrefs() { lsSet(LS_PREFS, JSON.stringify({ design: state.design, grade: state.grade, designPurpose: state.designPurpose })); lsSet(LS_MODE, state.mode); }
  function loadPrefs() {
    /* 복붙 AI 전용 개편: 예전에 localStorage에 mode='auto'가 저장돼 있어도 항상 'copy'로 강제 전환한다. */
    state.mode = 'copy';
    if (lsGet(LS_MODE) !== 'copy') { try { window.localStorage.setItem(LS_MODE, 'copy'); } catch (e) {} }
    try {
      var p = JSON.parse(lsGet(LS_PREFS) || '{}');
      if (p && isDesign(p.design)) state.design = p.design;
      if (p && p.grade) state.grade = normGrade(p.grade, state.grade);
      if (p && p.designPurpose) state.designPurpose = (AI && AI.normalizePurpose) ? AI.normalizePurpose(p.designPurpose) : 'auto';
    } catch (e) {}
    try {
      var lib = JSON.parse(lsGet(LS_LIB) || '[]');
      if (Array.isArray(lib)) state.library = lib.filter(function (x) { return x && x.id && x.note && Array.isArray(x.note.sections); });
    } catch (e) { state.library = []; }
  }
  function persistLibrary() {
    var ok = lsSet(LS_LIB, JSON.stringify(state.library));
    if (!ok) toast('보관함 저장 공간이 부족해요 — 오래된 노트를 지우고 다시 시도해 주세요');
    updateLibCount();
    return ok;
  }
  function updateLibCount() { $('#libCount').textContent = String(state.library.length); }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function debounce(fn, ms) { var t = null; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  function str(v, d) {
    if (v == null) return d == null ? '' : d;
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    try { return JSON.stringify(v); } catch (e) { return d == null ? '' : d; }
  }
  function slug(s) { return String(s || 'note').replace(/[^\w가-힣]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'note'; }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function copyText(text, okMsg) {
    var done = function () { toast(okMsg || '📋 프롬프트를 복사했어요'); };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy'); ta.remove();
        if (ok) { done(); return; }
      } catch (e) {}
      toast('복사가 안 됐어요 — ‘프롬프트 전문 펼쳐 보기’에서 직접 선택해 복사해 주세요');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  /* ============================================================
     프롬프트 조립 (복붙 AI · 서버 api/note.js와 같은 규칙)
     ============================================================ */
  var COMMON_RULES = [
    '[필수 규칙]',
    '1. 복사 버튼이 생기도록 반드시 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에만 유효한 JSON 객체 하나를 출력하세요. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.',
    '2. 모든 설명은 한국어로 쓰고, 영어 용어·예문은 원문 그대로 둡니다. 고등학생이 바로 읽을 수 있게 쉽고 정확하게 씁니다.',
    '3. 텍스트 강조는 세 가지만: **노랑 형광펜**(핵심 어구·공식), !!빨강!!(함정·오답 주의), ++민트++(정답 포인트). 그 외 마크다운(제목 #, 목록 -, 굵게 __ 등)은 쓰지 마세요.',
    '4. 원문에 없는 내용을 지어내지 말고, 문법 설명은 정확하게(틀린 규칙 금지) 씁니다.',
    '5. JSON 문자열 안의 큰따옴표는 반드시 \\" 로 이스케이프하세요.',
    "6. 예외가 있는 규칙(예: 전치사+that 불가여도 접속사 in that='~라는 점에서' 가능, suggest 암시 vs 제안, resemble은 수동태 불가 타동사)은 절대 '무조건 불가'로 단정하지 말고 예외 1줄을 반드시 병기하라.",
    "7. 핵심 수정 칩(corrections)과 제목·설명에는 임시 메모, 메타 코멘트, 의미 없는 괄호 문구(예: 오타 수정 과정 설명)를 절대 쓰지 말고 최종 정리 문구만 깔끔하게 적으세요."
  ].join('\n');

  var NOTE_SCHEMA = [
    '[노트 JSON 스키마 — NoteDoc]',
    '{',
    '  "version": 1,',
    '  "meta": { "title": "과목 큰제목(예: 영어 어법)", "subtitle": "부제(예: 필기노트)", "unit": "단원명", "subject": "영어 어법", "grade": "고1~3 전체", "source": "출처 한 줄(예: 학교·학년도·교재)", "tagline": "한 줄 소개" },',
    '  "corrections": [ { "label": "핵심 수정 한 줄", "sub": "짧은 보충(선택)" } ],  // 3~6개',
    '  "sections": [',
    '    { "badge": "PART 1", "title": "섹션 제목", "titleEn": "ENGLISH SUBTITLE(대문자, 선택)", "accent": "sky|mint|rose|lavender|amber",',
    '      "blocks": [ Block, ... ] }',
    '  ],',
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
    '2. bullets — 목록(한 줄 설명 + 하위 설명): { "type":"bullets", "tag":"", "title":"제목", "badge":"수정|추가|예외|함정", "tone":"sky", "items":[ { "text":"본문", "sub":"하위 설명(선택)", "badge":"수정(선택)" } ] }',
    '3. cards — 2~3열 비교 카드: { "type":"cards", "tag":"", "title":"제목", "badge":"", "cols":2, "tone":"sky", "arrow":false, "cards":[ { "tone":"sky|mint|rose|lavender|amber|plain", "title":"카드 제목(작게)", "head":"큰 글씨 핵심(선택)", "lines":["본문 줄"], "sub":"보충 한 문장(선택)", "small":["작은 회색 보충"], "ex":"예문(선택)", "warn":"※ 주의 문장(선택)", "badge":"수정|추가|예외|함정" } ], "foot":"카드 아래 한 줄 요약(선택)" }',
    '4. table — 표(2~4열): { "type":"table", "tag":"함정", "title":"표 제목", "headers":["열1","열2"], "rows":[["값","값"]], "foot":"표 아래 한 줄(선택)", "tone":"sky" }',
    '5. flow — 순서·단계 알약 2~4개: { "type":"flow", "tag":"1-3", "title":"제목", "lead":"도입 문장", "steps":["① ...","② ...","③ ..."], "foot":"" }',
    '6. transform — 예문 변형(A → B): { "type":"transform", "tag":"5형식", "title":"제목", "tone":"rose", "from":"He makes me happy.", "fromBadge":"", "fromNote":"", "to":"I am made happy.", "toBadge":"형용사 유지!", "toNote":"happily X", "foot":"" }',
    '7. example — 예문 카드 1~3개: { "type":"example", "tag":"기본", "title":"제목", "items":[ { "en":"영어 예문", "sub":"설명", "tag":"오른쪽 라벨", "tone":"sky" } ] }',
    '8. tree — 판별 순서도(질문 → YES/NO 갈래 → 각 2개 결과): { "type":"tree", "tag":"판별 순서", "title":"제목", "question":"질문?", "branches":[ { "label":"YES", "head":"갈래 제목", "items":[ { "cond":"조건", "result":"결과", "ex":"예문" } ] }, { "label":"NO", "head":"갈래 제목", "items":[ ... ] } ] }',
    '9. check — 스스로 확인 문답: { "type":"check", "items":[ { "q":"질문", "a":"답" } ] }',
    '10. callout — 팁·주의 한 상자: { "type":"callout", "tone":"amber", "label":"제목", "text":"내용" }'
  ].join('\n');

  function designSpec(d) {
    if (d === 'goodnote') return '① 굿노트 모눈종이(손글씨 노트): 파트마다 accent 색을 다르게 하고, 공식은 formula, 개념 묶음은 cards, 예문 변형은 transform, 판별은 tree, 문답은 check로 풍부하게 구성. 섹션마다 check(스스로 확인) 1개 이상. 문장은 짧게 끊어 씀.';
    if (d === 'textbook') return '② 깔끔 교과서 요약: 논리 순서대로 bullets와 table 위주, 핵심 규칙은 formula, 비교는 cards(cols 2), 예시는 example, 섹션 끝에 check 1개. 도식(transform/tree)은 꼭 필요한 곳에만.';
    if (d === 'cheat') return '③ 시험 직전 암기 치트시트(시험 10분 전 1초 스캔용): 핵심 키워드·공식·함정만 최대한 압축. 긴 설명 문장·서술형 문단 금지, 예문 해설·긴 보충 설명은 넣지 않음. table(2~3열)과 짧은 bullets 위주, transform·cards는 핵심만 한 줄씩. 문장은 20자 안팎으로 짧게. final.ox 정확히 10문항, final.checklist 4~6개, final.cheatRows 5~8줄을 꼭 채움.';
    if (d === 'infographic') return '④ 딥그린 인포그래픽: 섹션마다 흰 카드에 짧은 핵심만 담아 또렷하게. 공식은 formula, 비교·정리는 cards(cols 2)와 table, 순서는 flow, 변형은 transform, 판별은 tree. 카드 warn에는 짧은 TIP 한 줄. 각 섹션에 check 1개.';
    if (d === 'sage_grammar') return '⑤ 세이지 어법 끝 정리(2단 손글씨 노트): 2단 칼럼에 들어가도록 한 블록을 길게 늘어뜨리지 말고 짧은 bullets·cards·table·tree로 잘게 나눠 배치. 핵심 규칙은 formula, 예외·함정은 짧은 callout이나 warn, 예문 변형은 transform. 각 섹션에 check 1개.';
    if (d === 'core_point') return '⑥ CORE POINT 2단(2단 손필기): 각 블록은 제목 + 짧은 내용으로 간결하게. 핵심 규칙은 formula, 비교는 table·cards(cols 2), 예외·함정은 짧은 callout·warn·foot, 예문 변형은 transform. 문장은 30자 안팎으로 짧게. 각 섹션에 check 1개, meta.tagline에 이 단원의 1줄 학습 목표(CORE POINT)를 적음.';
    if (d === 'flowchart') return '⑦ 플로우차트 손필기: 도식 중심 구성 — 판별은 tree, 순서·변환은 transform·flow, 핵심 공식은 formula, 비교는 table·cards. 각 블록 제목은 짧게, formulaNote·foot에는 파란 주석처럼 한 줄 보충만. 각 섹션에 check 1개.';
    if (d === 'cornell') return '⑧ 코넬 복습 노트: 각 블록의 title은 왼쪽 큐(Cue) 열의 질문·키워드로 쓰이므로 짧고 또렷하게(20자 안팎). 핵심 규칙은 formula, 비교는 table·cards(cols 2), 예문 변형은 transform, 판별은 tree, 문답은 check로 구성. 섹션마다 check 1개. final.cheatRows 6~8줄을 하단 SUMMARY 핵심 요약으로 채우고, final.ox 정확히 10문항·final.checklist 4~6개도 채움.';
    return designSpec('goodnote');
  }
  function isDesign(d) { return NoteRender.DESIGN_ORDER.indexOf(d) >= 0; }
  /* 학년을 나누지 않고 항상 고등 전 범위 통합 기준(고1~3 전체)을 쓴다. */
  var UNIFIED_GRADE = '고1~3 전체';
  var GRADE_SPECS = {
    '고1~3 전체': '고등 전 과정 통합 버전. 고1 기초부터 고2 빈출 변형, 고3 수능급 심화·예외까지 빠짐없이 한 노트에 계층적으로 정리(기초 → 빈출 → 심화 표시 권장).'
  };
  var GRADE_DESC = {
    '고1~3 전체': '고등 전 범위 통합 기준 — 고1 기초 → 고2 빈출 변형 → 고3 수능급 심화·예외까지 한 노트에 계층 정리'
  };
  function normGrade(g, fallback) {
    /* 예전 localStorage의 '고1'·'고2'·'고3' 값이 들어와도 오류 없이 통합 기준으로 매핑한다. */
    return UNIFIED_GRADE;
  }
  function gradeSpec(g) { return GRADE_SPECS[UNIFIED_GRADE]; }
  function gradeDesc(g) { return GRADE_DESC[UNIFIED_GRADE]; }

  function unitLabel() { return state.unit.trim() || '단원 미지정'; }

  /* ---------- 긴 개념 자동 분할 · 사전 체크 도우미 ---------- */
  function conceptSplit() {
    var t = String(state.conceptText || '');
    if (state._splitCache && state._splitCache.text === t) return state._splitCache.res;
    var res = (window.NoteOps && NoteOps.splitConcept)
      ? NoteOps.splitConcept(t)
      : { split: false, count: t.trim() ? 1 : 0, length: t.length, threshold: 2500, parts: t.trim() ? [{ index: 1, text: t.trim(), length: t.trim().length, head: '' }] : [] };
    state._splitCache = { text: t, res: res };
    return res;
  }
  function conceptPart(partNo) {
    var sp = conceptSplit();
    if (!sp.split) return null;
    return sp.parts[Math.max(0, Math.min(sp.parts.length - 1, (partNo || 1) - 1))];
  }
  function activeCopyPart() {
    var sp = conceptSplit();
    if (!sp.split) return null;
    return conceptPart(state.copyPart || 1);
  }
  /* 한 번에 생성 한도(18,000자)를 넘어 원문을 자르지 않고는 원샷을 쓸 수 없는지 */
  function oneshotOverLimit() {
    var sp = conceptSplit();
    return !!(sp.split && sp.length > ONESHOT_CHAR_LIMIT);
  }
  /* STEP 1 배너의 [1파트부터 단계별로 시작 →] — 단계별 분할 모드로 STEP 2에 진입 */
  function startSplitFlow() {
    var sp = conceptSplit();
    if (!sp.split) { toast('2,500자 이하 글은 자동 분할이 필요 없어요'); return; }
    state.copyTab = 'step'; state.copyPart = 1; state.copyR1Parts = {}; state.copyPartNotes = {}; state.confirmCopy = null;
    state.maxStep = Math.max(state.maxStep, 2);
    goStep(2);
    toast('✂️ 단계별 분할 모드 — 디자인을 고른 뒤 «다음»을 누르면 파트 1/' + sp.count + '부터 차례로 진행해요');
  }
  /* STEP 3에서 한 번에 생성(한도 초과)을 단계별 자동 분할 모드로 전환 */
  function switchToStepMode() {
    state.copyTab = 'step'; state.copyPart = 1; state.confirmCopy = null;
    render();
    toast('🪜 단계별로 하기(자동 분할)로 전환했어요 — 파트 1부터 차례로 진행해요');
  }
  function boundConcept(text, limit) {
    var t = String(text == null ? '' : text).replace(/\r/g, '');
    if (t.length <= limit) return t;
    return t.slice(0, limit) + '\n[…원문이 길어 여기서 ' + (t.length - limit).toLocaleString() + '자가 잘렸어요. 파트별로 나눠 진행하세요.]';
  }
  function trapPicked() {
    return state.trapFindings.filter(function (f) { return state.trapPick[f.key] !== false; });
  }
  function trapHintsAll() {
    return trapPicked().map(function (f) { return f.promptLine || (f.title + ' — "' + f.match + '"'); }).slice(0, 10);
  }
  function trapHintsFor(text) {
    var src = String(text == null ? '' : text).toLowerCase();
    if (!src) return trapHintsAll();
    return trapPicked().filter(function (f) {
      var probe = String(f.match || '').toLowerCase().slice(0, 24);
      return probe && src.indexOf(probe) >= 0;
    }).map(function (f) { return f.promptLine || (f.title + ' — "' + f.match + '"'); }).slice(0, 10);
  }
  function trapHintLines(hints) {
    if (!hints || !hints.length) return [];
    return [
      '',
      '[사전 체크 참고 포인트 — 규칙 기반 의심 목록(오탐 가능). 원문에서 실제로 맞는지 확인하고 틀린 것만 issues에 넣어라]',
      hints.map(function (h, i) { return (i + 1) + '. ' + h; }).join('\n')
    ];
  }

  var CONTEXT_CHECK_LINE = '겉모양뿐 아니라 문맥·의미(예: suggest의 제안 vs 암시, 능동 vs 수동)까지 따져 검사하라.';

  function buildReview1Prompt(partText) {
    var isPart = partText != null;
    var concept = isPart ? partText : (state.conceptText || '');
    var hints = isPart ? trapHintsFor(partText) : trapHintsAll();
    var sp = conceptSplit();
    return [
      '[역할] 너는 고등학교 내신 영어 어법·문법을 꼼꼼하게 검수하는 전문 교사다.',
      '',
      '[검사할 개념]',
      '- 단원: ' + unitLabel(),
      '- 학년 수준: ' + state.grade + ' (' + gradeSpec(state.grade) + ')',
      isPart ? '- 이번 파트: 파트 ' + (state.copyPart || 1) + '/' + sp.count + ' — 전체 원문 중 이 파트만 검토하라(다른 파트는 따로 검토한 뒤 합친다).' : '',
      '',
      '[개념 원문]',
      '<<<원문',
      boundConcept(concept, 18000),
      '원문끝>>>',
      trapHintLines(hints).join('\n'),
      '',
      '[할 일 — 1차 개념 검토]',
      '원문에서 ① 사실과 다른 오류 ② 모호하거나 잘못된 표기 ③ 빠진 예외·조건 ④ 오탈자·어색한 설명을 찾아라.',
      CONTEXT_CHECK_LINE,
      '- 심각도: "error"(개념이 틀려 답이 달라짐) / "caution"(예외 누락·부정확한 표현) / "suggestion"(더 정확하게 다듬을 거리).',
      '- 원문에 실제로 있는 문제만 최대 8개. 억지로 만들지 말 것.',
      '- evidence에는 왜 그런지 한 줄 근거(문법 규칙·공식)를, corrected에는 고친 표현 예시를 적어라.',
      '- 문제가 없으면 issues는 빈 배열 []로.',
      '',
      '[출력 JSON 스키마]',
      '{ "summary": "전체 총평 2~3문장",',
      '  "issues": [ { "id": "r1-1", "severity": "error|caution|suggestion", "title": "지적 한 줄 제목", "location": "원문의 어느 부분", "problem": "무엇이 왜 문제인지 2~3문장", "evidence": "수정 근거 한 줄", "suggestion": "어떻게 고칠지", "corrected": "고친 표현 예시" } ] }',
      '',
      '[최종 출력] 위 1차 검토 JSON을 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에만 출력하라. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.',
      '',
      COMMON_RULES
    ].filter(function (l) { return l !== ''; }).join('\n');
  }

  function decisionPayload() {
    var accepted = [], ignored = [];
    ((state.review1 && state.review1.issues) || []).forEach(function (it) {
      var dec = state.decisions[it.id] || 'accept';
      if (dec === 'accept') accepted.push({ id: it.id, severity: it.severity, title: it.title, suggestion: it.suggestion, corrected: it.corrected, evidence: it.evidence });
      else ignored.push({ id: it.id, severity: it.severity, title: it.title, problem: it.problem });
    });
    return { accepted: accepted, ignored: ignored };
  }

  function buildGeneratePrompt(partText) {
    var d = decisionPayload();
    var isPart = partText != null;
    var concept = isPart ? partText : (state.conceptText || '');
    var sp = conceptSplit();
    var accLines = d.accepted.length ? d.accepted.map(function (a, i) {
      return (i + 1) + '. [' + (SEV[a.severity] || a.severity) + '] ' + a.title + ' → 고친 표현: ' + (a.corrected || a.suggestion || '');
    }).join('\n') : '없음';
    var ignLines = d.ignored.length ? d.ignored.map(function (a, i) {
      return (i + 1) + '. [' + (SEV[a.severity] || a.severity) + '] ' + a.title + ' — 원문대로 유지(수정하지 말 것)';
    }).join('\n') : '없음';
    return [
      '[역할] 너는 고등학교 내신 영어 학습 노트를 만드는 최고의 노트 설계자다.',
      '',
      '[재료]',
      '- 단원: ' + unitLabel(),
      '- 학년 수준: ' + state.grade + ' (' + gradeSpec(state.grade) + ')',
      '- 선택한 디자인: ' + NoteRender.DESIGN_NAMES[state.design],
      '- 디자인 지시: ' + designSpec(state.design),
      isPart ? '- 이번 파트: 파트 ' + (state.copyPart || 1) + '/' + sp.count + ' — 전체 원문 중 이 파트 내용만 빠짐없이 노트로 만들어라(다른 파트는 따로 만든 뒤 나중에 하나로 합친다).' : '',
      '',
      '[확정된 개념 — 1차 검토 결과 반영]',
      '(1) 개념 원문:',
      '<<<원문',
      boundConcept(concept, 18000),
      '원문끝>>>',
      '(2) 사용자가 반영하기로 한 수정 — 반드시 노트에 반영할 것:',
      accLines,
      "(3) 사용자가 '무시하고 유지'로 정한 항목 — 고치지 말고 원문대로 유지:",
      ignLines,
      '',
      '[할 일 — 노트 작성]',
      (isPart ? '이 파트의 확정된 개념만으로 NoteDoc JSON을 만들어라.' : '확정된 개념으로 NoteDoc JSON을 만들어라.'),
      '- sections는 단원(Part)별로 2~6개, accent는 sky/mint/rose/lavender/amber를 골고루.',
      '- 개념을 빠짐없이 담고, 각 섹션마다 check(스스로 확인 문답)를 1개 이상 넣어라.',
      '- corrections에는 반영한 핵심 수정 3~6개를 { label, sub }로 요약.',
      '- final에는 cheatRows(5~8), ox(정확히 10문항, answer는 "O" 또는 "X"), checklist(4~6)를 반드시 채워라.',
      '- meta.title은 과목명(예: 영어 어법), meta.subtitle는 노트 성격(예: 필기노트), meta.source에는 단원·출처를 적어라.',
      '- meta.grade에는 \'고1~3 전체\'를 그대로 적어라.',
      '',
      NOTE_SCHEMA,
      '',
      COMMON_RULES,
      '',
      '[최종 출력] 위 NoteDoc JSON을 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에만 출력하라. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.'
    ].filter(function (l) { return l !== ''; }).join('\n');
  }

  function buildReview2Prompt() {
    var rawConcept = String(state.conceptText || '').replace(/\r/g, '');
    var concept = boundConcept(rawConcept, 12000);
    var conceptCut = rawConcept.length > 12000;
    return [
      '[역할] 너는 완성된 학습 노트를 최종 검수하는 교정 교사다.',
      '',
      '[검사 대상]',
      '- 단원: ' + unitLabel() + ' / 학년 수준: ' + state.grade + ' (' + gradeSpec(state.grade) + ') / 디자인: ' + NoteRender.DESIGN_NAMES[state.design],
      '<<<NOTE_JSON',
      JSON.stringify(state.note),
      'NOTE_JSON끝>>>',
      '',
      '[개념 원문' + (conceptCut ? ' — 길어서 앞부분만 첨부' : '') + ']',
      '<<<원문',
      (concept.trim() || '(원문 없음 — NOTE_JSON만으로 검사)'),
      '원문끝>>>',
      conceptCut ? '- ※ 원문이 길어 일부만 첨부했다. 누락(missingFromConcept) 검사는 위에 보인 원문 범위 안에서만 판단하라.' : '',
      '',
      '[할 일 — 2차 전체 검토 (패치 전용 · 전체 노트 재출력 금지)]',
      '※ 가장 중요: 노트 JSON 전체를 다시 출력하지 마라. 응답에는 아래 “검토 + 최소 패치 JSON”만 담고, "note" 필드는 절대 넣지 마라.',
      '노트 전체와 원문을 비교하며 5개 영역을 검사하라.',
      CONTEXT_CHECK_LINE,
      '1. 누락 항목 — 원문 개념 중 노트에 빠진 것(있으면 missingFromConcept에 적어라)',
      '2. 앞뒤 용어 일관성 — 같은 개념을 다른 이름으로 쓴 곳',
      '3. 예외 누락 — 빠진 예외·조건',
      '4. 학년 수준 적합성 — ' + state.grade + ' 기준(' + gradeSpec(state.grade) + ')에 비해 너무 어렵거나 쉬운 설명',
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
      '  "missingFromConcept": [ "원문에 있지만 노트에서 못 찾은 개념 (없으면 []) ] }',
      '',
      '[최종 출력] 위 검토 JSON을 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에만 출력하라. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.',
      '',
      COMMON_RULES
    ].filter(function (l) { return l !== ''; }).join('\n');
  }

  function buildOneShotPrompt() {
    var rawConcept = String(state.conceptText || '').replace(/\r/g, '');
    /* 한도 초과 시에는 원문을 잘라 넣지 않는다 — 단계별 자동 분할로 안내한다. */
    if (rawConcept.trim().length > ONESHOT_CHAR_LIMIT) {
      return '[안내] 원문이 ' + rawConcept.trim().length.toLocaleString() + '자로 한 번에 생성 한도(' + ONESHOT_CHAR_LIMIT.toLocaleString() + '자)를 넘어요. 원문을 자르지 않기 위해 한 번에 생성은 사용할 수 없어요 — 단계별로 하기(자동 분할)로 진행해 주세요.';
    }
    return [
      '[역할] 너는 고등학교 내신 영어 어법 검수 교사이자 학습 노트 설계자다. 아래 한 번의 답으로 3~6단계(1차 검토 → 노트 작성 → 2차 검토)를 모두 수행한다.',
      '',
      '[재료]',
      '- 단원: ' + unitLabel(),
      '- 학년 수준: ' + state.grade + ' (' + gradeSpec(state.grade) + ')',
      '- 선택한 디자인: ' + NoteRender.DESIGN_NAMES[state.design],
      '- 디자인 지시: ' + designSpec(state.design),
      '',
      '[개념 원문]',
      '<<<원문',
      rawConcept,
      '원문끝>>>',
      trapHintLines(trapHintsAll()).join('\n'),
      '',
      '[순서]',
      'STEP A. 1차 개념 검토 → review1: 오류·모호한 표기·빠진 예외·오탈자를 찾아라. ' + CONTEXT_CHECK_LINE + ' (issues 최대 8개, severity는 error/caution/suggestion, evidence·corrected 포함)',
      'STEP B. 노트 작성 → note: review1의 모든 수정을 반영한 확정 개념으로 NoteDoc을 만들어라. (섹션마다 check 1개 이상, final의 cheatRows·ox 10문항·checklist 포함, corrections 3~6개)',
      'STEP C. 2차 전체 검토 → review2: 완성된 note를 5개 영역(누락 항목·앞뒤 용어 일관성·예외 누락·학년 수준 적합성(' + state.grade + ' 기준: ' + gradeSpec(state.grade) + ')·표기 오류)으로 검사하라. 간단한 표기·문장 문제는 note에서 직접 고치고 autoFixes에 적어라.',
      'STEP D. 최종 출력은 아래 JSON 하나만, 복사 버튼이 생기도록 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에 출력하라 (review2 안에는 note를 넣지 말고, 수정된 최종 note는 최상위 note에 담아라; 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요):',
      '{ "review1": { "summary": "...", "issues": [ ... ] }, "note": { ...최종 NoteDoc 전체... }, "review2": { "verdict": "pass|revise", "score": 0~100, "summary": "...", "checks": [ ...5개... ], "issues": [ ... ], "autoFixes": [ ... ] } }',
      '',
      '[review1 스키마]',
      '{ "summary": "총평", "issues": [ { "id": "r1-1", "severity": "error|caution|suggestion", "title": "...", "location": "...", "problem": "...", "evidence": "수정 근거 한 줄", "suggestion": "...", "corrected": "고친 표현" } ] }',
      '',
      NOTE_SCHEMA,
      '',
      COMMON_RULES
    ].filter(function (l) { return l !== ''; }).join('\n');
  }

  /* ============================================================
     JSON 파싱 · 정규화
     ============================================================ */
  function stripCodeFences(text) {
    var t = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    t = t.replace(/```[a-zA-Z0-9_-]*\s*/g, '').replace(/```/g, '');
    t = t.replace(/'''[a-zA-Z0-9_-]*\s*/g, '');
    return t.trim();
  }
  function sliceJsonObject(t) {
    var start = t.indexOf('{'); if (start < 0) return null;
    var depth = 0, inStr = false, escp = false;
    for (var i = start; i < t.length; i++) {
      var ch = t[i];
      if (inStr) {
        if (escp) escp = false;
        else if (ch === '\\') escp = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) return t.slice(start, i + 1); }
    }
    return null;
  }
  function repairJson(s) {
    return String(s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/[\u200B-\u200D\u2060]/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/,\s*([}\]])/g, '$1');
  }

  /* 스마트따옴표 복구: 문자열 밖의 “ ”는 JSON 구문 따옴표로, 문자열 안의 “ ”는 내용 속 인용으로 보고 \"로 이스케이프한다. */
  function repairSmartQuotes(src, simple) {
    var t = String(src == null ? '' : src);
    if (!/[\u201C\u201D\u2018\u2019]/.test(t)) return t;
    var out = '', inStr = false, i = 0, n = t.length;
    while (i < n) {
      var ch = t.charAt(i);
      if (inStr) {
        if (ch === '\\') {
          out += ch + (i + 1 < n ? t.charAt(i + 1) : ''); i += 2; continue;
        }
        if (ch === '"') { out += ch; inStr = false; i++; continue; }
        if (ch === '\u201C' || ch === '\u201D') {
          if (simple) { out += '\\"'; i++; continue; }
          var rest = t.slice(i + 1);
          if (/^\s*(?:[,:}\]]|$)/.test(rest)) { out += '"'; inStr = false; }
          else out += '\\"';
          i++; continue;
        }
        if (ch === '\u2018' || ch === '\u2019') { out += "'"; i++; continue; }
        out += ch; i++; continue;
      }
      if (ch === '"') { out += ch; inStr = true; i++; continue; }
      if (ch === '\u201C' || ch === '\u201D') { out += '"'; inStr = true; i++; continue; }
      if (ch === '\u2018' || ch === '\u2019') { out += "'"; i++; continue; }
      out += ch; i++;
    }
    return out;
  }

  function tryParseJson(raw) {
    var cleaned = stripCodeFences(raw).replace(/[\u200B-\u200D\u2060]/g, '');
    if (!cleaned) return { ok: false, reason: 'empty', message: '붙여넣은 내용이 비어 있어요. AI가 답한 JSON을 복사해서 붙여넣어 주세요.' };
    var smart = repairSmartQuotes(cleaned, false);
    var smartSimple = repairSmartQuotes(cleaned, true);
    var variants = [cleaned];
    if (smart !== cleaned) variants.push(smart);
    if (smartSimple !== cleaned && smartSimple !== smart) variants.push(smartSimple);
    var slicedAny = sliceJsonObject(cleaned) || sliceJsonObject(smart);
    var candidates = [], seen = {};
    var add = function (s) { if (s && !seen[s]) { seen[s] = 1; candidates.push(s); } };
    variants.forEach(function (v) {
      var rv = repairJson(v);
      add(sliceJsonObject(v)); add(v);
      if (rv !== v) { add(sliceJsonObject(rv)); add(rv); }
    });
    var lastErr = null;
    for (var i = 0; i < candidates.length; i++) {
      try { return { ok: true, value: JSON.parse(candidates[i]), repaired: candidates[i] !== cleaned }; } catch (e) { lastErr = e; }
    }
    var base = slicedAny || smart || cleaned;
    var msg = String((lastErr && lastErr.message) || 'JSON 형식을 읽지 못했어요');
    var snippet = '';
    var m = /position (\d+)/.exec(msg);
    if (m) {
      var pos = parseInt(m[1], 10);
      var a = Math.max(0, pos - 60), b = Math.min(base.length, pos + 60);
      snippet = (a > 0 ? '…' : '') + base.slice(a, pos) + '  ⟵ 여기쯤 ' + base.slice(pos, b) + (b < base.length ? '…' : '');
    } else if (!slicedAny) {
      snippet = cleaned.slice(0, 140) + (cleaned.length > 140 ? '…' : '');
    }
    var diag = AI ? AI.diagnoseJson(cleaned, msg) : null;
    return {
      ok: false, reason: diag ? diag.kind : 'syntax', message: msg, snippet: snippet,
      truncated: !!(diag && diag.truncated), diagnosed: diag
    };
  }

  function unwrap(o, keys) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) return o[k];
    }
    return o;
  }
  function normSeverity(s) {
    var t = String(s == null ? '' : s).trim().toLowerCase();
    if (/error|오류|높음|high|critical|심각/.test(t)) return 'error';
    if (/caution|warn|주의|중간|medium|보통/.test(t)) return 'caution';
    return 'suggestion';
  }
  function normalizeReview1(obj) {
    var o = unwrap(obj, ['review1']);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: '1차 검토 결과가 JSON 객체가 아니에요.' };
    var raw = Array.isArray(o.issues) ? o.issues : (Array.isArray(o.problems) ? o.problems : (Array.isArray(o.findings) ? o.findings : null));
    if (!raw) return { ok: false, error: '"issues" 배열이 없어요. { "summary": "...", "issues": [ ... ] } 형태가 필요해요.' };
    var issues = raw.filter(function (it) { return it && typeof it === 'object'; }).slice(0, 12).map(function (it, i) {
      return {
        id: str(it.id, 'r1-' + (i + 1)) || ('r1-' + (i + 1)),
        severity: normSeverity(it.severity),
        title: str(it.title || it.issue || it.name, '지적 사항 ' + (i + 1)),
        location: str(it.location || it.where, ''),
        problem: str(it.problem || it.description || it.detail || it.issue, ''),
        evidence: str(it.evidence || it.reason || it.basis, ''),
        suggestion: str(it.suggestion || it.fix || it.advice, ''),
        corrected: str(it.corrected || it.fixed || it.correction || '', '')
      };
    });
    return { ok: true, value: { summary: str(o.summary || o.overview || '', ''), issues: issues } };
  }

  function sanitizeBlock(b) {
    var out = {};
    for (var k in b) { if (Object.prototype.hasOwnProperty.call(b, k)) out[k] = b[k]; }
    var arrObjs = function (v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; };
    if (b.type === 'cards') {
      out.cards = arrObjs(b.cards).map(function (c) {
        var o = {}; for (var kk in c) { if (Object.prototype.hasOwnProperty.call(c, kk)) o[kk] = c[kk]; }
        o.lines = (Array.isArray(c.lines) ? c.lines : []).map(function (x) { return str(x, ''); });
        o.small = (Array.isArray(c.small) ? c.small : []).map(function (x) { return str(x, ''); });
        return o;
      });
    } else if (b.type === 'bullets') {
      out.items = arrObjs(b.items);
    } else if (b.type === 'table') {
      out.headers = (Array.isArray(b.headers) ? b.headers : []).map(function (x) { return str(x, ''); });
      out.rows = (Array.isArray(b.rows) ? b.rows : []).map(function (r) { return Array.isArray(r) ? r.map(function (x) { return str(x, ''); }) : []; });
    } else if (b.type === 'flow') {
      out.steps = (Array.isArray(b.steps) ? b.steps : []).map(function (x) { return str(x, ''); });
    } else if (b.type === 'example') {
      out.items = arrObjs(b.items);
    } else if (b.type === 'tree') {
      out.branches = arrObjs(b.branches).map(function (br) {
        var o = {}; for (var kk in br) { if (Object.prototype.hasOwnProperty.call(br, kk)) o[kk] = br[kk]; }
        o.items = arrObjs(br.items);
        return o;
      });
    } else if (b.type === 'check') {
      out.items = arrObjs(b.items);
    }
    return out;
  }

  function normalizeNote(obj) {
    var o = obj;
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      if (!o.sections && o.note && typeof o.note === 'object') o = o.note;
      else if (!o.sections && o.generate && typeof o.generate === 'object') o = o.generate.note || o.generate;
      else if (!o.sections && o.data && typeof o.data === 'object' && o.data.sections) o = o.data;
    }
    if (!o || typeof o !== 'object' || Array.isArray(o) || !Array.isArray(o.sections) || !o.sections.length) {
      return { ok: false, error: '"sections" 배열이 있는 노트 JSON이 아니에요. { "meta": {…}, "sections": [ … ] } 형태가 필요해요.' };
    }
    var m0 = (o.meta && typeof o.meta === 'object') ? o.meta : {};
    var meta = {
      title: str(m0.title, '학습 노트'), subtitle: str(m0.subtitle, ''), unit: str(m0.unit, state.unit || ''),
      subject: str(m0.subject, ''), grade: normGrade(m0.grade, state.grade), source: str(m0.source, ''), tagline: str(m0.tagline, '')
    };
    if (m0.chip) meta.chip = str(m0.chip, '');
    var corrections = (Array.isArray(o.corrections) ? o.corrections : []).filter(function (c) { return c && typeof c === 'object'; }).slice(0, 8)
      .map(function (c) { return { label: str(c.label || c.title || '', ''), sub: str(c.sub || c.detail || '', '') }; })
      .filter(function (c) { return c.label || c.sub; });
    var sections = [];
    o.sections.forEach(function (s, si) {
      if (!s || typeof s !== 'object') return;
      var blocks = (Array.isArray(s.blocks) ? s.blocks : []).filter(function (b) { return b && typeof b === 'object' && BLOCK_TYPES[b.type]; }).slice(0, 30).map(sanitizeBlock);
      if (!blocks.length) return;
      var acc = TONES.indexOf(s.accent) >= 0 ? s.accent : ['sky', 'mint', 'rose', 'lavender', 'amber'][si % 5];
      sections.push({ badge: str(s.badge || ('PART ' + (si + 1)), 'PART ' + (si + 1)), title: str(s.title, '섹션 ' + (si + 1)), titleEn: str(s.titleEn || '', ''), accent: acc, blocks: blocks });
    });
    if (!sections.length) return { ok: false, error: 'sections 안에 그릴 수 있는 블록이 없어요(block type 확인 필요).' };
    var f = (o.final && typeof o.final === 'object') ? o.final : null;
    var final = null;
    if (f) {
      var ox = (Array.isArray(f.ox) ? f.ox : []).filter(function (x) { return x && typeof x === 'object'; }).map(function (x) {
        return { statement: str(x.statement || x.q || x.text || '', ''), answer: String(x.answer || x.a || '').trim().toUpperCase().charAt(0) === 'O' ? 'O' : 'X', explain: str(x.explain || x.reason || '', '') };
      }).filter(function (x) { return x.statement; }).slice(0, 20);
      var checklist = (Array.isArray(f.checklist) ? f.checklist : []).map(function (c) { return typeof c === 'string' ? c : str(c && (c.text || c.item), ''); }).filter(Boolean).slice(0, 12);
      var cheatRows = (Array.isArray(f.cheatRows) ? f.cheatRows : []).filter(function (r) { return r && typeof r === 'object'; }).map(function (r) { return { key: str(r.key || r.term || '', ''), value: str(r.value || r.desc || '', '') }; }).filter(function (r) { return r.key || r.value; }).slice(0, 16);
      final = {
        badge: str(f.badge, 'FINAL'), title: str(f.title, '시험 직전 10초 점검'), titleEn: str(f.titleEn, ''), cheatTitle: str(f.cheatTitle, ''),
        oxTitle: str(f.oxTitle, ''), checklistTitle: str(f.checklistTitle, ''), checklistNote: str(f.checklistNote, ''),
        cheatRows: cheatRows, ox: ox, checklist: checklist
      };
    }
    return { ok: true, value: { version: 1, meta: meta, corrections: corrections, sections: sections, final: final } };
  }

  function normalizeReview2(obj) {
    var o = unwrap(obj, ['review2']);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: '2차 검토 결과가 JSON 객체가 아니에요.' };
    if (!o.checks && !o.verdict && !o.summary && !o.autoFixes && !o.patches && !o.issues && !o.missingFromConcept) return { ok: false, error: '"verdict"·"checks" 같은 검토 항목이 없어요. 2차 검토 JSON 스키마를 확인해 주세요.' };
    var checksIn = Array.isArray(o.checks) ? o.checks.filter(function (c) { return c && typeof c === 'object'; }) : [];
    var norm = function (key) { return String(key || '').replace(/\s/g, ''); };
    var checks = CHECK_AREAS.map(function (area) {
      var hit = checksIn.find(function (c) { var a = norm(c.area || c.name); return a && (a.indexOf(norm(area).slice(0, 4)) >= 0 || norm(area).indexOf(a.slice(0, 4)) >= 0); });
      var st = hit ? String(hit.status || '').toLowerCase() : '';
      return { area: area, status: /warn|주의|fail|보완|revise|needs/.test(st) ? 'warn' : 'ok', detail: hit ? str(hit.detail || hit.note || hit.desc || '', '') : '' };
    });
    checksIn.forEach(function (c) {
      var a = str(c.area || c.name, '');
      if (!a) return;
      if (checks.some(function (x) { return norm(x.area).slice(0, 4) === norm(a).slice(0, 4); })) return;
      var st = String(c.status || '').toLowerCase();
      checks.push({ area: a, status: /warn|주의|fail|보완|revise/.test(st) ? 'warn' : 'ok', detail: str(c.detail || c.note || '', '') });
    });
    var issues = (Array.isArray(o.issues) ? o.issues : []).filter(function (it) { return it && typeof it === 'object'; }).map(function (it, i) {
      return {
        id: str(it.id, 'r2-' + (i + 1)), severity: normSeverity(it.severity), title: str(it.title || it.problem, '지적 사항 ' + (i + 1)),
        detail: str(it.detail || it.problem || '', ''),
        fixed: it.fixed === true || it.fixed === 'true' || it.status === 'fixed' || it.status === '자동수정',
        fixNote: str(it.fixNote || it.fix || it.note || '', '')
      };
    });
    var open = issues.filter(function (it) { return it.fixed !== true; }).length;
    var verdict = open > 0 ? 'revise' : 'pass';
    /* 패치 전용 스키마: autoFixes(별칭 patches) — before/after/reason + 선택 section/path */
    var rawFixes = Array.isArray(o.autoFixes) ? o.autoFixes : (Array.isArray(o.patches) ? o.patches : []);
    var autoFixes = rawFixes.filter(function (a) { return a && typeof a === 'object'; }).slice(0, 20).map(function (a) {
      return {
        where: str(a.where || a.location || '', '노트'), section: str(a.section || '', ''), path: str(a.path || '', ''),
        before: str(a.before || a.find || '') , after: str(a.after || a.replace || ''), reason: str(a.reason || '')
      };
    }).filter(function (a) { return a.before.trim() && a.after !== a.before; });
    var missing = (Array.isArray(o.missingFromConcept) ? o.missingFromConcept : []).map(function (m) {
      return typeof m === 'string' ? m : str(m && (m.item || m.text || m.title || m.concept), '');
    }).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 12);
    var score = (typeof o.score === 'number') ? Math.round(o.score) : (parseInt(o.score, 10) || null);
    var note = null;
    if (o.note && typeof o.note === 'object' && Array.isArray(o.note.sections)) { var nn = normalizeNote(o.note); if (nn.ok) note = nn.value; }
    return { ok: true, value: { verdict: verdict, score: score, summary: str(o.summary || '', ''), checks: checks, issues: issues, autoFixes: autoFixes, missingFromConcept: missing, note: note, patchStats: null } };
  }

  function showJsonError(el, info) {
    if (!el) return;
    el.hidden = false;
    el.innerHTML = '<strong>' + esc(info.title || '⚠ JSON을 읽지 못했어요') + '</strong>' + esc(info.message || '') +
      (info.snippet ? '<pre>' + esc(info.snippet) + '</pre>' : '') +
      '<div style="margin-top:6px">' + (info.tip || TIP_JSON) + '</div>' +
      (info.contKey ? '<div class="je-continue">' +
        '<button type="button" class="btn soft small" data-continue-copy="' + esc(info.contKey) + '">📋 “이어서 써 줘” 프롬프트 복사</button>' +
        '<span class="hint">끊긴 지점(마지막 120자)부터 이어 받아요 — 같은 AI 채팅에 붙여넣으세요.</span></div>' : '');
  }
  function clearJsonError(el) { if (!el) return; el.hidden = true; el.innerHTML = ''; }

  /* 파싱 실패 → 끊김 진단이면 “이어서 써 줘” 버튼까지 붙여 안내한다 */
  function showParseFailure(el, parsed, contKey) {
    var d = (parsed && parsed.diagnosed) || null;
    if (d && d.truncated) {
      showJsonError(el, { title: d.title, message: d.message, snippet: (parsed && parsed.snippet) || '', tip: d.tip, contKey: contKey });
      return;
    }
    if (d && d.kind === 'no_json') {
      showJsonError(el, { title: d.title, message: d.message, snippet: (parsed && parsed.snippet) || '', tip: d.tip, contKey: '' });
      return;
    }
    showJsonError(el, {
      title: (d && d.kind === 'truncated') ? d.title : '',
      message: (parsed && parsed.message) || '',
      snippet: (parsed && parsed.snippet) || '',
      tip: (d && d.tip) || '',
      contKey: ''
    });
  }

  /* ============================================================
     상태 전환
     ============================================================ */
  function updateCount() { $('#conceptCount').textContent = state.conceptText.length.toLocaleString() + '자'; }

  function syncGrade() {
    state.grade = UNIFIED_GRADE;
  }

  function resetFromConcept() {
    state.review1 = null; state.decisions = {}; state.note = null; state.review2 = null; state.loading = null; state.currentId = null;
    state.confirmCopy = null; state.inspectOpen = {};
    state.progress = null; state.copyPart = 1; state.copyPartNotes = {}; state.copyR1Parts = {}; state.review2Undo = null;
    state.lnPreviewOpen = false;
    clearEditState();
    state.maxStep = Math.min(state.maxStep, 1);
    renderStepper();
  }
  function resetFromDesign() {
    state.note = null; state.review2 = null; state.loading = null; state.currentId = null;
    state.confirmCopy = null;
    state.progress = null; state.copyPartNotes = {}; state.review2Undo = null;
    clearEditState();
    state.maxStep = Math.min(state.maxStep, state.review1 ? 4 : 2);
    renderStepper();
  }
  function clearEditState() {
    state.editMode = false; state.examMode = false; state.editOrig = {}; state.editUndo = []; state.guard = null; state.guardApplied = [];
  }

  function onConceptEdited() {
    if (state.sample) state.sample = false;
    resetFromConcept();
  }

  /* ============================================================
     렌더링
     ============================================================ */
  function renderStepper() {
    var stepper = $('#stepper');
    var stepMode = state.copyTab === 'step';
    if (stepper) {
      stepper.classList.toggle('mode-one', !stepMode);
      stepper.classList.toggle('mode-step', stepMode);
    }
    var flow = $('#stepperFlow');
    if (flow) {
      var arrow = '<span class="sf-arrow">→</span>';
      flow.innerHTML =
        '<span class="sf-one"><b>기본 동선</b> ' + ['1 입력', '2 디자인', '3 AI ① 검토', '4 지적 확인', '6 AI ② 검토', '7 완성'].join(' ' + arrow + ' ') +
          ' <span class="sf-opt">· 5 노트 작성은 ‘한 번에 생성’에선 접힘 (단계별로 하기에서 열림)</span></span>' +
        '<span class="sf-step"><b>단계별 동선</b> ' + ['1 입력', '2 디자인', '3 AI ① 검토', '4 지적 확인', '5 노트 작성', '6 AI ② 검토', '7 완성'].join(' ' + arrow + ' ') + '</span>';
    }
    $$('#stepper .stp').forEach(function (btn) {
      var n = +btn.dataset.step;
      btn.classList.toggle('on', n === state.step);
      btn.classList.toggle('done', n < state.step || (n < state.maxStep && n !== state.step));
      btn.classList.toggle('locked', n > state.maxStep);
      btn.disabled = n > state.maxStep;
      btn.setAttribute('aria-current', n === state.step ? 'step' : 'false');
      btn.parentElement.classList.toggle('done', n < state.step);
    });
  }

  function render() {
    renderStepper();
    for (var i = 1; i <= 7; i++) { $('#step' + i).classList.toggle('active', i === state.step); }
    $('#sampleBanner').hidden = !state.sample;
    updateLibCount();
    if (state.step === 1) renderStep1();
    else if (state.step === 2) { renderStep2(); scaleThumbs(); }
    else if (state.step === 3) renderStep3();
    else if (state.step === 4) renderStep4();
    else if (state.step === 5) renderStep5();
    else if (state.step === 6) renderStep6();
    else if (state.step === 7) renderStep7();
  }

  function goStep(n, opts) {
    opts = opts || {};
    if (n < 1 || n > 7 || n > state.maxStep) return;
    if (!opts.fromPlay) { state.autoPlaying = false; updatePlayBtn(); }
    state.confirmCopy = null;
    if (n === 5) { state.s5Reopen = false; state.s5Folded = !!(state.note && !state.sample); }
    state.step = n;
    render();
    if (!opts.keepScroll) window.scrollTo(0, 0);
    if (n !== 3) state.inspectOpen = {};
    if (n === 3 && state.sample && !state.review1 && !state.loading) setTimeout(function () { runSampleReview1(); }, 80);
    if (n === 5 && state.sample && !state.note && !state.loading) setTimeout(function () { runSampleGenerate(); }, 80);
    if (n === 6 && state.sample && !state.review2 && !state.loading) setTimeout(function () { runSampleReview2(); }, 80);
  }

  /* ---------- STEP 1 ---------- */
  function renderStep1() {
    syncGrade(); updateCount(); renderTrapAndLong();
    if ($('#unitInput').value !== state.unit) $('#unitInput').value = state.unit;
    if ($('#conceptInput').value !== state.conceptText) $('#conceptInput').value = state.conceptText;
  }

  /* 입력 글 실시간 분석 → 이 글에 어울리는 AI 조합 카드 (순수 JS) */
  function renderAiCombo() {
    var el = $('#aiCombo'); if (!el) return;
    var raw = String(state.conceptText || '');
    if (!AI || raw.trim().length < 15) { el.hidden = true; el.innerHTML = ''; return; }
    /* 파트 수는 아래 분할 배너와 같은 실제 분할 결과(conceptSplit)를 그대로 넘긴다. */
    var sp = conceptSplit();
    var combo = AI.recommendCombo(raw, state.trapFindings, { parts: sp.split ? sp.count : null });
    var r = combo.review, g = combo.generate;
    var meta = '이 글 ' + combo.length.toLocaleString() + '자 · 문단 ' + r.paragraphs + ' · 문장 ' + r.sentences +
      ' · 함정 ' + combo.trapCount + '곳' + (combo.keywords.length ? ' · 키워드 ' + combo.keywords.slice(0, 4).join('/') : '');
    var dr = designRecoNow();
    el.hidden = false;
    el.dataset.review = r.primary; el.dataset.generate = g.primary;
    if (dr) el.dataset.designReco = dr.design; else delete el.dataset.designReco;
    el.innerHTML = '<div class="ac-head"><span class="ac-title">🎯 이 글에 어울리는 AI 조합</span><span class="ac-meta">' + esc(meta) + '</span></div>' +
      '<div class="ac-badges">' +
        '<span class="ac-badge ' + esc(r.primary) + '">🔍 검토(1차·2차): <b>' + esc(r.label) + ' 추천</b></span>' +
        '<span class="ac-badge ' + esc(g.primary) + '">✍️ 노트 작성: <b>' + esc(g.label) + ' 추천</b></span>' +
        (g.long ? '<span class="ac-badge long">✂️ 긴 글 ' + r.length.toLocaleString() + '자' + (sp.split ? ' → ' + sp.count + '파트 분할' : ' — 파트별 진행') + '</span>' : '') +
      '</div>' +
      '<p class="ac-reason"><b>이유</b> ' + esc(combo.reason) + (g.tip ? ' ' + esc(g.tip) : '') + '</p>' +
      (dr ? (function () {
        var pKey = dr.purpose || 'auto';
        var line = pKey === 'auto'
          ? '🎨 추천 디자인: <b>' + esc(dr.circled + ' ' + dr.name) + '</b>'
          : '🎨 ' + esc(dr.purposeLabel || pKey) + ' 기준 · 1위 <b>' + esc(dr.circled + ' ' + dr.name) + '</b>';
        return '<div class="ac-design" data-design="' + esc(dr.design) + '" data-purpose="' + esc(pKey) + '" title="' + esc(dr.reason) + '">' +
          '<span class="acd-line">' + line + '</span>' +
          '<span class="acd-reason">' + esc(dr.reason) + '</span>' +
          '<button type="button" class="acd-go" data-reco-open="2">2단계에서 TOP 3 보기 →</button>' +
        '</div>';
      })() : '');
  }

  /* ---------- 입력 글 특징 → 8종 디자인 자동 추천 (순수 JS · ai_reco.js) ---------- */
  function designPurposeNow() {
    if (AI && typeof AI.normalizePurpose === 'function') return AI.normalizePurpose(state.designPurpose);
    return state.designPurpose || 'auto';
  }
  function designRecoNow() {
    if (!AI || typeof AI.recommendDesign !== 'function') return null;
    var sp = conceptSplit();
    return AI.recommendDesign(String(state.conceptText || ''), state.trapFindings, { parts: sp.split ? sp.count : null, purpose: designPurposeNow() });
  }
  function setDesignPurpose(p) {
    var k = (AI && AI.normalizePurpose) ? AI.normalizePurpose(p) : 'auto';
    if (designPurposeNow() === k) return;
    state.designPurpose = k; savePrefs();
    if (state.step === 2) renderStep2(); else if (state.step === 1) renderAiCombo();
    if (state.step === 2) {
      var el = $('#designReco'); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    }
    var lb = (AI && AI.purposeLabel) ? AI.purposeLabel(k) : k;
    toast(k === 'auto' ? '📚 공부 목적: 자동(글 분석) — 글 특징만으로 추천해요' : ('📚 공부 목적: ' + lb + ' — TOP 3를 다시 골랐어요'));
  }
  function selectDesignReco(d) {
    if (!isDesign(d)) return;
    var changed = d !== state.design;
    state.design = d; savePrefs();
    if (!state.sample) resetFromDesign();
    renderStep2();
    toast(changed ? ('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' 선택 — 5단계에서 이 구조로 노트를 써요') : ('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' — 이미 선택된 디자인이에요'));
  }

  /* ---------- 사전 체크 · 긴 개념 분할 안내 (STEP 1) ---------- */
  function renderTrapAndLong() {
    var raw = String(state.conceptText || '');
    var tc = (window.TrapCheck && TrapCheck.checkConcept) ? TrapCheck.checkConcept(raw) : { findings: [], count: 0 };
    state.trapFindings = tc.findings || [];
    state.trapFindings.forEach(function (f) { if (state.trapPick[f.key] === undefined) state.trapPick[f.key] = true; });
    var card = $('#trapCard'), list = $('#trapList'), badge = $('#trapBadge'), foot = $('#trapFoot'), body = $('#trapBody'), tog = $('#trapToggle');
    if (card) {
      if (raw.trim().length < 15) { card.hidden = true; }
      else {
        card.hidden = false;
        var picked = trapPicked().length;
        badge.textContent = state.trapFindings.length ? ('의심 ' + state.trapFindings.length + '곳 · 로컬 규칙') : '의심 0곳 · 로컬 규칙';
        badge.className = 'trap-badge ' + (state.trapFindings.length ? 'warn' : 'ok');
        body.hidden = !state.trapOpen;
        tog.textContent = state.trapOpen ? '접기 ▴' : '펼치기 ▾';
        tog.setAttribute('aria-expanded', String(!!state.trapOpen));
        if (!state.trapFindings.length) {
          list.innerHTML = '<li class="trap-empty">단골 어법 함정 패턴이 발견되지 않았어요. (정상 문장일 수 있어요)</li>';
        } else {
          list.innerHTML = state.trapFindings.map(function (f) {
            var on = state.trapPick[f.key] !== false;
            return '<li class="trap-item' + (on ? ' on' : '') + '">' +
              '<label class="trap-check"><input type="checkbox" data-trap-pick="' + esc(f.key) + '"' + (on ? ' checked' : '') + '><span class="trap-cat">' + esc(f.category) + '</span></label>' +
              '<div class="trap-main"><div class="trap-item-title">' + esc(f.title) + '</div>' +
              '<div class="trap-match">“' + esc(f.match) + '”</div>' +
              '<div class="trap-advice">' + esc(f.advice) + '</div></div></li>';
          }).join('');
        }
        foot.innerHTML = state.trapFindings.length
          ? '<span class="trap-foot-txt">✓ <b>' + picked + '</b>/' + state.trapFindings.length + '개를 1차 검토 참고 포인트로 넘겨요.</span>' +
            '<span class="trap-foot-btns"><button type="button" class="btn ghost small" data-trap-all="on">모두 체크</button><button type="button" class="btn ghost small" data-trap-all="off">모두 해제</button></span>'
          : '<span class="trap-foot-txt">규칙 기반이라 빠진 함정이 있을 수 있어요 — AI 1차 검토가 이어서 꼼꼼히 봐요.</span>';
      }
    }
    var ln = $('#longNote');
    if (ln) {
      var sp = conceptSplit();
      if (raw.trim().length < 50) { ln.hidden = true; }
      else {
        ln.hidden = false;
        if (sp.split) {
          ln.className = 'long-note split';
          var openPrev = !!state.lnPreviewOpen;
          ln.innerHTML = '<div class="ln-head"><span class="ln-tag">✂️ 긴 개념 자동 분할</span><b>총 ' + raw.trim().length.toLocaleString() + '자 → ' + sp.count + '파트</b>' +
            '<span class="ln-sub">· 약 ' + sp.count + '개 파트로 자동 분할 가능 (단계별로 진행 권장) · 기준 ' + sp.threshold.toLocaleString() + '자 초과</span></div>' +
            '<div class="ln-actions">' +
              '<button type="button" class="btn primary small ln-start" data-split-start="1">1파트부터 단계별로 시작 →</button>' +
              '<button type="button" class="btn ghost small ln-prev-btn" data-ln-preview="1" aria-expanded="' + (openPrev ? 'true' : 'false') + '" aria-controls="lnPreview">' + (openPrev ? '나뉜 파트 미리 보기 ▴' : '나뉜 파트 미리 보기 ▾') + '</button>' +
            '</div>' +
            '<ol class="ln-preview" id="lnPreview"' + (openPrev ? '' : ' hidden') + '>' + sp.parts.map(function (p) {
              return '<li class="ln-part" title="' + esc(p.head) + '"><b>파트 ' + p.index + '</b> <span class="ln-part-meta">(' + p.length.toLocaleString() + '자)</span> · <span class="ln-part-head">' + esc(p.head) + '</span></li>';
            }).join('') + '</ol>' +
            '<p class="ln-hint">📋 복붙 AI는 파트를 골라 1차 검토·노트 작성을 차례로 진행해요. 파트별 결과를 모두 붙여넣으면 하나의 노트로 자동 병합돼요.</p>';
        } else {
          ln.className = 'long-note single';
          ln.innerHTML = '<span class="ln-tag soft">✂️ 분할 기준 ' + sp.threshold.toLocaleString() + '자</span> 현재 <b>' + raw.trim().length.toLocaleString() + '자</b> — 한 번에(단일 흐름) 처리해요.';
        }
      }
    }
    renderAiCombo();
  }
  var trapTimer = null;
  function scheduleTrapCheck() {
    clearTimeout(trapTimer);
    trapTimer = setTimeout(function () { renderTrapAndLong(); }, 160);
  }

  /* ---------- STEP 2 ---------- */
  function renderStep2() {
    var smn = $('#splitModeNote');
    if (smn) {
      var sp2 = conceptSplit();
      if (sp2.split && state.mode === 'copy' && !state.sample && state.copyTab === 'step') {
        smn.hidden = false;
        smn.innerHTML = '<span class="smn-tag">✂️ 단계별 분할 모드</span><span><b>총 ' + sp2.length.toLocaleString() + '자 → ' + sp2.count + '파트</b> · «다음 · AI 1차 개념 검토 →»를 누르면 <b>파트 1/' + sp2.count + '</b>부터 차례로 진행해요.</span><button type="button" class="btn primary small" data-split-jump="1">3단계 · 파트 1부터 바로 시작 →</button>';
      } else { smn.hidden = true; smn.innerHTML = ''; }
    }
    var rec = designRecoNow();
    var rankOf = {};
    if (rec && !rec.empty && rec.top3) rec.top3.forEach(function (t) { rankOf[t.design] = t.rank; });
    $$('#designGrid .design-card').forEach(function (c) {
      var d = c.dataset.design;
      var on = d === state.design;
      var rk = rankOf[d] || 0;
      c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on));
      c.classList.toggle('reco', rk === 1);
      c.classList.toggle('reco2', rk === 2);
      c.classList.toggle('reco3', rk === 3);
      var badge = c.querySelector('.dr-badge');
      if (badge) {
        badge.hidden = !rk;
        badge.className = 'dr-badge' + (rk ? ' rb' + rk : '');
        badge.textContent = rk === 1 ? '추천 1위' : (rk ? rk + '위' : '');
      }
    });
    renderDesignReco(rec);
  }
  function designPurposeChipsHtml(cur) {
    if (!AI || !Array.isArray(AI.DESIGN_PURPOSES)) return '';
    return AI.DESIGN_PURPOSES.map(function (p) {
      var on = p.key === cur;
      return '<button type="button" class="dr-chip' + (on ? ' on' : '') + '" role="radio" data-purpose-pick="' + esc(p.key) + '" aria-checked="' + (on ? 'true' : 'false') + '">' + esc(p.label) + '</button>';
    }).join('');
  }
  function renderDesignReco(rec) {
    var el = $('#designReco'); if (!el) return;
    if (!rec) { el.hidden = true; el.innerHTML = ''; return; }
    var purpose = rec.purpose || designPurposeNow();
    var plabel = rec.purposeLabel || ((AI && AI.purposeLabel) ? AI.purposeLabel(purpose) : '자동(글 분석)');
    el.hidden = false;
    el.dataset.reco = rec.design;
    el.dataset.purpose = purpose;
    var chips = '<div class="dr-purpose" role="radiogroup" aria-label="공부 목적 선택 — 누르면 TOP 3가 바로 바뀌어요">' +
      '<span class="dr-purpose-lbl">📚 공부 목적</span>' + designPurposeChipsHtml(purpose) + '</div>';
    if (rec.empty) {
      el.innerHTML = '<div class="dr-top"><span class="dr-kicker">🎨 이 개념에 어울리는 디자인 TOP 3</span></div>' + chips +
        '<p class="dr-empty">' + esc(rec.reason) + '</p>';
      return;
    }
    var rows = (rec.top3 || []).map(function (t) {
      var picked = state.design === t.design;
      return '<li class="dr-row rank-' + t.rank + (picked ? ' picked' : '') + '" data-design="' + esc(t.design) + '" data-rank="' + t.rank + '">' +
        '<div class="dr-row-main">' +
          '<div class="dr-row-head">' +
            '<span class="dr-rank">' + t.rank + '위</span>' +
            '<span class="dr-num">' + esc(t.circled) + '</span>' +
            '<strong class="dr-name">' + esc(t.name) + '</strong>' +
            (t.purposeTag ? '<span class="dr-tagp">' + esc(t.purposeTag) + '</span>' : '') +
            (picked ? '<span class="dr-picked">✓ 선택됨</span>' : '') +
            '<span class="dr-score" title="글 분석 ' + t.base + ' + 목적 가중 ' + t.bonus + ' = ' + t.score + '">점수 ' + t.score + '</span>' +
          '</div>' +
          '<p class="dr-reason">' + esc(t.reason) + '</p>' +
        '</div>' +
        '<div class="dr-row-actions">' +
          (picked
            ? '<button type="button" class="btn soft small dr-select on" data-dr-select="' + esc(t.design) + '" aria-pressed="true" disabled>✓ 선택됨</button>'
            : '<button type="button" class="btn primary small dr-select" data-dr-select="' + esc(t.design) + '">선택</button>') +
          '<button type="button" class="btn soft small dr-zoom" data-dr-zoom="' + esc(t.design) + '">🔍 크게 보기</button>' +
        '</div></li>';
    }).join('');
    el.innerHTML =
      '<div class="dr-top">' +
        '<span class="dr-kicker">🎨 이 개념에 어울리는 디자인 TOP 3</span>' +
        '<span class="dr-mode">' + (purpose === 'auto' ? '자동(글 분석) 기준' : esc(plabel) + ' 기준') + '</span>' +
      '</div>' +
      chips +
      '<ol class="dr-top3" aria-label="추천 디자인 TOP 3">' + rows + '</ol>';
  }
  function renderThumbs() {
    $$('.thumb-inner').forEach(function (el) {
      try { el.innerHTML = NoteRender.buildSheet(SAMPLE.note, el.dataset.thumb); } catch (e) { el.innerHTML = ''; }
    });
    scaleThumbs();
  }
  function scaleThumbs() {
    $$('.thumb-inner').forEach(function (el) {
      var w = el.parentElement.clientWidth; if (!w) return;
      el.style.transform = 'scale(' + (w / 794) + ')';
    });
  }

  /* ---------- STEP 2 · 디자인 크게 보기 모달 ---------- */
  var previewDesign = null;
  var dzLastFocus = null;
  var CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';
  function dzCardFor(d) { return $('#designGrid .design-card[data-design="' + d + '"]'); }
  function dzDoc() {
    return (state.note && Array.isArray(state.note.sections) && state.note.sections.length) ? state.note : SAMPLE.note;
  }
  function renderDesignPreview(d) {
    var modal = $('#designPreviewModal'); if (!modal || modal.hidden) return;
    var order = NoteRender.DESIGN_ORDER;
    var i = order.indexOf(d); if (i < 0) i = 0;
    previewDesign = order[i];
    var card = dzCardFor(previewDesign);
    var nameEl = card ? card.querySelector('.dm-name') : null;
    var name = nameEl ? nameEl.textContent.trim() : NoteRender.DESIGN_NAMES[previewDesign];
    var feats = card ? $$('.dm-feats span', card).map(function (s) { return s.textContent.trim(); }) : [];
    var tagEl = card ? card.querySelector('.dm-tag') : null;
    $('#dzNum').textContent = CIRCLED.charAt(i) || String(i + 1);
    $('#dzTitle').textContent = name;
    var tag = $('#dzTag');
    if (tag) {
      if (tagEl) { tag.textContent = tagEl.textContent.trim(); tag.hidden = false; }
      else { tag.textContent = ''; tag.hidden = true; }
    }
    $('#dzFeat').textContent = feats.join(' · ');
    $('#dzCount').textContent = (i + 1) + ' / ' + order.length;
    var sheet = $('#dzSheet');
    sheet.className = 'sheet design-' + previewDesign;
    sheet.dataset.design = previewDesign;
    sheet.innerHTML = NoteRender.renderNoteInner(dzDoc(), previewDesign);
    var vp = $('#dzViewport'); if (vp) vp.scrollTop = 0;
    fitDesignPreview();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        var m = $('#designPreviewModal'); if (m && !m.hidden) fitDesignPreview();
      });
    }
  }
  function fitDesignPreview() {
    var modal = $('#designPreviewModal'); if (!modal || modal.hidden) return;
    var vp = $('#dzViewport'), frame = $('#dzFrame'), scaler = $('#dzScaler'), sheet = $('#dzSheet');
    if (!vp || !frame || !scaler || !sheet || !sheet.innerHTML) return;
    var cs = window.getComputedStyle(vp);
    var padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
    var avail = vp.clientWidth - padL - padR;
    if (!(avail > 0)) return;
    var sheetW = 794;
    var sheetH = sheet.offsetHeight || Math.round(sheetW * 297 / 210);
    var s = Math.min(1, avail / sheetW);
    if (!(s > 0)) s = 0.1;
    scaler.style.transform = 'scale(' + s + ')';
    frame.style.width = Math.round(sheetW * s) + 'px';
    frame.style.height = Math.round(sheetH * s) + 'px';
  }
  function openDesignPreview(d) {
    var modal = $('#designPreviewModal'); if (!modal) return;
    if (!isDesign(d)) d = state.design;
    closeGuide(); closeLibrary();
    dzLastFocus = document.activeElement;
    previewDesign = d;
    modal.hidden = false;
    document.body.classList.add('dz-lock');
    renderDesignPreview(d);
    setTimeout(fitDesignPreview, 50);
    var card = $('#dzCard'); if (card && card.focus) { try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); } }
  }
  function closeDesignPreview() {
    var modal = $('#designPreviewModal'); if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('dz-lock');
    previewDesign = null;
    if (dzLastFocus && dzLastFocus.focus) { try { dzLastFocus.focus({ preventScroll: true }); } catch (e) {} }
    dzLastFocus = null;
  }
  function stepDesignPreview(dir) {
    if (!previewDesign) return;
    var order = NoteRender.DESIGN_ORDER;
    var i = order.indexOf(previewDesign); if (i < 0) i = 0;
    var ni = (i + dir + order.length) % order.length;
    renderDesignPreview(order[ni]);
  }
  function applyDesignFromPreview() {
    if (!previewDesign) return;
    var d = previewDesign;
    var changed = d !== state.design;
    state.design = d; savePrefs();
    if (!state.sample) resetFromDesign();
    renderStep2();
    closeDesignPreview();
    toast(changed ? ('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' 선택 — 5단계에서 이 구조로 노트를 써요') : ('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' — 이미 선택된 디자인이에요'));
  }

  /* ---------- 공통 조각 ---------- */
  function summaryChips() {
    var c = [];
    if (state.unit.trim()) c.push('<span class="chip">📘 <b>' + esc(state.unit.trim()) + '</b></span>');
    c.push('<span class="chip">🎓 <b>' + esc(state.grade) + '</b></span>');
    c.push('<span class="chip">✍️ <b>' + state.conceptText.trim().length.toLocaleString() + '자</b></span>');
    c.push('<span class="chip">🎨 <b>' + esc(NoteRender.DESIGN_NAMES[state.design]) + '</b></span>');
    if (state.sample) c.push('<span class="chip chip-sample">✨ 샘플 데이터</span>');
    return c.join('');
  }
  function loadingHtml(title, sub) {
    return '<div class="loading-box"><span class="spinner"></span><div class="loading-txt"><strong>' + esc(title) + '</strong><span>' + esc(sub || '') + '</span></div></div>';
  }
  function sevCounts(issues) {
    var c = { error: 0, caution: 0, suggestion: 0 };
    (issues || []).forEach(function (it) { c[it.severity] = (c[it.severity] || 0) + 1; });
    return c;
  }

  /* ---------- 복사 전 확인 카드 · 🔎 프롬프트 검사 (복붙 AI) ---------- */
  var COPY_PANELS = {
    one: { kind: 'oneshot', boxId: 'pcOneShot', copyId: 'copyOneShot', hintId: 'promptOneShotLen', preId: 'promptOneShot', label: '📋 프롬프트 복사', okMsg: '📋 한 번에 생성 프롬프트를 복사했어요' },
    r1: { kind: 'review1', boxId: 'pcR1', copyId: 'copyR1', hintId: 'promptR1Len', preId: 'promptR1', label: '📋 1차 검토 프롬프트 복사', okMsg: '📋 1차 검토 프롬프트를 복사했어요' },
    gen: { kind: 'generate', boxId: 'pcGen', copyId: 'copyGen', hintId: 'promptGenLen', preId: 'promptGen', label: '📋 노트 작성 프롬프트 복사', okMsg: '📋 노트 작성 프롬프트를 복사했어요' },
    r2: { kind: 'review2', boxId: 'pcR2', copyId: 'copyR2', hintId: 'promptR2Len', preId: 'promptR2', label: '📋 2차 검토 프롬프트 복사', okMsg: '📋 2차 검토 프롬프트를 복사했어요' }
  };
  var REVIEW2_NO_NOTE = '노트가 아직 없어요 — 5단계에서 노트를 먼저 만들어 주세요.';

  function cleanConcept() { return String(state.conceptText || '').replace(/\r/g, '').trim(); }

  function firstLinePreview(text, max) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var first = '';
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].replace(/\s+/g, ' ').trim();
      if (t) { first = t; break; }
    }
    if (first.length > max) first = first.slice(0, max) + '…';
    return first;
  }

  function precopyStatus(kind) {
    var unit = state.unit.trim();
    var raw = cleanConcept();
    var noTitle = !unit;
    var tooShort = raw.length < 30;
    var noNote = kind === 'review2' && !state.note;
    return { ready: !noTitle && !tooShort && !noNote, noTitle: noTitle, tooShort: tooShort, noNote: noNote, len: raw.length, unit: unit };
  }

  function confirmCopyMsg(st) {
    var head;
    if (st.noTitle && st.tooShort) head = '단원명이 비어 있고 개념이 너무 짧아요 (' + st.len + '자)';
    else if (st.noTitle) head = '단원명이 비어 있어요';
    else if (st.tooShort) head = '개념이 너무 짧아요 (' + st.len + '자)';
    else if (st.noNote) head = '노트가 아직 없어요';
    else return '';
    return head + ' — 그래도 복사할까요?';
  }

  /* 프롬프트 문자열을 실제로 넣어서 10가지를 점검한다 — kind: oneshot | review1 | generate | review2 */
  function inspectPrompt(promptText, kind) {
    var text = String(promptText == null ? '' : promptText);
    var items = [];
    var push = function (label, status, detail) { items.push({ label: label, status: status, detail: detail }); };
    var unit = state.unit.trim();
    var conceptRaw = String(state.conceptText || '').replace(/\r/g, '');
    var raw = conceptRaw.trim();

    /* 1. 단원명 포함 */
    if (!unit) push('단원명 포함', 'warn', '단원명이 비어 있어요 — 1단계에서 입력 권장');
    else if (text.indexOf(unit) >= 0) push('단원명 포함', 'pass', '“' + unit + '” 포함');
    else push('단원명 포함', 'fail', '프롬프트에 단원명이 들어 있지 않아요');

    /* 2. 학년 수준 기준 포함 — 학년을 나누지 않고 항상 고1~3 전체(고등 전 범위 통합) 기준을 검사한다 */
    var grade = UNIFIED_GRADE;
    var specHead = gradeSpec(grade).slice(0, 12);
    var hasGrade = text.indexOf(grade) >= 0;
    var hasSpec = text.indexOf(specHead) >= 0;
    if (hasGrade && hasSpec) push('학년 수준 기준 포함', 'pass', '고1~3 전체(고등 전 범위 통합) 기준·지시문 포함');
    else if (hasGrade) push('학년 수준 기준 포함', 'warn', '고1~3 전체 라벨은 있지만 고등 전 범위 통합 지시문이 빠져 있어요');
    else push('학년 수준 기준 포함', 'fail', '고1~3 전체(고등 전 범위 통합) 기준이 프롬프트에 없어요');

    /* 3. 선택 디자인 지시 포함 */
    var dName = NoteRender.DESIGN_NAMES[state.design];
    var dSpec = designSpec(state.design);
    var hasDName = text.indexOf(dName) >= 0;
    if (kind === 'review1') push('선택 디자인 지시 포함', 'na', '1차 검토 프롬프트에는 디자인 지시가 필요 없어요');
    else if (kind === 'review2') {
      if (hasDName) push('선택 디자인 지시 포함', 'pass', dName + ' 포함');
      else push('선택 디자인 지시 포함', 'fail', '선택 디자인(' + dName + ')이 프롬프트에 없어요');
    } else {
      var hasDSpec = text.indexOf(dSpec.slice(0, 18)) >= 0;
      if (hasDName && hasDSpec) push('선택 디자인 지시 포함', 'pass', dName + ' 지시 포함');
      else if (hasDName) push('선택 디자인 지시 포함', 'warn', '디자인 이름은 있지만 구조 지시가 빠져 있어요');
      else push('선택 디자인 지시 포함', 'fail', '선택 디자인(' + dName + ') 지시가 없어요');
    }

    /* 4. 개념 원문 포함 */
    if (kind === 'review2') {
      var nj = state.note ? JSON.stringify(state.note) : '';
      var njProbe = nj.slice(0, 60);
      var hasNote = !!(nj && njProbe && text.indexOf(njProbe) >= 0);
      var r2Concept = boundConcept(state.conceptText || '', 12000).trim();
      var r2Probe = r2Concept.slice(0, 40);
      var hasConcept = !!(r2Probe && text.indexOf(r2Probe) >= 0);
      if (hasNote && hasConcept) push('개념 원문 포함', 'pass', '노트 JSON(' + ((state.note.sections || []).length) + '파트) + 원문 ' + raw.length.toLocaleString() + '자 포함');
      else if (hasNote && !hasConcept) push('개념 원문 포함', 'fail', '원문 개념(conceptText)이 2차 검토 프롬프트에 없어요');
      else push('개념 원문 포함', 'fail', '노트 JSON이 프롬프트에 없어요 — 5단계에서 노트를 먼저 만들어 주세요');
    } else {
      var spI = conceptSplit();
      var usingPart = state.mode === 'copy' && spI.split && activeCopyPart();
      var inspRaw = String(usingPart ? activeCopyPart().text : (state.conceptText || '')).replace(/\r/g, '').trim();
      if (!inspRaw) {
        push('개념 원문 포함', 'fail', '개념 원문이 비어 있어요 — 1단계에서 개념을 붙여넣어 주세요');
      } else if (inspRaw.length < 30) {
        push('개념 원문 포함', 'warn', '개념이 너무 짧아요 (' + inspRaw.length + '자) — 30자 이상 권장');
      } else {
        var probe = inspRaw.slice(0, 18000).trim().slice(0, 40);
        if (probe && text.indexOf(probe) >= 0) push('개념 원문 포함', 'pass', (usingPart ? ('파트 ' + (state.copyPart || 1) + '/' + spI.count + ' · ') : '') + inspRaw.length.toLocaleString() + '자 원문 포함');
        else push('개념 원문 포함', 'fail', '프롬프트에 개념 원문이 들어 있지 않아요');
      }
    }

    /* 5. JSON 출력 형식 규칙 */
    var reqMap = {
      oneshot: ['"review1"', '"note"', '"review2"', '"sections"', '"issues"', '"meta"'],
      review1: ['"summary"', '"issues"', '"severity"', '"corrected"', '"evidence"'],
      generate: ['"sections"', '"meta"', '"final"', '"corrections"', '"cheatRows"', '"ox"', '"checklist"'],
      review2: ['"verdict"', '"score"', '"checks"', '"issues"', '"autoFixes"', '"before"', '"after"', '"missingFromConcept"']
    };
    var req = reqMap[kind] || reqMap.oneshot;
    var missing = req.filter(function (k) { return text.indexOf(k) < 0; });
    var hasRule = text.indexOf('[필수 규칙]') >= 0 && text.indexOf('JSON 객체 하나를') >= 0;
    var hasCodeBlockRule = text.indexOf('```json') >= 0 && text.indexOf('코드블록 하나 안에만') >= 0 && text.indexOf('코드블록 밖에는 어떤 설명 문장도 쓰지 마세요') >= 0;
    var patchRuleOk = kind !== 'review2' || (text.indexOf('note 필드 없음') >= 0 && text.indexOf('전체 노트 재출력 금지') >= 0);
    if (missing.length) push('JSON 출력 형식 규칙', 'fail', '스키마 키 누락: ' + missing.join(', '));
    else if (!hasRule) push('JSON 출력 형식 규칙', 'warn', 'JSON 전용 출력 규칙([필수 규칙])이 빠져 있어요');
    else if (!hasCodeBlockRule) push('JSON 출력 형식 규칙', 'warn', '복사 버튼용 ```json 코드블록 출력 지시가 빠져 있어요');
    else if (!patchRuleOk) push('JSON 출력 형식 규칙', 'warn', '2차 검토 패치 전용 지시 문구가 빠져 있어요');
    else push('JSON 출력 형식 규칙', 'pass', '스키마 키 ' + req.length + '개 · JSON 전용 규칙 확인 · ```json 코드블록 지시 확인' + (kind === 'review2' ? ' · 패치 전용' : ''));

    /* 6. 결정 사항 반영 */
    if (kind === 'generate') {
      var d = decisionPayload();
      var hasAcc = text.indexOf('(2) 사용자가 반영하기로 한 수정') >= 0;
      var hasIgn = text.indexOf("(3) 사용자가 '무시하고 유지'로 정한 항목") >= 0;
      var ok = hasAcc && hasIgn;
      if (ok && d.accepted.length) ok = text.indexOf(d.accepted[0].title) >= 0;
      if (ok && d.ignored.length) ok = text.indexOf(d.ignored[0].title) >= 0;
      if (ok) push('결정 사항 반영', 'pass', '수정 반영 ' + d.accepted.length + ' · 원문 유지 ' + d.ignored.length + ' 확인');
      else push('결정 사항 반영', 'fail', '반영/유지 결정이 프롬프트에 제대로 들어가지 않았어요');
    } else if (kind === 'review1') push('결정 사항 반영', 'na', '1차 검토 전이라 결정 사항이 없어요');
    else if (kind === 'oneshot') push('결정 사항 반영', 'na', '한 번에 생성은 AI가 1차 검토 수정을 모두 반영해요');
    else push('결정 사항 반영', 'na', '2차 검토는 완성된 노트를 검사해요');

    /* 7. 길이·절단 점검 */
    var L = text.length;
    var cutMark = text.indexOf('자가 잘렸어요') >= 0;
    if (cutMark) push('길이·절단 점검', 'warn', '원문이 길어 일부만 포함돼요(잘린 부분은 프롬프트에 표시). 파트별로 나눠 진행하세요 (프롬프트 ' + L.toLocaleString() + '자)');
    else if (L > 25000) push('길이·절단 점검', 'warn', '프롬프트가 아주 길어요 (' + L.toLocaleString() + '자) — 웹 채팅 입력 한도를 확인하세요');
    else if (L < 400) push('길이·절단 점검', 'warn', '프롬프트가 비정상적으로 짧아요 (' + L.toLocaleString() + '자)');
    else push('길이·절단 점검', 'pass', L.toLocaleString() + '자 — 길이 적정');

    /* 8. 사전 체크 함정 반영 여부 — 1단계에서 체크한 함정이 프롬프트에 빠짐없이 들어갔는지 개수 대조 */
    var pickedTraps = trapPicked();
    var trapHintList = [];
    if (kind === 'review1' || kind === 'oneshot') {
      var spH = conceptSplit();
      var partH = (kind === 'review1' && state.mode === 'copy' && spH.split) ? activeCopyPart() : null;
      trapHintList = partH ? trapHintsFor(partH.text) : trapHintsAll();
    }
    if (!pickedTraps.length) push('사전 체크 함정 반영', 'na', '체크한 사전 체크 함정이 없어요');
    else if (kind === 'generate') push('사전 체크 함정 반영', 'na', '노트 작성 프롬프트에는 참고 포인트를 따로 넣지 않아요 (1차 검토 단계에서 반영)');
    else if (kind === 'review2') push('사전 체크 함정 반영', 'na', '2차 검토 프롬프트에는 참고 포인트를 따로 넣지 않아요');
    else if (!trapHintList.length) push('사전 체크 함정 반영', 'na', '이 프롬프트에 넘길 사전 체크 함정이 없어요');
    else {
      var reflected = trapHintList.filter(function (h) { return text.indexOf(h) >= 0; }).length;
      var hintCap = pickedTraps.length > trapHintList.length ? ' (전체 ' + pickedTraps.length + '개 중 상위 ' + trapHintList.length + '개)' : '';
      if (reflected === trapHintList.length) push('사전 체크 함정 반영', 'pass', '체크 ' + reflected + '/' + trapHintList.length + '개 반영' + hintCap);
      else push('사전 체크 함정 반영', 'warn', '체크 ' + trapHintList.length + '개 중 ' + reflected + '개만 반영 — 빠진 항목이 있어요' + hintCap);
    }

    /* 9. 답변 끊김 위험 미리 점검 — 원샷이거나 프롬프트·예상 출력이 길면 단계별 추천 */
    var riskyCut = (kind === 'oneshot') || L > 22000;
    if (riskyCut) push('답변 끊김 위험', 'warn', '긴 글은 AI 답변이 중간에 끊길 수 있어요 → 단계별 추천 (' + (kind === 'oneshot' ? '한 번에 생성' : '프롬프트 ' + L.toLocaleString() + '자') + ')');
    else push('답변 끊김 위험', 'pass', '답변 분량 적정 (' + L.toLocaleString() + '자) — 끊김 위험 낮음');

    /* 10. 문맥(뜻) 정밀 검토 지시 확인 — 킬러 문법이 있을 때 문맥·의미까지 따지라는 지시가 있는지 */
    var killerGrammar = /suggest|insist|recommend|indicate|evidence|가정법|분사구문|관계사|관계대명사|수동태|사역동사|당위성|should|to부정사|동명사|분사/i;
    var hasKillerGrammar = killerGrammar.test(raw + ' ' + unit);
    var hasContextLine = text.indexOf('문맥') >= 0 && text.indexOf('의미') >= 0 && (text.indexOf('제안') >= 0 && text.indexOf('암시') >= 0) && text.indexOf('능동') >= 0;
    if (!hasKillerGrammar) push('문맥 정밀 검토 지시', 'na', '문맥·의미까지 따질 킬러 문법(suggest·가정법·분사구문 등)이 없어요');
    else if (kind === 'generate') push('문맥 정밀 검토 지시', 'na', '노트 작성 단계에는 검토 지시가 필요 없어요');
    else if (hasContextLine) push('문맥 정밀 검토 지시', 'pass', '겉모양뿐 아니라 문맥·의미(제안 vs 암시, 능동 vs 수동)까지 따져 검사 지시 포함');
    else push('문맥 정밀 검토 지시', 'warn', '킬러 문법이 있는데 문맥·의미까지 따져 검사하라는 지시가 빠져 있어요');

    var applicable = items.filter(function (it) { return it.status !== 'na'; });
    var passN = items.filter(function (it) { return it.status === 'pass'; }).length;
    var warnN = items.filter(function (it) { return it.status === 'warn'; }).length;
    var failN = items.filter(function (it) { return it.status === 'fail'; }).length;
    return {
      items: items, pass: passN, warn: warnN, fail: failN, na: items.length - applicable.length,
      total: applicable.length, level: failN ? 'bad' : (warnN ? 'warn' : 'ok')
    };
  }

  function pcRow(label, valueHtml, opts) {
    opts = opts || {};
    return '<div class="pc-item' + (opts.warn ? ' warn' : '') + (opts.wide ? ' wide' : '') + '">' +
      '<span class="pc-k">' + esc(label) + '</span><span class="pc-v">' + valueHtml + '</span></div>';
  }

  /* ---------- 입력 글 실시간 분석 → 단계별 추천 AI (순수 JS) ---------- */
  function recoConceptFor(kind) {
    if (kind === 'review1' || kind === 'generate') { var pt = activeCopyPart(); if (pt) return pt.text; }
    return String(state.conceptText || '');
  }
  function recoFor(kind) {
    if (!AI) return { primary: 'claude', label: 'Claude', reason: '', tip: '', keywords: [], trapCount: 0, length: 0, long: false, parts: 1 };
    /* 긴 글 파트 수는 실제 분할 결과(conceptSplit)와 같은 값을 넘겨 분할 배너와 100% 일치시킨다.
       파트별로 나눠 진행 중(activeCopyPart)이면 지금 보고 있는 파트 1개 기준으로 표시한다. */
    var sp = conceptSplit();
    var partText = (kind === 'review1' || kind === 'generate') ? activeCopyPart() : null;
    var parts = partText ? 1 : (sp.split ? sp.count : 1);
    return AI.recommendAI(kind, recoConceptFor(kind), null, { skippedReview1: !state.review1, design: state.design, parts: parts });
  }

  function precopyHtml(kind, panel, promptText) {
    promptText = String(promptText == null ? '' : promptText);
    var p = COPY_PANELS[panel];
    var st = precopyStatus(kind);
    var raw = cleanConcept();
    var first = firstLinePreview(state.conceptText, 28);
    var rows = [];

    if (st.noTitle) rows.push(pcRow('단원명', '단원명 비어 있음 — 1단계에서 입력 권장', { warn: true, wide: true }));
    else rows.push(pcRow('단원명', esc(st.unit), { wide: true }));

    rows.push(pcRow('학년 수준', esc(state.grade)));
    rows.push(pcRow('선택 디자인', esc(NoteRender.DESIGN_NAMES[state.design])));

    if (!raw) {
      rows.push(pcRow('원문 분량·첫 줄', '0자 · <span class="pc-warn-txt">⚠️ 개념이 너무 짧아요 — 1단계에서 개념을 붙여넣어 주세요</span>', { warn: true, wide: true }));
    } else if (st.tooShort) {
      rows.push(pcRow('원문 분량·첫 줄', esc(raw.length + '자') + ' · “' + esc(first) + '” <span class="pc-warn-txt">⚠️ 개념이 너무 짧아요 — 30자 이상 입력 권장</span>', { warn: true, wide: true }));
    } else {
      rows.push(pcRow('원문 분량·첫 줄', esc(raw.length.toLocaleString() + '자') + ' · “' + esc(first) + '”', { wide: true }));
    }

    if (kind === 'generate') {
      var d = decisionPayload();
      rows.push(pcRow('반영/유지 결정', '수정 반영 ' + d.accepted.length + ' · 원문 유지 ' + d.ignored.length));
    }
    if (kind === 'review2' && !state.note) rows.push(pcRow('노트 상태', '노트가 아직 없어요 — 5단계에서 노트를 먼저 만들어 주세요', { warn: true, wide: true }));

    rows.push(pcRow('프롬프트 글자 수', '총 ' + promptText.length.toLocaleString() + '자'));

    var out = '<div class="pc-head"><span class="pc-title">🔍 프롬프트 복사 전 확인</span>' +
      '<span class="pc-badge ' + (st.ready ? 'ready">✅ 준비 완료' : 'warn">⚠️ 확인 필요') + '</span></div>' +
      '<div class="pc-grid">' + rows.join('') + '</div>';

    /* 🎯 분석 이유 1줄 배지 + 두 AI 원클릭 버튼 (추천 AI에 자동 강조·추천 배지) */
    var rec = recoFor(kind);
    var claudeRec = rec.primary === 'claude';
    out += '<div class="ai-reco" data-reco-panel="' + panel + '" data-reco-ai="' + esc(rec.primary) + '">' +
      '<span class="ai-reco-tag">🎯 분석</span>' +
      '<span class="ai-reco-txt"><b>' + esc(rec.label) + ' 추천</b> — ' + esc(rec.reason) +
      (rec.tip ? ' <span class="ai-reco-tip">💡 ' + esc(rec.tip) + '</span>' : '') + '</span></div>';
    out += '<div class="prompt-actions ai-actions">' +
      '<button type="button" class="btn small ai-open chatgpt' + (claudeRec ? '' : ' reco') + '" data-copy-open="' + panel + '|chatgpt" data-ai-btn="chatgpt">📋 복사 + ChatGPT 열기' + (claudeRec ? '' : ' <span class="reco-pill">추천</span>') + '</button>' +
      '<button type="button" class="btn small ai-open claude' + (claudeRec ? ' reco' : '') + '" data-copy-open="' + panel + '|claude" data-ai-btn="claude">📋 복사 + Claude 열기' + (claudeRec ? ' <span class="reco-pill">추천</span>' : '') + '</button>' +
      '</div>';

    out += '<div class="prompt-actions pc-actions">' +
      '<button type="button" class="btn primary small" id="' + p.copyId + '" data-copy="' + panel + '">' + esc(p.label) + '</button>' +
      '<button type="button" class="btn ghost small pc-inspect-btn" data-pc-inspect="' + panel + '" title="단축키: Alt+I">🔎 프롬프트 검사</button>' +
      '<span class="hint" id="' + p.hintId + '">약 ' + promptText.length.toLocaleString() + '자 · 1회</span>' +
      '</div>';

    if (state.confirmCopy === panel && !st.ready) {
      out += '<div class="pc-confirm" role="alert">' +
        '<div class="pc-confirm-msg">⚠️ ' + esc(confirmCopyMsg(st)) + '</div>' +
        '<div class="pc-confirm-actions">' +
        '<button type="button" class="btn primary small" data-pc-confirm="' + panel + '">그대로 복사</button>' +
        '<button type="button" class="btn ghost small" data-pc-goto="1">1단계로 가기</button>' +
        '<button type="button" class="icon-btn pc-confirm-x" data-pc-cancel="' + panel + '" aria-label="확인 배너 닫기">✕</button>' +
        '</div></div>';
    }

    if (state.inspectOpen && state.inspectOpen[panel]) {
      var rep = inspectPrompt(promptText, kind);
      var badgeTxt = { pass: '✅ 통과', warn: '⚠️ 주의', fail: '❌ 누락', na: '– 해당 없음' };
      out += '<div class="pc-report" data-pc-report="' + panel + '">' +
        '<div class="pc-report-head"><span class="pc-report-title">점검 결과</span>' +
        '<span class="pc-pill ' + rep.level + '">통과 ' + rep.pass + '/' + rep.total + '</span>' +
        '<span class="pc-report-counts">' + (rep.warn ? '주의 ' + rep.warn + ' · ' : '') + (rep.fail ? '누락 ' + rep.fail + ' · ' : '') + '총 ' + rep.items.length + '항목</span></div>' +
        '<ul class="pc-check-list">' + rep.items.map(function (it) {
          return '<li class="pc-check ' + it.status + '">' +
            '<span class="pc-check-badge ' + it.status + '">' + badgeTxt[it.status] + '</span>' +
            '<span class="pc-check-label">' + esc(it.label) + '</span>' +
            '<span class="pc-check-detail">' + esc(it.detail) + '</span></li>';
        }).join('') + '</ul></div>';
    }

    var open = !!(state.promptOpen && state.promptOpen[panel]);
    out += '<div class="pc-foot"><span class="hint">복사되는 건 위 프롬프트 전문 그대로예요.</span>' +
      '<button type="button" class="pc-toggle" data-pc-toggle="' + panel + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      (open ? '프롬프트 전문 접기 ▴' : '프롬프트 전문 펼쳐 보기 ▾') + '</button></div>' +
      '<pre class="prompt-pre pc-pre" id="' + p.preId + '"' + (open ? '' : ' hidden') + '>' + esc(promptText) + '</pre>';

    return out;
  }

  function renderPrecopy(panel, kind, promptText) {
    var p = COPY_PANELS[panel]; if (!p) return;
    var el = $('#' + p.boxId); if (!el) return;
    var st = precopyStatus(kind);
    el.className = 'precopy ' + (st.ready ? 'ready' : 'warn');
    el.innerHTML = precopyHtml(kind, panel, promptText);
  }

  function promptForPanel(panel) {
    if (panel === 'one') return buildOneShotPrompt();
    if (panel === 'r1') { var p1 = activeCopyPart(); return buildReview1Prompt(p1 ? p1.text : null); }
    if (panel === 'gen') { var pg = activeCopyPart(); return buildGeneratePrompt(pg ? pg.text : null); }
    if (panel === 'r2') return state.note ? buildReview2Prompt() : REVIEW2_NO_NOTE;
    return '';
  }

  function scrollToSelector(sel) {
    try { var el = document.querySelector(sel); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }

  function handleCopyClick(panel) {
    var p = COPY_PANELS[panel]; if (!p) return;
    if (panel === 'one' && oneshotOverLimit()) { toast('⚠️ 18,000자 초과 — 원문을 자르지 않도록 단계별로 하기로 전환했어요'); switchToStepMode(); return; }
    var st = precopyStatus(p.kind);
    if (st.ready) {
      var hadConfirm = state.confirmCopy;
      state.confirmCopy = null;
      if (hadConfirm) render();
      copyText(promptForPanel(panel), p.okMsg);
      return;
    }
    if (state.confirmCopy === panel) { doCopyPanel(panel); return; }
    state.confirmCopy = panel;
    render();
    scrollToSelector('[data-pc-confirm="' + panel + '"]');
  }

  function doCopyPanel(panel) {
    var p = COPY_PANELS[panel]; if (!p) return;
    if (panel === 'one' && oneshotOverLimit()) { toast('⚠️ 18,000자 초과 — 원문을 자르지 않도록 단계별로 하기로 전환했어요'); switchToStepMode(); return; }
    state.confirmCopy = null;
    copyText(promptForPanel(panel), p.okMsg);
    render();
  }

  /* ---------- 원클릭 [복사 + ChatGPT/Claude 열기] ---------- */
  function openAIWindow(aiKey) {
    var url = AI ? AI.aiTargetUrl(aiKey) : '';
    if (!url) return '';
    try {
      /* 반드시 사용자 클릭 핸들러 안에서 동기 호출 — 팝업 차단을 피한다 */
      var w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) { try { w.opener = null; } catch (e) {} }
      return url;
    } catch (e) {
      try {
        var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
      } catch (e2) {}
      return url;
    }
  }

  function handleCopyOpen(panel, aiKey) {
    var p = COPY_PANELS[panel]; if (!p) return;
    if (panel === 'one' && oneshotOverLimit()) { toast('⚠️ 18,000자 초과 — 원문을 자르지 않도록 단계별로 하기로 전환했어요'); switchToStepMode(); return; }
    var ai = (AI && AI.normAi(aiKey)) || aiKey;
    var st = precopyStatus(p.kind);
    if (!st.ready && state.confirmCopy !== panel) {
      state.confirmCopy = panel; render();
      scrollToSelector('[data-pc-confirm="' + panel + '"]');
      toast('⚠ ' + confirmCopyMsg(st) + ' — 한 번 더 누르면 그대로 복사해서 열어요');
      return;
    }
    var hadConfirm = state.confirmCopy;
    state.confirmCopy = null;
    var prompt = promptForPanel(panel);
    var label = (AI && AI.aiLabel(ai)) || ai;
    /* 클립보드 쓰기 시작 + 새 탭 열기 모두 이 클릭 핸들러 안에서 동기적으로 */
    copyText(prompt, '✅ 복사됨! ' + label + '에 붙여넣기(Ctrl+V)만 하세요');
    openAIWindow(ai);
    if (hadConfirm) render();
  }

  /* ---------- [📋 클립보드에서 바로 붙여넣기] ---------- */
  function handleClipPaste(btn) {
    var targetId = btn.getAttribute('data-target'), applyId = btn.getAttribute('data-apply');
    var ta = $('#' + targetId);
    if (!ta) return;
    var manual = '붙여넣을 칸을 길게 누르거나 Ctrl+V로 붙여넣어 주세요';
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      toast('이 브라우저는 클립보드 읽기가 안 돼요 — ' + manual);
      try { ta.focus(); } catch (e) {}
      return;
    }
    navigator.clipboard.readText().then(function (text) {
      text = String(text || '');
      if (!text.trim()) { toast('클립보드가 비어 있어요 — AI가 답한 JSON을 먼저 복사해 주세요'); return; }
      ta.value = text;
      try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
      var parsed = tryParseJson(text);
      var applyBtn = $('#' + applyId);
      if (parsed.ok) toast('📋 클립보드에서 붙여넣었어요 — JSON을 확인하고 바로 적용할게요');
      else toast('📋 붙여넣었어요 — JSON을 읽지 못해 아래 안내를 띄웠어요. ' + manual);
      if (applyBtn) applyBtn.click();
    }, function () {
      toast('클립보드 읽기 권한이 거절됐어요 — ' + manual);
      try { ta.focus(); } catch (e) {}
    });
  }

  function handleContinueCopy(key) {
    var ta = $('#' + key);
    var pr = AI ? AI.buildContinuePrompt(ta ? ta.value : '') : CONTINUE_PROMPT_DEFAULT;
    copyText(pr, '📋 “이어서 써 줘” 프롬프트를 복사했어요 — 같은 AI 채팅에 붙여넣어 이어 받으세요');
  }

  function runInspectPanel(panel) {
    if (!COPY_PANELS[panel]) return;
    state.inspectOpen = state.inspectOpen || {};
    state.inspectOpen[panel] = true;
    render();
    scrollToSelector('[data-pc-report="' + panel + '"]');
  }

  function togglePromptPanel(panel) {
    var p = COPY_PANELS[panel]; if (!p) return;
    state.promptOpen = state.promptOpen || {};
    state.promptOpen[panel] = !state.promptOpen[panel];
    render();
    if (state.promptOpen[panel]) scrollToSelector('#' + p.preId);
  }

  /* ---------- 긴 개념: 복붙 AI 파트 선택 바 ---------- */
  function renderPartBar(kind) {
    var el = $('#' + (kind === 'review1' ? 's3PartBar' : 's5PartBar'));
    if (!el) return;
    var sp = conceptSplit();
    if (!sp.split || state.sample || state.mode !== 'copy') { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var cur = Math.max(1, Math.min(sp.count, state.copyPart || 1));
    var isR1 = kind === 'review1';
    var store = (isR1 ? state.copyR1Parts : state.copyPartNotes) || {};
    var doneN = sp.parts.filter(function (p) { return !!store[p.index]; }).length;
    var allDone = doneN === sp.count;
    var btns = sp.parts.map(function (p) {
      var ok = !!store[p.index];
      return '<button type="button" class="pb-btn' + (p.index === cur ? ' on' : '') + (ok ? ' ok' : '') + '" data-copy-part="' + p.index + '">파트 ' + p.index + (ok ? ' ✓' : '') + ' <small>' + p.length.toLocaleString() + '자</small></button>';
    }).join('');
    el.innerHTML = '<div class="pb-head"><span class="pb-title">✂️ 긴 개념 자동 분할 — <b>' + sp.count + '파트</b> 중 이번 프롬프트</span><span class="pb-count">' + doneN + '/' + sp.count + ' 적용됨</span></div>' +
      '<div class="pb-btns">' + btns + '</div>' +
      '<p class="pb-hint">' + (allDone ? '✅ 모든 파트가 적용됐어요.' : ((isR1 ? '파트별 1차 검토 JSON을 모두 붙여넣으면 하나로 합쳐져요.' : '파트별 노트 JSON을 모두 붙여넣으면 PART 번호를 다시 매겨 하나의 노트로 자동 병합해요.') + ' 현재 파트 ' + cur + ' · ' + sp.parts[cur - 1].length.toLocaleString() + '자 · ' + esc(sp.parts[cur - 1].head))) + '</p>';
  }

  /* ---------- STEP 3 ---------- */
  function review1ResultHtml(r) {
    var issues = r.issues || []; var c = sevCounts(issues);
    return '<div class="result-box">' +
      '<div class="result-head"><strong>1차 개념 검토 결과 · 지적 ' + issues.length + '건</strong>' +
      (r.parts ? '<span class="badge-soft ok">✂️ ' + r.parts + '파트 병합 검토</span>' : '') +
      '<span class="sev-chip error">오류 ' + c.error + '</span><span class="sev-chip caution">주의 ' + c.caution + '</span><span class="sev-chip suggestion">보완 제안 ' + c.suggestion + '</span>' +
      (state.sample ? '<span class="badge-soft sample">✨ 샘플 결과</span>' : '') +
      '</div>' +
      '<p class="result-summary">' + fmt(r.summary || '') + '</p>' +
      (issues.length
        ? '<p class="hint" style="margin-top:6px">다음 단계에서 항목별로 <b>수정 제안 반영하기 / 무시하고 유지</b>를 고를 수 있어요.</p>'
        : '<p class="hint" style="margin-top:6px">지적할 문제가 없어요 — 바로 노트를 쓸 수 있어요.</p>') +
      '</div>';
  }

  function renderStep3() {
    $('#s3Copy').hidden = state.sample;
    $('#s3Summary').innerHTML = summaryChips();

    var sp3 = conceptSplit();
    if (sp3.split && state.mode === 'copy' && !state.sample) {
      var rStore = state.copyR1Parts || {};
      if (rStore[state.copyPart || 1]) {
        var rem = sp3.parts.filter(function (p) { return !rStore[p.index]; });
        if (rem.length) state.copyPart = rem[0].index;
      }
    }
    var r1Part = activeCopyPart();
    var overOne = sp3.split && state.mode === 'copy' && !state.sample && sp3.length > ONESHOT_CHAR_LIMIT;
    var pOne = overOne ? '' : buildOneShotPrompt(), pR1 = buildReview1Prompt(r1Part ? r1Part.text : null);
    var onePc = $('#pcOneShot'), oneTa = $('#pasteOneShot'), oneApply = $('#applyOneShot');
    var oneField = oneTa ? oneTa.closest('.field') : null;
    if (overOne) {
      /* 한도 초과: 잘린 원샷 프롬프트를 만들지 않고, 경고와 단계별 전환 버튼만 보여 준다 */
      if (onePc) { onePc.hidden = true; onePc.innerHTML = ''; }
      if (oneField) oneField.hidden = true;
    } else {
      renderPrecopy('one', 'oneshot', pOne);
      if (onePc) onePc.hidden = false;
      if (oneField) oneField.hidden = false;
      if (oneTa) oneTa.disabled = false;
      if (oneApply) oneApply.disabled = false;
    }
    renderPrecopy('r1', 'review1', pR1);
    if ($('#s3OneWarn')) {
      if (sp3.split && state.mode === 'copy' && !state.sample) {
        if (overOne) {
          $('#s3OneWarn').innerHTML = '<div class="long-warn danger">⚠️ 긴 개념(' + sp3.length.toLocaleString() + '자)은 <b>한 번에 생성</b> 한도(' + ONESHOT_CHAR_LIMIT.toLocaleString() + '자)를 넘어 원문이 잘릴 수 있어요. 원문을 자르지 않고 처리하려면 <b>🪜 단계별로 하기</b>로 자동 ' + sp3.count + '파트 분할해 진행해 주세요. <button type="button" class="btn primary small" data-force-stepmode="1">🪜 단계별로 하기로 전환 →</button></div>';
        } else {
          $('#s3OneWarn').innerHTML = '<div class="long-warn">⚠️ 긴 개념(' + sp3.length.toLocaleString() + '자)은 한 번에 생성하면 AI 답이 길어져 잘릴 수 있어요. <b>🪜 단계별로 하기</b>에서 파트별로 나눠 진행하는 걸 추천해요. (한 번에 생성에는 원문 18,000자까지 그대로 들어가요) <button type="button" class="btn ghost small" data-force-stepmode="1">🪜 단계별로 하기로 전환 →</button></div>';
        }
      } else $('#s3OneWarn').innerHTML = '';
    }
    renderPartBar('review1');
    $('#copyTabOne').classList.toggle('on', state.copyTab === 'one');
    $('#copyTabStep').classList.toggle('on', state.copyTab === 'step');
    $('#s3OnePanel').hidden = state.copyTab !== 'one';
    $('#s3StepPanel').hidden = state.copyTab !== 'step';

    var res = '';
    if (state.loading === 'review1' && state.sample) res = '<div class="result-box">' + loadingHtml('샘플 1차 검토를 실행하는 중…', '잠깐만요, 지적 사항을 정리하고 있어요') + '</div>';
    else if (state.review1) res = review1ResultHtml(state.review1);
    $('#s3Result').innerHTML = res;

    var extra = '';
    if (state.sample && state.mode === 'copy') {
      var p = state.copyTab === 'one' ? pOne : pR1;
      extra += '<details class="prompt-details"><summary>이 단계에서 복붙 AI가 쓰는 프롬프트 보기 (' + (state.copyTab === 'one' ? '한 번에 생성' : '1차 검토') + ')</summary><pre class="prompt-pre">' + esc(p) + '</pre></details>';
    } else if (!state.sample && state.mode === 'copy' && sp3.split && !state.review1) {
      var rDone = sp3.parts.filter(function (p2) { return state.copyR1Parts && state.copyR1Parts[p2.index]; }).length;
      if (rDone > 0) extra += '<div class="ok-banner">📋 파트별 1차 검토 ' + rDone + '/' + sp3.count + ' 적용됨 — <b>파트 ' + (state.copyPart || 1) + '</b> 프롬프트를 복사해 이어서 진행해 주세요.</div>';
    } else if (!state.sample && state.mode === 'copy' && state.review1 && state.note) {
      extra += '<div class="ok-banner">✅ 한 번에 생성 결과가 적용돼 <b>노트 작성(5단계)</b>' + (state.review2 ? '과 <b>2차 검토(6단계)</b>까지' : '까지') + ' 미리 채워졌어요. <b>4단계(지적 확인) → 6단계(2차 검토)</b> 순서로 이어서 가면 돼요 — 5단계는 위 스텝 바에서 원할 때 열 수 있어요.</div>';
    }
    $('#s3Extra').innerHTML = extra;

    $('#toStep4').disabled = !state.review1;
  }

  /* ---------- STEP 4 ---------- */
  function renderStep4() {
    var sm = $('#s4Summary'), list = $('#issueList');
    var nextBtn = $('#toStep5');
    if (nextBtn) nextBtn.textContent = state.note ? '2차 검토하러 가기 →' : '교정된 개념으로 노트 작성 →';
    var r = state.review1;
    if (!r) { sm.innerHTML = ''; list.innerHTML = '<div class="lib-empty">1차 개념 검토 결과가 없어요. 3단계로 돌아가 검토를 먼저 실행해 주세요.</div>'; $('#s4DecisionCount').textContent = ''; $('#toStep5').disabled = true; return; }
    var issues = r.issues || [];
    var c = sevCounts(issues);
    sm.innerHTML = '<span class="sev-chip error">오류 ' + c.error + '</span><span class="sev-chip caution">주의 ' + c.caution + '</span><span class="sev-chip suggestion">보완 제안 ' + c.suggestion + '</span>' +
      '<span class="nav-spacer"></span>' +
      '<button type="button" class="btn ghost small" data-decision-all="accept">모두 반영</button>' +
      '<button type="button" class="btn ghost small" data-decision-all="ignore">모두 무시</button>';
    if (!issues.length) {
      list.innerHTML = '<div class="lib-empty">지적된 문제가 없어요! 이대로 노트를 작성하면 돼요.</div>';
      $('#toStep5').disabled = false;
      updateDecisionCount();
      return;
    }
    list.innerHTML = issues.map(function (it) {
      var dec = state.decisions[it.id] || 'accept';
      return '<article class="issue' + (dec === 'ignore' ? ' ignored' : '') + '" data-id="' + esc(it.id) + '" data-sev="' + esc(it.severity) + '">' +
        '<div class="issue-top"><span class="sev-badge ' + esc(it.severity) + '">' + esc(SEV[it.severity] || it.severity) + '</span>' +
        '<span class="issue-title">' + fmt(it.title || '') + '</span>' +
        (it.location ? '<span class="issue-loc">' + esc(it.location) + '</span>' : '') + '</div>' +
        '<div class="issue-main">' +
        (it.problem ? '<p>' + fmt(it.problem) + '</p>' : '') +
        (it.evidence ? '<p><span class="evi-label">수정 근거</span>' + fmt(it.evidence) + '</p>' : '') +
        '<div class="issue-fix"><span class="fix-lbl">수정 제안</span><span>' + fmt(it.suggestion || '') + '</span>' +
        (it.corrected ? '<span class="fix-corr">✔ 반영하면 → ' + fmt(it.corrected) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="decide" role="group" aria-label="수정 제안 결정">' +
        '<button type="button" data-decide="accept" class="' + (dec === 'accept' ? 'on accept' : '') + '" aria-pressed="' + (dec === 'accept') + '">✔ 수정 제안 반영하기</button>' +
        '<button type="button" data-decide="ignore" class="' + (dec === 'ignore' ? 'on ignore' : '') + '" aria-pressed="' + (dec === 'ignore') + '">무시하고 유지</button>' +
        '</div></article>';
    }).join('');
    $('#toStep5').disabled = false;
    updateDecisionCount();
  }
  function updateDecisionCount() {
    var issues = (state.review1 && state.review1.issues) || [];
    var a = 0, g = 0;
    issues.forEach(function (it) { if ((state.decisions[it.id] || 'accept') === 'accept') a++; else g++; });
    $('#s4DecisionCount').innerHTML = '✔ 반영 <b class="d-accept">' + a + '</b>건 · 무시하고 유지 <b class="d-ignore">' + g + '</b>건';
    $('#s4Hint').textContent = g > 0 ? '무시한 항목은 “원문대로 유지”라고 AI에 함께 알려 줘요.' : '항목별로 클릭해서 반영/유지를 바꿀 수 있어요.';
  }

  /* ---------- STEP 5 ---------- */
  function noteResultHtml(note) {
    var c = NoteRender.countNote(note);
    var sp = conceptSplit();
    var isMerged = !!(sp.split && state.note === note && !state.sample);
    return '<div class="result-box">' +
      '<div class="result-head"><strong>노트 JSON 완성!</strong><span class="badge-soft brand">🎨 ' + esc(NoteRender.DESIGN_NAMES[state.design]) + ' 구조</span>' + (isMerged ? '<span class="badge-soft ok">✂️ ' + sp.count + '파트 병합</span>' : '') + (state.sample ? '<span class="badge-soft sample">✨ 샘플 결과</span>' : '') + '</div>' +
      '<div class="stats"><div class="stat"><b>' + c.sections + '</b><span>파트</span></div><div class="stat"><b>' + c.blocks + '</b><span>개념 블록</span></div><div class="stat"><b>' + c.checks + '</b><span>스스로 확인</span></div><div class="stat"><b>' + c.ox + '</b><span>OX 문항</span></div></div>' +
      '<ol class="outline">' + (note.sections || []).map(function (s) {
        return '<li><span class="ol-badge">' + esc(s.badge || 'PART') + '</span><span class="ol-title">' + fmt(s.title || '') + '</span>' + (s.titleEn ? '<span class="ol-en">' + esc(s.titleEn) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      (isMerged ? '<p class="merged-note">✂️ 원문 ' + sp.count + '파트를 하나의 노트로 병합했어요 — PART 번호 재정렬 · 중복 블록·OX 정리 완료</p>' : '') +
      '<p class="hint" style="margin-top:10px">7단계 완성 화면에서 이 노트를 <b>굿노트 / 교과서 / 치트시트 / 인포그래픽 / 세이지 / CORE POINT / 플로우차트 / 코넬 복습 노트</b> 8가지 디자인으로 바로 바꿔 볼 수 있어요.</p>' +
      '</div>';
  }

  function renderStep5() {
    var folded = !state.sample && !!state.note && state.s5Folded && !state.s5Reopen;
    $('#s5Copy').hidden = state.sample || folded;
    var d = decisionPayload();
    $('#s5Summary').innerHTML = summaryChips() + '<span class="chip">✔ 반영 <b>' + d.accepted.length + '</b>건</span><span class="chip">무시 <b>' + d.ignored.length + '</b>건</span>';

    var sp5 = conceptSplit();
    if (sp5.split && state.mode === 'copy' && !state.sample) {
      var gStore = state.copyPartNotes || {};
      if (gStore[state.copyPart || 1]) {
        var remG = sp5.parts.filter(function (p) { return !gStore[p.index]; });
        if (remG.length) state.copyPart = remG[0].index;
      }
    }
    var gPart = activeCopyPart();
    var pGen = buildGeneratePrompt(gPart ? gPart.text : null);
    renderPrecopy('gen', 'generate', pGen);
    renderPartBar('generate');
    if ($('#wholeNoteWrap')) $('#wholeNoteWrap').hidden = !(sp5.split && state.mode === 'copy' && !state.sample);
    $('#s5OneNote').innerHTML = state.note ? '한 번에 생성에서 받은 노트가 이미 있어요 — 그대로 6단계로 넘어가거나, 아래에서 다시 받은 노트로 바꿀 수 있어요.' : '';

    var res = '';
    if (state.loading === 'generate' && state.sample) res = '<div class="result-box">' + loadingHtml('샘플 노트를 쓰는 중…', '섹션과 문답을 정리하고 있어요') + '</div>';
    else if (state.note) res = noteResultHtml(state.note);
    $('#s5Result').innerHTML = res;

    var extra = '';
    if (state.sample && state.mode === 'copy') {
      extra += '<details class="prompt-details"><summary>이 단계에서 복붙 AI가 쓰는 프롬프트 보기 (노트 작성)</summary><pre class="prompt-pre">' + esc(pGen) + '</pre></details>';
    } else if (!state.sample && state.mode === 'copy' && sp5.split && !state.note) {
      var gDone = sp5.parts.filter(function (p) { return state.copyPartNotes && state.copyPartNotes[p.index]; }).length;
      if (gDone > 0) extra += '<div class="ok-banner">📋 파트별 노트 ' + gDone + '/' + sp5.count + ' 적용됨 — <b>파트 ' + (state.copyPart || 1) + '</b> 프롬프트를 복사해 이어서 진행해 주세요. 모두 모이면 자동으로 하나의 노트로 병합돼요.</div>';
    }
    $('#s5Extra').innerHTML = extra;

    /* 3단계에서 이미 노트가 완성된 경우: 거대한 복사·붙여넣기 창 대신 깔끔한 요약 카드만 보여 준다. */
    $('#s5Result').hidden = folded;
    $('#s5Extra').hidden = folded;
    var fc = $('#s5DoneCard');
    if (fc) fc.hidden = !folded;
    if (folded) {
      var cf = NoteRender.countNote(state.note);
      if ($('#s5FoldedTitle')) $('#s5FoldedTitle').textContent = '✅ 3단계에서 완성된 노트가 있어요 — ' + cf.sections + '파트 · ' + cf.blocks + '블록';
      if ($('#s5FoldedDesc')) $('#s5FoldedDesc').textContent = state.review2
        ? '노트와 2차 검토가 이미 준비돼 있어요. 7단계 완성 노트를 바로 보거나, 다시 작성할 수 있어요.'
        : '노트 작성은 끝났어요. 이제 2차 검토(두 번째 AI 붙여넣기)를 하거나 7단계 완성 노트를 바로 볼 수 있어요.';
      if ($('#s5RedoBtn')) $('#s5RedoBtn').setAttribute('aria-expanded', 'false');
    }
    var fb = $('#s5FoldBar');
    if (fb) fb.hidden = !(state.s5Folded && state.s5Reopen && !state.sample);

    $('#toStep6').disabled = !state.note;
  }

  /* ---------- STEP 6 ---------- */
  function review2ResultHtml(r) {
    var open = (r.issues || []).filter(function (it) { return it.fixed !== true; }).length;
    var ps = r.patchStats || null;
    var autoFixes = r.autoFixes || [];
    var failedPatch = ps ? (ps.failed || 0) : autoFixes.filter(function (a) { return a.applied === false; }).length;
    var openTotal = open + (r.undone ? 0 : failedPatch);
    var pass = r.verdict === 'pass' && openTotal === 0 && !r.undone;
    var checks = r.checks || [];
    var out = '<div class="result-box">' +
      '<div class="verdict-row"><span class="verdict-badge ' + (pass ? 'pass' : 'revise') + '">' + (pass ? '✅ 2차 전체 검토 통과' : '⚠ 수정 권장 ' + openTotal + '건') + '</span>' +
      (r.score ? '<span class="score-badge">품질 점수 ' + r.score + '/100</span>' : '') +
      (ps ? '<span class="badge-soft ' + (failedPatch ? 'warn' : 'ok') + '">🔧 패치 ' + ps.applied + '/' + ps.total + ' 적용' + (failedPatch ? ' · 직접 확인 ' + failedPatch + '건' : '') + '</span>' : '') +
      (r.undone ? '<span class="badge-soft warn">↩ 패치 되돌림 — 원래 노트 복원</span>' : '') +
      (state.sample ? '<span class="badge-soft sample">✨ 샘플 결과</span>' : '') + '</div>' +
      '<p class="result-summary">' + fmt(r.summary || '') + '</p>' +
      '<div class="checks">' + checks.map(function (c) {
        return '<div class="check-item ' + (c.status === 'warn' ? 'warn' : 'ok') + '"><div class="ci-top"><i class="ci-icon">' + (c.status === 'warn' ? '!' : '✔') + '</i>' + esc(c.area) + '</div><div class="ci-detail">' + fmt(c.detail || '—') + '</div></div>';
      }).join('') + '</div>';
    if (autoFixes.length) {
      var undoneAll = !!r.undone;
      out += '<div class="sub-h">🔧 2차 검토 자동 수정 패치 ' + autoFixes.length + '건' +
        (ps && !ps.sample ? ' — <span class="ps-ok">적용 ' + ps.applied + '건</span>' + (ps.failed ? ' · <span class="ps-fail">직접 확인 ' + ps.failed + '건</span>' : '') : '') +
        (state.review2Undo ? ' <button type="button" class="btn ghost small" data-action="undo-review2">↩ 패치 적용 되돌리기</button>' : '') + '</div>';
      out += autoFixes.map(function (a) {
        var applied = a.applied !== false && !undoneAll;
        var tag = undoneAll ? '↩ 되돌림' : (applied ? '✔ 적용됨' : '⚠ 직접 확인 필요');
        return '<div class="autofix' + (applied ? '' : ' needcheck') + '">' +
          '<div class="af-where"><span class="af-tag ' + (applied ? 'ok' : 'warn') + '">' + tag + '</span>' + esc(a.where || '노트') +
          (a.sample ? ' <span class="af-path">샘플 미리보기</span>' : '') +
          (a.legacyNote ? ' <span class="af-path">AI가 보낸 전체 노트로 교체</span>' : '') +
          (a.path ? ' <code class="af-path">' + esc(a.path) + '</code>' : '') + '</div>' +
          '<div class="af-diff"><span class="af-before">' + fmt(a.before || '') + '</span><span>→</span><span class="af-after">' + fmt(a.after || '') + '</span></div>' +
          (a.reason ? '<div class="af-reason">이유: ' + esc(a.reason) + '</div>' : '') +
          (!applied && !undoneAll ? '<div class="af-miss">이 문구를 현재 노트에서 정확히 찾지 못했어요. 노트에서 직접 검색해 고쳐 주세요.</div>' : '') +
          '</div>';
      }).join('');
    }
    if ((r.missingFromConcept || []).length) {
      out += '<div class="sub-h">📌 원문에 있지만 노트에서 못 찾은 개념 ' + r.missingFromConcept.length + '건</div><ul class="miss-list">' + r.missingFromConcept.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>';
    }
    if ((r.issues || []).length) {
      out += '<div class="sub-h">검토에서 짚은 항목 ' + r.issues.length + '건</div>' + r.issues.map(function (it) {
        var fixed = it.fixed === true;
        return '<div class="autofix"' + (fixed ? '' : ' style="border-color:#f3d18a;background:#fffbf0"') + '><div class="af-where">' + (fixed ? '✔ 고친 항목' : '⚠ 남은 항목') + ' · ' + esc(it.title) + '</div><div class="af-reason" style="margin-top:4px;color:#4d5d76;font-size:12px">' + fmt(it.detail || '') + (fixed && it.fixNote ? ' → ' + fmt(it.fixNote) : '') + '</div></div>';
      }).join('');
    }
    if (!pass) out += '<p class="hint" style="margin-top:8px">남은 항목이 있어요. 7단계에서 그대로 완성하거나, 이전 단계로 돌아가 프롬프트에 반영할 수 있어요.</p>';
    return out + '</div>';
  }

  function renderStep6() {
    $('#s6Copy').hidden = state.sample;
    var pR2 = state.note ? buildReview2Prompt() : REVIEW2_NO_NOTE;
    renderPrecopy('r2', 'review2', pR2);

    var res = '';
    if (state.loading === 'review2' && state.sample) res = '<div class="result-box">' + loadingHtml('샘플 2차 검토를 실행하는 중…', '노트 전체를 다시 읽고 있어요') + '</div>';
    else if (state.review2) res = review2ResultHtml(state.review2);
    $('#s6Result').innerHTML = res;

    var extra = '';
    if (state.sample && state.mode === 'copy' && state.note) {
      extra += '<details class="prompt-details"><summary>이 단계에서 복붙 AI가 쓰는 프롬프트 보기 (2차 전체 검토)</summary><pre class="prompt-pre">' + esc(pR2) + '</pre></details>';
    } else if (!state.sample && state.mode === 'copy' && String(state.conceptText || '').length > 12000) {
      extra += '<div class="long-warn">⚠️ 원문이 12,000자를 넘어 2차 검토 프롬프트에는 앞 12,000자만 들어가요(잘린 부분은 프롬프트에 표시).</div>';
    }
    $('#s6Extra').innerHTML = extra;

    $('#toStep7').disabled = !state.note;
  }

  /* ---------- STEP 7 ---------- */
  function renderStep7() {
    var note = state.note;
    if (!note) { return; }
    var c = NoteRender.countNote(note);
    var r2 = state.review2;
    var open = r2 ? (r2.issues || []).filter(function (it) { return it.fixed !== true; }).length : 0;
    var verdictTxt = r2 ? (r2.verdict === 'pass' && open === 0 ? '통과' : '수정 권장 ' + open + '건') : '';
    $('#h-step7').textContent = ((note.meta && note.meta.title) || '노트') + ' 완성됐어요 🎉';
    $('#doneBadges').innerHTML =
      '<span class="badge-soft brand">🎨 ' + esc(NoteRender.DESIGN_NAMES[state.design]) + '</span>' +
      (r2
        ? '<span class="badge-soft ' + (open ? 'warn' : 'ok') + '">' + (open ? '⚠' : '✅') + ' 2차 검토 ' + esc(verdictTxt) + '</span>'
        : '<span class="badge-soft muted">2차 검토 생략됨 (선택)</span><button type="button" class="btn soft small done-r2-btn" id="goReview2From7" title="6단계에서 2차 검토를 한 번 더 해요">2차 검토하기 →</button>') +
      '<span class="badge-soft">' + c.sections + '파트 · ' + c.blocks + '블록</span>' +
      (state.examMode ? '<span class="badge-soft warn" id="examStateBadge">📝 시험지 모드 · 정답 숨김</span>' : '') +
      (state.editMode ? '<span class="badge-soft brand" id="editStateBadge">✏️ 직접 고치는 중</span>' : '') +
      (state.sample ? '<span class="badge-soft sample">✨ 샘플</span>' : '');
    $$('#designSwitch .ds-btn').forEach(function (b) { b.classList.toggle('on', b.dataset.design === state.design); b.setAttribute('aria-selected', String(b.dataset.design === state.design)); });
    $$('#zoomSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.zoom === state.zoom); });
    var sheet = $('#pvSheet');
    sheet.className = 'sheet design-' + state.design;
    sheet.dataset.design = state.design;
    /* 코넬은 큐(Cue) 열·상단 복습 체크·하단 SUMMARY 구조가 따로 있어 디자인별 마크업으로 그린다. 나머지 7종은 기존과 100% 동일.
       paths:true → 각 텍스트에 data-ep(수정 경로) 부여(직접 고치기용), exam:true → 시험지 모드(정답·해설 미포함) */
    sheet.innerHTML = NoteRender.renderNoteInner(note, state.design === 'cornell' ? 'cornell' : null, { paths: true, exam: !!state.examMode });
    if (state.examMode) sheet.setAttribute('data-exam', '1'); else sheet.removeAttribute('data-exam');
    applySheetEditMode();
    $('#saveLibBtn').textContent = state.currentId ? '💾 보관함에 업데이트' : '💾 보관함에 저장';
    updateStep7Toggles();
    renderFinalGuardNow();
    fitPreview();
    setTimeout(fitPreview, 60);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitPreview(); });
  }

  /* ---------- STEP 7 · 완성 자동 검수 (Final Quality Guard · note_guard.js · AI 비용 0) ----------
     노트가 적용/복원되는 시점에 guardApply()로 안전 정리(임시 메모·짝 안 맞는 기호·빈 항목·OX 표기)를
     자동 반영하고, STEP 7 화면에는 경고·원클릭 보완 안내를 컴팩트 배지/카드로 보여 준다. */
  function guardApply(note) {
    if (!note || typeof note !== 'object' || !window.NoteGuard || typeof NoteGuard.guard !== 'function') return note;
    var res = NoteGuard.guard(note);
    state.guard = res;
    state.guardApplied = (res.fixes || []).slice();
    return res.note;
  }
  function guardToastSuffix() {
    var g = state.guard; if (!g || !g.counts) return '';
    var p = [];
    if (g.counts.fixed) p.push('자동 정리 ' + g.counts.fixed + '건');
    if (g.counts.warnings) p.push('확인 ' + g.counts.warnings + '건');
    return p.length ? ' · 🛡 완성 검수: ' + p.join(' · ') : '';
  }
  function guardViewNow() {
    if (!state.note || !window.NoteGuard || typeof NoteGuard.guard !== 'function') return null;
    return NoteGuard.guard(state.note);
  }
  function guardFixKindName(k) {
    return ({ meta_memo: '임시 메모', unpaired_marker: '기호', space: '공백', ox_answer: 'OX 표기', empty_item: '빈 항목', empty_block: '빈 블록', empty_section: '빈 섹션' })[k] || '정리';
  }
  function guardFixListHtml(g, exam) {
    var pending = g.fixes || [], applied = g.appliedFixes || [];
    var all = applied.concat(pending);
    if (!all.length) return '';
    var items = all.map(function (f) {
      if (exam && f.kind === 'ox_answer') {
        return '<li><span class="fg-fix-k">OX 표기</span> <span class="fg-fix-t">OX 정답 표기를 정리했어요 (시험지 모드에서는 가림)</span></li>';
      }
      var where = (window.NoteGuard && NoteGuard.whereFor) ? NoteGuard.whereFor(f.path, g.note) : (f.path || '');
      var ba = f.before ? ' <span class="fg-fix-ba">“' + esc(String(f.before).slice(0, 42)) + '”' + (f.after ? ' → “' + esc(String(f.after).slice(0, 42)) + '”' : ' → 삭제') + '</span>' : '';
      return '<li><span class="fg-fix-k">' + esc(guardFixKindName(f.kind)) + '</span> <span class="fg-fix-t">' + esc(where) + ' — ' + esc(f.reason || '') + ba + '</span></li>';
    }).join('');
    return '<div class="fg-fixes"><div class="fg-sub-h">🧹 자동으로 정리한 내역 ' + all.length + '건' + (pending.length ? ' (반영 대기 ' + pending.length + '건)' : ' · 반영 완료') +
      (pending.length ? '<button type="button" class="btn soft small fg-clean-btn" data-guard-clean="1">노트에 반영</button>' : '') +
      '</div><ul class="fg-fix-list">' + items + '</ul></div>';
  }
  function guardTipsHtml(g) {
    if (!g.tips || !g.tips.length) return '';
    return '<div class="fg-tips"><div class="fg-sub-h">💡 인쇄·마무리 팁 (오류 아님)</div><ul class="fg-tip-list">' +
      g.tips.map(function (t) { return '<li><b>' + esc(t.title) + '</b> — ' + esc(t.detail) + '</li>'; }).join('') + '</ul></div>';
  }
  function buildGuardHtml(g, exam) {
    var nW = g.warnings.length, nF = (g.fixes.length + (g.appliedFixes || []).length), nT = g.tips.length;
    var nId = Date.now().toString(36);
    if (nW === 0) {
      var chips = (nF ? '<span class="fg-chip clean">🧹 자동 정리 ' + nF + '건</span>' : '') + (nT ? '<span class="fg-chip tip">💡 인쇄 팁 ' + nT + '건</span>' : '');
      if (!nF && !nT) return '<div class="fg-pass-row"><span class="fg-badge ok" id="fgPassBadge">✅ 완성 자동 검수 통과 (기호·메모·예외 누락 없음)</span></div>';
      return '<details class="fg-details fg-pass-details"><summary class="fg-sum"><span class="fg-badge ok" id="fgPassBadge">✅ 완성 자동 검수 통과 (기호·메모·예외 누락 없음)</span>' + chips +
        '<span class="fg-tg"><span class="fg-tg-open">접기 ▴</span><span class="fg-tg-closed">내역 보기 ▾</span></span></summary>' +
        '<div class="fg-body">' + guardFixListHtml(g, exam) + guardTipsHtml(g) + '</div></details>';
    }
    var list = g.warnings.map(function (w, i) {
      var detail = exam ? (w.examDetail || '') : (w.detail || '');
      var btns = '';
      if (w.action && w.action.type === 'add_line') {
        btns += '<button type="button" class="btn primary small fg-add" data-guard-add="' + esc(w.action.kind) + '">➕ ' + esc(w.action.label || '한 줄 보완 추가') + '</button>';
      }
      btns += '<button type="button" class="btn soft small fg-edit-btn" data-guard-edit="' + i + '">✏️ 직접 고치기</button>';
      return '<li class="fg-item kind-' + esc(w.kind) + '" data-kind="' + esc(w.kind) + '">' +
        '<span class="fg-ico">⚠</span>' +
        '<div class="fg-item-main"><div class="fg-item-title">' + esc(w.title) + '</div>' +
          (detail ? '<div class="fg-item-detail">' + esc(detail) + '</div>' : '') +
          (w.where ? '<div class="fg-item-where">📍 ' + esc(w.where) + '</div>' : '') + '</div>' +
        '<div class="fg-item-btns">' + btns + '</div></li>';
    }).join('');
    var summary = '<span class="fg-badge warn" id="fgWarnBadge">🛡️ 완성 자동 검수 — 확인 ' + nW + '건</span>' +
      (nF ? '<span class="fg-chip clean">🧹 자동 정리 ' + nF + '건</span>' : '') + (nT ? '<span class="fg-chip tip">💡 인쇄 팁 ' + nT + '건</span>' : '') +
      (exam ? '<span class="fg-chip exam">📝 시험지 모드 · 정답·해설 숨김</span>' : '') +
      '<span class="fg-tg"><span class="fg-tg-open">접기 ▴</span><span class="fg-tg-closed">펼치기 ▾</span></span>';
    return '<details class="fg-details fg-warn-details" open><summary class="fg-sum">' + summary + '</summary>' +
      '<div class="fg-body"><ol class="fg-list">' + list + '</ol>' + guardFixListHtml(g, exam) + guardTipsHtml(g) + '</div></details>';
  }
  function renderFinalGuardNow() {
    var el = $('#finalGuard'); if (!el) return;
    if (!state.note || !window.NoteGuard || typeof NoteGuard.guard !== 'function') { el.hidden = true; el.innerHTML = ''; return; }
    var g = NoteGuard.guard(state.note);
    g.appliedFixes = (state.guardApplied || []).slice();
    state.guard = g;
    el.hidden = false;
    el.dataset.warn = String(g.warnings.length); el.dataset.fix = String(g.fixes.length + g.appliedFixes.length); el.dataset.tip = String(g.tips.length);
    el.dataset.state = g.warnings.length ? 'warn' : 'pass';
    el.innerHTML = buildGuardHtml(g, !!state.examMode);
  }
  function syncGuardLibrarySave() {
    if (state.currentId && state.note) { clearTimeout(libSyncTimer); saveLibraryItem(true); }
  }
  function addGuardSupplement(kind) {
    if (!state.note || !window.NoteGuard || typeof NoteGuard.applySupplement !== 'function') return;
    var res = NoteGuard.applySupplement(state.note, kind);
    if (!res.added) { toast('이미 같은 보완 줄이 들어 있어요'); return; }
    if (state.editMode) { state.editMode = false; state.editOrig = {}; state.editUndo = []; }
    state.note = res.note;
    renderStep7();
    syncGuardLibrarySave();
    var left = state.guard ? state.guard.warnings.length : 0;
    toast(left ? '➕ 한 줄 보완을 추가했어요 — 남은 확인 ' + left + '건' : '➕ 한 줄 보완을 추가했어요 — ✅ 완성 자동 검수 통과!');
  }
  function guardApplyClean() {
    var g = state.guard;
    if (!state.note || !g || !g.fixes || !g.fixes.length) { toast('반영할 자동 정리가 없어요'); return; }
    var n = g.fixes.length;
    state.note = clone(g.note);
    state.guardApplied = (state.guardApplied || []).concat(g.fixes);
    state.editOrig = {}; state.editUndo = [];
    renderStep7();
    syncGuardLibrarySave();
    toast('🧹 자동 정리 ' + n + '건을 노트에 반영했어요');
  }
  function guardFindEditable(path) {
    var sheet = $('#pvSheet'); if (!sheet) return null;
    var all = $$('#pvSheet [data-ep]');
    var el = path ? sheet.querySelector('[data-ep="' + path + '"]') : null;
    if (el) return el;
    var i;
    for (i = 0; i < all.length; i++) { var epv = all[i].getAttribute('data-ep') || ''; if (epv === path || (path && epv.indexOf(path + '.') === 0) || (path && epv.indexOf(path + '[') === 0)) return all[i]; }
    for (i = 0; i < all.length; i++) { var epv2 = all[i].getAttribute('data-ep') || ''; if (epv2 && path && path.indexOf(epv2) === 0) return all[i]; }
    var base = path ? path.replace(/\.[^.\[\]]+$/, '') : '';
    if (base) {
      for (i = 0; i < all.length; i++) { var epv3 = all[i].getAttribute('data-ep') || ''; if (epv3.indexOf(base) === 0) return all[i]; }
    }
    return null;
  }
  function guardEditAt(idx) {
    var g = state.guard; var w = g && g.warnings ? g.warnings[+idx] : null;
    if (!w || !state.note) return;
    if (!state.editMode) { state.editMode = true; state.editOrig = {}; state.editUndo = []; renderStep7(); }
    var el = guardFindEditable(w.path || '');
    if (el) {
      try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
      if (el.focus) { try { el.focus({ preventScroll: true }); } catch (e2) { el.focus(); } }
      toast('✏️ 직접 고치기로 이동했어요 — 고치면 검수 카드가 바로 다시 계산돼요');
    } else {
      toast('✏️ 직접 고치기 켜짐 — 표시된 위치(' + (w.where || '노트') + ')를 찾아 고쳐 주세요');
    }
  }

  /* ---------- STEP 7 · 직접 고치기(인라인 편집) · 시험지 모드 ---------- */
  function updateStep7Toggles() {
    var eb = $('#editBtn'), xb = $('#examBtn'), bar = $('#editBar');
    if (eb) {
      eb.classList.toggle('toggle-on', !!state.editMode);
      eb.setAttribute('aria-pressed', String(!!state.editMode));
      eb.textContent = state.editMode ? '✅ 편집 완료' : '✏️ 직접 고치기';
    }
    if (xb) {
      xb.classList.toggle('toggle-on', !!state.examMode);
      xb.setAttribute('aria-pressed', String(!!state.examMode));
      xb.textContent = state.examMode ? '📝 시험지 모드 켜짐 (정답 숨김)' : '📝 시험지 모드 (정답 숨김)';
    }
    if (bar) bar.hidden = !state.editMode;
    var und = $('#editUndoBtn'); if (und) und.disabled = !(state.editMode && state.editUndo && state.editUndo.length);
    updateEditCount();
  }
  function editCountNow() { return Object.keys(state.editOrig || {}).length; }
  function updateEditCount() {
    var el = $('#editCount'); if (!el) return;
    el.textContent = '수정 ' + editCountNow() + '건';
    el.classList.toggle('has', editCountNow() > 0);
  }
  function applySheetEditMode() {
    var sheet = $('#pvSheet'); if (!sheet) return;
    sheet.classList.toggle('editing', !!state.editMode);
    $$('#pvSheet [data-ep]').forEach(function (el) {
      if (state.editMode) {
        try { el.setAttribute('contenteditable', 'plaintext-only'); } catch (e) { el.setAttribute('contenteditable', 'true'); }
        if (el.contentEditable && el.contentEditable !== 'plaintext-only' && el.contentEditable !== 'true') el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'false');
      } else {
        el.removeAttribute('contenteditable');
        el.removeAttribute('spellcheck');
      }
    });
  }
  /* data-ep 경로("sections[0].blocks[2].cards[1].lines[0]") → 객체 접근 */
  function pathTokens(path) {
    return String(path == null ? '' : path).replace(/\[(\d+)\]/g, '.$1').split('.').filter(function (s) { return s !== ''; });
  }
  function getAtPath(obj, path) {
    var toks = pathTokens(path), cur = obj;
    for (var i = 0; i < toks.length; i++) { if (cur == null) return undefined; cur = cur[toks[i]]; }
    return cur;
  }
  function setAtPath(obj, path, value) {
    var toks = pathTokens(path); if (!obj || !toks.length) return false;
    var cur = obj;
    for (var i = 0; i < toks.length - 1; i++) {
      if (cur[toks[i]] == null) cur[toks[i]] = /^\d+$/.test(toks[i + 1]) ? [] : {};
      cur = cur[toks[i]];
    }
    cur[toks[toks.length - 1]] = value;
    return true;
  }
  /* 편집 중인 요소의 평범 텍스트만 읽는다(배지·번호·힌트 같은 data-ne 장식 제외). */
  function readEditableText(el) {
    if (!el) return '';
    var c = el.cloneNode(true);
    var ne = c.querySelectorAll ? c.querySelectorAll('[data-ne]') : [];
    for (var i = 0; i < ne.length; i++) { if (ne[i].parentNode) ne[i].parentNode.removeChild(ne[i]); }
    var t = String(c.textContent || '').replace(/\u00a0/g, ' ');
    return t.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function setEditableText(el, val) {
    if (!el || (el.querySelector && el.querySelector('[data-ne]'))) return false;
    el.textContent = val; return true;
  }
  function pushEditHistory(path, prev) {
    var h = state.editUndo || (state.editUndo = []);
    if (state.editOrig[path] === undefined) state.editOrig[path] = prev;
    var last = h[h.length - 1], now = Date.now();
    if (last && last.path === path && (now - last.t) < 1200) { last.t = now; return; }
    h.push({ path: path, prev: prev, t: now });
    if (h.length > 120) h.shift();
  }
  var libSyncTimer = null;
  function scheduleLibrarySync() {
    if (!state.currentId) return;
    clearTimeout(libSyncTimer);
    libSyncTimer = setTimeout(function () { if (state.note && state.currentId) saveLibraryItem(true); }, 500);
  }
  function onSheetEditInput(e) {
    if (!state.editMode || !state.note) return;
    var el = e.target && e.target.closest ? e.target.closest('#pvSheet [data-ep]') : null;
    if (!el) return;
    var path = el.getAttribute('data-ep'); if (!path) return;
    var val = readEditableText(el);
    var curRaw = getAtPath(state.note, path);
    var cur = (typeof curRaw === 'string') ? curRaw : (curRaw == null ? '' : String(curRaw));
    if (val === cur) return;
    pushEditHistory(path, cur);
    setAtPath(state.note, path, val);
    /* 같은 경로를 쓰는 다른 자리(표지·코넬 큐 등)도 즉시 맞춘다 */
    $$('#pvSheet [data-ep]').forEach(function (o) {
      if (o === el || o.getAttribute('data-ep') !== path) return;
      setEditableText(o, val);
    });
    if (path === 'meta.title') { var h = $('#h-step7'); if (h) h.textContent = (val || '노트') + ' 완성됐어요 🎉'; }
    updateStep7Toggles();
    renderFinalGuardNow();
    scheduleLibrarySync();
  }
  function undoLastEdit() {
    if (!state.note || !state.editUndo || !state.editUndo.length) return;
    var rec = state.editUndo.pop();
    setAtPath(state.note, rec.path, rec.prev);
    var curNow = getAtPath(state.note, rec.path);
    if (state.editOrig[rec.path] !== undefined && curNow === state.editOrig[rec.path]) delete state.editOrig[rec.path];
    renderStep7();
    scheduleLibrarySync();
    toast('↩ 마지막 수정을 되돌렸어요');
  }
  function finishEditMode() {
    state.editMode = false;
    state.editOrig = {}; state.editUndo = [];
    if (state.currentId && state.note) { clearTimeout(libSyncTimer); saveLibraryItem(true); }
    renderStep7();
  }
  function toggleEditMode() {
    if (!state.note) return;
    if (state.editMode) { finishEditMode(); toast('✅ 편집 완료 — 고친 내용이 노트·인쇄에 그대로 반영됐어요'); return; }
    state.editMode = true; state.editOrig = {}; state.editUndo = [];
    renderStep7();
    var first = $('#pvSheet [data-ep]'); if (first && first.scrollIntoView) { try { first.scrollIntoView({ block: 'center' }); } catch (e) {} }
    toast('✏️ 직접 고치기 켜짐 — 노트 안의 글자를 눌러 바로 고쳐 보세요');
  }
  function toggleExamMode() {
    if (!state.note) return;
    state.examMode = !state.examMode;
    renderStep7();
    toast(state.examMode ? '📝 시험지 모드 켜짐 — 스스로 확인·OX 정답과 해설을 가렸어요 (인쇄·PDF에도 적용)' : '📝 시험지 모드 꺼짐 — 정답 포함 개념 정리본으로 돌아왔어요');
  }

  function fitPreview() {
    var vp = $('#pvViewport'), frame = $('#pvFrame'), scaler = $('#pvScaler'), sheet = $('#pvSheet');
    if (!vp || !sheet || !sheet.innerHTML) return;
    var vpW = vp.clientWidth; if (!vpW) return;
    var sheetW = 794;
    var sheetH = sheet.offsetHeight || Math.round(sheetW * 297 / 210);
    var pad = 24;
    var zoomed = state.zoom === 100;
    var s = zoomed ? 1 : Math.min(1, (vpW - pad) / sheetW);
    if (!(s > 0)) s = 0.1;
    scaler.style.transform = 'scale(' + s + ')';
    var fw = Math.round(sheetW * s), fh = Math.round(sheetH * s);
    frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
    vp.classList.toggle('zoom100', zoomed && fw > vpW - pad + 1);
  }

  /* 2차 검토 결과를 현재 노트에 반영 — 패치(before→after) 안전 치환 + 실패 항목 투명 표시 + 되돌리기용 원본 */
  function commitReview2(n2value, opts) {
    opts = opts || {};
    var val = n2value;
    var original = state.note ? clone(state.note) : null;
    var stats = { total: 0, applied: 0, failed: 0, legacy: false };
    if (val.note) {
      /* 구형 응답 호환: AI가 수정한 노트 전체(note)를 함께 보낸 경우 */
      (val.autoFixes || []).forEach(function (f) { f.applied = true; f.legacyNote = true; });
      stats.total = (val.autoFixes || []).length; stats.applied = stats.total; stats.legacy = true;
      state.note = val.note;
    } else if (!opts.noApply && (val.autoFixes || []).length && state.note) {
      var r = (window.NoteOps && NoteOps.applyReviewPatches)
        ? NoteOps.applyReviewPatches(state.note, val.autoFixes)
        : { note: state.note, results: val.autoFixes, total: val.autoFixes.length, appliedCount: 0, failedCount: val.autoFixes.length };
      state.note = r.note;
      val.autoFixes = r.results;
      stats.total = r.total; stats.applied = r.appliedCount; stats.failed = r.failedCount;
    }
    val.patchStats = stats;
    val.undone = false;
    var openUnsolved = (val.issues || []).filter(function (it) { return it.fixed !== true; }).length + stats.failed;
    if (openUnsolved > 0) val.verdict = 'revise';
    state.review2 = val;
    state.review2Undo = (stats.applied > 0 && original && !opts.noApply && !opts.keepOriginalOff) ? original : null;
    clearEditState();
    if (state.note) state.note = guardApply(state.note);
    state.currentId = null;
    state.maxStep = Math.max(state.maxStep, 7);
  }

  function undoReview2Patches() {
    if (!state.review2Undo) { toast('되돌릴 패치가 없어요'); return; }
    state.note = state.review2Undo;
    state.review2Undo = null;
    if (state.review2) {
      state.review2.undone = true;
      (state.review2.autoFixes || []).forEach(function (f) { f.undone = true; });
      if (state.review2.patchStats) state.review2.patchStats.undone = true;
      state.review2.verdict = 'revise';
    }
    render();
    toast('↩ 2차 검토 패치 적용을 되돌렸어요 — 원래 노트로 복원했어요');
  }

  /* ============================================================
     샘플 체험
     ============================================================ */
  function applySampleInputs() {
    state.sample = true;
    state.unit = SAMPLE.unit; state.grade = normGrade(SAMPLE.grade, state.grade); state.design = SAMPLE.design;
    state.conceptText = SAMPLE.conceptText;
    $('#unitInput').value = state.unit; $('#conceptInput').value = state.conceptText; $('#txtName').textContent = '';
    updateCount(); syncGrade();
  }
  function startSample() {
    applySampleInputs();
    state.review1 = null; state.decisions = {}; state.note = null; state.review2 = null; state.loading = null; state.currentId = null; state.autoPlaying = false;
    clearEditState();
    state.confirmCopy = null; state.inspectOpen = {}; state.promptOpen = {};
    state.maxStep = Math.max(state.maxStep, 2);
    state.step = 1; render(); window.scrollTo(0, 0);
    toast('✨ 샘플 데이터를 불러왔어요 — ‘다음’을 누르면 7단계가 차례로 진행돼요');
  }
  function exitSample() {
    state.sample = false; state.autoPlaying = false; state.review1 = null; state.decisions = {}; state.note = null; state.review2 = null; state.loading = null; state.currentId = null; state.maxStep = 1; state.step = 1;
    clearEditState();
    state.confirmCopy = null; state.inspectOpen = {}; state.promptOpen = {};
    render(); window.scrollTo(0, 0);
    toast('샘플 모드를 껐어요 — 입력은 그대로 두었으니 직접 고쳐 써도 돼요');
  }
  async function runSampleReview1(silent) {
    state.loading = 'review1'; render(); await sleep(950);
    state.review1 = clone(SAMPLE.review1); state.decisions = {};
    state.review1.issues.forEach(function (it) { state.decisions[it.id] = 'accept'; });
    state.note = null; state.review2 = null; state.currentId = null;
    state.loading = null; state.maxStep = Math.max(state.maxStep, 4); render();
    if (!silent) toast('✨ 샘플 1차 검토 완료 — 지적 ' + state.review1.issues.length + '건');
  }
  async function runSampleGenerate(silent) {
    state.loading = 'generate'; render(); await sleep(850);
    state.note = guardApply(clone(SAMPLE.note)); state.review2 = null; state.currentId = null;
    state.loading = null; state.maxStep = Math.max(state.maxStep, 6); render();
    if (!silent) toast('✨ 샘플 노트 완성!');
  }
  async function runSampleReview2(silent) {
    state.loading = 'review2'; render(); await sleep(950);
    state.review2 = clone(SAMPLE.review2); state.currentId = null; state.review2Undo = null;
    state.review2.autoFixes.forEach(function (f) { f.applied = true; f.sample = true; });
    state.review2.patchStats = { total: state.review2.autoFixes.length, applied: state.review2.autoFixes.length, failed: 0, sample: true };
    state.review2.undone = false;
    state.loading = null; state.maxStep = Math.max(state.maxStep, 7); render();
    if (!silent) toast('✨ 샘플 2차 검토 통과!');
  }
  function runSampleToEnd() {
    if (!state.sample) applySampleInputs();
    state.review1 = clone(SAMPLE.review1); state.decisions = {};
    state.review1.issues.forEach(function (it) { state.decisions[it.id] = 'accept'; });
    state.note = guardApply(clone(SAMPLE.note)); state.review2 = clone(SAMPLE.review2);
    state.review2.autoFixes.forEach(function (f) { f.applied = true; f.sample = true; });
    state.review2.patchStats = { total: state.review2.autoFixes.length, applied: state.review2.autoFixes.length, failed: 0, sample: true };
    state.sample = true; state.loading = null; state.currentId = null; state.autoPlaying = false; state.review2Undo = null;
    state.maxStep = 7; enterStep7();
  }

  var playTimer = null;
  function updatePlayBtn() {
    var b = $('#samplePlayBtn'); if (!b) return;
    b.textContent = state.autoPlaying ? '⏸ 자동 재생 멈추기' : '⏭ 끝까지 자동 재생';
  }
  function waitPlay(ms) { return new Promise(function (res) { playTimer = setTimeout(res, ms); }); }
  async function playSampleAll() {
    if (state.autoPlaying) { state.autoPlaying = false; clearTimeout(playTimer); updatePlayBtn(); toast('자동 재생을 멈췄어요 — 원하는 단계부터 눌러서 보세요'); return; }
    if (!state.sample) applySampleInputs();
    state.review1 = null; state.decisions = {}; state.note = null; state.review2 = null; state.currentId = null;
    state.autoPlaying = true; updatePlayBtn();
    state.step = 2; state.maxStep = Math.max(state.maxStep, 2); render(); await waitPlay(1600);
    if (!state.autoPlaying) return;
    state.step = 3; state.maxStep = Math.max(state.maxStep, 3); render(); await waitPlay(200); await runSampleReview1(true); await waitPlay(2000);
    if (!state.autoPlaying) return;
    state.step = 4; state.maxStep = Math.max(state.maxStep, 4); render(); await waitPlay(2400);
    if (!state.autoPlaying) return;
    state.step = 5; state.maxStep = Math.max(state.maxStep, 5); render(); await waitPlay(200); await runSampleGenerate(true); await waitPlay(1800);
    if (!state.autoPlaying) return;
    state.step = 6; state.maxStep = Math.max(state.maxStep, 6); render(); await waitPlay(200); await runSampleReview2(true); await waitPlay(2500);
    if (!state.autoPlaying) return;
    state.autoPlaying = false; updatePlayBtn(); enterStep7();
  }

  /* ============================================================
     완성 화면 버튼 · 내보내기 · 보관함
     ============================================================ */
  function enterStep7() {
    if (!state.note) return;
    state.maxStep = Math.max(state.maxStep, 7);
    if (!state.currentId) saveLibraryItem(true);
    goStep(7);
  }

  function doPrint() {
    if (!state.note) return;
    var portal = $('#printPortal');
    /* 시험지 모드면 인쇄 포털도 정답·해설이 아예 빠진 시험지로 그려 정답이 새지 않는다. 편집 점선·버튼은 포털에 없다. */
    portal.innerHTML = NoteRender.buildSheet(state.note, state.design, { exam: !!state.examMode });
    document.title = ((state.note.meta && state.note.meta.title) || '노트') + ' · ' + NoteRender.DESIGN_NAMES[state.design] + (state.examMode ? ' (시험지 모드)' : '');
    setTimeout(function () {
      try { window.print(); } catch (e) { toast('인쇄 창을 열지 못했어요'); }
    }, 80);
  }

  function buildJsonPayload() {
    return {
      app: 'eng-note-studio', version: 1, exportedAt: new Date().toISOString(),
      mode: state.mode, unit: state.unit, grade: state.grade, design: state.design,
      conceptText: state.conceptText, review1: state.review1, decisions: state.decisions,
      note: state.note,
      review2: state.review2 ? { verdict: state.review2.verdict, score: state.review2.score, summary: state.review2.summary, checks: state.review2.checks, issues: state.review2.issues, autoFixes: state.review2.autoFixes } : null
    };
  }
  function exportJson() {
    if (!state.note) return;
    download('eng-note-' + slug((state.note.meta && state.note.meta.title) || 'note') + '-' + state.design + '.json', JSON.stringify(buildJsonPayload(), null, 2), 'application/json');
    toast('⬇ 노트 JSON을 내보냈어요');
  }
  function exportHtml() {
    if (!state.note) return;
    var sheet = NoteRender.buildSheet(state.note, state.design, { exam: !!state.examMode });
    var title = [(state.note.meta && state.note.meta.title) || '학습 노트', state.note.meta && state.note.meta.subtitle].filter(Boolean).join(' ');
    var html = '<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(title) + ' · ' + esc(NoteRender.DESIGN_NAMES[state.design]) + (state.examMode ? ' (시험지 모드)' : '') + '</title>' +
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
      '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800;900&family=Yeon+Sung&display=swap" rel="stylesheet">' +
      '<style>\n' + NoteRender.NOTE_CSS + '\n' +
      'html,body{margin:0;background:#e9edf4}\n.export-wrap{display:flex;justify-content:center;padding:24px 10px}\n.export-wrap .sheet{box-shadow:0 10px 30px -14px rgba(20,30,60,.35)}\n' +
      '@page{size:A4 portrait;margin:0}\n@media print{html,body{background:#fff}.export-wrap{padding:0;display:block}.export-wrap .sheet{box-shadow:none!important}}\n</style></head>\n' +
      '<body><div class="export-wrap">' + sheet + '</div></body></html>';
    download('eng-note-' + slug(title) + '-' + state.design + (state.examMode ? '-exam' : '') + '.html', html, 'text/html');
    toast(state.examMode ? '⬇ 시험지 모드(정답 숨김) HTML을 내보냈어요' : '⬇ HTML 파일을 내보냈어요 — 브라우저로 열면 인쇄·PDF 저장도 그대로 돼요');
  }

  function saveLibraryItem(silent) {
    if (!state.note) return;
    var id = state.currentId || ('n_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    var entry = {
      id: id, savedAt: new Date().toISOString(),
      title: [(state.note.meta && state.note.meta.title) || '학습 노트', state.note.meta && state.note.meta.subtitle].filter(Boolean).join(' '),
      unit: state.unit || (state.note.meta && state.note.meta.unit) || '', grade: state.grade, design: state.design,
      note: state.note, review1: state.review1, review2: state.review2, decisions: state.decisions, conceptText: state.conceptText
    };
    var i = -1;
    for (var j = 0; j < state.library.length; j++) { if (state.library[j].id === id) { i = j; break; } }
    if (i >= 0) state.library[i] = entry; else state.library.unshift(entry);
    if (state.library.length > 24) state.library.length = 24;
    state.currentId = id;
    var savedOk = persistLibrary();
    if ($('#step7').classList.contains('active')) $('#saveLibBtn').textContent = '💾 보관함에 업데이트';
    if (!silent && savedOk) toast('💾 보관함에 저장했어요 (' + state.library.length + '개)');
  }

  var confirmDelId = null;
  function renderLibrary() {
    var box = $('#libList');
    if (!state.library.length) { box.innerHTML = '<div class="lib-empty">아직 저장한 노트가 없어요.<br>7단계 ‘완성’ 화면에 도착하면 여기에 자동으로 저장돼요.</div>'; return; }
    box.innerHTML = state.library.map(function (it) {
      var d = new Date(it.savedAt);
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      var ds = d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      var c = NoteRender.countNote(it.note);
      return '<div class="lib-item" data-libid="' + esc(it.id) + '">' +
        '<div class="li-top"><span class="li-title">' + esc(it.title) + '</span><span class="badge-soft brand">' + esc(NoteRender.DESIGN_NAMES[it.design] || it.design) + '</span></div>' +
        '<div class="li-meta">' + esc(it.grade || '') + (it.unit ? ' · ' + esc(it.unit) : '') + ' · ' + c.sections + '파트 · ' + ds + ' 저장</div>' +
        '<div class="li-actions"><button type="button" class="btn small primary" data-lib-open="' + esc(it.id) + '">열기</button>' +
        '<button type="button" class="btn small ghost" data-lib-json="' + esc(it.id) + '">JSON 내려받기</button>' +
        '<button type="button" class="btn small ghost" data-lib-del="' + esc(it.id) + '">' + (confirmDelId === it.id ? '정말 삭제할까요?' : '삭제') + '</button></div>' +
        '</div>';
    }).join('');
  }
  function openLibrary() { closeGuide(); confirmDelId = null; renderLibrary(); $('#libModal').hidden = false; }
  function closeLibrary() { $('#libModal').hidden = true; confirmDelId = null; }

  /* ---------- 보관함 JSON 백업 내보내기 · 불러오기(중복 id 합치기) ---------- */
  function exportLibraryBackup() {
    if (!state.library.length) { toast('보관함이 비어 있어요 — 노트를 저장한 뒤 내보내 주세요'); return; }
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
    var payload = { app: 'eng-note-studio', kind: 'library-backup', version: 1, exportedAt: d.toISOString(), count: state.library.length, library: state.library };
    download('eng-note-library-backup-' + stamp + '.json', JSON.stringify(payload, null, 2), 'application/json');
    toast('⬇ 보관함 노트 ' + state.library.length + '개를 JSON 백업 파일로 내보냈어요');
  }

  function libraryEntryFromNote(data) {
    var nn = normalizeNote(data.note);
    if (!nn.ok) return null;
    var n = nn.value;
    var title = [(n.meta && n.meta.title) || '학습 노트', n.meta && n.meta.subtitle].filter(Boolean).join(' ');
    return {
      id: 'n_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      savedAt: data.exportedAt || new Date().toISOString(),
      title: title, unit: data.unit || (n.meta && n.meta.unit) || '', grade: normGrade(data.grade, state.grade),
      design: isDesign(data.design) ? data.design : 'goodnote',
      note: n, review1: data.review1 || null, review2: data.review2 || null, decisions: data.decisions || {}, conceptText: data.conceptText || ''
    };
  }

  function importLibraryBackupText(text) {
    var data = null;
    try { data = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch (e) { toast('⚠ 파일을 읽지 못했어요 — 깨진 JSON이거나 백업 파일이 아니에요. 보관함은 그대로예요'); return; }
    var raw = null;
    if (Array.isArray(data)) raw = data;
    else if (data && typeof data === 'object' && Array.isArray(data.library)) raw = data.library;
    else if (data && typeof data === 'object' && data.note && typeof data.note === 'object') {
      var single = libraryEntryFromNote(data);
      raw = single ? [single] : null;
    }
    if (!raw) { toast('⚠ 영어 노트 스튜디오 보관함 백업 JSON이 아니에요 — 보관함은 그대로예요'); return; }
    var existing = {};
    state.library.forEach(function (x) { existing[x.id] = 1; });
    var add = [], dup = 0, bad = 0;
    raw.forEach(function (it) {
      if (!it || typeof it !== 'object' || !it.note || typeof it.note !== 'object' || !Array.isArray(it.note.sections) || !it.note.sections.length) { bad++; return; }
      var nn = normalizeNote(it.note);
      if (!nn.ok) { bad++; return; }
      var id = str(it.id, '') || ('n_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      if (existing[id]) { dup++; return; }
      existing[id] = 1;
      var n = nn.value;
      add.push({
        id: id, savedAt: str(it.savedAt, new Date().toISOString()) || new Date().toISOString(),
        title: str(it.title, [(n.meta && n.meta.title) || '학습 노트', n.meta && n.meta.subtitle].filter(Boolean).join(' ')),
        unit: str(it.unit, (n.meta && n.meta.unit) || ''), grade: normGrade(it.grade, state.grade),
        design: isDesign(it.design) ? it.design : 'goodnote', note: n,
        review1: it.review1 || null, review2: it.review2 || null, decisions: it.decisions || {}, conceptText: it.conceptText || ''
      });
    });
    if (!add.length) {
      toast(dup ? ('이미 있는 노트예요 — 중복 ' + dup + '개를 건너뛰어 새로 추가된 노트가 없어요') : '불러올 수 있는 노트가 없어요 — 기존 보관함은 그대로예요');
      return;
    }
    var before = state.library.slice();
    var merged = add.concat(state.library).sort(function (a, b) {
      var ta = Date.parse(a.savedAt) || 0, tb = Date.parse(b.savedAt) || 0;
      return tb - ta;
    });
    if (merged.length > 24) merged.length = 24;
    state.library = merged;
    var saved = persistLibrary();
    if (!saved) { state.library = before; persistLibrary(); toast('⚠ 저장 공간이 부족해 불러오기를 취소했어요 — 기존 보관함은 그대로예요'); return; }
    renderLibrary();
    toast('✅ 보관함에 ' + add.length + '개 추가' + (dup ? ' · 중복 ' + dup + '개 건너뜀' : '') + (bad ? ' · 잘못된 항목 ' + bad + '개 무시' : ''));
  }

  function importLibraryBackupFile(file) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast('⚠ 파일이 너무 커요 (8MB 초과) — 보관함은 그대로예요'); return; }
    var reader = new FileReader();
    reader.onload = function () { importLibraryBackupText(reader.result); };
    reader.onerror = function () { toast('⚠ 파일을 읽지 못했어요 — 보관함은 그대로예요'); };
    reader.readAsText(file, 'utf-8');
  }
  function openGuide() { closeLibrary(); $('#guideModal').hidden = false; var c = $('#guideCard'); if (c && c.focus) { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } } }
  function closeGuide() { $('#guideModal').hidden = true; }

  function openLibraryItem(id) {
    var it = null;
    for (var i = 0; i < state.library.length; i++) if (state.library[i].id === id) { it = state.library[i]; break; }
    if (!it) return;
    clearEditState();
    state.note = guardApply(clone(it.note)); state.review1 = it.review1 ? clone(it.review1) : null; state.review2 = it.review2 ? clone(it.review2) : null;
    state.decisions = it.decisions ? clone(it.decisions) : {};
    state.design = isDesign(it.design) ? it.design : 'goodnote';
    state.grade = normGrade(it.grade, state.grade); state.unit = it.unit || (it.note.meta && it.note.meta.unit) || '';
    state.conceptText = it.conceptText || state.conceptText; state.sample = false; state.currentId = it.id; state.maxStep = 7; state.loading = null; state.progress = null; state.copyPart = 1; state.copyPartNotes = {}; state.copyR1Parts = {}; state.review2Undo = null;
    closeLibrary(); savePrefs(); goStep(7);
    toast('🗂 보관함에서 노트를 열었어요');
  }

  /* ============================================================
     복붙 JSON 적용 핸들러
     ============================================================ */
  function applyOneShot() {
    if (oneshotOverLimit()) { toast('⚠️ 18,000자 초과 — 원문을 자르지 않도록 단계별로 하기로 전환했어요'); switchToStepMode(); return; }
    var el = $('#errOneShot'); clearJsonError(el);
    var parsed = tryParseJson($('#pasteOneShot').value);
    if (!parsed.ok) return showParseFailure(el, parsed, 'pasteOneShot');
    var val = parsed.value || {};
    var r1Src = val.review1 || (val.issues ? val : null) || {};
    var r1 = normalizeReview1(r1Src);
    if (!r1.ok) return showJsonError(el, { title: '1차 검토(review1)를 찾지 못했어요', message: r1.error });
    var nSrc = val.note || val.generate || null;
    var nn = nSrc ? normalizeNote(nSrc) : { ok: false, error: '응답에 "note"(노트 JSON)가 없어요.' };
    if (!nn.ok) return showJsonError(el, { title: '노트(note)를 찾지 못했어요', message: nn.error });
    var r2 = null, noteVal = nn.value;
    if (val.review2) {
      var n2 = normalizeReview2(val.review2);
      if (n2.ok) {
        r2 = n2.value; if (r2.note) noteVal = r2.note;
        r2.autoFixes.forEach(function (f) { f.applied = true; f.legacyNote = true; });
        r2.patchStats = { total: r2.autoFixes.length, applied: r2.autoFixes.length, failed: 0, legacy: true };
      }
    }
    state.sample = false; state.review1 = r1.value; state.decisions = {};
    state.confirmCopy = null;
    clearEditState();
    state.review1.issues.forEach(function (it) { state.decisions[it.id] = 'accept'; });
    state.note = guardApply(noteVal); state.review2 = r2; state.currentId = null; state.review2Undo = null; state.copyPartNotes = {}; state.copyR1Parts = {}; state.copyPart = 1;
    state.autoPlaying = false; updatePlayBtn();
    /* 한 번에 생성: 유효한 note가 파싱됐으면 review2 유무와 상관없이 maxStep을 7까지 열고,
       흐름은 3 → 4단계(지적 확인)로 차근차근 이어 간다. (4단계 버튼이 6단계 2차 검토로 연결) */
    state.maxStep = 7;
    state.step = 4;
    render();
    window.scrollTo(0, 0);
    toast('✅ 1차 검토·노트 생성 완료' + guardToastSuffix() + ' — 4단계에서 수정 내용을 먼저 확인해 보세요!');
  }
  function applyReview1() {
    var el = $('#errR1'); clearJsonError(el);
    var parsed = tryParseJson($('#pasteR1').value);
    if (!parsed.ok) return showParseFailure(el, parsed, 'pasteR1');
    var r1 = normalizeReview1(parsed.value);
    if (!r1.ok) return showJsonError(el, { message: r1.error });
    state.sample = false; state.confirmCopy = null;
    var sp = conceptSplit();
    if (sp.split && state.mode === 'copy') {
      var partNo = state.copyPart || 1;
      state.copyR1Parts = state.copyR1Parts || {};
      state.copyR1Parts[partNo] = r1.value;
      var remaining = sp.parts.filter(function (p) { return !state.copyR1Parts[p.index]; });
      if (remaining.length) {
        state.copyPart = remaining[0].index; state.review1 = null; render();
        toast('✅ 파트 ' + partNo + '/' + sp.count + ' 1차 검토 적용 — 다음은 파트 ' + state.copyPart + ' 프롬프트를 복사해 주세요');
        return;
      }
      var issues = [], su = [];
      sp.parts.forEach(function (p) {
        var r = state.copyR1Parts[p.index]; if (!r) return;
        if (r.summary) su.push('[파트 ' + p.index + '] ' + r.summary);
        (r.issues || []).forEach(function (it, k) {
          var c2 = clone(it);
          c2.id = 'p' + p.index + '-' + (it.id || ('r1-' + (k + 1)));
          c2.location = c2.location ? ('[파트 ' + p.index + '] ' + c2.location) : ('[파트 ' + p.index + ']');
          issues.push(c2);
        });
      });
      state.review1 = { summary: su.join(' '), issues: issues, parts: sp.count };
      state.decisions = {};
      issues.forEach(function (it) { state.decisions[it.id] = 'accept'; });
      state.note = null; state.review2 = null; state.currentId = null; state.copyPart = 1;
      state.maxStep = Math.max(state.maxStep, 4);
      render();
      toast('✅ 1차 검토 ' + sp.count + '파트 모두 적용 완료 — 지적 ' + issues.length + '건');
      return;
    }
    state.review1 = r1.value; state.decisions = {};
    state.review1.issues.forEach(function (it) { state.decisions[it.id] = 'accept'; });
    state.note = null; state.review2 = null; state.currentId = null; state.copyPartNotes = {}; state.copyR1Parts = {}; state.copyPart = 1; state.review2Undo = null;
    state.maxStep = Math.max(state.maxStep, 4);
    render();
    toast('✅ 1차 검토 결과를 적용했어요 — 지적 ' + state.review1.issues.length + '건');
  }
  function applyNote() {
    var el = $('#errNote'); clearJsonError(el);
    var parsed = tryParseJson($('#pasteNote').value);
    if (!parsed.ok) return showParseFailure(el, parsed, 'pasteNote');
    var nn = normalizeNote(parsed.value);
    if (!nn.ok) return showJsonError(el, { message: nn.error });
    state.sample = false; state.confirmCopy = null;
    var sp = conceptSplit();
    var wholeChk = $('#pasteWholeNote');
    var asWhole = !sp.split || state.mode !== 'copy' || !!(wholeChk && wholeChk.checked);
    if (!asWhole) {
      var partNo = state.copyPart || 1;
      state.copyPartNotes = state.copyPartNotes || {};
      state.copyPartNotes[partNo] = nn.value;
      var remaining = sp.parts.filter(function (p) { return !state.copyPartNotes[p.index]; });
      if (remaining.length) {
        state.copyPart = remaining[0].index; state.note = null; state.review2 = null; state.review2Undo = null; render();
        toast('✅ 파트 ' + partNo + '/' + sp.count + ' 노트 적용 — 다음은 파트 ' + state.copyPart + ' 프롬프트를 복사해 주세요');
        return;
      }
      var notes = sp.parts.map(function (p) { return state.copyPartNotes[p.index]; }).filter(Boolean);
      var merged = (window.NoteOps && NoteOps.mergeNotes) ? NoteOps.mergeNotes(notes, { unit: state.unit }) : notes[0];
      var nm = normalizeNote(merged);
      state.note = guardApply(nm.ok ? nm.value : merged);
      state.review2 = null; state.currentId = null; state.review2Undo = null; state.copyPart = 1;
      state.maxStep = Math.max(state.maxStep, 6);
      render();
      var cM = NoteRender.countNote(state.note);
      toast('✅ ' + sp.count + '파트 병합 완료 — ' + cM.sections + '파트 · ' + cM.blocks + '블록' + guardToastSuffix());
      return;
    }
    state.note = guardApply(nn.value); state.review2 = null; state.currentId = null; state.review2Undo = null; state.copyPartNotes = {}; state.copyPart = 1;
    state.maxStep = Math.max(state.maxStep, 6);
    render();
    var c = NoteRender.countNote(state.note);
    toast('✅ 노트 JSON을 적용했어요 — ' + c.sections + '파트 · ' + c.blocks + '블록' + guardToastSuffix());
  }
  function applyReview2() {
    var el = $('#errR2'); clearJsonError(el);
    var parsed = tryParseJson($('#pasteR2').value);
    if (!parsed.ok) return showParseFailure(el, parsed, 'pasteR2');
    var n2 = normalizeReview2(parsed.value);
    if (!n2.ok) return showJsonError(el, { message: n2.error });
    state.sample = false; state.confirmCopy = null;
    commitReview2(n2.value);
    state.maxStep = Math.max(state.maxStep, 7);
    state.step = 7;
    render();
    window.scrollTo(0, 0);
    var ps = state.review2.patchStats || { applied: 0, total: 0, failed: 0 };
    var open = (state.review2.issues || []).filter(function (it) { return it.fixed !== true; }).length + (ps.failed || 0);
    toast((open ? ('✅ 2차 검토 적용 — 패치 ' + ps.applied + '/' + ps.total + ' 적용 · 수정 권장 ' + open + '건') : ('✅ 2차 검토 적용 — 패치 ' + ps.applied + '/' + ps.total + ' 적용 · 통과!')) + ' (7단계 완성!)');
  }

  /* ============================================================
     STEP 1 · PDF 직접 불러오기 (pdf_import.js · 브라우저 안 로컬)
     ============================================================ */
  var pdfUi = { file: null, info: null, busy: false, job: 0, mode: 'append' };

  function showPdfNotice(msg, kind) {
    var box = $('#pdfNotice'); if (!box) return;
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.className = 'pdf-msg ' + (kind === 'err' ? 'err' : 'warn');
    box.textContent = msg;
    box.hidden = false;
  }
  function showPdfError(msg, retry) {
    var box = $('#pdfErrorBox'); if (!box) return;
    box.innerHTML = esc(msg) + (retry ? ' <button type="button" class="btn soft small" data-pdf-retry="1">다시 시도</button>' : '');
    box.hidden = false;
  }
  function hidePdfError() { var b = $('#pdfErrorBox'); if (b) { b.hidden = true; b.innerHTML = ''; } }

  function openPdfModal() {
    closeGuide(); closeLibrary();
    var m = $('#pdfImportModal'); if (!m) return;
    m.hidden = false;
    var c = $('#pdfCard'); if (c && c.focus) { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } }
  }
  function closePdfModalNow() {
    var m = $('#pdfImportModal'); if (m) m.hidden = true;
    pdfUi.file = null; pdfUi.info = null; pdfUi.busy = false; pdfUi.job++;
  }
  function requestClosePdfModal() {
    if (pdfUi.busy) return;
    closePdfModalNow();
  }

  function onPdfPicked(e) {
    var f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!/\.pdf$/i.test(f.name || '') && f.type !== 'application/pdf') { toast('⚠ PDF 파일(.pdf)만 불러올 수 있어요'); return; }
    beginPdfOpen(f);
  }

  function beginPdfOpen(f) {
    if (!window.PdfImport) { toast('PDF 읽기 기능을 불러오지 못했어요 — 페이지를 새로고침해 주세요'); return; }
    pdfUi.file = f; pdfUi.info = null; pdfUi.busy = true; pdfUi.mode = 'append';
    if ($('#pdfImportModal').hidden) openPdfModal();
    $('#pdfName').textContent = f.name || 'PDF';
    $('#pdfMeta').textContent = 'PDF 여는 중…';
    $('#pdfLoadingTxt').textContent = 'PDF 여는 중…';
    $('#pdfLoading').hidden = false;
    $('#pdfReady').hidden = true;
    hidePdfError(); showPdfNotice('');
    var myJob = ++pdfUi.job;
    PdfImport.openPdf(f).then(function (info) {
      if (myJob !== pdfUi.job) return;
      pdfUi.info = info; pdfUi.busy = false;
      renderPdfReady(info);
    }, function (err) {
      if (myJob !== pdfUi.job) return;
      pdfUi.busy = false;
      $('#pdfLoading').hidden = true;
      $('#pdfMeta').textContent = 'PDF를 열지 못했어요';
      var msg = (err && (err.userMessage || err.message)) || 'PDF를 읽지 못했어요 — 다시 시도해 주세요.';
      showPdfError(msg, !!(err && err.code === 'engine'));
      toast('⚠ ' + msg);
    });
  }

  function renderPdfReady(info) {
    $('#pdfLoading').hidden = true;
    hidePdfError(); showPdfNotice('');
    $('#pdfMeta').textContent = '총 ' + info.numPages + '쪽 · ' + PdfImport.formatSize(info.fileSize) + ' · 브라우저 안에서만 읽어요';
    $('#pdfTotalLbl').textContent = '/ 총 ' + info.numPages + '쪽';
    var sEl = $('#pdfStart'), eEl = $('#pdfEnd');
    sEl.max = String(info.numPages); eEl.max = String(info.numPages);
    var defEnd = info.numPages > 20 ? 5 : info.numPages;
    sEl.value = '1'; eEl.value = String(defEnd);
    var hint = $('#pdfRangeHint'), quick = $('#pdfQuick');
    if (info.numPages > 20) {
      hint.textContent = '20쪽이 넘는 긴 PDF예요 — 기본으로 1~5쪽을 골라 두었어요. 쪽 범위는 자유롭게 바꿀 수 있고, 읽는 동안 쪽마다 진행률이 표시돼요.';
      quick.innerHTML = '<button type="button" class="pdf-q" data-pdf-quick="1-5">1~5쪽</button><button type="button" class="pdf-q" data-pdf-quick="all">전체 (1~' + info.numPages + '쪽)</button>';
    } else {
      hint.textContent = '기본은 전체 쪽이에요. 일부 쪽만 골라 불러와도 돼요.';
      quick.innerHTML = '<button type="button" class="pdf-q" data-pdf-quick="all">전체 (1~' + info.numPages + '쪽)</button>';
    }
    var hasExisting = !!String(state.conceptText || '').trim();
    $('#pdfModeRow').hidden = !hasExisting;
    pdfUi.mode = 'append';
    $$('#pdfImportModal [data-pdf-mode]').forEach(function (b) { b.classList.toggle('on', b.dataset.pdfMode === 'append'); });
    $('#pdfProgress').hidden = true;
    $('#pdfBarFill').style.width = '0%';
    $('#pdfRun').disabled = false; $('#pdfCancel').disabled = false;
    sEl.disabled = false; eEl.disabled = false;
    $('#pdfReady').hidden = false;
  }

  function runPdfExtract() {
    if (pdfUi.busy || !pdfUi.info) return;
    var info = pdfUi.info;
    var s = parseInt($('#pdfStart').value, 10), en = parseInt($('#pdfEnd').value, 10);
    hidePdfError(); showPdfNotice('');
    if (!isFinite(s) || !isFinite(en)) { showPdfNotice('시작 쪽과 끝 쪽을 숫자로 입력해 주세요.', 'err'); return; }
    if (s < 1 || en < 1 || s > info.numPages || en > info.numPages) { showPdfNotice('쪽 범위는 1 ~ ' + info.numPages + ' 사이로 입력해 주세요.', 'err'); return; }
    if (s > en) { showPdfNotice('시작 쪽(' + s + ')이 끝 쪽(' + en + ')보다 클 수 없어요.', 'err'); return; }
    pdfUi.busy = true;
    var myJob = pdfUi.job;
    $('#pdfRun').disabled = true; $('#pdfCancel').disabled = true;
    $('#pdfStart').disabled = true; $('#pdfEnd').disabled = true;
    $('#pdfProgress').hidden = false;
    $('#pdfBarFill').style.width = '0%';
    $('#pdfProgressTxt').textContent = s + ' / ' + info.numPages + '쪽 읽는 중...';
    PdfImport.extractRange(info.pdf, s, en, function (pr) {
      if (myJob !== pdfUi.job) return;
      $('#pdfProgressTxt').textContent = pr.page + ' / ' + info.numPages + '쪽 읽는 중...';
      $('#pdfBarFill').style.width = Math.round((pr.index / Math.max(1, pr.total)) * 100) + '%';
    }).then(function (res) {
      if (myJob !== pdfUi.job) return;
      pdfUi.busy = false;
      $('#pdfRun').disabled = false; $('#pdfCancel').disabled = false;
      $('#pdfStart').disabled = false; $('#pdfEnd').disabled = false;
      $('#pdfProgress').hidden = true;
      if (!res || res.length < 30) {
        showPdfNotice('이미지로 된 스캔본 PDF라 글자를 직접 읽지 못했어요. ChatGPT·Claude에 올려 텍스트로 바꾼 뒤 붙여넣어 주세요.', 'warn');
        return;
      }
      applyPdfText(res, s, en);
    }, function (err) {
      if (myJob !== pdfUi.job) return;
      pdfUi.busy = false;
      $('#pdfRun').disabled = false; $('#pdfCancel').disabled = false;
      $('#pdfStart').disabled = false; $('#pdfEnd').disabled = false;
      $('#pdfProgress').hidden = true;
      showPdfNotice((err && (err.userMessage || err.message)) || 'PDF를 읽지 못했어요 — 다시 시도해 주세요.', 'err');
    });
  }

  function applyPdfText(res, s, en) {
    var info = pdfUi.info;
    if (!info) return;
    var extracted = String(res.text || '').replace(/^\uFEFF/, '').trim();
    var existing = String(state.conceptText || '');
    var append = pdfUi.mode === 'append' && !!existing.trim();
    var nextText = append ? (existing.replace(/\s+$/, '') + '\n\n' + extracted) : extracted;
    var baseName = String(info.fileName || '').replace(/\.pdf$/i, '').trim();
    if (!String(state.unit || '').trim() && baseName) {
      state.unit = baseName.slice(0, 80);
      $('#unitInput').value = state.unit;
    }
    state.conceptText = nextText;
    state.sample = false;
    resetFromConcept();
    $('#conceptInput').value = state.conceptText;
    var rangeLabel = s === en ? (s + '쪽') : (s + '~' + en + '쪽');
    $('#txtName').textContent = (info.fileName || 'PDF') + ' · ' + rangeLabel + (append ? ' 이어 붙임' : ' 불러옴');
    updateCount();
    render();
    closePdfModalNow();
    var sp = conceptSplit();
    var msg = '📄 ' + rangeLabel + ' · ' + extracted.length.toLocaleString() + '자 불러왔어요' + (append ? ' (기존 글 뒤에 이어 붙임)' : '');
    if (sp.split) msg += ' — ' + sp.count + '파트로 자동 분할돼요';
    toast(msg);
    try { var ln = $('#longNote'); if (ln && !ln.hidden && ln.scrollIntoView) ln.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }

  /* ============================================================
     이벤트 연결
     ============================================================ */
  function bindEvents() {
    /* 보관함 · 사용법 */
    $('#libBtn').addEventListener('click', openLibrary);
    $('#libClose').addEventListener('click', closeLibrary);
    $('#libExportBtn').addEventListener('click', exportLibraryBackup);
    $('#libImportInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (f) importLibraryBackupFile(f);
    });
    $('#libModal').addEventListener('click', function (e) { if (e.target.dataset.close) closeLibrary(); });
    $('#guideBtn').addEventListener('click', openGuide);
    $('#guideClose').addEventListener('click', closeGuide);
    $('#guideDone').addEventListener('click', closeGuide);
    $('#guideModal').addEventListener('click', function (e) { if (e.target.dataset.close) closeGuide(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('#pdfImportModal') && !$('#pdfImportModal').hidden) { requestClosePdfModal(); return; }
      if (e.key === 'Escape' && !$('#guideModal').hidden) { closeGuide(); return; }
      if (e.key === 'Escape' && !$('#libModal').hidden) { closeLibrary(); return; }
      if (e.altKey && (e.code === 'KeyI' || e.key === 'i' || e.key === 'I')) {
        if (state.mode !== 'copy' || state.sample) return;
        var panel = state.step === 3 ? (state.copyTab === 'step' ? 'r1' : 'one') : state.step === 5 ? 'gen' : state.step === 6 ? 'r2' : null;
        if (panel) { e.preventDefault(); runInspectPanel(panel); }
      }
    });

    /* 스텝퍼 */
    $('#stepper').addEventListener('click', function (e) {
      var b = e.target.closest('.stp'); if (!b || b.disabled) return;
      state.autoPlaying = false; clearTimeout(playTimer); updatePlayBtn();
      goStep(+b.dataset.step);
    });

    /* STEP 1 */
    $('#unitInput').addEventListener('input', function (e) { state.unit = e.target.value; onConceptEdited(); });
    $('#conceptInput').addEventListener('input', function (e) { state.conceptText = e.target.value; updateCount(); onConceptEdited(); scheduleTrapCheck(); });
    $('#txtFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 400 * 1024) { toast('파일이 너무 커요 — 400KB 이하 .txt 파일을 올려 주세요'); return; }
      var reader = new FileReader();
      reader.onload = function () {
        state.conceptText = String(reader.result || '').replace(/^\uFEFF/, '');
        state.sample = false; resetFromConcept();
        $('#txtName').textContent = f.name + ' 불러옴';
        $('#conceptInput').value = state.conceptText; updateCount(); render();
        toast('📄 ' + f.name + ' 내용을 불러왔어요');
      };
      reader.onerror = function () { toast('파일을 읽지 못했어요'); };
      reader.readAsText(f, 'utf-8');
    });
    /* STEP 1 · PDF 직접 불러오기 모달 */
    $('#pdfFile').addEventListener('change', onPdfPicked);
    $('#pdfImportModal').addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.dataset && t.dataset.pdfClose) { requestClosePdfModal(); return; }
      if (t.closest('#pdfClose') || t.closest('#pdfCancel')) { requestClosePdfModal(); return; }
      var q = t.closest('[data-pdf-quick]');
      if (q && pdfUi.info) {
        var v = q.dataset.pdfQuick;
        if (v === 'all') { $('#pdfStart').value = '1'; $('#pdfEnd').value = String(pdfUi.info.numPages); }
        else { var pr = String(v || '').split('-'); if (pr.length === 2) { $('#pdfStart').value = pr[0]; $('#pdfEnd').value = pr[1]; } }
        showPdfNotice('');
        return;
      }
      var md = t.closest('[data-pdf-mode]');
      if (md) {
        pdfUi.mode = md.dataset.pdfMode === 'replace' ? 'replace' : 'append';
        $$('#pdfImportModal [data-pdf-mode]').forEach(function (b) { b.classList.toggle('on', b.dataset.pdfMode === pdfUi.mode); });
        return;
      }
      if (t.closest('#pdfRun')) { runPdfExtract(); return; }
      if (t.closest('[data-pdf-retry]')) { hidePdfError(); if (pdfUi.file) beginPdfOpen(pdfUi.file); return; }
    });
    ['#pdfStart', '#pdfEnd'].forEach(function (sel) {
      var inp = $(sel); if (!inp) return;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runPdfExtract(); } });
    });
    $('#clearInputBtn').addEventListener('click', function () {
      state.conceptText = ''; $('#conceptInput').value = ''; $('#txtName').textContent = ''; updateCount(); onConceptEdited(); renderTrapAndLong();
      if (state.sample) { render(); } else toast('입력 내용을 비웠어요');
    });
    document.addEventListener('change', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-trap-pick]') : null;
      if (!t) return;
      state.trapPick[t.dataset.trapPick] = t.checked;
      renderTrapAndLong();
    });
    $('#sampleBtn').addEventListener('click', startSample);
    $('#sampleOffBtn').addEventListener('click', exitSample);
    $('#samplePlayBtn').addEventListener('click', playSampleAll);
    $('#toStep2').addEventListener('click', function () {
      if (!state.conceptText.trim()) { toast('영어 개념을 붙여넣거나 .txt 파일로 올려 주세요 · 사진은 ChatGPT/Claude에서 먼저 텍스트로 바꿔요'); $('#conceptInput').focus(); return; }
      state.maxStep = Math.max(state.maxStep, 2); goStep(2);
    });

    /* STEP 2 */
    $('#designGrid').addEventListener('click', function (e) {
      var zb = e.target.closest('.dz-btn');
      if (zb) { e.preventDefault(); e.stopPropagation(); openDesignPreview(zb.dataset.zoom); return; }
      var card = e.target.closest('.design-card'); if (!card) return;
      var d = card.dataset.design; if (d === state.design) return;
      state.design = d; savePrefs();
      if (!state.sample) resetFromDesign();
      renderStep2();
      toast('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' 선택 — 5단계에서 이 구조로 노트를 써요');
    });
    /* STEP 2 · 크게 보기 모달 */
    $('#designPreviewModal').addEventListener('click', function (e) {
      if (e.target && e.target.dataset && e.target.dataset.dzClose) closeDesignPreview();
    });
    $('#dzClose').addEventListener('click', closeDesignPreview);
    $('#dzPrev').addEventListener('click', function () { stepDesignPreview(-1); });
    $('#dzNext').addEventListener('click', function () { stepDesignPreview(1); });
    $('#dzSelect').addEventListener('click', applyDesignFromPreview);
    document.addEventListener('keydown', function (e) {
      var m = $('#designPreviewModal'); if (!m || m.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); closeDesignPreview(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepDesignPreview(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); stepDesignPreview(1); return; }
    });
    $('#backTo1').addEventListener('click', function () { goStep(1); });
    $('#toStep3').addEventListener('click', function () { state.maxStep = Math.max(state.maxStep, 3); goStep(3); });

    /* STEP 3 */
    $('#copyTabOne').addEventListener('click', function () { state.copyTab = 'one'; state.confirmCopy = null; render(); });
    $('#copyTabStep').addEventListener('click', function () { state.copyTab = 'step'; state.confirmCopy = null; render(); });
    $('#applyOneShot').addEventListener('click', applyOneShot);
    $('#applyR1').addEventListener('click', applyReview1);
    $('#backTo2').addEventListener('click', function () { goStep(2); });
    $('#toStep4').addEventListener('click', function () { if (!state.review1) return; state.maxStep = Math.max(state.maxStep, 4); goStep(4); });

    /* STEP 4 */
    $('#issueList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-decide]'); if (!b) return;
      var card = b.closest('.issue'); if (!card) return;
      state.decisions[card.dataset.id] = b.dataset.decide;
      renderStep4();
      var active = document.activeElement;
      var again = card.querySelector('[data-decide="' + b.dataset.decide + '"]');
      if (again && active && active.matches && active.matches('[data-decide]')) { try { again.focus(); } catch (er) {} }
    });
    $('#s4Summary').addEventListener('click', function (e) {
      var b = e.target.closest('[data-decision-all]'); if (!b) return;
      var v = b.dataset.decisionAll;
      ((state.review1 && state.review1.issues) || []).forEach(function (it) { state.decisions[it.id] = v; });
      renderStep4();
    });
    $('#backTo3').addEventListener('click', function () { goStep(3); });
    $('#toStep5').addEventListener('click', function () {
      if (!state.review1) return;
      /* 원샷으로 노트가 이미 있으면 5단계 복사 창을 건너뛰고 6단계(2차 검토 = 두 번째 AI 붙여넣기)로 이어 간다. */
      if (state.note) { state.maxStep = Math.max(state.maxStep, 6); goStep(6); return; }
      state.maxStep = Math.max(state.maxStep, 5); goStep(5);
    });

    /* STEP 5 */
    $('#applyNote').addEventListener('click', applyNote);
    $('#s5RedoBtn').addEventListener('click', function () { state.s5Reopen = true; renderStep5(); });
    $('#s5FoldBtn').addEventListener('click', function () { state.s5Reopen = false; renderStep5(); });
    $('#s5GoReview2').addEventListener('click', function () { if (!state.note) return; state.maxStep = Math.max(state.maxStep, 6); goStep(6); });
    $('#s5GoStep7').addEventListener('click', function () { if (!state.note) return; enterStep7(); });
    $('#backTo4').addEventListener('click', function () { goStep(4); });
    $('#toStep6').addEventListener('click', function () { if (!state.note) return; state.maxStep = Math.max(state.maxStep, 6); goStep(6); });

    /* STEP 6 */
    $('#applyR2').addEventListener('click', applyReview2);
    $('#backTo5').addEventListener('click', function () { goStep(5); });
    $('#toStep7').addEventListener('click', function () { if (!state.note) return; enterStep7(); });

    /* STEP 7 */
    $('#designSwitch').addEventListener('click', function (e) {
      var b = e.target.closest('.ds-btn'); if (!b) return;
      var d = b.dataset.design; if (d === state.design) return;
      state.design = d; savePrefs(); renderStep7();
      toast('🎨 ' + NoteRender.DESIGN_NAMES[d] + ' 디자인으로 바꿨어요 (재생성 없음!)');
    });
    $('#zoomSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-zoom]'); if (!b) return;
      state.zoom = b.dataset.zoom === '100' ? 100 : 'fit';
      $$('#zoomSeg button').forEach(function (x) { x.classList.toggle('on', x === b); });
      fitPreview();
    });
    $('#printBtn').addEventListener('click', doPrint);
    $('#exportJsonBtn').addEventListener('click', exportJson);
    $('#exportHtmlBtn').addEventListener('click', exportHtml);
    $('#saveLibBtn').addEventListener('click', function () { saveLibraryItem(false); });
    /* STEP 7 · 직접 고치기(인라인 편집) · 시험지 모드 토글 */
    $('#editBtn').addEventListener('click', toggleEditMode);
    $('#editDoneBtn').addEventListener('click', function () { if (state.editMode) { finishEditMode(); toast('✅ 편집 완료 — 고친 내용이 노트·인쇄에 그대로 반영됐어요'); } });
    $('#editUndoBtn').addEventListener('click', undoLastEdit);
    $('#examBtn').addEventListener('click', toggleExamMode);
    $('#pvSheet').addEventListener('input', onSheetEditInput);
    $('#backTo6').addEventListener('click', function () { goStep(6); });
    $('#doneBadges').addEventListener('click', function (e) {
      if (!e.target.closest('#goReview2From7')) return;
      state.maxStep = Math.max(state.maxStep, 6); goStep(6);
    });
    $('#newNoteBtn').addEventListener('click', resetAll);

    /* 동적 버튼 (복사 전 확인 카드 · 안내 카드 · 보관함 · 함정 체크 · 파트 선택 · 패치 되돌리기) */
    document.addEventListener('click', function (e) {
      var lnPrev = e.target.closest('[data-ln-preview]');
      if (lnPrev) { state.lnPreviewOpen = !state.lnPreviewOpen; renderTrapAndLong(); return; }
      var splitStart = e.target.closest('[data-split-start]');
      if (splitStart) { startSplitFlow(); return; }
      var splitJump = e.target.closest('[data-split-jump]');
      if (splitJump) { state.copyTab = 'step'; state.copyPart = 1; state.confirmCopy = null; state.maxStep = Math.max(state.maxStep, 3); goStep(3); return; }
      var forceStep = e.target.closest('[data-force-stepmode]');
      if (forceStep) { switchToStepMode(); return; }
      var trTog = e.target.closest('#trapToggle');
      if (trTog) { state.trapOpen = !state.trapOpen; renderTrapAndLong(); return; }
      var trAll = e.target.closest('[data-trap-all]');
      if (trAll) {
        var on = trAll.dataset.trapAll === 'on';
        state.trapFindings.forEach(function (f) { state.trapPick[f.key] = on; });
        renderTrapAndLong(); return;
      }
      var rgBtn = e.target.closest('[data-reco-open]');
      if (rgBtn) {
        if (!state.conceptText.trim()) { toast('영어 개념을 먼저 입력해 주세요'); return; }
        state.maxStep = Math.max(state.maxStep, 2); goStep(2); return;
      }
      var gClean = e.target.closest('[data-guard-clean]');
      if (gClean) { guardApplyClean(); return; }
      var gAdd = e.target.closest('[data-guard-add]');
      if (gAdd) { addGuardSupplement(gAdd.dataset.guardAdd); return; }
      var gEdit = e.target.closest('[data-guard-edit]');
      if (gEdit) { guardEditAt(gEdit.dataset.guardEdit); return; }
      var drBtn = e.target.closest('[data-dr-select]');
      if (drBtn) { selectDesignReco(drBtn.dataset.drSelect); return; }
      var pBtn = e.target.closest('[data-purpose-pick]');
      if (pBtn) { setDesignPurpose(pBtn.dataset.purposePick); return; }
      var dzBtn = e.target.closest('[data-dr-zoom]');
      if (dzBtn) { openDesignPreview(dzBtn.dataset.drZoom); return; }
      var ppBtn = e.target.closest('[data-copy-part]');
      if (ppBtn) { state.copyPart = +ppBtn.dataset.copyPart || 1; state.confirmCopy = null; render(); return; }
      var coBtn = e.target.closest('[data-copy-open]');
      if (coBtn) { var co = String(coBtn.dataset.copyOpen || '').split('|'); handleCopyOpen(co[0], co[1]); return; }
      var clipBtn = e.target.closest('[data-clip-paste]');
      if (clipBtn) { handleClipPaste(clipBtn); return; }
      var contBtn = e.target.closest('[data-continue-copy]');
      if (contBtn) { handleContinueCopy(contBtn.getAttribute('data-continue-copy')); return; }
      var cpBtn = e.target.closest('[data-copy]');
      if (cpBtn) { handleCopyClick(cpBtn.dataset.copy); return; }
      var insBtn = e.target.closest('[data-pc-inspect]');
      if (insBtn) { runInspectPanel(insBtn.dataset.pcInspect); return; }
      var togBtn = e.target.closest('[data-pc-toggle]');
      if (togBtn) { togglePromptPanel(togBtn.dataset.pcToggle); return; }
      var cfBtn = e.target.closest('[data-pc-confirm]');
      if (cfBtn) { doCopyPanel(cfBtn.dataset.pcConfirm); return; }
      var goBtn = e.target.closest('[data-pc-goto]');
      if (goBtn) { state.confirmCopy = null; goStep(+goBtn.dataset.pcGoto || 1); return; }
      var cnBtn = e.target.closest('[data-pc-cancel]');
      if (cnBtn) { state.confirmCopy = null; render(); return; }
      var a = e.target.closest('[data-action]');
      if (a) {
        var act = a.dataset.action;
        if (act === 'use-sample') { runSampleToEnd(); toast('✨ 샘플 결과로 완성 화면을 열었어요'); }
        else if (act === 'undo-review2') { undoReview2Patches(); }
        return;
      }
      var lo = e.target.closest('[data-lib-open]');
      if (lo) { openLibraryItem(lo.dataset.libOpen); return; }
      var lj = e.target.closest('[data-lib-json]');
      if (lj) {
        var it = null; for (var i = 0; i < state.library.length; i++) if (state.library[i].id === lj.dataset.libJson) it = state.library[i];
        if (it) { download('eng-note-' + slug(it.title) + '-' + it.design + '.json', JSON.stringify({ app: 'eng-note-studio', version: 1, exportedAt: new Date().toISOString(), design: it.design, grade: it.grade, unit: it.unit, conceptText: it.conceptText || '', review1: it.review1 || null, decisions: it.decisions || {}, note: it.note, review2: it.review2 || null }, null, 2), 'application/json'); toast('⬇ 보관함 노트 JSON을 내려받았어요'); }
        return;
      }
      var ld = e.target.closest('[data-lib-del]');
      if (ld) {
        var id = ld.dataset.libDel;
        if (confirmDelId !== id) { confirmDelId = id; renderLibrary(); }
        else {
          state.library = state.library.filter(function (x) { return x.id !== id; });
          if (state.currentId === id) state.currentId = null;
          confirmDelId = null; persistLibrary(); renderLibrary(); toast('🗑 보관함에서 지웠어요');
        }
      }
    });

    window.addEventListener('afterprint', function () { $('#printPortal').innerHTML = ''; document.title = '영어 AI 노트 스튜디오 — 7단계 검수형 노트 제작'; });
    window.addEventListener('resize', debounce(function () { scaleThumbs(); fitPreview(); fitDesignPreview(); }, 120));
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { fitPreview(); }).observe($('#pvViewport')); } catch (e) {}
    }
  }

  function resetAll() {
    state.step = 1; state.maxStep = 1; state.sample = false; state.review1 = null; state.decisions = {}; state.note = null; state.review2 = null; state.loading = null; state.currentId = null; state.autoPlaying = false;
    clearEditState();
    state.confirmCopy = null; state.inspectOpen = {}; state.promptOpen = {}; state.progress = null; state.copyPart = 1; state.copyPartNotes = {}; state.copyR1Parts = {}; state.review2Undo = null;
    state.s5Folded = false; state.s5Reopen = false;
    state.trapFindings = []; state.trapPick = {};
    state.lnPreviewOpen = false;
    state.unit = ''; state.conceptText = '';
    $('#unitInput').value = ''; $('#conceptInput').value = ''; $('#txtName').textContent = '';
    updateCount(); renderTrapAndLong(); render(); window.scrollTo(0, 0);
    toast('✨ 새 노트를 시작할게요 — 보관함에 저장한 노트는 그대로 있어요');
  }

  /* ============================================================
     시작
     ============================================================ */
  function init() {
    NoteRender.injectNoteCSS();
    loadPrefs();
    bindEvents();
    renderThumbs();
    render();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { scaleThumbs(); fitPreview(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 테스트·디버그용 (읽기 전용 노출) */
  window.EngNoteStudio = {
    state: state,
    _internal: {
      tryParseJson: tryParseJson, normalizeReview1: normalizeReview1, normalizeNote: normalizeNote, normalizeReview2: normalizeReview2,
      buildSheet: NoteRender.buildSheet, inspectPrompt: inspectPrompt, precopyStatus: precopyStatus,
      buildReview1Prompt: buildReview1Prompt, buildGeneratePrompt: buildGeneratePrompt, buildReview2Prompt: buildReview2Prompt, buildOneShotPrompt: buildOneShotPrompt,
      conceptSplit: conceptSplit, activeCopyPart: activeCopyPart, ONESHOT_CHAR_LIMIT: ONESHOT_CHAR_LIMIT, oneshotOverLimit: oneshotOverLimit, startSplitFlow: startSplitFlow, switchToStepMode: switchToStepMode,
      trapHintsAll: trapHintsAll, trapHintsFor: trapHintsFor,
      commitReview2: commitReview2, undoReview2Patches: undoReview2Patches, renderTrapAndLong: renderTrapAndLong, renderAiCombo: renderAiCombo,
      designRecoNow: designRecoNow, renderDesignReco: renderDesignReco, selectDesignReco: selectDesignReco,
      setDesignPurpose: setDesignPurpose, designPurposeNow: designPurposeNow,
      guardApply: guardApply, renderFinalGuardNow: renderFinalGuardNow, guardEditAt: guardEditAt, addGuardSupplement: addGuardSupplement, guardApplyClean: guardApplyClean, guardViewNow: guardViewNow,
      recoFor: recoFor, handleCopyOpen: handleCopyOpen, openAIWindow: openAIWindow, handleClipPaste: handleClipPaste, handleContinueCopy: handleContinueCopy,
      toggleEditMode: toggleEditMode, finishEditMode: finishEditMode, undoLastEdit: undoLastEdit, toggleExamMode: toggleExamMode,
      getAtPath: getAtPath, setAtPath: setAtPath, readEditableText: readEditableText, pathTokens: pathTokens,
      buildExamSheet: function (design) { return NoteRender.buildSheet(state.note, design || state.design, { exam: true }); },
      showParseFailure: showParseFailure, aiTargetUrl_ai: function (k) { return AI ? AI.aiTargetUrl(k) : ''; },
      applyReview2Result: function (raw) { var n = normalizeReview2(raw); if (!n.ok) return n; commitReview2(n.value); render(); return { ok: true, patchStats: state.review2.patchStats }; },
      exportLibraryBackup: exportLibraryBackup, importLibraryBackupText: importLibraryBackupText
    }
  };
})();
