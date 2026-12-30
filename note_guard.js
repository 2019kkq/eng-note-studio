/* ============================================================
   note_guard.js — 완성 노트 자동 검수기 (Final Quality Guard · AI 비용 0 · 순수 JS)
   노트가 완성되는 순간 브라우저 안에서 안전하게 자동 정리하고, 놓치기 쉬운 오류를
   보수적인 규칙으로 점검해 경고 + 원클릭 보완 안내를 돌려준다.
   · NoteGuard.guard(note, opts) →
       { note(정리된 새 노트), fixes[](자동 정리 기록), warnings[](확인 필요), tips[](인쇄 팁),
         counts:{ fixed, warnings, tips }, ok(warnings 0) }
   · NoteGuard.cleanText(text) → { text, fixes[] } — 텍스트 1개 안전 정리(단위 테스트용)
   · NoteGuard.normalizeOxAnswer(value) — OX 정답 표기 정규화 ('o'·'○' → 'O', 'x'·'×' → 'X')
   · NoteGuard.applySupplement(note, kind) — '한 줄 보완 추가' (final.checklist에 안전하게 한 줄 추가)
   네트워크 호출 없음. 브라우저(window.NoteGuard)와 node(module.exports) 둘 다에서 동작한다.
   ============================================================ */
(function (root) {
  'use strict';

  function trapApi() {
    if (root && root.TrapCheck && typeof root.TrapCheck.checkConcept === 'function') return root.TrapCheck;
    if (typeof require === 'function') {
      try { var t = require('./trap_check.js'); if (t && typeof t.checkConcept === 'function') return t; } catch (e) {}
    }
    return null;
  }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function str(v) { return v == null ? '' : String(v); }
  function snip(s, n) {
    var t = str(s).replace(/\s+/g, ' ').trim();
    n = n || 48;
    return t.length > n ? t.slice(0, n) + '…' : t;
  }
  function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  /* ============================================================
     ① 안전 정리 — 임시 메모·짝 안 맞는 기호·공백·구두점
     ============================================================ */
  /* AI가 흘린 괄호형 임시 작업 메모. 정상 문법 설명 괄호(예: …)·(생략 가능)·(in that 제외)는 건드리지 않는다. */
  var META_ACTION_RE = /(?:삭제|제거|지움|지우기|수정|정정|교정|바꿈|고침)\s*(?:함|됨|완료)?\s*[.!]?$/;
  var META_EXACT_RE = /^(?:수정|수정함|수정\s*완료|삭제|삭제함|제거|제거함|교정|정정|완료|ai\s*수정|오탈자\s*수정|오타\s*수정|맞춤법\s*수정|표기\s*수정|문장\s*수정|원문\s*수정|임시\s*메모|작업\s*메모|검토\s*메모)$/i;
  var META_HINT_RE = /(불필요|오탈자|오타|맞춤법|표기|원문|임시|작업|검토\s*메모|메모|중복|잘못된|틀린|여분|남은|끝의|끝에|앞의|뒤의|여기|해당\s*부분|이\s*부분|\bAI\b)/i;
  var META_EXCL_RE = /(예시?|예\s*:|생략|제외|가능|불가|뜻|의미|참고|필수|금지|아님|아니라|대신|처럼|경우|때|자리|또는|비교|구분|차이|규칙|공식|문법|어법|동사|명사|형용사|부사|접속사|전치사|관계사|원형|시제|수동|능동)/;
  var PAREN_RE = /\(([^()\n]{1,40})\)/g;

  function isMetaMemo(inner) {
    var t = String(inner || '').trim();
    if (!t || t.length > 24) return false;
    if (META_EXCL_RE.test(t)) return false;
    if (META_EXACT_RE.test(t)) return true;
    if (!META_ACTION_RE.test(t)) return false;
    if (META_HINT_RE.test(t)) return true;
    return t.length <= 8;
  }
  function removeMetaMemos(text, fixes) {
    return text.replace(PAREN_RE, function (m, inner) {
      if (!isMetaMemo(inner)) return m;
      fixes.push({ kind: 'meta_memo', before: m, after: '', reason: 'AI 임시 메모 제거' });
      return '';
    });
  }

  /* 짝이 안 맞는 강조 기호(++·**·~~·==·`)는 그 기호만 지워 글자를 보존한다. 짝이 맞으면 그대로 둔다. */
  var MARKERS = ['++', '**', '~~', '==', '`'];
  function fixMarkers(text, fixes) {
    MARKERS.forEach(function (tok) {
      var idx = [], i = text.indexOf(tok);
      while (i >= 0) { idx.push(i); i = text.indexOf(tok, i + tok.length); }
      if (!idx.length || idx.length % 2 === 0) return;
      var pos = idx[idx.length - 1];
      var before = text;
      text = text.slice(0, pos) + text.slice(pos + tok.length);
      fixes.push({ kind: 'unpaired_marker', before: snip(before), after: snip(text), reason: '짝 안 맞는 ' + tok + ' 기호 제거' });
    });
    /* '!!'는 여는 쪽이 짝 없이 남았을 때만 지운다 — "wow!!" 같은 보통 감탄부호는 보존 */
    var ex = [], j = text.indexOf('!!');
    while (j >= 0) { ex.push(j); j = text.indexOf('!!', j + 2); }
    if (ex.length % 2 === 1) {
      for (var k = 0; k < ex.length; k++) {
        var p = ex[k], prev = p === 0 ? '' : text.charAt(p - 1), next = text.charAt(p + 2);
        if ((p === 0 || /[\s(\[]/.test(prev)) && next && !/\s/.test(next)) {
          var before2 = text;
          text = text.slice(0, p) + text.slice(p + 2);
          fixes.push({ kind: 'unpaired_marker', before: snip(before2), after: snip(text), reason: '짝 안 맞는 !! 기호 제거' });
          break;
        }
      }
    }
    return text;
  }

  function cleanSpace(text, fixes) {
    var t = text;
    t = t.replace(/[ \t\u00a0]{2,}/g, ' ');
    t = t.replace(/[ \t]+(\r?\n)/g, '$1');
    t = t.replace(/^[ \t]+|[ \t]+$/g, '');
    /* 구두점 앞 불필요한 공백: "did I realize ." → "did I realize." (쌍점 ':' 앞 공백은 한국어 표기 관례이므로 건드리지 않는다) */
    t = t.replace(/([^\s])\s+([.,!?;])(?=\s|$|\n|[)\]}"”’])/g, '$1$2');
    if (t !== text) fixes.push({ kind: 'space', before: snip(text), after: snip(t), reason: '불필요한 공백·구두점 앞 공백 정리' });
    return t;
  }

  /** 텍스트 1개를 안전하게 정리한다(순수 함수). */
  function cleanText(input) {
    var raw = str(input);
    var fixes = [];
    if (!raw) return { text: raw, fixes: fixes };
    var t = raw.replace(/\r\n?/g, '\n');
    t = removeMetaMemos(t, fixes);
    t = fixMarkers(t, fixes);
    t = cleanSpace(t, fixes);
    if (t !== raw && !fixes.length) fixes.push({ kind: 'space', before: snip(raw), after: snip(t), reason: '줄바꿈·공백 정리' });
    return { text: t, fixes: fixes };
  }

  /* 노트 문자열 필드 순회 — 구조/스타일 키는 건드리지 않는다(answer는 ③에서 정규화) */
  var SKIP_KEYS = { type: 1, tone: 1, accent: 1, badge: 1, id: 1, version: 1, answer: 1 };
  function cleanField(value, path, fixes) {
    var res = cleanText(value);
    if (res.text !== value) {
      res.fixes.forEach(function (f) {
        fixes.push({ kind: f.kind, path: path, before: f.before, after: f.after, reason: f.reason });
      });
      return res.text;
    }
    return value;
  }
  function walkClean(node, path, fixes) {
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        var ip = path + '[' + i + ']';
        if (typeof node[i] === 'string') node[i] = cleanField(node[i], ip, fixes);
        else if (node[i] && typeof node[i] === 'object') walkClean(node[i], ip, fixes);
      }
      return node;
    }
    if (isPlainObject(node)) {
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (SKIP_KEYS[key]) continue;
        var p = path ? path + '.' + key : key;
        var v = node[key];
        if (typeof v === 'string') node[key] = cleanField(v, p, fixes);
        else if (v && typeof v === 'object') walkClean(v, p, fixes);
      }
    }
    return node;
  }

  /* ============================================================
     ② 구조 정리 — 빈 항목 제거 · OX 정답 정규화
     ============================================================ */
  function normalizeOxAnswer(v) {
    var t = str(v).trim();
    if (!t) return '';
    var up = t.toUpperCase();
    if (up === 'O' || t === '○' || t === '◯' || t === '⭕' || t === 'ㅇ') return 'O';
    if (up === 'X' || t === '×' || t === '✕' || t === '✗' || t === '✖') return 'X';
    return t;
  }
  function cardHasContent(c) {
    if (!c || typeof c !== 'object') return false;
    return !!(str(c.title).trim() || str(c.head).trim() || str(c.sub).trim() || str(c.ex).trim() || str(c.warn).trim()
      || (c.lines || []).some(function (l) { return str(l).trim(); })
      || (c.small || []).some(function (l) { return str(l).trim(); }));
  }
  function blockHasContent(b) {
    if (!b || typeof b !== 'object') return false;
    switch (b.type) {
      case 'formula': return !!(str(b.formula).trim() || str(b.title).trim());
      case 'bullets': return (b.items || []).some(function (it) { return it && (str(it.text).trim() || str(it.sub).trim()); });
      case 'cards': return (b.cards || []).some(cardHasContent);
      case 'table': return (b.rows || []).length > 0 || (b.headers || []).some(function (h) { return str(h).trim(); });
      case 'flow': return (b.steps || []).some(function (s) { return str(s).trim(); });
      case 'transform': return !!(str(b.from).trim() || str(b.to).trim());
      case 'example': return (b.items || []).some(function (it) { return it && (str(it.en).trim() || str(it.sub).trim()); });
      case 'tree': return !!(str(b.question).trim() || (b.branches || []).some(function (br) { return br && (str(br.head).trim() || (br.items || []).some(function (it) { return it && (str(it.cond).trim() || str(it.result).trim()); })); }));
      case 'check': return (b.items || []).some(function (it) { return it && (str(it.q).trim() || str(it.a).trim()); });
      case 'callout': return !!(str(b.text).trim() || str(b.label).trim());
      default: return !!(str(b.text).trim() || str(b.title).trim());
    }
  }
  function structuralClean(out, fixes) {
    var f = out.final;
    if (isPlainObject(f)) {
      if (Array.isArray(f.ox)) {
        var keepOx = [];
        f.ox.forEach(function (o, i) {
          if (!o || typeof o !== 'object' || !str(o.statement).trim()) {
            fixes.push({ kind: 'empty_item', path: 'final.ox[' + i + ']', before: snip(o && o.statement) || '(빈 문항)', after: '제거', reason: '빈 OX 문항 제거' });
          } else keepOx.push(o);
        });
        f.ox = keepOx;
        f.ox.forEach(function (o, i) {
          var raw = str(o.answer).trim();
          var n = normalizeOxAnswer(raw);
          if (n !== raw) {
            o.answer = n;
            fixes.push({ kind: 'ox_answer', path: 'final.ox[' + i + '].answer', before: raw || '(빈 값)', after: n || '(빈 값)', reason: 'OX 정답 표기 정규화' });
          }
        });
      }
      if (Array.isArray(f.checklist)) {
        var keepC = [];
        f.checklist.forEach(function (c, i) {
          if (!str(c).trim()) fixes.push({ kind: 'empty_item', path: 'final.checklist[' + i + ']', before: '(빈 항목)', after: '제거', reason: '빈 체크리스트 항목 제거' });
          else keepC.push(c);
        });
        f.checklist = keepC;
      }
      if (Array.isArray(f.cheatRows)) {
        var keepR = [];
        f.cheatRows.forEach(function (r, i) {
          if (!r || (!str(r.key).trim() && !str(r.value).trim())) fixes.push({ kind: 'empty_item', path: 'final.cheatRows[' + i + ']', before: '(빈 줄)', after: '제거', reason: '빈 치트시트 줄 제거' });
          else keepR.push(r);
        });
        f.cheatRows = keepR;
      }
    }
    if (Array.isArray(out.corrections)) {
      out.corrections = out.corrections.filter(function (c) { return c && (str(c.label).trim() || str(c.sub).trim()); });
    }
    if (Array.isArray(out.sections)) {
      var keepS = [];
      out.sections.forEach(function (sec, si) {
        if (!sec || typeof sec !== 'object') return;
        if (Array.isArray(sec.blocks)) {
          var keepB = [];
          sec.blocks.forEach(function (b, bi) {
            var bp = 'sections[' + si + '].blocks[' + bi + ']';
            if (!b || typeof b !== 'object') {
              fixes.push({ kind: 'empty_block', path: bp, before: '(빈 블록)', after: '제거', reason: '빈 블록 제거' });
              return;
            }
            if (b.type === 'bullets' && Array.isArray(b.items)) {
              var kb = [];
              b.items.forEach(function (it, ii) {
                if (!it || (!str(it.text).trim() && !str(it.sub).trim())) fixes.push({ kind: 'empty_item', path: bp + '.items[' + ii + ']', before: '(빈 항목)', after: '제거', reason: '빈 글머리 항목 제거' });
                else kb.push(it);
              });
              b.items = kb;
            }
            if (b.type === 'cards' && Array.isArray(b.cards)) {
              var kc = [];
              b.cards.forEach(function (c, ci) {
                if (!cardHasContent(c)) fixes.push({ kind: 'empty_item', path: bp + '.cards[' + ci + ']', before: '(빈 카드)', after: '제거', reason: '빈 카드 제거' });
                else kc.push(c);
              });
              b.cards = kc;
            }
            if (b.type === 'example' && Array.isArray(b.items)) {
              var ke = [];
              b.items.forEach(function (it, ii) {
                if (!it || (!str(it.en).trim() && !str(it.sub).trim())) fixes.push({ kind: 'empty_item', path: bp + '.items[' + ii + ']', before: '(빈 예문)', after: '제거', reason: '빈 예문 항목 제거' });
                else ke.push(it);
              });
              b.items = ke;
            }
            if (b.type === 'check' && Array.isArray(b.items)) {
              var kk = [];
              b.items.forEach(function (it, ii) {
                if (!it || (!str(it.q).trim() && !str(it.a).trim())) fixes.push({ kind: 'empty_item', path: bp + '.items[' + ii + ']', before: '(빈 문답)', after: '제거', reason: '빈 스스로 확인 문답 제거' });
                else kk.push(it);
              });
              b.items = kk;
            }
            if (!blockHasContent(b)) {
              fixes.push({ kind: 'empty_block', path: bp, before: snip(b.title || b.type) || '(빈 블록)', after: '제거', reason: '빈 블록 제거' });
              return;
            }
            keepB.push(b);
          });
          sec.blocks = keepB;
        }
        if (!Array.isArray(sec.blocks) || !sec.blocks.length) {
          fixes.push({ kind: 'empty_section', path: 'sections[' + si + ']', before: snip(sec.title || sec.badge) || '(빈 섹션)', after: '제거', reason: '빈 섹션 제거' });
          return;
        }
        keepS.push(sec);
      });
      out.sections = keepS;
    }
  }

  /* ============================================================
     ③ 경고 — 예외 병기 누락 · OX 무결성 · 잔존 함정 · 자리표시자 · 빈칸 · 괄호/따옴표
     ============================================================ */
  var FIELD_LABELS = {
    title: '제목', subtitle: '부제목', tagline: '한 줄 소개', unit: '단원', subject: '과목', grade: '학년', source: '출처',
    formula: '공식', formulaNote: '공식 메모', text: '내용', sub: '부가 설명', head: '제목', lines: '줄', small: '작은 글씨',
    ex: '예문', warn: '주의', foot: '하단 팁', lead: '안내', steps: '단계', from: '원문', to: '교정 문장', fromNote: '메모',
    toNote: '메모', en: '예문', tag: '태그', q: '질문', a: '정답', cond: '조건', result: '결과', question: '질문', label: '라벨',
    statement: '문항', explain: '해설', value: '값', checklist: '체크리스트', cheatRows: '치트시트', ox: 'OX', oxTitle: 'OX 제목', rows: '표 칸', items: '항목', headers: '표 머리글',
    checklistTitle: '체크리스트 제목', checklistNote: '체크리스트 메모'
  };
  function fieldLabel(path) {
    var m = /\.([a-zA-Z]+)(?:\[\d+\])*$/.exec(path || '');
    if (!m) return '';
    return FIELD_LABELS[m[1]] || m[1];
  }
  function whereFor(path, note) {
    var p = path || '';
    var m = /^sections\[(\d+)\](?:\.blocks\[(\d+)\])?/.exec(p);
    if (m) {
      var si = +m[1], bi = m[2] != null ? +m[2] : -1;
      var sec = ((note && note.sections) || [])[si] || {};
      var label = str(sec.badge).trim() || ('PART ' + (si + 1));
      var secT = str(sec.title).trim();
      if (bi >= 0) {
        var b = (sec.blocks || [])[bi] || {};
        var bt = str(b.title || b.tag || '').trim();
        var fl = fieldLabel(p);
        return label + (secT ? ' · ' + snip(secT, 18) : '') + ' › ' + (bt ? snip(bt, 26) : ('블록 ' + (bi + 1))) + (fl ? ' — ' + fl : '');
      }
      return label + (secT ? ' · ' + snip(secT, 20) : '');
    }
    var fm = /^final\.ox\[(\d+)\]/.exec(p);
    if (fm) return 'FINAL · OX ' + (+fm[1] + 1) + '번';
    if (/^final\.checklist/.test(p)) return 'FINAL · 핵심 수정 체크리스트';
    if (/^final\.cheatRows/.test(p)) return 'FINAL · 치트시트';
    if (/^final\./.test(p)) return 'FINAL · ' + (fieldLabel(p) || '요약');
    if (/^corrections/.test(p)) return '표지 · 핵심 수정';
    if (/^meta\./.test(p)) return '표지 · ' + (fieldLabel(p) || '정보');
    return fieldLabel(p) || '노트';
  }

  var PREP_THAT_BAN_RE = /전치사\s*(?:뒤|뒤에|뒤에는|다음|앞)?\s*(?:에는|에|에서|의)?\s*(?:\+\s*)?[^.\n]{0,14}?\bthat\b[^.\n]{0,10}?(?:쓸\s*수\s*없|쓰지\s*않|못\s*쓴|불가|불능|X\b|✗|×)/;
  var IN_THAT_RE = /\bin\s*that\b/i;
  var SUGGEST_RULE_RE = /(?:suggest|insist|recommend)[^\n]{0,48}(?:should|동사\s*원형|원형|that\s*절|that\s*\+|\bthat\b|당위)/i;
  var SUGGEST_EX_RE = /암시|시사|직설법|사실/;
  var SUPPLEMENT_LINES = {
    in_that: '전치사 뒤 that 불가 — 단, in that(그 점에서)은 예외',
    suggest: 'suggest·insist·recommend 뒤 that절 (should) + 동사원형 — 암시·시사(직설법) 뜻이면 사실 시제'
  };

  function collectStrings(node, path, out, skip) {
    if (typeof node === 'string') { out.push({ text: node, path: path }); return; }
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) collectStrings(node[i], path + '[' + i + ']', out, skip);
      return;
    }
    if (isPlainObject(node)) {
      Object.keys(node).forEach(function (k) {
        if (skip && skip[k]) return;
        var p = path ? path + '.' + k : k;
        var v = node[k];
        if (typeof v === 'string') out.push({ text: v, path: p });
        else if (v && typeof v === 'object') collectStrings(v, p, out, skip);
      });
    }
  }

  var PLACEHOLDER_RE = /\bTODO\b|\bTBD\b|\bFIXME\b|내용\s*입력|여기에\s*입력|입력\s*필요|placeholder|Lorem\s+ipsum/i;
  var WRONG_MARK_RE = /(?:^|\s)X(?:\s|$|[).,!\]]|$)|✗|×|오답|틀린\s*(?:예|표현|문장)|잘못된\s*(?:예|표현|문장)|!!/;

  /* 사전 체크 잔존 함정 — 정답 예문/교정된 문장만 검사한다. 오답 OX 문항·bad 예시는 제외. */
  function trapCandidates(note) {
    var out = [];
    function add(text, path) {
      var t = str(text).trim();
      if (t.length < 8) return;
      if (WRONG_MARK_RE.test(t)) return;
      out.push({ text: t, path: path, hiddenInExam: /\.a$/.test(path) });
    }
    function walkBlock(b, bp) {
      if (!b || typeof b !== 'object') return;
      switch (b.type) {
        case 'formula': add(b.formula, bp + '.formula'); add(b.formulaNote, bp + '.formulaNote'); break;
        case 'bullets':
          (b.items || []).forEach(function (it, i) {
            if (!it) return;
            if (it.badge && /오답|틀린|잘못|함정/.test(str(it.badge))) return;
            add(it.text, bp + '.items[' + i + '].text'); add(it.sub, bp + '.items[' + i + '].sub');
          });
          break;
        case 'cards':
          (b.cards || []).forEach(function (c, i) {
            if (!c) return;
            var cp = bp + '.cards[' + i + ']';
            add(c.head, cp + '.head'); add(c.sub, cp + '.sub'); add(c.ex, cp + '.ex');
            (c.lines || []).forEach(function (l, li) { add(l, cp + '.lines[' + li + ']'); });
            (c.small || []).forEach(function (l, li) { add(l, cp + '.small[' + li + ']'); });
          });
          break;
        case 'transform': add(b.to, bp + '.to'); break;
        case 'example':
          (b.items || []).forEach(function (it, i) { if (it) add(it.en, bp + '.items[' + i + '].en'); });
          break;
        case 'tree':
          (b.branches || []).forEach(function (br, i) {
            if (!br) return;
            (br.items || []).forEach(function (it, k) { if (it) add(it.ex, bp + '.branches[' + i + '].items[' + k + '].ex'); });
          });
          break;
        case 'check':
          (b.items || []).forEach(function (it, i) { if (it) add(it.a, bp + '.items[' + i + '].a'); });
          break;
        case 'callout': add(b.text, bp + '.text'); break;
        default: break;
      }
    }
    ((note && note.sections) || []).forEach(function (sec, si) {
      ((sec && sec.blocks) || []).forEach(function (b, bi) { walkBlock(b, 'sections[' + si + '].blocks[' + bi + ']'); });
    });
    var f = note && note.final;
    if (isPlainObject(f)) {
      (f.cheatRows || []).forEach(function (r, i) { if (r) add(r.value, 'final.cheatRows[' + i + '].value'); });
    }
    return out;
  }

  function guard(note, opts) {
    opts = opts || {};
    var fixes = [], warnings = [], tips = [];
    if (!note || typeof note !== 'object') {
      return { note: note, fixes: fixes, warnings: warnings, tips: tips, counts: { fixed: 0, warnings: 0, tips: 0 }, ok: true };
    }
    var out = clone(note);
    walkClean(out, '', fixes);
    structuralClean(out, fixes);

    var strings = [];
    collectStrings(out, '', strings, { type: 1, tone: 1, accent: 1, badge: 1, version: 1, answer: 1 });
    var allText = strings.map(function (s) { return s.text; }).join('\n');

    /* ── (1) 예외 병기 누락 ── */
    if (PREP_THAT_BAN_RE.test(allText) && !IN_THAT_RE.test(allText)) {
      warnings.push({
        id: 'w-in-that', kind: 'exception_in_that', severity: 'warn',
        title: '`in that` 예외 병기 누락',
        detail: '전치사 뒤 that 불가 설명이 있는데, 유일한 예외인 \'in that\'(그 점에서) 언급이 없어요.',
        examDetail: '전치사 뒤 that 불가 설명에 in that 예외 병기가 빠졌어요.',
        where: '노트 전체 — FINAL 핵심 수정 체크리스트에 한 줄 추가를 추천해요',
        path: 'final.checklist',
        action: { type: 'add_line', kind: 'in_that', label: '한 줄 보완 추가', line: SUPPLEMENT_LINES.in_that }
      });
    }
    if (SUGGEST_RULE_RE.test(allText) && !SUGGEST_EX_RE.test(allText)) {
      warnings.push({
        id: 'w-suggest-ex', kind: 'exception_suggest', severity: 'warn',
        title: 'suggest 당위성 예외(암시·시사) 누락',
        detail: 'suggest·insist·recommend 뒤 that절 (should) 원형 규칙이 있는데, \'암시·시사\' 뜻이면 직설법(사실 시제)을 쓴다는 예외 언급이 없어요.',
        examDetail: 'suggest·insist·recommend 규칙에 암시·시사(직설법) 예외 언급이 없어요.',
        where: '노트 전체 — FINAL 핵심 수정 체크리스트에 한 줄 추가를 추천해요',
        path: 'final.checklist',
        action: { type: 'add_line', kind: 'suggest', label: '한 줄 보완 추가', line: SUPPLEMENT_LINES.suggest }
      });
    }

    /* ── (2) OX 무결성 ── */
    var ox = (isPlainObject(out.final) && Array.isArray(out.final.ox)) ? out.final.ox : [];
    var seenStmt = {};
    ox.forEach(function (o, i) {
      var raw = str(o.answer).trim(), up = raw.toUpperCase();
      if (up !== 'O' && up !== 'X') {
        warnings.push({
          id: 'w-ox-ans-' + i, kind: 'ox_answer', severity: 'warn',
          title: 'OX ' + (i + 1) + '번 정답이 비어 있거나 알 수 없는 값이에요',
          detail: '정답 칸: "' + (raw || '(비어 있음)') + '" — O 또는 X만 써 주세요.',
          examDetail: 'OX ' + (i + 1) + '번 정답 칸이 비어 있거나 알 수 없는 값이에요.',
          where: 'FINAL · OX ' + (i + 1) + '번', path: 'final.ox[' + i + '].answer'
        });
      }
      if (!str(o.explain).trim()) {
        warnings.push({
          id: 'w-ox-ex-' + i, kind: 'ox_explain', severity: 'warn',
          title: 'OX ' + (i + 1) + '번 해설이 비어 있어요',
          detail: '문항: "' + snip(o.statement, 36) + '" — 왜 O/X인지 해설을 채워 주세요.',
          examDetail: 'OX ' + (i + 1) + '번 해설이 비어 있어요.',
          where: 'FINAL · OX ' + (i + 1) + '번', path: 'final.ox[' + i + '].explain'
        });
      }
      var st = str(o.statement).replace(/\s+/g, ' ').trim().toLowerCase();
      if (st) {
        if (seenStmt[st] !== undefined) {
          warnings.push({
            id: 'w-ox-dup-' + i, kind: 'ox_duplicate', severity: 'warn',
            title: 'OX ' + (seenStmt[st] + 1) + '번과 ' + (i + 1) + '번 문항이 똑같아요',
            detail: '"' + snip(o.statement, 40) + '" — 중복 문항을 다듬어 주세요.',
            examDetail: '"' + snip(o.statement, 40) + '" — 중복 문항을 다듬어 주세요.',
            where: 'FINAL · OX ' + (i + 1) + '번', path: 'final.ox[' + i + '].statement'
          });
        } else seenStmt[st] = i;
      }
    });

    /* ── (3) 사전 체크 잔존 함정 (정답 예문·교정 문장만) ── */
    var T = trapApi();
    if (T && typeof T.checkConcept === 'function') {
      var cands = trapCandidates(out);
      var trapWarn = 0;
      for (var ci = 0; ci < cands.length && trapWarn < 8; ci++) {
        var cand = cands[ci];
        var r = null;
        try { r = T.checkConcept(cand.text); } catch (e) { r = null; }
        var fl = (r && r.findings) || [];
        for (var fi = 0; fi < fl.length && trapWarn < 8; fi++) {
          var fd = fl[fi];
          var base = {
            id: 'w-trap-' + ci + '-' + fi, kind: 'trap_residual', severity: 'warn',
            title: '사전 체크 함정이 남아 있어요 — ' + (fd.category || '어법'),
            detail: '"' + snip(fd.match, 32) + '" · ' + snip(fd.title, 54) + ' → ' + snip(fd.advice, 76),
            where: whereFor(cand.path, out), path: cand.path
          };
          if (cand.hiddenInExam) base.examDetail = '스스로 확인 정답에 사전 체크 함정이 남아 있을 수 있어요 (' + (fd.category || '어법') + ').';
          else base.examDetail = base.detail;
          warnings.push(base);
          trapWarn++;
        }
      }
      if (trapWarn >= 8) {
        warnings.push({
          id: 'w-trap-more', kind: 'trap_residual', severity: 'warn',
          title: '사전 체크 함정이 더 있을 수 있어요',
          detail: '최대 8곳까지 표시했어요. 사전 체크를 한 번 더 돌려 잔여 함정을 확인해 주세요.',
          examDetail: '사전 체크 함정이 더 있을 수 있어요.',
          where: '노트 전체', path: ''
        });
      }
    }

    /* ── (4) 자리표시자 · 빈 표 셀 · 닫히지 않은 괄호/따옴표 ── */
    var phCount = 0, brCount = 0;
    for (var si2 = 0; si2 < strings.length; si2++) {
      var s = strings[si2], txt = s.text, p = s.path;
      if (PLACEHOLDER_RE.test(txt) && phCount < 6) {
        warnings.push({
          id: 'w-placeholder-' + si2, kind: 'placeholder', severity: 'warn',
          title: '자리표시자(TODO·내용 입력)가 남아 있어요',
          detail: '"' + snip(txt, 52) + '" — 실제 내용으로 바꿔 주세요.',
          examDetail: '"' + snip(txt, 52) + '" — 실제 내용으로 바꿔 주세요.',
          where: whereFor(p, out), path: p
        });
        phCount++;
      }
      var openP = (txt.match(/\(/g) || []).length, closeP = (txt.match(/\)/g) || []).length;
      var openB = (txt.match(/\[/g) || []).length, closeB = (txt.match(/\]/g) || []).length;
      var dq = (txt.match(/"/g) || []).length;
      var lo = (txt.match(/“/g) || []).length, lc = (txt.match(/”/g) || []).length;
      var uncl = [];
      if (openP > closeP) uncl.push('여는 괄호 ( 가 ' + (openP - closeP) + '개 더 많아요');
      if (openB > closeB) uncl.push('여는 대괄호 [ 가 ' + (openB - closeB) + '개 더 많아요');
      if (dq % 2 === 1) uncl.push('큰따옴표 " 짝이 안 맞아요');
      if (lo || lc) { if (lo !== lc) uncl.push('따옴표 “ ” 짝이 안 맞아요'); }
      if (uncl.length && brCount < 6) {
        warnings.push({
          id: 'w-bracket-' + si2, kind: 'unclosed', severity: 'warn',
          title: '닫히지 않은 괄호·따옴표가 있어요',
          detail: uncl.join(' · ') + ' — "' + snip(txt, 44) + '"',
          examDetail: uncl.join(' · ') + ' — "' + snip(txt, 44) + '"',
          where: whereFor(p, out), path: p
        });
        brCount++;
      }
    }
    /* 빈 표 셀 — 표 블록별로 모아서 안내 (머리글 첫 칸 빈칸은 정상이라 제외) */
    ((out.sections) || []).forEach(function (sec, si3) {
      ((sec && sec.blocks) || []).forEach(function (b, bi3) {
        if (!b || b.type !== 'table' || !Array.isArray(b.rows)) return;
        var empties = [], firstEmpty = null;
        b.rows.forEach(function (row, ri) {
          (Array.isArray(row) ? row : []).forEach(function (c, ci) {
            if (!str(c).trim()) {
              empties.push((ri + 1) + '행 ' + (ci + 1) + '열');
              if (!firstEmpty) firstEmpty = [ri, ci];
            }
          });
        });
        if (empties.length) {
          var bp3 = 'sections[' + si3 + '].blocks[' + bi3 + ']';
          var cellPath = bp3 + '.rows[' + firstEmpty[0] + '][' + firstEmpty[1] + ']';
          warnings.push({
            id: 'w-table-' + si3 + '-' + bi3, kind: 'empty_cell', severity: 'warn',
            title: '표에 빈 칸이 ' + empties.length + '곳 있어요',
            detail: '표 \'' + snip(b.title || '비교표', 28) + '\' — ' + empties.slice(0, 4).join(', ') + (empties.length > 4 ? ' 외 ' + (empties.length - 4) + '곳' : '') + '이 비어 있어요.',
            examDetail: '표에 빈 칸이 ' + empties.length + '곳 있어요 — ' + empties.slice(0, 4).join(', ') + (empties.length > 4 ? ' 외' : ''),
            where: whereFor(cellPath, out), path: cellPath
          });
        }
      });
    });

    /* ── (5) 인쇄 레이아웃 균형 팁 (오류 아님) ── */
    var chk = (isPlainObject(out.final) && Array.isArray(out.final.checklist)) ? out.final.checklist : [];
    if (chk.length >= 5 && chk.length % 2 === 1) {
      tips.push({
        id: 't-layout-checklist', kind: 'layout_checklist_odd', severity: 'info',
        title: '인쇄 여백 팁',
        detail: '핵심 수정이 ' + chk.length + '개(홀수)라 마지막 칸만 다음 쪽으로 넘어갈 수 있어요 — 인쇄 배율 95%를 쓰면 한 장에 깔끔하게 들어가요 (오류 아님).'
      });
    }

    var counts = { fixed: fixes.length, warnings: warnings.length, tips: tips.length };
    return { note: out, fixes: fixes, warnings: warnings, tips: tips, counts: counts, ok: warnings.length === 0 };
  }

  /** '한 줄 보완 추가' — FINAL 핵심 수정 체크리스트에 안전한 한 줄을 추가한 새 노트를 돌려준다. */
  function applySupplement(note, kind) {
    var line = SUPPLEMENT_LINES[kind];
    if (!line || !note || typeof note !== 'object') return { note: note, line: '', added: false };
    var out = clone(note);
    if (!isPlainObject(out.final)) out.final = {};
    if (!Array.isArray(out.final.checklist)) out.final.checklist = [];
    var exists = out.final.checklist.some(function (c) { return str(c).trim() === line; });
    if (!exists) out.final.checklist.push(line);
    return { note: out, line: line, added: !exists };
  }

  var api = {
    guard: guard, cleanText: cleanText, normalizeOxAnswer: normalizeOxAnswer,
    applySupplement: applySupplement, isMetaMemo: isMetaMemo,
    SUPPLEMENT_LINES: SUPPLEMENT_LINES, whereFor: whereFor
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NoteGuard = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
