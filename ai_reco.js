/* ============================================================
   ai_reco.js — 입력 글 실시간 분석 → 추천 AI 안내 · 끊김 진단 (순수 JS)
   · window.AIRecommend.recommendAI(step, conceptText, traps, ctx)
       step: 'review1' | 'generate' | 'review2' | 'oneshot'
       → { primary:'claude'|'chatgpt', label, reason, tip, length, sentences, paragraphs,
            trapCount, trapCategories, keywords, long, parts, step }
       · oneshot은 6가지 신호(분량·함정·킬러 문법·구조 밀도·디자인 복잡도·영어 비중)를
         점수화해 승리 요인과 (Claude N : ChatGPT M) 점수를 reason에 담는다.
   · recommendDesign(conceptText, traps, ctx) — 입력 글 특징(분량·파트·함정·절차/비교/공식/복습 표현)을
     점수화해 8종 디자인 중 TOP 3(1·2·3위)를 돌려준다. ctx.purpose(공부 목적: auto|understand|error|cram|review|tablet)로
     목적별 가중치를 더해 순위를 실시간 재계산한다(auto는 기존 글 분석 결과와 100% 동일).
   · buildContinuePrompt(partialText) — AI 답변이 중간에 끊겼을 때 "이어서 써 줘" 1줄 프롬프트
   · diagnoseJson(raw, errMessage) / looksTruncated(raw, errMessage) — JSON 실패 진단
   · aiTargetUrl('chatgpt'|'claude'), AI_LABELS, aiLabel()
   네트워크 호출 없음. 브라우저(node 단위 테스트에서는 require) 둘 다에서 동작한다.
   ============================================================ */
(function (root) {
  'use strict';

  var AI_TARGETS = { chatgpt: 'https://chatgpt.com/', claude: 'https://claude.ai/new' };
  var AI_LABELS = { chatgpt: 'ChatGPT', claude: 'Claude' };

  var LONG_CHARS = 1800;      /* 이 이상이면 '긴 개념' — 노트 JSON이 길어져 ChatGPT 유리 */
  var PART_CHARS = 2400;      /* note_ops.js 파트당 상한과 같은 기준(파트 3개 이상 판정에 사용) */
  var HEAVY_TRAPS = 5;        /* 노트 작성(generate)에서도 Claude로 바꿀 만큼 함정이 아주 많은 기준 */

  /* 킬러 문법 키워드 — 한국어 개념 설명 + 대표 영어 패턴을 함께 감지 */
  var KEYWORDS = [
    { key: 'subjunctive', label: '가정법', re: /가정법|\bif\s+(?:I|he|she|it)\s+were\b|\bI\s+wish\b[^.\n]{0,30}\bwere\b/i },
    { key: 'participle', label: '분사구문', re: /분사구문|현수분사|독립분사|감정\s?분사|분사\b|\b(?:Walking|Seeing|Hearing|Looking|Having)\b[^.\n]{0,40},/ },
    { key: 'causative', label: '사역동사', re: /사역동사|\b(?:make|makes|made|have|has|had|let|lets)\s+(?:me|you|him|her|us|them|my|the)\b[^.\n]{0,30}\b(?:go|do|be|stay|study|work|eat|read|write|play|run|wait|come)\b/i },
    { key: 'suggest', label: 'suggest·insist·recommend', re: /\b(?:suggest|suggests|suggested|insist|insists|insisted|recommend|recommends|recommended|demand|demands|propose|proposes|order|orders)\b/i },
    { key: 'inversion', label: '도치', re: /도치/ },
    { key: 'emphasis', label: '강조', re: /강조\s*(?:구문|도치|표현)|It\s+(?:is|was)\s+[^.\n]{1,30}\s+that\b/i },
    { key: 'relative', label: '관계대명사', re: /관계대명사|관계부사|관계사\b/ },
    { key: 'whatthat', label: 'what/that', re: /\bwhat\b[^\n]{0,24}\bthat\b|what\s*[·\/와과]\s*that|관계대명사\s*what/i },
    { key: 'passive', label: '수동태', re: /수동태|\b(?:is|are|was|were|be|been|being)\s+(?:made|given|told|asked|seen|known|written|built|used|called|held|kept)\b/i },
    { key: 'intransitive', label: '자동사', re: /자동사/ },
    { key: 'tense', label: '시제', re: /시제|현재완료|과거완료|대과거|미래완료|현재진행/ },
    { key: 'comparison', label: '비교', re: /비교급|최상급|원급\s*비교|\bas\s+\w+\s+as\b|\bmore\s+\w+\s+than\b/i },
    { key: 'with', label: 'with + O', re: /\bwith\s*\+\s*(?:O|목적어)|\bwith\s+(?:his|her|my|your|their|our|the)\s+\w+\s+\w+(?:ing|ed)\b/i },
    { key: 'agreement', label: '수일치', re: /수일치|\bneither\b[^.\n]{0,30}\bnor\b|\beither\b[^.\n]{0,30}\bor\b|\bthere\s+(?:is|are)\b/i }
  ];

  function normAi(ai) {
    var k = String(ai == null ? '' : ai).trim().toLowerCase();
    if (k === 'claude' || k === 'claude.ai' || k === 'anthropic') return 'claude';
    if (k === 'chatgpt' || k === 'chat-gpt' || k === 'gpt' || k === 'openai' || k === 'chat') return 'chatgpt';
    return '';
  }
  function aiTargetUrl(ai) { var k = normAi(ai); return k ? AI_TARGETS[k] : ''; }
  function aiLabel(ai) { var k = normAi(ai); return k ? AI_LABELS[k] : ''; }

  function countSentences(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return 0;
    var m = t.match(/[.!?。]+(?=\s|$)/g);
    var lines = String(text || '').split(/\n/).filter(function (l) { return /[가-힣A-Za-z]/.test(l); }).length;
    return Math.max(lines, m ? m.length : 0, 1);
  }
  function countParagraphs(text) {
    var raw = String(text || '');
    if (!raw.trim()) return 0;
    var blocks = raw.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (blocks.length > 1) return blocks.length;
    var lines = raw.split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    return Math.max(1, lines.length);
  }

  function keywordHits(text) {
    var out = [];
    for (var i = 0; i < KEYWORDS.length; i++) {
      if (KEYWORDS[i].re.test(text)) out.push(KEYWORDS[i].label);
    }
    return out;
  }

  /* 원샷 점수화 보조 — 구조/정리 밀도(예문 줄·번호 목록·대조 표현)와 영문자 비중 */
  function structureStats(text) {
    var t = String(text || '');
    var exampleCount = (t.match(/예\s*\)|예\s*:|e\.g\.|\bex\./gi) || []).length;
    var listCount = (t.match(/(^|\n)\s*(?:\d+[.)]|[①-⑳]|[-•*·])\s+/g) || []).length;
    var vsCount = (t.match(/\bvs\.?(?=\s|$)|대조|반면|차이|구별|달리|비교|↔/gi) || []).length;
    return { exampleCount: exampleCount, listCount: listCount, vsCount: vsCount, total: exampleCount + listCount + vsCount };
  }

  function engLetterRatio(text) {
    var t = String(text || '');
    var nonWs = t.replace(/\s+/g, '');
    if (!nonWs.length) return 0;
    var letters = (t.match(/[A-Za-z]/g) || []).length;
    return letters / nonWs.length;
  }

  /* 구획·칸 구조가 촘촘한 디자인 — 원샷에서 ChatGPT 구조화 안정성 가점 */
  var ONESHOT_DESIGN_TAGS = { infographic: '인포그래픽', flowchart: '플로차트', cornell: '코넬', cheat: '치트시트' };

  /* traps: findings 배열 | { findings:[...] } | number | null(→ TrapCheck로 계산) */
  function trapInfo(traps, text) {
    var list = null, count = null;
    if (Array.isArray(traps)) { list = traps; }
    else if (typeof traps === 'number' && isFinite(traps)) { count = Math.max(0, traps); }
    else if (traps && Array.isArray(traps.findings)) { list = traps.findings; }
    else if (traps && typeof traps.count === 'number') { count = traps.count; }
    if (list == null && count == null) {
      if (root.TrapCheck && typeof root.TrapCheck.checkConcept === 'function') {
        var r = root.TrapCheck.checkConcept(text);
        list = r.findings || []; count = r.count;
      } else { list = []; count = 0; }
    }
    if (count == null) count = list.length;
    var cats = [];
    (list || []).forEach(function (f) {
      var c = f && f.category;
      if (c && cats.indexOf(c) < 0) cats.push(c);
    });
    return { count: count, list: list || [], categories: cats };
  }

  /* 실제 자동 분할 결과(note_ops.js splitConcept) — 화면 배너·추천 카드의 파트 수를 100% 같게 맞추는 기준.
     splitConcept이 없거나 실패하면 null을 돌려줘 기존 근사 계산식으로 안전하게 넘어간다. */
  function splitInfoFromOps(text) {
    try {
      if (root.NoteOps && typeof root.NoteOps.splitConcept === 'function') {
        var sp = root.NoteOps.splitConcept(String(text == null ? '' : text));
        if (sp && typeof sp.count === 'number') return { split: !!sp.split, count: sp.count };
      }
    } catch (e) {}
    return null;
  }

  /**
   * 입력 글 + 단계를 분석해 추천 AI와 이유를 돌려주는 순수 함수.
   * @param {string} step 'review1' | 'generate' | 'review2' | 'oneshot'
   * @param {string} conceptText 개념 원문
   * @param {Array|Object|number|null} traps 사전 체크 결과(생략 시 TrapCheck로 자동 계산)
   * @param {Object} [ctx] { skippedReview1?: boolean, parts?: number(실제 분할 파트 수), design?: string }
   */
  function recommendAI(step, conceptText, traps, ctx) {
    step = String(step || 'review1').toLowerCase();
    ctx = ctx || {};
    var text = String(conceptText == null ? '' : conceptText);
    var len = text.trim().length;
    var ti = trapInfo(traps, text);
    var trapCount = ti.count;
    var kws = keywordHits(text);
    var sentences = countSentences(text);
    var paragraphs = countParagraphs(text);
    var ctxParts = (typeof ctx.parts === 'number' && isFinite(ctx.parts) && ctx.parts >= 1) ? Math.floor(ctx.parts) : null;
    var spInfo = splitInfoFromOps(text);
    var parts = ctxParts != null ? ctxParts : (spInfo ? spInfo.count : (len > PART_CHARS ? Math.max(2, Math.ceil(len / PART_CHARS)) : 1));
    if (!len) parts = 0;
    var long = len >= LONG_CHARS || parts >= 3;
    var kwTxt = kws.slice(0, 4).join('/');
    var review = (step === 'review1' || step === 'review2');

    var out = {
      step: step, length: len, sentences: sentences, paragraphs: paragraphs,
      trapCount: trapCount, trapCategories: ti.categories.slice(), keywords: kws.slice(),
      long: long, parts: parts, primary: 'claude', label: 'Claude', reason: '', tip: ''
    };

    if (review) {
      /* 검토 단계는 기본 Claude — 함정·킬러 문법이 잡히면 이유가 구체적으로 바뀐다 */
      out.primary = 'claude'; out.label = 'Claude';
      var head = trapCount >= 1 ? ('감지된 함정 ' + trapCount + '곳') : '';
      if (kwTxt) head += (head ? ' · ' : '') + kwTxt + ' 포함';
      if (head) out.reason = head + ' → 미묘한 문법 오류·누락 검토는 Claude가 날카로워요.';
      else out.reason = '함정 신호는 적지만 문법 누락·미묘한 오류 검토는 Claude가 날카로워요.';
      if (step === 'review2' && long) out.tip = '원문이 ' + len.toLocaleString() + '자로 길어도 2차 검토는 패치(before→after)만 받아 짧게 끝나요.';
      return out;
    }

    if (step === 'oneshot') {
      /* 원샷(1차 검토 + 노트 + 2차 검토를 한 JSON으로) — 6가지 신호를 점수화해 동적 추천
         ① 분량 ② 사전 체크 함정 ③ 킬러 문법 키워드 ④ 구조/정리 밀도(예문·목록·대조)
         ⑤ 선택 디자인 복잡도(ctx.design) ⑥ 영어 예문 비중 */
      var sf = structureStats(text);
      var engRatio = engLetterRatio(text);
      var engPct = Math.round(engRatio * 100);
      var designKey = String(ctx.design || '').toLowerCase();
      var designTag = ONESHOT_DESIGN_TAGS[designKey] || '';
      var claudeScore = 0, chatgptScore = 0;
      var cFactors = [], gFactors = [];
      var addScore = function (who, pts, tag, pri) {
        if (!pts) return;
        var f = { pts: pts, tag: tag, pri: pri };
        if (who === 'claude') { claudeScore += pts; cFactors.push(f); }
        else { chatgptScore += pts; gFactors.push(f); }
      };
      /* ① 분량 */
      if (len >= 2500) addScore('chatgpt', 4, '장문 ' + len.toLocaleString() + '자', 1);
      else if (len >= 1800) addScore('chatgpt', 3, '긴 글 ' + len.toLocaleString() + '자', 1);
      else if (len >= 1000) addScore('chatgpt', 1, '분량 ' + len.toLocaleString() + '자', 1);
      else if (len < 800) addScore('claude', 1, '짧은 글 ' + len.toLocaleString() + '자', 4);
      /* ② 사전 체크 함정 개수 */
      if (trapCount >= 5) addScore('claude', 4, '함정 ' + trapCount + '곳', 1);
      else if (trapCount >= 3) addScore('claude', 3, '함정 ' + trapCount + '곳', 1);
      else if (trapCount >= 1) addScore('claude', 2, '함정 ' + trapCount + '곳', 1);
      else addScore('chatgpt', 1, '함정 0곳', 4);
      /* ③ 킬러 문법 키워드 수 */
      if (kws.length >= 4) addScore('claude', 3, '킬러 문법 ' + kws.length + '종', 2);
      else if (kws.length >= 2) addScore('claude', 2, '킬러 문법 ' + kws.length + '종', 2);
      else if (kws.length === 1) addScore('claude', 1, '킬러 문법 1종', 2);
      /* ④ 구조/정리 밀도 — 예문 줄 + 번호 목록 + 대조 표현 */
      if (sf.total >= 10) addScore('chatgpt', 2, '대조/목록 ' + sf.total + '개', 2);
      else if (sf.total >= 6) addScore('chatgpt', 1, '대조/목록 ' + sf.total + '개', 2);
      /* ⑤ 선택한 디자인 복잡도 */
      if (designTag) addScore('chatgpt', 1, designTag + ' 구조', 3);
      /* ⑥ 영어 예문 비중 */
      if (engRatio >= 0.35) addScore('claude', 2, '영어 예문 ' + engPct + '%', 3);
      else if (engRatio >= 0.22) addScore('claude', 1, '영어 예문 ' + engPct + '%', 3);

      var tie = claudeScore === chatgptScore;
      var winner;
      if (!tie) winner = claudeScore > chatgptScore ? 'claude' : 'chatgpt';
      else winner = trapCount >= 1 ? 'claude' : 'chatgpt';
      var factors = (winner === 'claude' ? cFactors : gFactors).slice().sort(function (a, b) {
        return (b.pts - a.pts) || (a.pri - b.pri);
      }).slice(0, 3);
      var tags = factors.map(function (f) { return f.tag; }).join(' · ');
      var phrase = winner === 'claude' ? '오류·문맥 검출이 강한 Claude 우세' : '안 끊기고 정리 안정적인 ChatGPT 우세';
      var tally = winner === 'claude'
        ? 'Claude ' + claudeScore + ' : ChatGPT ' + chatgptScore
        : 'ChatGPT ' + chatgptScore + ' : Claude ' + claudeScore;
      out.primary = winner;
      out.label = AI_LABELS[winner];
      out.reason = (tags ? tags + ' → ' : '') + phrase + ' (' + tally +
        (tie ? ' · 동점 → ' + (winner === 'claude' ? '함정 우선 Claude' : 'ChatGPT') : '') + ')';
      out.scores = { claude: claudeScore, chatgpt: chatgptScore };
      out.factors = factors.map(function (f) { return f.tag; });
      out.signals = {
        structure: sf, engRatio: engRatio, engPercent: engPct,
        design: designKey, designComplex: !!designTag, tie: tie
      };
      if (winner === 'chatgpt' && trapCount >= 2) {
        out.tip = '함정 ' + trapCount + '곳이 감지됐으니 꼼꼼한 단계별 검토(Claude)도 추천해요.';
      } else if (winner === 'claude' && len >= 1800) {
        out.tip = '원문이 ' + len.toLocaleString() + '자로 길어 답이 끊길 수 있어요 — 끊기면 “이어 쓰기”로 이어 받거나 “🪜 단계별로 하기”를 추천해요.';
      }
      return out;
    }

    /* generate(노트 작성) — 기본 ChatGPT. 함정이 아주 많은 짧은 글만 Claude로 동적 전환 */
    if (trapCount >= HEAVY_TRAPS && !long) {
      out.primary = 'claude'; out.label = 'Claude';
      out.reason = '함정이 ' + trapCount + '곳이나 감지된 짧은 글 — 어법 정확도가 중요해 검토에 강한 Claude를 추천해요.';
      out.tip = '노트 JSON이 길지 않아 Claude로도 충분히 안 끊겨요.';
      if (ctx.skippedReview1) out.tip += ' 1차 검토(Claude)를 먼저 거치면 더 안전해요.';
      return out;
    }

    out.primary = 'chatgpt'; out.label = 'ChatGPT';
    if (long) {
      out.reason = '글이 ' + len.toLocaleString() + '자' + (parts >= 2 ? ' · ' + parts + '파트 분할' : '') +
        '로 길어 표·OX 구조가 많은 JSON을 안 끊기고 긴 구조 출력이 안정적인 ChatGPT가 유리해요.';
    } else {
      out.reason = '짧은 글(' + len.toLocaleString() + '자)이라 노트 JSON이 길지 않아 빠르게 뽑아 주는 ChatGPT가 편해요.';
    }
    if (ctx.skippedReview1) {
      out.tip = '1차 검토는 Claude로 먼저 거친 뒤 노트를 쓰면 함정을 놓칠 확률이 줄어요.';
    } else if (trapCount >= 1) {
      out.tip = '함정 ' + trapCount + '곳은 1차 검토(Claude)에서 먼저 걸러 냈어요.';
    }
    if (trapCount >= 4) {
      out.tip = ctx.skippedReview1
        ? '함정 ' + trapCount + '곳이 감지됐어요 — 1차 검토는 Claude로 먼저 거친 뒤 노트를 쓰면 안전해요.'
        : '함정 ' + trapCount + '곳은 1차 검토(Claude)에서 걸러 냈어요 — 4단계에서 수정 제안을 꼭 반영하세요.';
    }
    return out;
  }

  /* Step 1 미니 카드용: 검토 추천 + 노트 작성 추천 + 한 줄 이유 */
  function recommendCombo(conceptText, traps, ctx) {
    ctx = ctx || { skippedReview1: true };
    var genCtx = { skippedReview1: true };
    if (ctx && typeof ctx.parts === 'number') genCtx.parts = ctx.parts;
    var review = recommendAI('review1', conceptText, traps, ctx);
    var generate = recommendAI('generate', conceptText, traps, genCtx);
    var reason;
    if (generate.primary === 'claude') reason = generate.reason;
    else if (generate.long) {
      reason = '글이 ' + generate.length.toLocaleString() + '자' + (generate.parts >= 2 ? ' · ' + generate.parts + '파트 분할' : '') +
        '로 길어 노트는 ChatGPT, 검토는 Claude 조합이 안 끊기고 정확해요.';
    } else if (review.trapCount >= 1 || review.keywords.length) {
      reason = review.reason;
    } else {
      reason = '짧은 글 — 검토는 Claude로 한 번 훑고 노트 작성은 ChatGPT로 빠르게 마무리하는 조합을 추천해요.';
    }
    return { review: review, generate: generate, reason: reason, length: review.length, trapCount: review.trapCount, keywords: review.keywords };
  }

  /* ============================================================
     개념 글 특징 → 8종 디자인 자동 추천 (순수 함수)
     ① 플로우차트   : 절차·판별 순서 표현(→·단계·먼저·확인·판별·분사구문·동사 찾기·규칙)
     ② 세이지 어법  : 사전 체크 함정 >= 3곳 또는 오류·예외·어법 중심(suggest·가정법·수동태·수일치·자동사·오답·함정)
     ③ CORE POINT   : 비교·대조(vs·차이·구분·반면·비교·능동/수동) 강함
     ④ 교과서 요약  : 장문(>= 1800자) 또는 4파트 이상 종합 정리
     ⑤ 인포그래픽   : 중~장문(>= 1100자) + 파트 3개 이상 + 구조 목록 많음
     ⑥ 치트시트     : 초단문(<= 420자) 압축 공식·암기 위주 (함정 <= 2)
     ⑦ 코넬 복습    : 복습·질문·암기형(예)·핵심·요약·기억·중요·주의) + 적정 길이(420~1400자)
     ⑧ 굿노트       : 기본/그 외 (짧은 필기·빈 입력 포함)
     ============================================================ */
  var DESIGN_ORDER = ['goodnote', 'textbook', 'cheat', 'infographic', 'sage_grammar', 'core_point', 'flowchart', 'cornell'];
  var DESIGN_NAMES = {
    goodnote: '굿노트 모눈종이', textbook: '깔끔 교과서 요약', cheat: '시험 직전 치트시트',
    infographic: '딥그린 인포그래픽', sage_grammar: '세이지 어법 끝 정리', core_point: 'CORE POINT 2단',
    flowchart: '플로우차트 손필기', cornell: '코넬 복습 노트'
  };
  var DESIGN_CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  /* 동점이면 이 순서(구체적인 규칙 → 기본값 굿노트)로 1위를 정한다 */
  var DESIGN_TIE_PRIORITY = ['flowchart', 'sage_grammar', 'core_point', 'textbook', 'infographic', 'cheat', 'cornell', 'goodnote'];

  var PROC_ARROW_RE = /→|⟶|⇒|->|➔|➡/g;
  /* 절차 강한 표현 vs 보조 표현(확인·규칙은 흔해서 보조 신호로만 더한다) */
  var PROC_STRONG_RE = /단계|먼저|판별|동사\s*찾기|분사구문|절차|순서/g;
  var PROC_WEAK_RE = /확인|규칙|조건|경우|다음으로|그\s*다음/g;
  var PROC_SPECIAL_RE = /판별|동사\s*찾기|분사구문|단계/;
  var ERR_TERM_RE = /suggest|insist|recommend|가정법|수동태|수일치|자동사|오답|함정|예외|어법|혼동|헷갈|틀리|잘못|오류/gi;
  var CMP_TERM_RE = /\bvs\.?(?=\s|$)|↔|대조|반면|차이|구별|구분|달리(?!기)|비교|능동\s*[\/·과와]\s*수동|반대로/gi;
  var CMP_SPECIAL_RE = /\bvs\.?(?=\s|$)|↔|능동\s*[\/·과와]\s*수동/i;
  var FORMULA_TERM_RE = /공식|암기|외우|패턴|꼴|한\s*줄|정리하면|OX|O\/X|○\/×|비법|공식화|10초/g;
  var REVIEW_TERM_RE = /예\s*\)|예\s*:|핵심|요약|기억|복습|질문|중요(?!한)|주의(?!하|를|력)/g;

  function countMatches(re, text) {
    var m = String(text || '').match(re);
    return m ? m.length : 0;
  }
  function distinctMatches(re, text, max) {
    var m = String(text || '').match(re) || [];
    var out = [];
    for (var i = 0; i < m.length && out.length < (max || 3); i++) {
      var s = String(m[i]).replace(/\s+/g, ' ').trim();
      if (s && out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }
  /* 파트 수 = 눈에 보이는 파트 머리말 개수 vs 2,400자 기준 자동 분할 수 중 큰 값 */
  function designPartCount(text, len) {
    var lines = String(text || '').split(/\r?\n/);
    var count = 0;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (!ln) continue;
      if (/^(?:\[\s*)?(?:part|PART|Part)\s*\d+\b/.test(ln)) count++;
      else if (/^제\s*\d+\s*(?:단원|장|절|강)\b/.test(ln)) count++;
      else if (/^#{1,6}\s+\S/.test(ln)) count++;
      else if (/^\[\s*[^\[\]\n]{1,40}\s*\]\s*$/.test(ln)) count++;
    }
    var sizeParts = len > 2400 ? Math.max(2, Math.ceil(len / 2400)) : 1;
    return Math.max(1, count, sizeParts);
  }

  /* ============================================================
     공부 목적 선택 칩 → 디자인 가중치 (순수 함수)
     · auto(기본값)는 가중치 0이라 지금까지의 글 분석 결과와 100% 동일하다.
     · 목적을 고르면 글 분석 점수 + 목적 보너스를 더해 TOP 3 순위를 다시 매긴다.
     ============================================================ */
  var DESIGN_PURPOSES = [
    { key: 'auto', label: '자동(글 분석)', short: '자동', weights: {} },
    { key: 'understand', label: '처음 이해', short: '처음 이해', weights: { textbook: 18, flowchart: 10, infographic: 6 } },
    { key: 'error', label: '오답 정리', short: '오답 정리', weights: { sage_grammar: 18, core_point: 10 } },
    { key: 'cram', label: '시험 직전 암기', short: '시험 직전 암기', weights: { cheat: 18, core_point: 10 } },
    { key: 'review', label: '복습용', short: '복습용', weights: { cornell: 18, goodnote: 10 } },
    { key: 'tablet', label: '태블릿 필기', short: '태블릿 필기', weights: { goodnote: 18, flowchart: 10 } }
  ];
  /* 목적이 붙은 디자인은 글 길이·신호와 상관없이 그 목적에 맞는 이유를 1줄로 설명한다 */
  var DESIGN_PURPOSE_REASONS = {
    understand: {
      textbook: '처음 배우는 개념을 차분히 읽으며 이해하는 교과서형 요약',
      flowchart: '절차·판별 순서를 화살표로 따라가며 이해하는 도식',
      infographic: '핵심 구조를 한눈에 잡는 딥그린 인포그래픽'
    },
    error: {
      sage_grammar: '틀리기 쉬운 함정과 오답을 색으로 짚어 주는 어법 끝 정리',
      core_point: '헷갈리는 두 개념을 2단으로 나눠 대조하는 오답 정리'
    },
    cram: {
      cheat: '공식·예외·OX를 10초에 훑는 2쪽 초압축 치트시트',
      core_point: '핵심만 2단으로 나눠 시험 직전 빠르게 되짚는 요약'
    },
    review: {
      cornell: '키워드 큐로 질문하며 되짚는 코넬 복습 노트',
      goodnote: '부담 없이 자유롭게 다시 정리하는 모눈종이 노트'
    },
    tablet: {
      goodnote: '태블릿 펜으로 자유롭게 필기하기 좋은 5mm 모눈종이',
      flowchart: '화살표 노드를 손으로 그리며 따라가는 필기 도식'
    }
  };
  function purposeInfo(key) {
    var k = String(key == null ? '' : key).trim().toLowerCase();
    for (var i = 0; i < DESIGN_PURPOSES.length; i++) if (DESIGN_PURPOSES[i].key === k) return DESIGN_PURPOSES[i];
    return DESIGN_PURPOSES[0];
  }
  function normalizePurpose(key) { return purposeInfo(key).key; }
  function purposeLabel(key) { return purposeInfo(key).label; }

  /**
   * 입력 개념 글에 어울리는 디자인 TOP 3를 추천한다(순수 함수).
   * @param {string} conceptText 개념 원문
   * @param {Array|Object|number|null} traps 사전 체크 결과(생략 시 TrapCheck로 자동 계산)
   * @param {Object} [ctx] { parts?: number, purpose?: 'auto'|'understand'|'error'|'cram'|'review'|'tablet' }
   * @returns {{design:string,name:string,index:number,circled:string,reason:string,
   *            second:?{design:string,name:string,index:number,circled:string,score:number,reason:string},
   *            top3:Array<{rank:number,design:string,name:string,index:number,circled:string,score:number,base:number,bonus:number,reason:string,purposeTag:string}>,
   *            scores:Object,baseScores:Object,purpose:string,purposeLabel:string,empty:boolean,length:number,partCount:number,trapCount:number,
   *            keywords:string[],signals:Object}}
   */
  function recommendDesign(conceptText, traps, ctx) {
    ctx = ctx || {};
    var purpose = purposeInfo(ctx.purpose);
    var purposeKey = purpose.key;
    var text = String(conceptText == null ? '' : conceptText);
    var len = text.trim().length;
    var ti = trapInfo(traps, text);
    var trapCount = ti.count;
    var kws = keywordHits(text);
    var scores = { goodnote: 0, textbook: 0, cheat: 0, infographic: 0, sage_grammar: 0, core_point: 0, flowchart: 0, cornell: 0 };
    var signals = {
      length: len, partCount: 0, trapCount: trapCount, arrowCount: 0, procStrong: 0, procWeak: 0,
      errCount: 0, cmpCount: 0, formulaCount: 0, reviewCount: 0, listCount: 0
    };

    if (!len) {
      scores.goodnote = 1;
      var emptyReason = '개념을 입력하면 글 특징에 맞춰 추천해 드려요';
      return {
        design: 'goodnote', name: DESIGN_NAMES.goodnote, index: 1, circled: DESIGN_CIRCLED[0],
        reason: emptyReason,
        second: null, scores: scores, baseScores: scores, purpose: purposeKey, purposeLabel: purpose.label,
        top3: [{ rank: 1, design: 'goodnote', name: DESIGN_NAMES.goodnote, index: 1, circled: DESIGN_CIRCLED[0], score: 1, base: 1, bonus: 0, reason: emptyReason, purposeTag: '' }],
        empty: true, length: 0, partCount: 0, trapCount: 0, keywords: [], signals: signals
      };
    }

    /* 파트 수: 실제 자동 분할이 일어나는 글이면 splitConcept 결과(count)를 그대로 쓰고,
       분할 전 짧은 글은 눈에 보이는 파트 머리말 기준(designPartCount)을 쓴다. → 배너 파트 수와 항상 일치 */
    var ctxPartsD = (typeof ctx.parts === 'number' && isFinite(ctx.parts) && ctx.parts >= 1) ? Math.floor(ctx.parts) : null;
    var spInfoD = splitInfoFromOps(text);
    var partCount = (ctxPartsD != null) ? ctxPartsD : (spInfoD && spInfoD.split ? spInfoD.count : designPartCount(text, len));
    var sf = structureStats(text);
    var listCount = sf.listCount;
    var arrowCount = countMatches(PROC_ARROW_RE, text);
    var procStrong = countMatches(PROC_STRONG_RE, text);
    var procWeak = countMatches(PROC_WEAK_RE, text);
    var procCore = arrowCount + procStrong;
    var procCount = procCore + procWeak;
    var procSpecial = PROC_SPECIAL_RE.test(text);
    var errCount = countMatches(ERR_TERM_RE, text);
    var cmpCount = countMatches(CMP_TERM_RE, text);
    var cmpSpecial = CMP_SPECIAL_RE.test(text);
    var formulaCount = countMatches(FORMULA_TERM_RE, text);
    var reviewCount = countMatches(REVIEW_TERM_RE, text);
    signals = {
      length: len, partCount: partCount, trapCount: trapCount, arrowCount: arrowCount,
      procStrong: procStrong, procWeak: procWeak, errCount: errCount, cmpCount: cmpCount,
      formulaCount: formulaCount, reviewCount: reviewCount, listCount: listCount
    };

    /* ① 플로우차트 손필기 — 절차·판별 순서 표현(보조 표현은 화살표·강한 표현이 있을 때만 보탬) */
    var fs = 0;
    if (arrowCount >= 2) fs += 4; else if (arrowCount === 1) fs += 2;
    if (procStrong >= 3) fs += 4; else if (procStrong >= 1) fs += 2;
    if (procCore >= 1) {
      if (procWeak >= 4) fs += 2; else if (procWeak >= 1) fs += 1;
      if (procSpecial && procCore + procWeak >= 2) fs += 1;
    }
    scores.flowchart = fs;

    /* ② 세이지 어법 끝 정리 — 함정 >= 3곳 또는 오류·예외·어법 중심 */
    var sg = 0;
    if (trapCount >= 5) sg += 6; else if (trapCount >= 3) sg += 5; else if (trapCount >= 2) sg += 2; else if (trapCount >= 1) sg += 1;
    if (errCount >= 4) sg += 4; else if (errCount >= 2) sg += 3; else if (errCount >= 1) sg += 1;
    if (trapCount >= 3 && errCount >= 1) sg += 1;
    scores.sage_grammar = sg;

    /* ③ CORE POINT 2단 — 비교·대조 강함 */
    var cp = 0;
    if (cmpCount >= 5) cp += 6; else if (cmpCount >= 3) cp += 5; else if (cmpCount >= 2) cp += 3; else if (cmpCount >= 1) cp += 1;
    if (cmpSpecial && cmpCount >= 1) cp += 1;
    scores.core_point = cp;

    /* ④ 깔끔 교과서 요약 — 장문(>= 1800자) 또는 4파트 이상 종합 정리 */
    var tb = 0;
    if (len >= 2500) tb += 8; else if (len >= 1800) tb += 6;
    if (partCount >= 4) tb += 5; else if (partCount === 3 && len >= 1800) tb += 1;
    if (len >= 1800 && listCount >= 8) tb += 1;
    scores.textbook = tb;

    /* ⑤ 딥그린 인포그래픽 — 중~장문(>= 1100자) + 파트 3개 이상 + 구조 목록 많음 */
    var ig = 0;
    if (len >= 1100 && partCount >= 3) {
      ig += 5;
      if (len >= 1800) ig += 2; else if (len >= 1400) ig += 1;
      if (listCount >= 8) ig += 4; else if (listCount >= 4) ig += 3; else if (listCount >= 1) ig += 1;
      if (listCount >= 4) ig += 1;
    }
    scores.infographic = ig;

    /* ⑥ 시험 직전 치트시트 — 초단문(<= 420자) 압축 공식·암기 위주 (함정 <= 2) */
    var ch = 0;
    if (len <= 420 && trapCount <= 2 && formulaCount >= 1) {
      ch += 4;
      if (formulaCount >= 3) ch += 5; else ch += 3;
      if (len <= 250) ch += 1;
    }
    scores.cheat = ch;

    /* ⑦ 코넬 복습 노트 — 복습·질문·암기형 표현 + 적정 길이(420~1400자) */
    var co = 0;
    if (len >= 420 && len <= 1400 && reviewCount >= 2) {
      co += reviewCount >= 4 ? 5 : 4;
      if (/[?？]/.test(text) || /(?:^|\n)\s*Q[.:]/i.test(text)) co += 1;
    }
    scores.cornell = co;

    /* ⑧ 굿노트 모눈종이 — 기본/그 외 (짧은 필기 포함) */
    var gn = 2;
    if (len < 420) gn += 1;
    if (len < 100) gn += 1;
    scores.goodnote = gn;

    /* 글 분석 점수 + 공부 목적 보너스 = 최종 점수 (auto는 보너스 0 → 기존과 동일) */
    var baseScores = {};
    var total = {};
    var bonus = {};
    var pw = purpose.weights || {};
    for (var bi = 0; bi < DESIGN_ORDER.length; bi++) {
      var bk = DESIGN_ORDER[bi];
      baseScores[bk] = scores[bk];
      bonus[bk] = pw[bk] || 0;
      total[bk] = scores[bk] + bonus[bk];
    }
    /* 정렬: 최종 점수 ↓ → 목적 보너스 ↓ → DESIGN_TIE_PRIORITY 순 (auto는 보너스가 0이라 기존 동점 규칙 그대로) */
    var order = DESIGN_ORDER.slice().sort(function (a, b) {
      if (total[b] !== total[a]) return total[b] - total[a];
      if (bonus[b] !== bonus[a]) return bonus[b] - bonus[a];
      return DESIGN_TIE_PRIORITY.indexOf(a) - DESIGN_TIE_PRIORITY.indexOf(b);
    });
    var best = order[0], secondKey = order[1];
    var secondScore = total[secondKey];

    var procSample = distinctMatches(PROC_ARROW_RE, text, 1)
      .concat(distinctMatches(PROC_STRONG_RE, text, 2), distinctMatches(PROC_WEAK_RE, text, 1))
      .filter(function (v, idx, arr) { return arr.indexOf(v) === idx; }).slice(0, 3).join(' · ');
    var errSample = distinctMatches(ERR_TERM_RE, text, 3).map(function (s) { return s.toLowerCase(); }).join('/');
    var cmpSample = distinctMatches(CMP_TERM_RE, text, 3).join('/');
    var reviewSample = distinctMatches(REVIEW_TERM_RE, text, 3).join('/');

    var reasons = {};
    reasons.flowchart = '절차·판별 표현 ' + procCount + '개' + (procSample ? '(' + procSample + ')' : '') +
      ' → 순서대로 따라가는 플로우차트 손필기가 잘 맞아요';
    reasons.sage_grammar = (trapCount >= 1 ? '사전 체크 함정 ' + trapCount + '곳' : '어법 포인트 ' + errCount + '개') +
      (errSample ? ' · ' + errSample : '') + ' → 오답 강조가 강한 세이지 어법 끝 정리가 잘 맞아요';
    reasons.core_point = '비교·대조 표현 ' + cmpCount + '개' + (cmpSample ? '(' + cmpSample + ')' : '') +
      ' → 2단으로 나눠 비교하는 CORE POINT가 잘 맞아요';
    reasons.textbook = '장문 ' + len.toLocaleString() + '자' + (partCount >= 4 ? ' · ' + partCount + '파트' : '') +
      ' 종합 정리 → 차분한 깔끔 교과서 요약이 잘 맞아요';
    reasons.infographic = len.toLocaleString() + '자 · ' + partCount + '파트 · 목록/항목 ' + listCount +
      '개 → 한눈에 들어오는 딥그린 인포그래픽이 잘 맞아요';
    reasons.cheat = '짧고 압축된 ' + len.toLocaleString() + '자 · 공식·암기 표현 ' + formulaCount +
      '개 → 시험 직전 치트시트가 딱이에요';
    reasons.cornell = len.toLocaleString() + '자 · 복습·핵심 표현 ' + reviewCount + '개' +
      (reviewSample ? '(' + reviewSample + ')' : '') + ' → 키워드 큐로 되짚는 코넬 복습 노트가 잘 맞아요';
    reasons.goodnote = len <= 420
      ? '짧은 필기 ' + len.toLocaleString() + '자 — 부담 없이 자유롭게 정리하는 굿노트 모눈종이가 잘 맞아요'
      : len.toLocaleString() + '자 개념 — 뚜렷한 절차·비교·함정 신호가 적어 자유로운 굿노트 모눈종이가 잘 맞아요';

    /* 순위별 이유 1줄 — 목적 가중이 붙은 디자인은 목적을 앞세워 설명하고, 근거가 약한 2·3위는 솔직하게 적는다 */
    function reasonFor(key, rank) {
      var b = bonus[key], base = baseScores[key];
      if (purposeKey !== 'auto' && b > 0) {
        var pr = (DESIGN_PURPOSE_REASONS[purposeKey] && DESIGN_PURPOSE_REASONS[purposeKey][key]) || reasons[key];
        return purpose.label + ' 목적 +' + b + ' · ' + pr;
      }
      if (rank === 1 || base >= 3) return reasons[key];
      if (base <= 0) return DESIGN_NAMES[key] + ' 쪽을 밀어 주는 글 특징 신호가 거의 없어요 (글 분석 0점)';
      return DESIGN_NAMES[key] + ' 글 특징 보조 신호만 약하게 있어요 (글 분석 ' + base + '점)';
    }
    var top3 = order.slice(0, 3).map(function (key, idx) {
      var dIdx = DESIGN_ORDER.indexOf(key);
      return {
        rank: idx + 1, design: key, name: DESIGN_NAMES[key], index: dIdx + 1, circled: DESIGN_CIRCLED[dIdx],
        score: total[key], base: baseScores[key], bonus: bonus[key],
        reason: reasonFor(key, idx + 1),
        purposeTag: bonus[key] > 0 ? ('+' + bonus[key] + ' ' + purpose.label) : ''
      };
    });

    var bestIdx = DESIGN_ORDER.indexOf(best);
    var second = null;
    if (secondKey && secondScore >= 3) {
      var sIdx = DESIGN_ORDER.indexOf(secondKey);
      second = {
        design: secondKey, name: DESIGN_NAMES[secondKey], index: sIdx + 1,
        circled: DESIGN_CIRCLED[sIdx], score: secondScore, reason: reasonFor(secondKey, 2)
      };
    }
    return {
      design: best, name: DESIGN_NAMES[best], index: bestIdx + 1, circled: DESIGN_CIRCLED[bestIdx],
      reason: top3[0].reason, second: second, top3: top3,
      scores: total, baseScores: baseScores, purpose: purposeKey, purposeLabel: purpose.label, empty: false,
      length: len, partCount: partCount, trapCount: trapCount, keywords: kws.slice(), signals: signals
    };
  }

  /* ---------- AI 답변 끊김(절단) 진단 ---------- */
  function stripFencesLite(raw) {
    var t = String(raw == null ? '' : raw).replace(/^\uFEFF/, '').trim();
    t = t.replace(/```[a-zA-Z0-9_-]*\s*/g, '').replace(/```/g, '');
    t = t.replace(/'''[a-zA-Z0-9_-]*\s*/g, '');
    return t.trim();
  }

  /* 문자열 밖의 중괄호/대괄호 깊이를 센다. 문자열이 안 닫혔으면 inString: true */
  function scanDepth(text) {
    var t = String(text || '');
    var depth = 0, inStr = false, escp = false, i;
    for (i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (inStr) {
        if (escp) escp = false;
        else if (ch === '\\') escp = true;
        else if (ch === '"' || ch === '\u201D' || ch === '\u201C') {
          /* 스마트따옴표는 닫는 위치가 맞을 때만 문자열을 끝낸다 */
          if (ch === '"') inStr = false;
          else if (/^\s*[,:}\]]/.test(t.slice(i + 1)) || i === t.length - 1) inStr = false;
        }
        continue;
      }
      if (ch === '"' || ch === '\u201C' || ch === '\u201D') { inStr = true; continue; }
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') depth--;
    }
    return { depth: depth, inString: inStr };
  }

  function looksTruncated(raw, errMessage) {
    var t = stripFencesLite(raw);
    if (t.indexOf('{') < 0) return false;
    var sc = scanDepth(t);
    if (sc.depth > 0 || sc.inString) return true;
    var msg = String(errMessage || '');
    var m = /position (\d+)/.exec(msg);
    if (m && t.length && parseInt(m[1], 10) >= t.length - 2) return true;
    if (/Unterminated string|Unexpected end|end of JSON|Expected ',' or '}' after property value|Expected double-quoted property name/i.test(msg)) {
      if (!m) return true;
      if (parseInt(m[1], 10) > t.length * 0.8) return true;
    }
    return false;
  }

  function diagnoseJson(raw, errMessage) {
    var t = stripFencesLite(raw);
    var msg = String(errMessage || '');
    if (!t) {
      return { truncated: false, kind: 'empty', title: '붙여넣은 내용이 비어 있어요', message: 'AI가 답한 JSON을 복사해서 붙여넣어 주세요.', tip: '' };
    }
    if (t.indexOf('{') < 0) {
      return {
        truncated: false, kind: 'no_json', title: 'JSON이 없어 보여요',
        message: 'AI가 JSON 대신 설명만 답한 것 같아요.',
        tip: 'AI에게 “설명 없이 ```json 코드블록 안에 JSON 객체 하나만 다시 출력해 줘”라고 부탁해 보세요.'
      };
    }
    if (looksTruncated(t, msg)) {
      return {
        truncated: true, kind: 'truncated', title: '✂️ AI 답변이 중간에 끊긴 것 같아요',
        message: '중괄호가 닫히지 않았어요 — AI 답변이 중간에 끊긴 것 같아요! 아래 “이어 쓰기” 버튼으로 끊긴 지점부터 이어서 받아 보세요.',
        tip: '“이어서 써 줘” 프롬프트를 복사해 같은 AI 채팅에 붙여넣으면 돼요.'
      };
    }
    return {
      truncated: false, kind: 'syntax', title: '⚠ JSON을 읽지 못했어요',
      message: msg || 'JSON 형식을 읽지 못했어요',
      tip: '```json 코드블록과 앞뒤 설명은 자동으로 지워요. AI 답변은 코드박스 오른쪽 위 복사 버튼으로 복사해 오세요. 그래도 안 되면 AI에게 “설명 없이 ```json 코드블록 안에 JSON 객체 하나만 다시 출력해 줘”라고 부탁해 보세요.'
    };
  }

  /* 마지막 120자 정도를 붙여 “끊긴 지점부터 이어서” 요청 프롬프트를 만든다 */
  function buildContinuePrompt(partialText) {
    var t = String(partialText == null ? '' : partialText).replace(/\s+$/, '');
    /* 끝에 남은 코드펜스 조각은 제거 */
    t = t.replace(/```[a-zA-Z0-9_-]*\s*$/, '').replace(/\s+$/, '');
    var tail = t.slice(-120);
    return [
      '[이어 쓰기 요청]',
      '아래는 네가 직전에 출력하다가 중간에 끊긴 JSON의 마지막 부분이다:',
      '<<<끊긴곳',
      tail,
      '끊긴곳>>>',
      '위 JSON이 중간에 끊겼습니다. 끊긴 지점부터 끝까지 이어서 출력하되, 복사 버튼이 생기도록 반드시 ```json 으로 시작해 ``` 로 끝나는 코드블록 하나 안에 이어지는 JSON만 출력하세요. 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요.',
      '이미 출력한 부분은 반복하지 말고, 위 마지막 글자 바로 다음부터 JSON만 계속 써 주세요. 코드블록을 열 때는 ```json 으로 시작하고, 끝나면 ``` 로 닫아 주세요.'
    ].join('\n');
  }

  var api = {
    AI_TARGETS: AI_TARGETS, AI_LABELS: AI_LABELS, KEYWORDS: KEYWORDS,
    LONG_CHARS: LONG_CHARS, HEAVY_TRAPS: HEAVY_TRAPS,
    ONESHOT_DESIGN_TAGS: ONESHOT_DESIGN_TAGS,
    DESIGN_ORDER: DESIGN_ORDER, DESIGN_NAMES: DESIGN_NAMES, DESIGN_CIRCLED: DESIGN_CIRCLED,
    DESIGN_PURPOSES: DESIGN_PURPOSES, DESIGN_PURPOSE_REASONS: DESIGN_PURPOSE_REASONS,
    purposeInfo: purposeInfo, normalizePurpose: normalizePurpose, purposeLabel: purposeLabel,
    recommendAI: recommendAI, recommendCombo: recommendCombo, recommendDesign: recommendDesign,
    structureStats: structureStats, engLetterRatio: engLetterRatio,
    aiTargetUrl: aiTargetUrl, aiLabel: aiLabel, normAi: normAi,
    buildContinuePrompt: buildContinuePrompt,
    diagnoseJson: diagnoseJson, looksTruncated: looksTruncated, scanDepth: scanDepth
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AIRecommend = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
