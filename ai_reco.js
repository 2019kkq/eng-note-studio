/* ============================================================
   ai_reco.js — 입력 글 실시간 분석 → 추천 AI 안내 · 끊김 진단 (순수 JS · AI 비용 0원)
   · window.AIRecommend.recommendAI(step, conceptText, traps, ctx)
       step: 'review1' | 'generate' | 'review2' | 'oneshot'
       → { primary:'claude'|'chatgpt', label, reason, tip, length, sentences, paragraphs,
            trapCount, trapCategories, keywords, long, parts, step }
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

  /**
   * 입력 글 + 단계를 분석해 추천 AI와 이유를 돌려주는 순수 함수.
   * @param {string} step 'review1' | 'generate' | 'review2' | 'oneshot'
   * @param {string} conceptText 개념 원문
   * @param {Array|Object|number|null} traps 0원 사전 체크 결과(생략 시 TrapCheck로 자동 계산)
   * @param {Object} [ctx] { skippedReview1?: boolean }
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
    var parts = len > PART_CHARS ? Math.max(2, Math.ceil(len / PART_CHARS)) : 1;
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
      /* 원샷: 1차 검토 + 노트 + 2차 검토를 한 JSON으로 → 기본 ChatGPT */
      out.primary = 'chatgpt'; out.label = 'ChatGPT';
      out.reason = '1차 검토·노트·2차 검토를 한 번에 받는 긴 JSON이라 안 끊기고 무료 횟수가 넉넉한 ChatGPT가 유리해요.';
      if (trapCount >= 1 || long) {
        out.tip = (trapCount >= 1 ? '함정 ' + trapCount + '곳' : '') + (trapCount >= 1 && long ? ' · ' : '') + (long ? len.toLocaleString() + '자' : '') +
          (trapCount >= 1 || long ? ' — ' : '') + '더 정확하게 하려면 “🪜 단계별로 하기”에서 1차 검토를 Claude로 먼저 거쳐 보세요.';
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
        '로 길어 표·OX 구조가 많은 JSON을 안 끊기고 무료 횟수도 넉넉한 ChatGPT가 유리해요.';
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
    var review = recommendAI('review1', conceptText, traps, ctx);
    var generate = recommendAI('generate', conceptText, traps, { skippedReview1: true });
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
    recommendAI: recommendAI, recommendCombo: recommendCombo,
    aiTargetUrl: aiTargetUrl, aiLabel: aiLabel, normAi: normAi,
    buildContinuePrompt: buildContinuePrompt,
    diagnoseJson: diagnoseJson, looksTruncated: looksTruncated, scanDepth: scanDepth
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AIRecommend = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
