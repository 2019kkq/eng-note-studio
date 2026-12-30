/* ============================================================
   render.js — 노트 JSON(NoteDoc)을 8가지 디자인(A4) HTML로 렌더링
   - window.NoteRender.buildSheet(doc, design) → .sheet HTML 문자열
   - 모든 디자인이 같은 NoteDoc을 공유하므로 재생성 없이 즉시 전환 가능
   - NOTE_CSS는 HTML 내보내기(export)에도 그대로 포함됩니다.
   ============================================================ */
(function () {
  'use strict';

  var TONES = ['sky', 'mint', 'rose', 'lavender', 'amber', 'plain'];
  var CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
  var DESIGN_ORDER = ['goodnote', 'textbook', 'cheat', 'infographic', 'sage_grammar', 'core_point', 'flowchart', 'cornell'];
  var DESIGN_NAMES = {
    goodnote: '굿노트 모눈종이', textbook: '깔끔 교과서 요약', cheat: '시험 직전 치트시트',
    infographic: '딥그린 인포그래픽', sage_grammar: '세이지 어법 끝 정리', core_point: 'CORE POINT 2단', flowchart: '플로우차트 손필기',
    cornell: '코넬 복습 노트'
  };
  function normDesign(d) { return DESIGN_NAMES[d] ? d : 'goodnote'; }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* **노랑 형광펜** / !!빨강 주의!! / ++민트 정답++ — 강조 안에 단일 기호가 있어도(++how important + 긴 주어 + is++) 끊기지 않게
     쌍으로 감싼 부분만 처리. AI가 가끔 섞어 쓰는 마크다운 찌꺼기(==형광==, __굵게__, ~~취소~~, `코드`)도 정리. */
  function fmtText(s) {
    var t = escHtml(s);
    /* HTML 태그를 넣기 전(평문)에 =·_ 쌍을 먼저 처리해야 class="…"의 '='와 섞이지 않는다 */
    t = t.replace(/(^|[^\w])==([^\s=](?:[^=]*?[^\s=])?)==(?![\w])/g, '$1<mark class="hl">$2</mark>');
    t = t.replace(/(^|[^\w])__([^\s_](?:[^_]*?[^\s_])?)__(?![\w])/g, '$1<strong>$2</strong>');
    t = t.replace(/\*\*((?:[^*]|\*(?!\*))+?)\*\*/g, '<mark class="hl">$1</mark>');
    t = t.replace(/!!((?:[^!]|!(?!!))+?)!!/g, '<mark class="hl hl-warn">$1</mark>');
    t = t.replace(/\+\+((?:[^+]|\+(?!\+))+?)\+\+/g, '<mark class="hl hl-ok">$1</mark>');
    t = t.replace(/~~((?:[^~]|~(?!~))+?)~~/g, '<s class="hl-del">$1</s>');
    t = t.replace(/`([^`\n]+)`/g, '<code class="hl-code">$1</code>');
    t = t.replace(/([^\s.]) +\.(?!\s*\.)(?=\s|$|<)/g, '$1.');
    t = t.replace(/\r?\n/g, '<br>');
    return t;
  }

  function ep(p) { return p ? ' data-ep="' + escHtml(p) + '"' : ''; }
  function tone(t) { return TONES.indexOf(t) >= 0 ? t : 'sky'; }
  function badge(b) { return b ? '<span class="bdg" data-ne="1" data-badge="' + escHtml(b) + '">' + escHtml(b) + '</span>' : ''; }

  /* ---------------- 블록 렌더러 ---------------- */
  function blockHead(b, p) {
    if (!b.title && !b.tag) return '';
    return '<div class="blk-head">' +
      (b.title ? '<h3 class="blk-title"' + ep(p && p + '.title') + '>' + fmtText(b.title) + badge(b.badge) + '</h3>' : (b.badge ? '<span class="blk-title">' + badge(b.badge) + '</span>' : '')) +
      (b.tag ? '<span class="blk-tag"' + ep(p && p + '.tag') + '>' + escHtml(b.tag) + '</span>' : '') +
      '</div>';
  }

  function foot(b, p) {
    return b.foot ? '<div class="blk-foot"' + ep(p && p + '.foot') + '>' + fmtText(b.foot) + '</div>' : '';
  }

  function cardHtml(c, cp) {
    var t = tone(c.tone || 'plain');
    cp = cp || '';
    var only = !!(c.head && !c.title && !(c.lines || []).length && !c.sub && !c.ex && !(c.small || []).length && !c.warn);
    return '<div class="mini-card tone-' + t + (only ? ' mc-only' : '') + '">' +
      '<span class="mc-bar"></span>' +
      (c.title ? '<div class="mc-head"><span class="mc-title"' + ep(cp + '.title') + '>' + fmtText(c.title) + '</span>' + badge(c.badge) + '</div>' : '') +
      (c.head ? '<div class="mc-big"' + ep(cp + '.head') + '>' + fmtText(c.head) + (c.title ? '' : badge(c.badge)) + '</div>' : '') +
      (c.lines || []).map(function (l, i) { return '<div class="mc-line"' + ep(cp + '.lines[' + i + ']') + '>' + fmtText(l) + '</div>'; }).join('') +
      (c.sub ? '<div class="mc-sub"' + ep(cp + '.sub') + '>' + fmtText(c.sub) + '</div>' : '') +
      (c.small || []).map(function (l, i) { return '<div class="mc-small"' + ep(cp + '.small[' + i + ']') + '>' + fmtText(l) + '</div>'; }).join('') +
      (c.ex ? '<div class="mc-ex"' + ep(cp + '.ex') + '>' + fmtText(c.ex) + '</div>' : '') +
      (c.warn ? '<div class="mc-warn"' + ep(cp + '.warn') + '>' + fmtText(c.warn) + '</div>' : '') +
      '</div>';
  }

  function renderBlock(b, p, opts) {
    if (!b || typeof b !== 'object') return '';
    var t = tone(b.tone);
    p = p || '';
    opts = opts || {};
    var exam = !!opts.exam;
    switch (b.type) {
      case 'formula':
        return '<section class="blk blk-formula tone-' + t + '">' + blockHead(b, p) +
          '<div class="formula-box"><div class="formula-main"' + ep(p + '.formula') + '>' + fmtText(b.formula || '') + '</div>' +
          (b.formulaNote ? '<div class="formula-note"' + ep(p + '.formulaNote') + '>' + fmtText(b.formulaNote) + '</div>' : '') + '</div>' + foot(b, p) + '</section>';

      case 'bullets': {
        /* 제목·태그 없는 서술형 bullets에 배지 항목이 섞여 있으면 blk-notitle — 치트시트에서 배지 없는 중복 서술만 숨기는 데 쓴다 */
        var blItems = b.items || [];
        var blNotitle = !b.title && !b.tag && !b.badge && blItems.some(function (it) { return it && it.badge; });
        return '<section class="blk blk-bullets tone-' + t + (blNotitle ? ' blk-notitle' : '') + '">' + blockHead(b, p) +
          '<ul class="bl-list">' + blItems.map(function (it, i) {
            var ip = p + '.items[' + i + ']';
            return '<li' + (it.badge ? ' class="li-bdg"' : '') + '>' + badge(it.badge) + '<span class="bl-txt"' + ep(ip + '.text') + '>' + fmtText(it.text || '') + '</span>' +
              (it.sub ? '<div class="bl-sub"' + ep(ip + '.sub') + '>' + fmtText(it.sub) + '</div>' : '') + '</li>';
          }).join('') + '</ul>' + foot(b, p) + '</section>';
      }

      case 'cards': {
        var cols = Math.min(3, Math.max(2, parseInt(b.cols, 10) || 2));
        return '<section class="blk blk-cards tone-' + t + '">' + blockHead(b, p) +
          '<div class="card-grid cols-' + cols + (b.arrow ? ' has-arrow' : '') + '">' +
          (b.cards || []).map(function (c, i) { return cardHtml(c, p + '.cards[' + i + ']'); }).join('') + '</div>' + foot(b, p) + '</section>';
      }

      case 'table':
        return '<section class="blk blk-table tone-' + t + '">' + blockHead(b, p) +
          '<div class="tbl-wrap"><table class="ntbl"><thead><tr>' +
          (b.headers || []).map(function (h, k) { return '<th' + ep(p + '.headers[' + k + ']') + '>' + fmtText(h) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          (b.rows || []).map(function (r, ri) {
            return '<tr>' + (r || []).map(function (c, i) { return '<td class="td-c' + i + '"' + ep(p + '.rows[' + ri + '][' + i + ']') + '>' + fmtText(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>' + foot(b, p) + '</section>';

      case 'flow':
        return '<section class="blk blk-flow tone-' + t + '">' + blockHead(b, p) +
          (b.lead ? '<p class="blk-lead"' + ep(p + '.lead') + '>' + fmtText(b.lead) + '</p>' : '') +
          '<div class="flow-row">' + (b.steps || []).map(function (s, i) {
            return (i ? '<span class="flow-arrow">→</span>' : '') +
              '<span class="flow-pill tone-' + ['sky', 'mint', 'lavender', 'amber', 'rose'][i % 5] + '"' + ep(p + '.steps[' + i + ']') + '>' + fmtText(s) + '</span>';
          }).join('') + '</div>' + foot(b, p) + '</section>';

      case 'transform':
        return '<section class="blk blk-transform tone-' + t + '">' + blockHead(b, p) +
          '<div class="tf-row">' +
          '<div class="tf-box tf-from"><div class="tf-main"' + ep(p + '.from') + '>' + fmtText(b.from || '') + '</div>' +
          (b.fromBadge ? '<span class="tf-pill"' + ep(p + '.fromBadge') + '>' + fmtText(b.fromBadge) + '</span>' : '') +
          (b.fromNote ? '<div class="tf-note"' + ep(p + '.fromNote') + '>' + fmtText(b.fromNote) + '</div>' : '') + '</div>' +
          '<div class="tf-arrow"><span>→</span></div>' +
          '<div class="tf-box tf-to"><div class="tf-main"' + ep(p + '.to') + '>' + fmtText(b.to || '') + '</div>' +
          (b.toBadge ? '<span class="tf-pill"' + ep(p + '.toBadge') + '>' + fmtText(b.toBadge) + '</span>' : '') +
          (b.toNote ? '<div class="tf-note"' + ep(p + '.toNote') + '>' + fmtText(b.toNote) + '</div>' : '') + '</div>' +
          '</div>' + foot(b, p) + '</section>';

      case 'example':
        return '<section class="blk blk-example tone-' + t + '">' + blockHead(b, p) +
          '<div class="ex-list">' + (b.items || []).map(function (it, i) {
            var ip = p + '.items[' + i + ']';
            return '<div class="ex-box tone-' + tone(it.tone) + '">' +
              '<div class="ex-main"><span class="ex-en"' + ep(ip + '.en') + '>' + fmtText(it.en || '') + '</span>' +
              (it.tag ? '<span class="ex-tag"' + ep(ip + '.tag') + '>' + fmtText(it.tag) + '</span>' : '') + '</div>' +
              (it.sub ? '<div class="ex-sub"' + ep(ip + '.sub') + '>' + fmtText(it.sub) + '</div>' : '') + '</div>';
          }).join('') + '</div>' + foot(b, p) + '</section>';

      case 'tree':
        return '<section class="blk blk-tree tone-' + t + '">' + blockHead(b, p) +
          '<div class="tree-q"' + ep(p + '.question') + '><span class="tq-mark" data-ne="1">Q</span>' + fmtText(b.question || '') + '</div>' +
          '<div class="tree-branches">' + (b.branches || []).map(function (br, bi) {
            var bp = p + '.branches[' + bi + ']';
            var isNo = String(br.label || '').trim().toUpperCase() === 'NO';
            return '<div class="tree-branch ' + (isNo ? 'branch-no' : 'branch-yes') + '">' +
              '<div class="tb-top"><span class="tb-label"' + ep(bp + '.label') + '>' + fmtText(br.label || '') + '</span><span class="tb-head"' + ep(bp + '.head') + '>' + fmtText(br.head || '') + '</span></div>' +
              (br.items || []).map(function (it, k) {
                var tp = bp + '.items[' + k + ']';
                return '<div class="tb-item"><div class="tb-cond"' + ep(tp + '.cond') + '>' + fmtText(it.cond || '') + '</div><div class="tb-res"' + ep(tp + '.result') + '>' + fmtText(it.result || '') + '</div>' +
                  (it.ex ? '<div class="tb-ex"' + ep(tp + '.ex') + '>' + fmtText(it.ex) + '</div>' : '') + '</div>';
              }).join('') + '</div>';
          }).join('') + '</div>' + foot(b, p) + '</section>';

      case 'check':
        return '<section class="blk blk-check"><div class="check-box"><div class="check-label">스스로 확인</div><ol class="check-list">' +
          (b.items || []).map(function (it, i) {
            var ip = p + '.items[' + i + ']';
            return '<li><span class="ck-q"' + ep(ip + '.q') + '><span class="ck-num" data-ne="1">' + (CIRC[i] || '·') + '</span>' + fmtText(it.q || '') + '</span>' +
              '<span class="ck-arrow">→</span>' +
              (exam
                ? '<span class="ck-a ck-a-blank" data-blank="1" aria-label="정답 가림"><span class="ck-write"></span></span>'
                : '<span class="ck-a"' + ep(ip + '.a') + '>' + fmtText(it.a || '') + '</span>') + '</li>';
          }).join('') + '</ol></div></section>';

      case 'callout':
        return '<section class="blk blk-callout tone-' + t + '">' +
          (b.label ? '<div class="co-label"' + ep(p + '.label') + '>' + fmtText(b.label) + '</div>' : '') +
          '<div class="co-text"' + ep(p + '.text') + '>' + fmtText(b.text || '') + '</div></section>';

      default:
        return '<section class="blk blk-callout tone-' + t + '"><div class="co-text"' + ep(p + '.text') + '>' + fmtText(b.text || b.title || '') + '</div></section>';
    }
  }

  /* ---------------- 표지 · 섹션 · 최종 점검 ---------------- */
  function corePointBox(m) {
    var goal = m.tagline || m.subtitle || m.unit || '이 단원의 핵심만 한눈에 정리';
    var gp = m.tagline ? 'meta.tagline' : (m.subtitle ? 'meta.subtitle' : (m.unit ? 'meta.unit' : ''));
    return '<div class="cp-box"><span class="cp-label">CORE POINT</span><span class="cp-goal"' + ep(gp) + '>' + fmtText(goal) + '</span></div>';
  }
  function renderCover(doc, design, opts) {
    var m = doc.meta || {};
    var fixes = [];
    (doc.corrections || []).forEach(function (f, oi) { if (f && (f.label || f.sub)) fixes.push({ f: f, oi: oi }); });
    var sections = doc.sections || [];
    var chip = m.chip || [m.grade, sections.length ? sections.length + '파트' : ''].filter(Boolean).join(' · ');
    return '<header class="note-cover">' +
      (design === 'core_point' ? corePointBox(m) : '') +
      '<div class="cov-top"><span class="cov-source"' + ep('meta.source') + '>' + fmtText(m.source || '') + '</span>' +
      (chip ? '<span class="cov-chip">' + fmtText(chip) + '</span>' : '') + '</div>' +
      '<div class="cov-title-row"><h1 class="cov-title"' + ep('meta.title') + '>' + fmtText(m.title || '학습 노트') + '</h1>' +
      (m.subtitle ? '<span class="cov-sub"' + ep('meta.subtitle') + '>' + fmtText(m.subtitle) + '</span>' : '') + '</div>' +
      (m.tagline ? '<p class="cov-tagline"' + ep('meta.tagline') + '>' + fmtText(m.tagline) + '</p>' : '') +
      '<div class="note-legend"><span class="lg-label">형광펜</span>' +
      '<span class="lg lg-key">핵심 어구·공식</span><span class="lg lg-ok">정답 포인트</span>' +
      '<span class="lg lg-warn">함정·오답 주의</span><span class="lg lg-tip">예외·팁</span></div>' +
      (fixes.length ? '<div class="cov-fixes"><div class="cf-tile"><strong>핵심 수정</strong><span>' + fixes.length + '가지 한눈에</span></div>' +
        '<ol class="cf-list' + (fixes.length === 6 ? ' cf-six' : '') + '">' +
        fixes.map(function (x, i) {
          var f = x.f, fp = 'corrections[' + x.oi + ']';
          return '<li><span class="cf-num" data-ne="1">' + (i + 1) + '</span><div class="cf-body"><strong class="cf-label"' + ep(fp + '.label') + '>' + fmtText(f.label || '') + '</strong>' +
            (f.sub ? '<span class="cf-sub"' + ep(fp + '.sub') + '>' + fmtText(f.sub) + '</span>' : '') + '</div></li>';
        }).join('') + '</ol></div>' : '') +
      '</header>';
  }

  function renderSection(sec, sp, design, opts) {
    var acc = TONES.indexOf(sec.accent) >= 0 ? sec.accent : 'sky';
    return '<section class="note-section tone-' + acc + '">' +
      '<div class="part-band"><span class="pb-badge"' + ep(sp + '.badge') + '>' + fmtText(sec.badge || 'PART') + '</span>' +
      '<h2 class="pb-title"' + ep(sp + '.title') + '>' + fmtText(sec.title || '') + '</h2>' +
      (sec.titleEn ? '<span class="pb-en"' + ep(sp + '.titleEn') + '>' + escHtml(sec.titleEn) + '</span>' : '') + '</div>' +
      (sec.blocks || []).map(function (b, j) { return renderBlock(b, sp + '.blocks[' + j + ']', opts); }).join('') + '</section>';
  }

  function renderFinal(f, design, opts, fp) {
    if (!f || typeof f !== 'object') return '';
    opts = opts || {};
    var exam = !!opts.exam;
    fp = fp || 'final';
    var ox = (f.ox || []).filter(function (o) { return o && o.statement; });
    var list = (f.checklist || []).filter(Boolean);
    var rows = (f.cheatRows || []).filter(function (r) { return r && (r.key || r.value); });
    var summaryTitles = { infographic: '한눈에 보기', sage_grammar: '핵심 한눈에', core_point: 'CORE POINT 정리', flowchart: '핵심 공식 총정리' };
    var out = '<section class="note-final tone-amber">' +
      '<div class="part-band final-band"><span class="pb-badge"' + ep(fp + '.badge') + '>' + fmtText(f.badge || 'FINAL') + '</span>' +
      '<h2 class="pb-title"' + ep(fp + '.title') + '>' + fmtText(f.title || '시험 직전 10초 점검') + '</h2>' +
      (f.titleEn ? '<span class="pb-en"' + ep(fp + '.titleEn') + '>' + escHtml(f.titleEn) + '</span>' : '') + '</div>';
    if (rows.length) {
      out += '<div class="blk blk-table"><div class="blk-head"><h3 class="blk-title"' + ep(fp + '.cheatTitle') + '>' + fmtText(f.cheatTitle || summaryTitles[design] || '시험 직전 10초 치트시트') + '</h3></div>' +
        '<div class="cheat-table">' + rows.map(function (r, i) {
          return '<div class="ct-row"><div class="ct-key"' + ep(fp + '.cheatRows[' + i + '].key') + '>' + fmtText(r.key || '') + '</div><div class="ct-val"' + ep(fp + '.cheatRows[' + i + '].value') + '>' + fmtText(r.value || '') + '</div></div>';
        }).join('') + '</div></div>';
    }
    if (ox.length) {
      out += '<div class="ox-box"><div class="ox-title"' + ep(fp + '.oxTitle') + '>' + fmtText(f.oxTitle || ('빈출 함정 OX ' + ox.length + ' — 스스로 확인')) +
        '<span class="ox-hint" data-ne="1">맞으면 O · 틀리면 X</span></div><ol class="ox-list">' +
        ox.map(function (o, i) {
          var ans = String(o.answer || '').trim().toUpperCase() === 'O' ? 'o' : 'x';
          var op = fp + '.ox[' + i + ']';
          return '<li><span class="ox-check"></span><span class="ox-num" data-ne="1">' + (i + 1) + '.</span>' +
            '<span class="ox-main"><span class="ox-stmt"' + ep(op + '.statement') + '>' + fmtText(o.statement) + '</span>' +
            (exam
              ? '<span class="ox-ex ox-ex-blank" data-blank="1" aria-label="해설 가림"><span class="ox-write"></span></span>'
              : (o.explain ? '<span class="ox-ex"' + ep(op + '.explain') + '>→ ' + fmtText(o.explain) + '</span>' : '')) + '</span>' +
            (exam
              ? '<span class="ox-ans ox-blank" data-blank="1" aria-label="정답 가림">[ O / X ]</span>'
              : '<span class="ox-ans ans-' + ans + '"' + ep(op + '.answer') + '>' + ans.toUpperCase() + '</span>') + '</li>';
        }).join('') + '</ol></div>';
    }
    if (list.length) {
      out += '<div class="fix-box"><div class="fix-title"' + ep(fp + '.checklistTitle') + '>' + fmtText(f.checklistTitle || ('핵심 수정 ' + list.length + '가지 체크리스트')) +
        (f.checklistNote ? '<span class="fix-note" data-ne="1">' + fmtText(f.checklistNote) + '</span>' : '') + '</div>' +
        '<ul class="fix-list">' + list.map(function (c, i) {
          return '<li><span class="fx-check"></span><span' + ep(fp + '.checklist[' + i + ']') + '>' + fmtText(c) + '</span></li>';
        }).join('') + '</ul></div>';
    }
    return out + '</section>';
  }

  function renderFoot(doc) {
    var m = doc.meta || {};
    var left = [m.title, m.subtitle].filter(Boolean).join(' · ');
    return '<footer class="note-foot"><span>' + fmtText(left) + (m.unit ? '  /  ' + fmtText(m.unit) : '') + '</span>' +
      '<span>' + fmtText(m.source || '') + '</span></footer>';
  }

  /* ---------------- ⑧ CORNELL — 코넬 복습 노트 (상단 헤더 + 좌측 큐 / 우측 필기 + 하단 SUMMARY) ---------------- */
  var CORNELL_TYPE_LABEL = {
    formula: '공식', bullets: '개념 정리', cards: '핵심 카드', table: '비교표', flow: '흐름 순서',
    transform: '예문 변형', example: '예문', tree: '판별 도식', check: '스스로 확인', callout: '한 줄 팁'
  };
  function cnNo(n) { return n < 10 ? '0' + n : String(n); }

  /* 왼쪽 큐(Cue) 열 — badge·tag·핵심 title·formula 요지 (오른쪽을 가리고 떠올리는 복습용) */
  function cornellCue(b, idx, cp) {
    var title = b.title || (b.type === 'callout' ? b.label : '') || '';
    var titlePath = b.title ? (cp + '.title') : (b.type === 'callout' && b.label ? (cp + '.label') : '');
    var typeLabel = CORNELL_TYPE_LABEL[b.type] || '개념';
    var out = '';
    if (title) out += '<div class="cn-cue-title"' + ep(titlePath) + '>' + fmtText(title) + badge(b.badge) + '</div>';
    else out += '<div class="cn-cue-title cn-cue-typeonly">' + typeLabel + badge(b.badge) + '</div>';
    if (b.tag) out += '<div class="cn-cue-tag"' + ep(cp + '.tag') + '>' + escHtml(b.tag) + '</div>';
    if (b.type === 'formula') out += '<div class="cn-cue-hint">공식 떠올려 보기</div>';
    else if (b.type === 'tree' && b.question) out += '<div class="cn-cue-q">Q. <span' + ep(cp + '.question') + '>' + fmtText(b.question) + '</span></div>';
    else if (b.type === 'check' && (b.items || []).length) out += '<div class="cn-cue-sub">문답 ' + (b.items || []).length + '개 · 오른쪽을 가리고 답해 보세요</div>';
    return out;
  }

  /* 한 블록 = 큐 열 + 필기 열. 본문은 renderBlock을 그대로 재사용하되 제목·태그·배지는 큐로 옮긴다. */
  function renderCornellBlock(b, idx, cp, opts) {
    if (!b || typeof b !== 'object') return '';
    var t = tone(b.tone);
    var copy = {};
    for (var k in b) { if (Object.prototype.hasOwnProperty.call(b, k)) copy[k] = b[k]; }
    copy.title = ''; copy.tag = ''; copy.badge = '';
    if (b.type === 'callout') copy.label = '';
    return '<div class="cn-row cn-' + escHtml(b.type || 'note') + ' tone-' + t + '">' +
      '<aside class="cn-cue">' + cornellCue(b, idx, cp) + '</aside>' +
      '<div class="cn-note cn-body">' + renderBlock(copy, cp, opts) + '</div></div>';
  }

  function renderCornellCover(doc, opts) {
    var m = doc.meta || {};
    var fixes = [];
    (doc.corrections || []).forEach(function (f, oi) { if (f && (f.label || f.sub)) fixes.push({ f: f, oi: oi }); });
    var sections = doc.sections || [];
    var subject = m.subject || m.title || '학습 노트';
    var title = m.title || subject;
    var subtitle = m.subtitle || '';
    var chip = m.chip || [m.grade, sections.length ? sections.length + '파트' : ''].filter(Boolean).join(' · ');
    return '<header class="note-cover cn-head">' +
      '<div class="cn-head-grid">' +
        '<div class="cn-head-main">' +
          '<div class="cn-head-meta">' +
            '<span class="cn-chip cn-chip-subject"><b>SUBJECT</b>' + fmtText(subject) + (subtitle ? ' · ' + fmtText(subtitle) : '') + '</span>' +
            (m.unit ? '<span class="cn-chip cn-chip-unit"><b>UNIT</b>' + fmtText(m.unit) + '</span>' : '') +
          '</div>' +
          '<div class="cn-title-row"><h1 class="cov-title"' + ep('meta.title') + '>' + fmtText(title) + '</h1>' +
            (subtitle ? '<span class="cov-sub"' + ep('meta.subtitle') + '>' + fmtText(subtitle) + '</span>' : '') + '</div>' +
          '<div class="cn-head-sub">' +
            (chip ? '<span class="cn-grade">' + fmtText(chip) + '</span>' : '') +
            '<span class="cn-date">DATE<i></i></span>' +
            (m.source ? '<span class="cn-source"' + ep('meta.source') + '>' + fmtText(m.source) + '</span>' : '') +
          '</div>' +
          (m.tagline ? '<p class="cn-tagline"' + ep('meta.tagline') + '>' + fmtText(m.tagline) + '</p>' : '') +
        '</div>' +
        '<div class="cn-review">' +
          '<div class="cn-review-head">REVIEW<span>복습 체크</span></div>' +
          '<div class="cn-review-boxes">' +
            '<span class="cn-rv"><span class="cn-rv-box"></span><span class="cn-rv-lbl">당일</span></span>' +
            '<span class="cn-rv"><span class="cn-rv-box"></span><span class="cn-rv-lbl">1주 뒤</span></span>' +
            '<span class="cn-rv"><span class="cn-rv-box"></span><span class="cn-rv-lbl">1달 뒤</span></span>' +
          '</div>' +
          '<div class="cn-review-note">복습한 날에 펜으로 체크하세요</div>' +
        '</div>' +
      '</div>' +
      '<div class="cn-head-foot">' +
        '<div class="note-legend"><span class="lg-label">형광펜</span>' +
          '<span class="lg lg-key">핵심 어구·공식</span><span class="lg lg-ok">정답 포인트</span>' +
          '<span class="lg lg-warn">함정·오답 주의</span><span class="lg lg-tip">예외·팁</span></div>' +
        (fixes.length ? '<div class="cov-fixes"><div class="cf-tile"><strong>핵심 수정</strong><span>' + fixes.length + '가지 한눈에</span></div>' +
          '<ol class="cf-list' + (fixes.length === 6 ? ' cf-six' : '') + '">' + fixes.map(function (x, i) {
            var f = x.f, fp = 'corrections[' + x.oi + ']';
            return '<li><span class="cf-num" data-ne="1">' + (i + 1) + '</span><div class="cf-body"><strong class="cf-label"' + ep(fp + '.label') + '>' + fmtText(f.label || '') + '</strong>' +
              (f.sub ? '<span class="cf-sub"' + ep(fp + '.sub') + '>' + fmtText(f.sub) + '</span>' : '') + '</div></li>';
          }).join('') + '</ol></div>' : '') +
      '</div>' +
    '</header>';
  }

  function renderCornellSection(sec, sp, opts) {
    var s = sec || {};
    var acc = TONES.indexOf(s.accent) >= 0 ? s.accent : 'sky';
    return '<section class="note-section cn-section tone-' + acc + '">' +
      '<div class="part-band cn-part">' +
        '<div class="cn-cue cn-part-cue"><span class="cn-part-badge"' + ep(sp + '.badge') + '>' + fmtText(s.badge || 'PART') + '</span></div>' +
        '<div class="cn-note cn-part-note"><h2 class="pb-title"' + ep(sp + '.title') + '>' + fmtText(s.title || '') + '</h2>' +
          (s.titleEn ? '<span class="pb-en"' + ep(sp + '.titleEn') + '>' + escHtml(s.titleEn) + '</span>' : '') + '</div>' +
      '</div>' +
      (s.blocks || []).map(function (b, i) { return renderCornellBlock(b, i + 1, sp + '.blocks[' + i + ']', opts); }).join('') +
      '</section>';
  }

  function renderCornellFinal(f, doc, opts, fp) {
    if (!f || typeof f !== 'object') return '';
    doc = doc || {};
    opts = opts || {};
    var exam = !!opts.exam;
    fp = fp || 'final';
    var ox = (f.ox || []).filter(function (o) { return o && o.statement; });
    var list = (f.checklist || []).filter(Boolean);
    var rows = (f.cheatRows || []).filter(function (r) { return r && (r.key || r.value); });
    var fixes = (doc.corrections || []).filter(function (c) { return c && (c.label || c.sub); });
    var out = '<section class="note-final cn-final tone-amber">' +
      '<div class="part-band final-band cn-part">' +
        '<div class="cn-cue cn-part-cue"><span class="cn-part-badge"' + ep(fp + '.badge') + '>' + fmtText(f.badge || 'FINAL') + '</span></div>' +
        '<div class="cn-note cn-part-note"><h2 class="pb-title"' + ep(fp + '.title') + '>' + fmtText(f.title || '시험 직전 10초 점검') + '</h2>' +
          (f.titleEn ? '<span class="pb-en"' + ep(fp + '.titleEn') + '>' + escHtml(f.titleEn) + '</span>' : '') + '</div>' +
      '</div>';
    /* 하단 요약 박스 — final.cheatRows 우선, 없으면 핵심 수정 → 체크리스트 순으로 간단 정리 */
    var sumItems = rows.length ? rows.map(function (r, i) { return { key: r.key || '', val: r.value || '', kp: fp + '.cheatRows[' + i + '].key', vp: fp + '.cheatRows[' + i + '].value' }; })
      : (fixes.length ? fixes.map(function (c, i) { return { key: c.label || '', val: c.sub || '', kp: 'corrections[' + i + '].label', vp: 'corrections[' + i + '].sub' }; })
        : list.map(function (c, i) { return { key: '', val: c, kp: '', vp: fp + '.checklist[' + i + ']' }; }));
    if (sumItems.length) {
      out += '<div class="cn-summary"><div class="cn-summary-head">' +
        '<span class="cn-summary-label">SUMMARY</span><span class="cn-summary-dot">·</span><span class="cn-summary-title">핵심 요약</span>' +
        '<span class="cn-summary-hint">' + (rows.length ? '한 줄씩 떠올려 보세요' : (fixes.length ? '핵심 수정 모음' : '마지막 체크')) + '</span></div>' +
        '<ol class="cn-sum-list">' + sumItems.map(function (it) {
          return '<li>' + (it.key ? '<span class="cn-sum-key"' + ep(it.kp) + '>' + fmtText(it.key) + '</span>' : '') +
            '<span class="cn-sum-val"' + ep(it.vp) + '>' + fmtText(it.val) + '</span></li>';
        }).join('') + '</ol></div>';
    }
    if (ox.length) {
      out += '<div class="ox-box"><div class="ox-title"' + ep(fp + '.oxTitle') + '>' + fmtText(f.oxTitle || ('빈출 함정 OX ' + ox.length + ' — 스스로 확인')) +
        '<span class="ox-hint" data-ne="1">맞으면 O · 틀리면 X</span></div><ol class="ox-list">' +
        ox.map(function (o, i) {
          var ans = String(o.answer || '').trim().toUpperCase() === 'O' ? 'o' : 'x';
          var op = fp + '.ox[' + i + ']';
          return '<li><span class="ox-check"></span><span class="ox-num" data-ne="1">' + (i + 1) + '.</span>' +
            '<span class="ox-main"><span class="ox-stmt"' + ep(op + '.statement') + '>' + fmtText(o.statement) + '</span>' +
            (exam
              ? '<span class="ox-ex ox-ex-blank" data-blank="1" aria-label="해설 가림"><span class="ox-write"></span></span>'
              : (o.explain ? '<span class="ox-ex"' + ep(op + '.explain') + '>→ ' + fmtText(o.explain) + '</span>' : '')) + '</span>' +
            (exam
              ? '<span class="ox-ans ox-blank" data-blank="1" aria-label="정답 가림">[ O / X ]</span>'
              : '<span class="ox-ans ans-' + ans + '"' + ep(op + '.answer') + '>' + ans.toUpperCase() + '</span>') + '</li>';
        }).join('') + '</ol></div>';
    }
    if (list.length) {
      out += '<div class="fix-box"><div class="fix-title"' + ep(fp + '.checklistTitle') + '>' + fmtText(f.checklistTitle || ('핵심 수정 ' + list.length + '가지 체크리스트')) +
        (f.checklistNote ? '<span class="fix-note" data-ne="1">' + fmtText(f.checklistNote) + '</span>' : '') + '</div>' +
        '<ul class="fix-list">' + list.map(function (c, i) {
          return '<li><span class="fx-check"></span><span' + ep(fp + '.checklist[' + i + ']') + '>' + fmtText(c) + '</span></li>';
        }).join('') + '</ul></div>';
    }
    return out + '</section>';
  }

  function renderCornell(doc, opts) {
    doc = doc || {};
    return renderCornellCover(doc, opts) +
      '<div class="note-sections">' + (doc.sections || []).map(function (s, i) { return renderCornellSection(s, 'sections[' + i + ']', opts); }).join('') + '</div>' +
      renderCornellFinal(doc.final, doc, opts, 'final') + renderFoot(doc);
  }

  function renderNoteInner(doc, design, opts) {
    doc = doc || {};
    opts = opts || {};
    var d = normDesign(design);
    if (d === 'cornell') return renderCornell(doc, opts);
    return renderCover(doc, d, opts) +
      '<div class="note-sections">' + (doc.sections || []).map(function (s, i) { return renderSection(s, 'sections[' + i + ']', d, opts); }).join('') + '</div>' +
      renderFinal(doc.final, d, opts, 'final') + renderFoot(doc);
  }

  function buildSheet(doc, design, opts) {
    opts = opts || {};
    var d = normDesign(design);
    return '<div class="sheet design-' + d + '" data-design="' + d + '"' + (opts.exam ? ' data-exam="1"' : '') + '>' + renderNoteInner(doc, d, opts) + '</div>';
  }

  function countNote(doc) {
    doc = doc || {};
    var blocks = 0, checks = 0;
    var sections = (doc.sections || []).length;
    (doc.sections || []).forEach(function (s) {
      (s.blocks || []).forEach(function (b) {
        blocks++;
        if (b.type === 'check') checks += (b.items || []).length;
      });
    });
    var ox = ((doc.final || {}).ox || []).length;
    return { sections: sections, blocks: blocks, checks: checks, ox: ox };
  }

  /* ---------------- NOTE_CSS (8종 디자인 + 인쇄 최적화) ---------------- */
  var NOTE_CSS = [
    "/* ============ BASE (shared system) ============ */",
    ".sheet{width:210mm;min-height:297mm;box-sizing:border-box;position:relative;margin:0 auto;padding:13mm 12mm 11mm;overflow-wrap:break-word;word-break:keep-all;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;--ink:#1a2332;--ink-soft:#4d5a6e;--faint:#8593a6;--hl:#ffe27a;--hl-warn:#ffc9d2;--hl-ok:#bfe9cf;--ac:#3f86bb;--ac2:#4e8fbf;--tint:#e9f3fb;--tint2:#c3dcf0;--deep:#2c6b9c;background:#fff;color:var(--ink);font-family:\"Noto Sans KR\",sans-serif;font-size:12.4px;line-height:1.6}",
    ".sheet *,.sheet *::before,.sheet *::after{box-sizing:border-box}",
    ".sheet h1,.sheet h2,.sheet h3,.sheet p,.sheet ul,.sheet ol{margin:0;padding:0}",
    ".sheet .tone-sky{--ac:#3f86bb;--ac2:#4e8fbf;--tint:#e9f3fb;--tint2:#c3dcf0;--deep:#2c6b9c}",
    ".sheet .tone-mint{--ac:#2f9066;--ac2:#3f9a6e;--tint:#e4f4eb;--tint2:#bde2cf;--deep:#1f6e4b}",
    ".sheet .tone-rose{--ac:#c05a70;--ac2:#c96b7c;--tint:#fce8ec;--tint2:#f3c1cb;--deep:#9c3a50}",
    ".sheet .tone-lavender{--ac:#6a55a8;--ac2:#7763b0;--tint:#eeeaf9;--tint2:#d0c5ec;--deep:#53418c}",
    ".sheet .tone-amber{--ac:#b98522;--ac2:#c8952f;--tint:#fff4d6;--tint2:#f2d998;--deep:#8a6112}",
    ".sheet .tone-plain{--ac:#8ea2ba;--ac2:#9fb3c9;--tint:#f4f7fb;--tint2:#d3deeb;--deep:#56677d}",
    ".sheet mark.hl{background:var(--hl);border-radius:3px;padding:0 3px;color:inherit;-webkit-box-decoration-break:clone;box-decoration-break:clone}",
    ".sheet mark.hl-warn{background:var(--hl-warn);color:#9c3245}",
    ".sheet mark.hl-ok{background:var(--hl-ok);color:#176142}",
    ".sheet s.hl-del{text-decoration:line-through;text-decoration-thickness:1.4px}",
    ".sheet code.hl-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,\"Courier New\",monospace;font-size:.9em;background:#eef2f8;border-radius:3px;padding:0 3px;color:#1f3a5f;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".sheet .bdg{display:inline-block;font:700 9px \"Noto Sans KR\",sans-serif;color:#fff;background:#7c8ca3;border-radius:5px;padding:2px 7px;margin-left:6px;vertical-align:2px;letter-spacing:.3px;line-height:1.35;white-space:nowrap}",
    ".sheet .bdg[data-badge=\"수정\"]{background:#d0697d}.sheet .bdg[data-badge=\"추가\"]{background:#3f9a6e}.sheet .bdg[data-badge=\"예외\"],.sheet .bdg[data-badge=\"함정\"]{background:#c8952f}",
    "/* cover */",
    ".sheet .note-cover{margin-bottom:12px}",
    ".sheet .cov-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px}",
    ".sheet .cov-source{font-size:10.4px;font-weight:600;color:var(--ink-soft);letter-spacing:.2px}",
    ".sheet .cov-chip{font-size:9.8px;font-weight:700;color:var(--ac2);border:1px solid var(--tint2);background:var(--tint);padding:2px 10px;border-radius:999px;white-space:nowrap}",
    ".sheet .cov-title-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}",
    ".sheet .cov-title{font-size:32px;font-weight:900;line-height:1.14;letter-spacing:-.8px;color:var(--ink)}",
    ".sheet .cov-sub{font-size:15px;font-weight:800;color:var(--ac2);line-height:1.2}",
    ".sheet .cov-tagline{margin-top:4px;font-size:11px;font-weight:500;color:var(--ink-soft)}",
    ".sheet .note-legend{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:8px;font-size:9.4px;font-weight:600;color:var(--ink-soft)}",
    ".sheet .lg-label{margin-right:2px;color:var(--faint)}",
    ".sheet .lg{padding:2px 9px;border-radius:999px;font-weight:700;color:#33415a;background:#eef2f7}",
    ".sheet .lg-key{background:#ffea8f}.sheet .lg-ok{background:#c6ecd3}.sheet .lg-warn{background:#ffd3da}.sheet .lg-tip{background:#dcd4f5}",
    ".sheet .cov-fixes{display:flex;gap:8px;margin-top:10px;align-items:stretch}",
    ".sheet .cf-tile{flex:0 0 90px;display:flex;flex-direction:column;justify-content:center;gap:1px;padding:6px 8px;border-radius:8px;background:var(--ink);color:#fff;text-align:center}",
    ".sheet .cf-tile strong{font-size:11.5px;font-weight:800;letter-spacing:.2px}",
    ".sheet .cf-tile span{font-size:8.6px;font-weight:600;color:rgba(255,255,255,.72)}",
    ".sheet .cf-list{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px;list-style:none}",
    ".sheet .cf-list.cf-six{grid-template-columns:repeat(3,minmax(0,1fr))}",
    ".sheet .cf-list li{position:relative;display:flex;align-items:center;gap:6px;padding:4px 8px;border-radius:8px;background:var(--tint);min-width:0}",
    ".sheet .cf-num{flex:none;width:15px;height:15px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--ac2);color:#fff;font:800 8.5px \"Noto Sans KR\",sans-serif}",
    ".sheet .cf-body{display:flex;flex-direction:column;gap:1px;min-width:0;text-align:left;align-items:flex-start}",
    ".sheet .cf-label{font-size:10px;font-weight:800;color:var(--ink);line-height:1.3}",
    ".sheet .cf-sub{font-size:8.8px;font-weight:600;color:var(--ink-soft);line-height:1.3}",
    "/* sections & blocks */",
    ".sheet .note-section{margin-top:15px}",
    ".sheet .part-band{display:flex;align-items:center;gap:10px;border-bottom:2px solid var(--ink);padding-bottom:5px}",
    ".sheet .pb-badge{background:var(--ink);color:#fff;font:800 10px \"Noto Sans KR\",sans-serif;letter-spacing:.5px;padding:3px 8px;border-radius:4px;white-space:nowrap}",
    ".sheet .pb-title{font-size:20px;font-weight:900;color:var(--ink);letter-spacing:-.4px;line-height:1.3}",
    ".sheet .pb-en{margin-left:auto;font:700 8.6px \"Noto Sans KR\",sans-serif;letter-spacing:1.8px;color:var(--faint);white-space:nowrap}",
    ".sheet .blk{margin-top:11px}",
    ".sheet .blk-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:4px}",
    ".sheet .blk-title{font-size:14px;font-weight:800;color:var(--ink);line-height:1.4}",
    ".sheet .blk-tag{font:700 8.8px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);border:1px solid var(--tint2);border-radius:4px;padding:1px 6px;background:#fff;white-space:nowrap}",
    ".sheet .blk-lead{font-size:11.6px;color:var(--ink-soft);line-height:1.55;margin-bottom:2px}",
    ".sheet .blk-foot{margin:4px 1px 0;font-size:11px;font-weight:600;color:var(--ink-soft);line-height:1.55}",
    ".sheet .formula-box{background:var(--tint);border:none;border-radius:8px;padding:9px 14px;text-align:center}",
    ".sheet .formula-main{font-size:17px;font-weight:800;color:var(--ink);line-height:1.45}",
    ".sheet .formula-note{font-size:10.4px;font-weight:600;color:var(--ink-soft);margin-top:3px;line-height:1.45}",
    ".sheet .bl-list{list-style:none;margin:0;padding:0}",
    ".sheet .bl-list>li{position:relative;padding-left:14px;font-size:12px;line-height:1.62;margin:2px 0;color:var(--ink)}",
    ".sheet .bl-list>li::before{content:\"•\";position:absolute;left:1px;top:0;color:var(--ac2);font-weight:900}",
    ".sheet .bl-sub{position:relative;padding-left:11px;font-size:11.2px;color:var(--ink-soft);line-height:1.55;margin-top:1px}",
    ".sheet .bl-sub::before{content:\"↳ \";color:var(--faint);font-weight:700}",
    ".sheet .card-grid{display:grid;gap:8px}",
    ".sheet .card-grid.cols-2{grid-template-columns:1fr 1fr}",
    ".sheet .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}",
    ".sheet .card-grid.has-arrow{gap:0 20px}",
    ".sheet .mini-card{position:relative;background:var(--tint);border:none;border-radius:8px;padding:7px 10px 7px 13px;overflow:hidden}",
    ".sheet .mc-bar{position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ac2)}",
    ".sheet .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:1px}",
    ".sheet .mc-title{font-size:11.4px;font-weight:800;color:var(--deep);line-height:1.4}",
    ".sheet .mc-big{font-size:13.8px;font-weight:800;color:var(--ink);line-height:1.42;margin:1px 0}",
    ".sheet .mc-only .mc-big{text-align:center;margin:3px 0}",
    ".sheet .mc-line{font-size:11.2px;line-height:1.55;color:var(--ink)}",
    ".sheet .mc-sub{font-size:10.6px;color:var(--ink-soft);line-height:1.5;margin-top:1px}",
    ".sheet .mc-small{font-size:9.8px;font-weight:500;color:var(--ink-soft);line-height:1.45;margin-top:1px}",
    ".sheet .mc-ex{font-size:10px;font-weight:700;color:var(--deep);margin-top:2px;line-height:1.45}",
    ".sheet .mc-warn{font-size:10px;font-weight:800;color:#b03a3a;margin-top:2px;line-height:1.45}",
    ".sheet .tbl-wrap{border:none;border-top:1.5px solid var(--ink);border-bottom:1.5px solid var(--ink);border-radius:0;overflow:visible}",
    ".sheet .ntbl{width:100%;border-collapse:collapse}",
    ".sheet .ntbl th{background:transparent;color:var(--ink);font:800 10px \"Noto Sans KR\",sans-serif;padding:5px 8px;text-align:center;border-bottom:1px solid var(--tint2)}",
    ".sheet .ntbl td{padding:5px 8px;text-align:center;font-size:11px;border-top:1px solid #e3e9f2;color:var(--ink)}",
    ".sheet .ntbl td.td-c0{font-weight:800;color:var(--deep)}",
    ".sheet .flow-row{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:5px 0 1px}",
    ".sheet .flow-pill{padding:4px 13px;border-radius:999px;font-size:11.4px;font-weight:700;border:none;background:var(--tint);color:var(--deep)}",
    ".sheet .flow-arrow{color:var(--ac2);font:800 12px \"Noto Sans KR\",sans-serif}",
    ".sheet .tf-row{display:flex;align-items:stretch;gap:7px;margin:4px 0 1px}",
    ".sheet .tf-box{flex:1 1 0;min-width:0;background:var(--tint);border:none;border-radius:8px;padding:7px 10px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}",
    ".sheet .tf-box.tf-to{background:var(--tint2)}",
    ".sheet .tf-main{font-size:12.6px;font-weight:800;color:var(--ink);line-height:1.42}",
    ".sheet .tf-pill{display:inline-block;font:700 8.8px \"Noto Sans KR\",sans-serif;background:#ffe680;color:#5a4708;padding:1.5px 6px;border-radius:4px}",
    ".sheet .tf-note{font:800 9px \"Noto Sans KR\",sans-serif;color:#b03a3a}",
    ".sheet .tf-arrow{flex:0 0 22px;display:flex;align-items:center;justify-content:center;color:var(--ac2);font:800 16px \"Noto Sans KR\",sans-serif}",
    ".sheet .ex-list{display:flex;flex-direction:column;gap:5px}",
    ".sheet .ex-box{background:var(--tint);border:none;border-radius:8px;padding:6px 10px}",
    ".sheet .ex-main{display:flex;justify-content:space-between;align-items:center;gap:8px}",
    ".sheet .ex-en{font-size:14px;font-weight:800;color:var(--ink);line-height:1.38}",
    ".sheet .ex-tag{font:700 9px \"Noto Sans KR\",sans-serif;background:var(--deep);color:#fff;padding:1.5px 7px;border-radius:4px;white-space:nowrap}",
    ".sheet .ex-sub{font:500 10.2px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);margin-top:1px;line-height:1.48}",
    ".sheet .tree-q{display:flex;align-items:center;justify-content:center;gap:5px;width:max-content;max-width:100%;margin:2px auto 6px;background:var(--deep);color:#fff;font-size:11px;font-weight:800;padding:4px 12px 4px 4px;border-radius:999px}",
    ".sheet .tq-mark{width:17px;height:17px;border-radius:50%;background:#fff;color:var(--deep);display:flex;align-items:center;justify-content:center;font:800 8px \"Noto Sans KR\",sans-serif;flex:none}",
    ".sheet .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
    ".sheet .tree-branch{background:var(--tint);border:none;border-radius:8px;padding:6px 8px}",
    ".sheet .tree-branch.branch-yes{--ac2:#3f86bb;--tint:#e9f3fb;--tint2:#c3dcf0;--deep:#2c6b9c}",
    ".sheet .tree-branch.branch-no{--ac2:#c8952f;--tint:#fff4d6;--tint2:#f2d998;--deep:#8a6112}",
    ".sheet .tb-top{display:flex;align-items:center;gap:5px;margin-bottom:3px}",
    ".sheet .tb-label{background:var(--ac2);color:#fff;font:800 8px \"Noto Sans KR\",sans-serif;padding:1.5px 6px;border-radius:999px;flex:none}",
    ".sheet .tb-head{font-size:11px;font-weight:800;color:var(--ink);line-height:1.35}",
    ".sheet .tb-item{border-top:1px dashed var(--tint2);padding-top:3px;margin-top:3px}",
    ".sheet .tb-cond{font:700 8.6px \"Noto Sans KR\",sans-serif;color:var(--ink-soft)}",
    ".sheet .tb-res{font-size:11px;font-weight:800;color:var(--ink);line-height:1.36}",
    ".sheet .tb-ex{font:600 9.2px \"Noto Sans KR\",sans-serif;color:var(--deep);margin-top:1px}",
    ".sheet .check-box{background:var(--tint);border:none;border-left:3px solid var(--ac2);border-radius:0 8px 8px 0;padding:6px 10px;margin-top:2px}",
    ".sheet .check-label{font:800 9.4px \"Noto Sans KR\",sans-serif;color:var(--deep);letter-spacing:.5px;margin-bottom:1px}",
    ".sheet .check-list{list-style:none}",
    ".sheet .check-list li{font-size:11px;line-height:1.6;color:var(--ink)}",
    ".sheet .ck-num{margin-right:3px}",
    ".sheet .ck-arrow{color:var(--ac2);margin:0 3px;font-weight:800}",
    ".sheet .blk.blk-callout{background:#fff4d9;border:none;border-left:3px solid #d99a3a;border-radius:0 8px 8px 0;padding:6px 10px;margin-top:9px;font-size:11px}",
    ".sheet .co-label{font:800 9.6px \"Noto Sans KR\",sans-serif;color:#9a6212;margin-bottom:1px}",
    ".sheet .co-text{line-height:1.58}",
    "/* final */",
    ".sheet .note-final{margin-top:16px}",
    ".sheet .final-band .pb-badge{background:#c8952f}",
    ".sheet .note-final .blk{margin-top:10px}",
    ".sheet .cheat-table{border:none;border-top:1.5px solid var(--ink);border-bottom:1.5px solid var(--ink);overflow:visible}",
    ".sheet .ct-row{display:grid;grid-template-columns:140px 1fr;border-top:1px solid #e3e9f2}",
    ".sheet .ct-row:first-child{border-top:none}",
    ".sheet .ct-key{padding:4px 9px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:10.8px;font-weight:800;color:var(--deep);background:var(--tint)}",
    ".sheet .ct-val{padding:4px 10px;display:flex;align-items:center;font-size:10.8px;line-height:1.5;color:var(--ink)}",
    ".sheet .ox-box{border:none;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink);border-radius:0;padding:7px 2px;margin-top:10px;background:transparent}",
    ".sheet .ox-title{font-size:12px;font-weight:800;color:var(--ink);margin-bottom:3px}",
    ".sheet .ox-hint{font:500 8.8px \"Noto Sans KR\",sans-serif;color:var(--faint);margin-left:6px}",
    ".sheet .ox-list{list-style:none}",
    ".sheet .ox-list li{display:grid;grid-template-columns:14px 19px 1fr 19px;column-gap:5px;align-items:center;padding:2px 0}",
    ".sheet .ox-check{width:11px;height:11px;border:1.4px solid #7f8da3;border-radius:3px;background:#fff}",
    ".sheet .ox-num{font:600 9.2px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);text-align:right}",
    ".sheet .ox-stmt{font-size:10.8px;line-height:1.45;color:var(--ink)}",
    ".sheet .ox-ex{font:500 9px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);margin-left:4px}",
    ".sheet .ox-ans{width:17px;height:17px;border-radius:4px;display:flex;align-items:center;justify-content:center;font:800 8.8px \"Noto Sans KR\",sans-serif}",
    ".sheet .ox-ans.ans-o{background:#c6ecd3;color:#176142}",
    ".sheet .ox-ans.ans-x{background:#ffd3da;color:#a33548}",
    ".sheet .fix-box{border:none;border-top:1px solid var(--ink);padding:7px 2px 0;margin-top:10px;background:transparent}",
    ".sheet .fix-title{font-size:11.6px;font-weight:800;color:var(--ink)}",
    ".sheet .fix-note{font:500 8.8px \"Noto Sans KR\",sans-serif;color:var(--faint);margin-left:6px}",
    ".sheet .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:4px}",
    ".sheet .fix-list li{display:flex;gap:6px;font-size:10.6px;line-height:1.5;color:var(--ink)}",
    ".sheet .fx-check{flex:none;width:11px;height:11px;border:1.4px solid #7f8da3;border-radius:3px;margin-top:2.5px;background:#fff}",
    ".sheet .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:14px;border-top:1.5px solid var(--ink);padding-top:4px;font:600 8.8px \"Noto Sans KR\",sans-serif;color:var(--faint)}",
    "",
    "/* ============ ① GOODNOTE — 굿노트 5mm 모눈 · 마스킹 테이프 · 열린 레이아웃 ============ */",
    ".sheet.design-goodnote{--ink:#243148;--ink-soft:#536279;--faint:#8796aa;--hl:#ffe173;--hl-warn:#ffc3ce;--hl-ok:#b9e8cb;--ac:#3f86bb;--ac2:#4e8fbf;--tint:#e6f2fb;--tint2:#c2def2;--deep:#2c6b9c;background-color:#fdfcf4;background-image:linear-gradient(rgba(100,138,190,.22) 1px,transparent 1px),linear-gradient(90deg,rgba(100,138,190,.22) 1px,transparent 1px);background-size:5mm 5mm;color:#243148;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:14px;line-height:1.62;padding:15mm 12mm 11mm}",
    ".design-goodnote mark.hl{background:var(--hl);border-radius:3px;padding:1px 3px;color:inherit}",
    ".design-goodnote mark.hl-warn{background:var(--hl-warn);color:#9c3245}",
    ".design-goodnote mark.hl-ok{background:var(--hl-ok);color:#176142}",
    ".design-goodnote .note-cover{position:relative;margin:0 0 8px;padding-top:14px}",
    ".design-goodnote .note-cover::before{content:\"\";position:absolute;left:-8px;top:0;width:168px;height:24px;background:rgba(255,214,120,.66);border-left:2px dashed rgba(190,150,60,.35);border-right:2px dashed rgba(190,150,60,.35);transform:rotate(-1.6deg);border-radius:2px;z-index:0}",
    ".design-goodnote .note-cover::after{content:\"\";position:absolute;right:22px;top:-2px;width:96px;height:21px;background:rgba(164,208,240,.6);border-left:2px dashed rgba(70,120,170,.28);border-right:2px dashed rgba(70,120,170,.28);transform:rotate(2.2deg);border-radius:2px;z-index:0}",
    ".design-goodnote .note-cover>*{position:relative;z-index:1}",
    ".design-goodnote .cov-top{margin-bottom:6px}",
    ".design-goodnote .cov-source{font-family:\"Noto Sans KR\",sans-serif;font-size:11px;font-weight:600;color:var(--ink-soft);letter-spacing:.3px}",
    ".design-goodnote .cov-chip{font:600 10px \"Noto Sans KR\",sans-serif;color:var(--deep);border:none;background:var(--tint2);padding:3px 12px;border-radius:5px}",
    ".design-goodnote .cov-title-row{gap:12px}",
    ".design-goodnote .cov-title{font-size:48px;font-weight:400;line-height:1.08;letter-spacing:-.5px;color:var(--ink)}",
    ".design-goodnote .cov-sub{font-size:27px;color:#c4573f;line-height:1.1}",
    ".design-goodnote .cov-tagline{margin-top:4px;font:500 11.5px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);letter-spacing:.5px}",
    ".design-goodnote .note-legend{margin-top:11px;font-size:10px;font-family:\"Noto Sans KR\",sans-serif}",
    ".design-goodnote .lg{padding:3px 11px;border-radius:4px;color:#33415a;font-weight:600}",
    ".design-goodnote .cov-fixes{gap:7px;margin-top:12px}",
    ".design-goodnote .cf-tile{flex:0 0 98px;background:#2e3a4e;border-radius:9px;padding:8px 6px}",
    ".design-goodnote .cf-tile strong{font-size:13.5px;font-weight:400;letter-spacing:.4px}",
    ".design-goodnote .cf-tile span{font-family:\"Noto Sans KR\",sans-serif;font-size:9px;color:#c6d2e2}",
    ".design-goodnote .cf-list{gap:6px;grid-template-columns:repeat(auto-fit,minmax(108px,1fr))}",
    ".design-goodnote .cf-list li{border-radius:5px;padding:5px 7px;align-items:center}",
    ".design-goodnote .cf-list li:nth-child(1){background:#fff1b8}.design-goodnote .cf-list li:nth-child(2){background:#cdeedc}.design-goodnote .cf-list li:nth-child(3){background:#ffd3db}.design-goodnote .cf-list li:nth-child(4){background:#ded6f6}.design-goodnote .cf-list li:nth-child(5){background:#cfe6f8}.design-goodnote .cf-list li:nth-child(n+6){background:#e6eef7}",
    ".design-goodnote .cf-num{background:#2e3a4e;width:14px;height:14px;font-size:8px}",
    ".design-goodnote .cf-label{font-family:\"Noto Sans KR\",sans-serif;font-size:10px;font-weight:800;color:#243148;line-height:1.3}",
    ".design-goodnote .cf-sub{font-family:\"Noto Sans KR\",sans-serif;font-size:8.4px;font-weight:600;color:#5d6d82;line-height:1.3}",
    ".design-goodnote .note-section{margin-top:14px}",
    ".design-goodnote .part-band{align-items:center;gap:10px;background:none;border-bottom:1.5px solid rgba(70,110,160,.32);padding:0 0 4px;margin-bottom:2px}",
    ".design-goodnote .pb-badge{background:var(--tint2);color:var(--deep);font:700 10.5px \"Noto Sans KR\",sans-serif;padding:4px 9px;border-radius:5px}",
    ".design-goodnote .pb-title{font-size:24px;font-weight:400;color:var(--ink);line-height:1.25;background:linear-gradient(transparent 56%,var(--tint2) 56%,var(--tint2) 94%,transparent 94%);padding:0 5px}",
    ".design-goodnote .pb-en{font:600 8.6px \"Noto Sans KR\",sans-serif;letter-spacing:2px;color:var(--ac);opacity:.9}",
    ".design-goodnote .blk{margin-top:11px}",
    ".design-goodnote .blk-head{margin:0 2px 4px;padding:0}",
    ".design-goodnote .blk-title{font-size:17px;font-weight:400;color:var(--ink);line-height:1.35}",
    ".design-goodnote .blk-title::before{content:\"*\";color:#4e8fbf;margin-right:3px;font-weight:700}",
    ".design-goodnote .blk-tag{font:600 9.2px \"Noto Sans KR\",sans-serif;color:var(--faint);border:none;background:none;padding:0}",
    ".design-goodnote .formula-box{background:var(--tint);border:none;border-left:6px solid #5aab89;border-radius:10px;padding:10px 16px 9px;text-align:center}",
    ".design-goodnote .formula-main{font-size:23px;line-height:1.42;color:#22344f}",
    ".design-goodnote .formula-main mark.hl{background:transparent;color:#c4573f;padding:0}",
    ".design-goodnote .formula-note{margin-top:4px;font:600 10.8px \"Noto Sans KR\",sans-serif;color:var(--ink-soft)}",
    ".design-goodnote .bl-list{padding:0 2px}",
    ".design-goodnote .bl-list>li{padding-left:18px;font-size:14.2px;line-height:1.62;margin:2px 0}",
    ".design-goodnote .bl-list>li::before{content:\"—\";left:1px;top:0;color:var(--ink-soft);font-weight:400}",
    ".design-goodnote .bl-sub{padding-left:13px;font-size:13px;color:var(--ink-soft);line-height:1.55;font-family:\"Noto Sans KR\",sans-serif}",
    ".design-goodnote .bl-sub::before{content:\"└\";left:-1px;top:0;color:#9fb0c4;font-size:11px}",
    ".design-goodnote .card-grid{gap:9px}",
    ".design-goodnote .card-grid.has-arrow{gap:0 26px}",
    ".design-goodnote .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-goodnote .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-21px;top:50%;transform:translateY(-50%);color:#c4573f;font:700 14px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .mini-card{background:var(--tint);border:none;border-left:5px solid var(--ac2);border-radius:9px;padding:7px 11px 7px 11px;overflow:hidden}",
    ".design-goodnote .mini-card.tone-plain{background:rgba(246,249,252,.9);border-left-color:#9fb3c9}",
    ".design-goodnote .mc-bar{display:none}",
    ".design-goodnote .mc-title{font-family:\"Noto Sans KR\",sans-serif;font-size:11.6px;font-weight:800;color:var(--deep);line-height:1.4}",
    ".design-goodnote .mc-big{font-size:17px;line-height:1.42;margin:1px 0}",
    ".design-goodnote .mc-line{font-size:12.8px;line-height:1.58}",
    ".design-goodnote .mc-sub{font-family:\"Noto Sans KR\",sans-serif;font-size:11.4px;line-height:1.52}",
    ".design-goodnote .mc-small{font-family:\"Noto Sans KR\",sans-serif;font-size:10.2px;line-height:1.48}",
    ".design-goodnote .mc-ex{font-family:\"Noto Sans KR\",sans-serif;font-size:10.6px;font-weight:700;color:#2f79ab;line-height:1.5}",
    ".design-goodnote .mc-warn{font-size:12px;color:#c4573f}",
    ".design-goodnote .blk-foot{margin:4px 2px 0;font-size:12.8px;color:var(--ink-soft);font-family:\"Noto Sans KR\",sans-serif}",
    ".design-goodnote .tbl-wrap{border-top:1.5px solid var(--ac2);border-bottom:1.5px solid var(--ac2);border-radius:0}",
    ".design-goodnote .ntbl th{background:var(--tint);font:800 10.4px \"Noto Sans KR\",sans-serif;color:var(--deep);padding:6px 10px;border-bottom:1px solid var(--tint2)}",
    ".design-goodnote .ntbl td{padding:6px 10px;font-size:13.4px;border-top:1px solid rgba(110,145,190,.28);background:transparent;color:var(--ink)}",
    ".design-goodnote .blk-lead{padding-left:16px;font-size:13.8px;line-height:1.58}",
    ".design-goodnote .blk-lead::before{content:\"—\";position:absolute;left:1px;color:var(--ink-soft)}",
    ".design-goodnote .flow-row{gap:7px;margin:8px 0 2px}",
    ".design-goodnote .flow-pill{padding:5px 17px;border:none;border-radius:999px;font-size:15px;background:var(--tint);color:var(--ink)}",
    ".design-goodnote .flow-arrow{color:#c4573f;font-weight:700;font-size:14px}",
    ".design-goodnote .tf-row{gap:8px;margin:5px 0 2px}",
    ".design-goodnote .tf-box{background:rgba(246,249,252,.9);border:none;border-radius:10px;padding:9px 12px}",
    ".design-goodnote .tf-box.tf-to{background:var(--tint)}",
    ".design-goodnote .tf-main{font-size:16px;line-height:1.45}",
    ".design-goodnote .tf-pill{font:700 10px \"Noto Sans KR\",sans-serif;background:#ffe9a8;color:#5a4708;padding:2px 9px;border-radius:6px}",
    ".design-goodnote .tf-note{font:600 10px \"Noto Sans KR\",sans-serif;color:#c4573f}",
    ".design-goodnote .tf-arrow{flex:0 0 24px;color:#c4573f;font-size:20px}",
    ".design-goodnote .ex-list{gap:7px}",
    ".design-goodnote .ex-box{border:none;background:var(--tint);border-radius:10px;padding:8px 13px}",
    ".design-goodnote .ex-en{font-size:19.5px;line-height:1.4}",
    ".design-goodnote .ex-tag{font:700 10px \"Noto Sans KR\",sans-serif;background:#ffe9a8;color:#4d3d0a;padding:3px 10px;border-radius:7px}",
    ".design-goodnote .ex-sub{font:600 11px \"Noto Sans KR\",sans-serif;color:var(--ink-soft);margin-top:2px}",
    ".design-goodnote .tree-q{gap:7px;margin:4px auto 8px;background:#e6f1fb;color:var(--ink);padding:5px 17px 5px 8px;font-size:15px}",
    ".design-goodnote .tq-mark{width:20px;height:20px;background:#4e8fbf;color:#fff;font:700 10px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .tree-branches{gap:10px}",
    ".design-goodnote .tree-branch{border:none;border-radius:10px;padding:8px 10px 9px;background:var(--tint)}",
    ".design-goodnote .tree-branch.branch-yes{--ac2:#4e8fbf;--tint:#e6f2fc;--tint2:#b5d6ef;--deep:#2c6b9c}",
    ".design-goodnote .tree-branch.branch-no{--ac2:#d08a3e;--tint:#fff1e0;--tint2:#f3cda3;--deep:#9a5f1d}",
    ".design-goodnote .tb-top{gap:6px;margin-bottom:4px}",
    ".design-goodnote .tb-label{background:var(--ac2);font:700 8.6px \"Noto Sans KR\",sans-serif;padding:2px 7px;border-radius:5px}",
    ".design-goodnote .tb-head{font-size:13.2px}",
    ".design-goodnote .tb-item{background:rgba(255,255,255,.72);border:none;border-radius:8px;padding:5px 9px;margin-top:5px}",
    ".design-goodnote .tb-cond{font:700 9.4px \"Noto Sans KR\",sans-serif;color:var(--ink-soft)}",
    ".design-goodnote .tb-res{font-size:13.8px;line-height:1.4}",
    ".design-goodnote .tb-ex{font:600 10px \"Noto Sans KR\",sans-serif;color:var(--deep);margin-top:1px}",
    ".design-goodnote .check-box{background:rgba(230,242,251,.72);border:none;border-left:5px solid #4e8fbf;border-radius:9px;padding:8px 13px 9px;margin-top:4px}",
    ".design-goodnote .check-label{font:700 10.4px \"Noto Sans KR\",sans-serif;color:#3d7eb0;letter-spacing:.5px;margin-bottom:2px}",
    ".design-goodnote .check-list li{font-size:13.4px;line-height:1.68}",
    ".design-goodnote .ck-arrow{color:#c4573f;margin:0 4px}",
    ".design-goodnote .blk.blk-callout{background:rgba(255,242,206,.78);border:none;border-left:5px solid #d99a3a;border-radius:9px;padding:7px 13px;font-size:13.4px;margin-top:9px}",
    ".design-goodnote .co-label{font:700 10.4px \"Noto Sans KR\",sans-serif;color:#a8711c;margin-bottom:2px}",
    ".design-goodnote .note-final .blk{margin-top:10px}",
    ".design-goodnote .final-band .pb-badge{background:#e0b45a;color:#5a4208}",
    ".design-goodnote .cheat-table{border-top:1.5px solid #4e8fbf;border-bottom:1.5px solid #4e8fbf}",
    ".design-goodnote .ct-row{grid-template-columns:150px 1fr;border-top:1px solid rgba(110,145,190,.28)}",
    ".design-goodnote .ct-key{padding:5px 10px;font-size:13.6px;background:var(--tint);color:var(--ink);font-weight:400}",
    ".design-goodnote .ct-val{padding:5px 12px;font-size:12.8px;line-height:1.55;font-family:\"Noto Sans KR\",sans-serif}",
    ".design-goodnote .ox-box{background:transparent;border:none;border-top:1.5px dashed #e09aa8;border-bottom:1.5px dashed #e09aa8;border-radius:0;padding:8px 4px;margin-top:8px}",
    ".design-goodnote .ox-title{font-size:15.5px;font-weight:400;margin-bottom:3px}",
    ".design-goodnote .ox-title::before{content:\"*\";color:#d0697d;margin-right:3px;font-weight:700}",
    ".design-goodnote .ox-hint{font:500 9.2px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .ox-list li{grid-template-columns:15px 20px 1fr 22px;padding:2px 0}",
    ".design-goodnote .ox-check{width:12px;height:12px;border:1.4px solid #7f8da3;border-radius:3px}",
    ".design-goodnote .ox-num{font:500 10px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .ox-stmt{font-size:13px;line-height:1.5}",
    ".design-goodnote .ox-ex{font:500 9.8px \"Noto Sans KR\",sans-serif;margin-left:5px}",
    ".design-goodnote .ox-ans{width:20px;height:20px;border-radius:50%;font:700 10px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .ox-ans.ans-o{background:#bfe9d2;color:#1c6a49}",
    ".design-goodnote .ox-ans.ans-x{background:#f8c6ce;color:#a23c4f}",
    ".design-goodnote .fix-box{border:none;border-top:1.5px dashed #9dbfdd;border-radius:0;padding:8px 4px 0;margin-top:8px;background:transparent}",
    ".design-goodnote .fix-title{font-size:14.5px;font-weight:400;border-left:none;padding-left:0;line-height:1.3}",
    ".design-goodnote .fix-title::before{content:\"✓ \";color:#c4573f;font-family:\"Noto Sans KR\",sans-serif;font-weight:800}",
    ".design-goodnote .fix-note{font:500 9.2px \"Noto Sans KR\",sans-serif}",
    ".design-goodnote .fix-list{gap:2px 14px;margin-top:5px}",
    ".design-goodnote .fix-list li{font-size:12.3px;line-height:1.55}",
    ".design-goodnote .fx-check{width:11.5px;height:11.5px;border:1.4px solid #7f8da3;border-radius:3px}",
    ".design-goodnote .note-foot{margin-top:14px;padding-top:5px;border-top:1px solid rgba(110,145,190,.35);font:500 9px \"Noto Sans KR\",sans-serif}",
    "",
    "/* ============ ② TEXTBOOK — EBS·수능특강식 참고서 (스파인 바 · 큰 01 · 얇은 구분선) ============ */",
    ".sheet.design-textbook{--ink:#16233b;--ink-soft:#4d5d76;--faint:#8090a8;--hl:#ffec8f;--hl-warn:#ffdcdc;--hl-ok:#cdf0dd;--ac:#1d4ed8;--ac2:#1d4ed8;--tint:#f2f6fd;--tint2:#c7d9f7;--deep:#11243e;background:#ffffff;background-image:linear-gradient(90deg,#11243e 0,#11243e 6px,#1d4ed8 6px,#1d4ed8 7.5px,transparent 7.5px);background-repeat:no-repeat;background-size:100% 100%;color:#16233b;font-family:\"Noto Sans KR\",sans-serif;font-size:12.3px;line-height:1.64;padding:13mm 12mm 11mm 15mm}",
    ".design-textbook mark.hl{background:var(--hl);color:#11243e;font-weight:700;border-radius:2px;padding:0 2px}",
    ".design-textbook mark.hl-warn{background:var(--hl-warn);color:#b42336}",
    ".design-textbook mark.hl-ok{background:var(--hl-ok);color:#0f6b45}",
    ".design-textbook .note-cover{margin-bottom:12px}",
    ".design-textbook .cov-top{justify-content:space-between;border-bottom:1px solid #cfdbea;padding-bottom:4px;margin-bottom:8px}",
    ".design-textbook .cov-source{font-size:10px;font-weight:700;color:#5b6a82;letter-spacing:.5px}",
    ".design-textbook .cov-chip{font:700 9.4px \"Noto Sans KR\",sans-serif;color:#11243e;border:1px solid #11243e;background:#fff;padding:1px 8px;border-radius:2px}",
    ".design-textbook .cov-title-row{gap:11px}",
    ".design-textbook .cov-title{font-size:39px;font-weight:900;line-height:1.12;letter-spacing:-1.4px;color:#101f3c}",
    ".design-textbook .cov-sub{font-size:16px;font-weight:800;color:#1d4ed8;letter-spacing:.2px}",
    ".design-textbook .cov-tagline{margin-top:5px;font-size:11.2px;font-weight:500;color:#5b6a82}",
    ".design-textbook .note-legend{display:none}",
    ".design-textbook .cov-fixes{display:block;margin-top:12px;border-top:2px solid #11243e;border-bottom:1px solid #11243e;padding:7px 0 8px}",
    ".design-textbook .cf-tile{display:inline-flex;flex-direction:row;align-items:baseline;gap:6px;background:none;color:#11243e;padding:0;border-radius:0;text-align:left}",
    ".design-textbook .cf-tile strong{font-size:11.8px;font-weight:900;color:#1d4ed8}",
    ".design-textbook .cf-tile span{font-size:9.4px;font-weight:600;color:#8090a8}",
    ".design-textbook .cf-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:4px 14px;margin-top:6px}",
    ".design-textbook .cf-list li{background:none;padding:0;gap:6px;align-items:flex-start;border-radius:0}",
    ".design-textbook .cf-num{width:14px;height:14px;border-radius:2px;background:#11243e;font:700 8.4px \"Noto Sans KR\",sans-serif;margin-top:1px}",
    ".design-textbook .cf-label{font-size:10.2px;font-weight:800;color:#14264a;line-height:1.35}",
    ".design-textbook .cf-sub{font-size:9.2px;font-weight:500;color:#5b6a82;line-height:1.35}",
    ".design-textbook .note-sections{counter-reset:tsec}",
    ".design-textbook .note-section{counter-increment:tsec;margin-top:19px}",
    ".design-textbook .part-band{align-items:flex-end;gap:12px;border-bottom:2.5px solid #11243e;padding:0 0 5px;margin-bottom:2px}",
    ".design-textbook .pb-badge{order:0;background:none;color:#11243e;font-size:0;padding:0;border-radius:0;line-height:1;flex:none;text-align:center}",
    ".design-textbook .pb-badge::before{content:counter(tsec,decimal-leading-zero);display:block;font:900 34px/0.86 \"Noto Sans KR\",sans-serif;letter-spacing:-1.6px;color:#11243e}",
    ".design-textbook .pb-badge::after{content:\"PART\";display:block;font:800 6.6px/1 \"Noto Sans KR\",sans-serif;letter-spacing:1.8px;color:#1d4ed8;margin-top:4px}",
    ".design-textbook .pb-title{font-size:21.5px;font-weight:900;color:#101f3c;letter-spacing:-.5px;line-height:1.25;padding-bottom:1px}",
    ".design-textbook .pb-en{margin-left:auto;font:700 8.2px \"Noto Sans KR\",sans-serif;letter-spacing:2px;color:#8090a8;padding-bottom:3px}",
    ".design-textbook .blk{margin-top:11px}",
    ".design-textbook .blk-head{align-items:baseline;justify-content:space-between;border-left:3px solid #1d4ed8;padding-left:8px;margin-bottom:5px}",
    ".design-textbook .blk-title{font-size:13.8px;font-weight:800;color:#101f3c;letter-spacing:-.2px;line-height:1.4}",
    ".design-textbook .blk-tag{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#5b6a82;border:1px solid #cfdbea;border-radius:2px;padding:0.5px 6px;background:#fff}",
    ".design-textbook .formula-box{background:#f4f8fe;border:none;border-top:2.5px solid #11243e;border-bottom:1px solid #c7d9f7;border-radius:0;padding:9px 14px}",
    ".design-textbook .formula-main{font-size:19px;font-weight:900;color:#101f3c;line-height:1.45}",
    ".design-textbook .formula-main mark.hl{background:#ffec8f;color:#11243e;font-weight:900;padding:0 2px}",
    ".design-textbook .formula-note{font-size:10.4px;font-weight:600;color:#5b6a82;margin-top:3px}",
    ".design-textbook .bl-list{padding:0 2px}",
    ".design-textbook .bl-list>li{padding-left:14px;font-size:12.2px;line-height:1.64;margin:2px 0}",
    ".design-textbook .bl-list>li::before{content:\"▪\";left:0;top:0;color:#1d4ed8;font-size:9px}",
    ".design-textbook .bl-sub{padding-left:11px;font-size:11.4px;color:var(--ink-soft);line-height:1.58}",
    ".design-textbook .bl-sub::before{content:\"└\";left:-10px;top:0;color:#9aabc0}",
    ".design-textbook .card-grid{gap:0 20px;margin-top:2px}",
    ".design-textbook .card-grid.has-arrow{gap:0 24px}",
    ".design-textbook .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-textbook .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-19px;top:50%;transform:translateY(-50%);color:#1d4ed8;font:700 12px \"Noto Sans KR\",sans-serif}",
    ".design-textbook .mini-card{background:transparent;border:none;border-top:1px solid #b9cbe6;border-radius:0;padding:5px 0 3px;overflow:visible}",
    ".design-textbook .mc-bar{display:none}",
    ".design-textbook .mc-title{font-size:12.2px;font-weight:800;color:#1d4ed8;line-height:1.4}",
    ".design-textbook .mc-big{font-size:14.6px;font-weight:900;color:#11243e;line-height:1.42;margin:2px 0}",
    ".design-textbook .mc-line{font-size:11.6px;line-height:1.58;color:#22324d}",
    ".design-textbook .mc-sub{font-size:11px;color:#4d5d76;line-height:1.52;margin-top:1px}",
    ".design-textbook .mc-small{font-size:10px;font-weight:500;color:#64748b;line-height:1.48;margin-top:1px}",
    ".design-textbook .mc-ex{font-size:10.6px;font-weight:700;color:#1d4ed8;margin-top:2px}",
    ".design-textbook .mc-warn{font-size:10.6px;font-weight:800;color:#b42336;margin-top:2px}",
    ".design-textbook .blk-foot{font-size:11.2px;color:#4d5d76;margin:5px 2px 0}",
    ".design-textbook .tbl-wrap{border-top:2px solid #11243e;border-bottom:1.5px solid #11243e;border-radius:0}",
    ".design-textbook .ntbl th{background:#eef4ff;color:#11243e;font:800 10px \"Noto Sans KR\",sans-serif;padding:5px 10px;border-bottom:1px solid #11243e}",
    ".design-textbook .ntbl td{padding:5px 10px;font-size:11.2px;border-top:1px solid #e3e9f2;color:#22324d}",
    ".design-textbook .ntbl tbody tr:nth-child(even) td{background:#f7f9fd}",
    ".design-textbook .ntbl td.td-c0{font-weight:800;color:#11243e}",
    ".design-textbook .blk-lead{font-size:11.8px;color:#22324d;margin:2px 2px 0}",
    ".design-textbook .flow-row{justify-content:flex-start;gap:7px;margin:5px 0 1px}",
    ".design-textbook .flow-pill{border:1px solid #c7d9f7;background:#f2f6fd;color:#14264a;font-size:11.2px;font-weight:700;border-radius:3px;padding:4px 13px}",
    ".design-textbook .flow-arrow{color:#1d4ed8;font-weight:800}",
    ".design-textbook .tf-row{gap:8px}",
    ".design-textbook .tf-box{background:#f7f9fd;border:none;border-top:1.5px solid #11243e;border-radius:0;padding:7px 11px}",
    ".design-textbook .tf-box.tf-to{background:#eef4ff;border-top-color:#1d4ed8}",
    ".design-textbook .tf-main{font-size:13.4px;font-weight:800;color:#101f3c}",
    ".design-textbook .tf-pill{font-size:9.2px;font-weight:700;background:#dbe8ff;color:#1440a8;padding:1.5px 7px;border-radius:2px}",
    ".design-textbook .tf-box.tf-to .tf-pill{background:#1d4ed8;color:#fff}",
    ".design-textbook .tf-note{font-size:9.4px;font-weight:700;color:#b42336}",
    ".design-textbook .tf-arrow{flex:0 0 22px;color:#1d4ed8;font-weight:800;font-size:16px}",
    ".design-textbook .ex-list{gap:6px}",
    ".design-textbook .ex-box{border:none;border-left:3px solid #1d4ed8;background:#f7f9fd;border-radius:0;padding:7px 11px}",
    ".design-textbook .ex-en{font-size:16px;font-weight:800;color:#101f3c}",
    ".design-textbook .ex-tag{font-size:9.2px;font-weight:700;background:#11243e;color:#fff;padding:2px 8px;border-radius:2px}",
    ".design-textbook .ex-sub{font-size:10.6px;color:#4d5d76;margin-top:2px}",
    ".design-textbook .tree-q{background:#11243e;color:#fff;border-radius:2px;font-size:12px;font-weight:800;padding:4px 15px 4px 5px;gap:7px}",
    ".design-textbook .tq-mark{width:18px;height:18px;border-radius:2px;background:#1d4ed8;color:#fff;font:800 9px \"Noto Sans KR\",sans-serif}",
    ".design-textbook .tree-branches{gap:10px}",
    ".design-textbook .tree-branch{background:#f8fafd;border:none;border-top:2px solid var(--ac2);border-radius:0;padding:7px 9px}",
    ".design-textbook .tree-branch.branch-yes{--ac2:#1d4ed8;--tint:#eef4ff;--tint2:#c7d9f7;--deep:#1440a8}",
    ".design-textbook .tree-branch.branch-no{--ac2:#c2410c;--tint:#fff5ec;--tint2:#f3d4b8;--deep:#b45309}",
    ".design-textbook .tb-top{gap:6px;margin-bottom:3px}",
    ".design-textbook .tb-label{background:var(--ac2);color:#fff;font:800 8.2px \"Noto Sans KR\",sans-serif;padding:1.5px 6px;border-radius:2px}",
    ".design-textbook .tb-head{font-size:11.4px;font-weight:800;color:#14264a}",
    ".design-textbook .tb-item{background:transparent;border:none;border-bottom:1px solid #e3e9f2;border-radius:0;padding:4px 1px;margin-top:0}",
    ".design-textbook .tb-cond{font-size:9.2px;font-weight:700;color:#64748b}",
    ".design-textbook .tb-res{font-size:11.8px;font-weight:800;color:#101f3c}",
    ".design-textbook .tb-ex{font-size:9.8px;font-weight:600;color:#1d4ed8}",
    ".design-textbook .check-box{background:#f4f9fd;border:none;border-left:3px solid #0f766e;border-radius:0;padding:7px 11px;margin-top:4px}",
    ".design-textbook .check-label{font-size:10px;font-weight:800;color:#0f766e;letter-spacing:.4px;margin-bottom:1px}",
    ".design-textbook .check-list li{font-size:11.6px;line-height:1.68;color:#22324d}",
    ".design-textbook .ck-arrow{color:#1d4ed8;margin:0 4px}",
    ".design-textbook .blk.blk-callout{background:#fff8e8;border:none;border-left:3px solid #d97706;border-radius:0;padding:7px 11px;margin-top:9px;font-size:11.6px}",
    ".design-textbook .co-label{font-size:10px;font-weight:800;color:#b45309;margin-bottom:1px}",
    ".design-textbook .final-band{background:#11243e;border-bottom:none;border-radius:0;padding:8px 12px;margin-top:20px;align-items:center;gap:10px}",
    ".design-textbook .final-band .pb-badge{font-size:9px;font-weight:800;letter-spacing:.4px;color:#11243e;background:#f0b429;padding:2px 8px;border-radius:2px;line-height:1.4}",
    ".design-textbook .final-band .pb-badge::before,.design-textbook .final-band .pb-badge::after{display:none}",
    ".design-textbook .final-band .pb-badge::after{content:\"\"}",
    ".design-textbook .final-band .pb-title{font-size:18px;color:#fff;letter-spacing:-.3px}",
    ".design-textbook .final-band .pb-en{color:#9fb0c9}",
    ".design-textbook .note-final .blk{margin-top:11px}",
    ".design-textbook .cheat-table{border-top:1.5px solid #11243e;border-bottom:1.5px solid #11243e;border-radius:0}",
    ".design-textbook .ct-row{grid-template-columns:140px 1fr;border-top:1px solid #e3e9f2}",
    ".design-textbook .ct-key{padding:5px 8px;font-size:10.8px;font-weight:800;color:#14264a;background:#f1f5fb}",
    ".design-textbook .ct-val{padding:5px 10px;font-size:10.8px;line-height:1.52;color:#22324d}",
    ".design-textbook .ox-box{border:none;border-top:1.5px solid #11243e;border-bottom:1.5px solid #11243e;border-radius:0;background:transparent;padding:7px 2px;margin-top:10px}",
    ".design-textbook .ox-title{font-size:12px;font-weight:800;color:#9f1239}",
    ".design-textbook .ox-hint{font-size:8.8px;font-weight:500;color:#94a3b8;margin-left:7px}",
    ".design-textbook .ox-list li{padding:2px 0;border-bottom:1px dashed #e3e9f2}",
    ".design-textbook .ox-list li:last-child{border-bottom:none}",
    ".design-textbook .ox-check{width:11px;height:11px;border:1.4px solid #94a3b8;border-radius:2px}",
    ".design-textbook .ox-stmt{font-size:11px;line-height:1.5;color:#22324d}",
    ".design-textbook .ox-ans{width:16px;height:16px;border-radius:2px;font:800 9px \"Noto Sans KR\",sans-serif}",
    ".design-textbook .ox-ans.ans-o{background:#0f766e;color:#fff}",
    ".design-textbook .ox-ans.ans-x{background:#dc2626;color:#fff}",
    ".design-textbook .fix-box{border:none;border-top:1.5px solid #11243e;border-radius:0;background:transparent;padding:7px 2px 0;margin-top:10px}",
    ".design-textbook .fix-title{font-size:11.6px;font-weight:800;color:#101f3c}",
    ".design-textbook .fix-list{gap:2px 14px;margin-top:5px}",
    ".design-textbook .fix-list li{font-size:10.8px;line-height:1.52;color:#22324d}",
    ".design-textbook .fx-check{width:11px;height:11px;border:1.4px solid #94a3b8;border-radius:2px}",
    ".design-textbook .note-foot{border-top:2px solid #11243e;margin-top:16px;padding-top:5px;font:600 8.6px \"Noto Sans KR\",sans-serif;color:#8090a8}",
    "",
    "/* ============ ③ CHEAT — 블랙+네온옐로/코랄 2쪽 초압축 포켓 요약지 ============ */",
    ".sheet.design-cheat{--ink:#0f172a;--ink-soft:#374151;--faint:#6b7280;--hl:#ffe94a;--hl-warn:#ffd1d1;--hl-ok:#c8f5dc;--ac:#111827;--ac2:#2563eb;--tint:#fff6bf;--tint2:#ffe94a;--deep:#111827;background:#ffffff;color:#0f172a;font-family:\"Noto Sans KR\",sans-serif;font-size:10.4px;line-height:1.42;padding:0 8mm 7mm}",
    ".design-cheat mark.hl{background:#ffe94a;color:#0f172a;font-weight:800;border-radius:2px;padding:0 2px}",
    ".design-cheat mark.hl-warn{background:#ffd1d1;color:#c81e1e}",
    ".design-cheat mark.hl-ok{background:#c8f5dc;color:#0b7a45}",
    ".design-cheat .note-cover{margin:0 -8mm 6px;padding:5.5mm 8mm 4.5mm;background:#0f172a;color:#fff;border-bottom:3.5px solid #ffe94a}",
    ".design-cheat .cov-top{border-bottom:1px solid rgba(255,255,255,.2);padding-bottom:3px;margin-bottom:4px}",
    ".design-cheat .cov-source{font-size:9.6px;font-weight:700;color:#ffe94a;letter-spacing:.3px}",
    ".design-cheat .cov-chip{font-size:9px;font-weight:800;background:#ff5a47;color:#fff;border:none;padding:2px 8px;border-radius:3px}",
    ".design-cheat .cov-title-row{gap:8px;margin-top:4px}",
    ".design-cheat .cov-title{font-size:27px;font-weight:900;line-height:1.08;letter-spacing:-.9px;color:#fff}",
    ".design-cheat .cov-sub{font-size:13.5px;font-weight:900;color:#ff6b5e;letter-spacing:.2px}",
    ".design-cheat .cov-tagline{display:none}",
    ".design-cheat .note-legend{display:none}",
    ".design-cheat .cov-fixes{gap:4px;margin-top:7px;align-items:center}",
    ".design-cheat .cf-tile{flex:0 0 auto;flex-direction:row;align-items:baseline;gap:4px;background:#ff5a47;color:#fff;padding:2px 8px;border-radius:3px}",
    ".design-cheat .cf-tile strong{font-size:9.4px;font-weight:900}",
    ".design-cheat .cf-tile span{font-size:8.2px;font-weight:700;color:#ffe0dc}",
    ".design-cheat .cf-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:3px;flex:1}",
    ".design-cheat .cf-list li{background:#ffe94a;color:#0f172a;border-radius:3px;padding:1.5px 6px;gap:4px;align-items:center}",
    ".design-cheat .cf-num{width:12px;height:12px;background:#0f172a;color:#ffe94a;font:800 7.6px \"Noto Sans KR\",sans-serif;border-radius:2px}",
    ".design-cheat .cf-body{flex-direction:row;align-items:baseline;gap:3px}",
    ".design-cheat .cf-label{font-size:9px;font-weight:900;color:#0f172a}",
    ".design-cheat .cf-sub{font-size:8.2px;font-weight:600;color:#4a3d00}",
    ".design-cheat .note-sections{column-count:2;column-gap:7mm;column-rule:1px solid #d7dce3}",
    ".design-cheat .note-section{margin:0 0 9px;break-inside:auto;min-width:0}",
    ".design-cheat .note-section:last-child{margin-bottom:0}",
    ".design-cheat .part-band{background:#0f172a;border-bottom:none;border-radius:3px;padding:3px 8px 3px 4px;gap:7px;break-after:avoid}",
    ".design-cheat .pb-badge{background:#ffe94a;color:#0f172a;font:900 8.4px \"Noto Sans KR\",sans-serif;letter-spacing:.3px;padding:2px 6px;border-radius:2px}",
    ".design-cheat .pb-title{font-size:13.8px;font-weight:900;color:#fff;letter-spacing:-.1px;line-height:1.28}",
    ".design-cheat .pb-en{font:700 7.2px \"Noto Sans KR\",sans-serif;letter-spacing:1.6px;color:#9ca3af}",
    ".design-cheat .blk{margin-top:5px;break-inside:avoid}",
    ".design-cheat .blk-head{margin-bottom:2px;break-after:avoid}",
    ".design-cheat .blk-title{display:inline-block;font-size:10.8px;font-weight:900;color:#0f172a;padding:1px 5px;background:#ffe94a;border-radius:2px;line-height:1.42}",
    ".design-cheat .blk-tag{font:700 8.4px \"Noto Sans KR\",sans-serif;color:#6b7280;border:none;background:none;padding:0}",
    ".design-cheat .bdg{border-radius:2px;font-size:7.8px;padding:1.5px 5px;margin-left:4px;vertical-align:1px}",
    ".design-cheat .bdg[data-badge=\"예외\"],.design-cheat .bdg[data-badge=\"함정\"],.design-cheat .bdg[data-badge=\"수정\"]{background:#e0432f}",
    ".design-cheat .formula-box{background:#fffbe0;border:none;border-left:4px solid #0f172a;border-radius:2px;padding:5px 8px;text-align:center}",
    ".design-cheat .formula-main{font-size:13.4px;font-weight:900;color:#0f172a;line-height:1.36}",
    ".design-cheat .formula-main mark.hl{background:transparent;color:#e0432f;font-weight:900;padding:0}",
    ".design-cheat .formula-note{font-size:8.8px;font-weight:600;color:#374151;margin-top:2px;line-height:1.4}",
    ".design-cheat .bl-list>li{padding-left:10px;font-size:10.4px;line-height:1.44;margin:1.5px 0}",
    ".design-cheat .bl-list>li::before{content:\"▪\";left:0;top:0;color:#e0432f;font-size:8px}",
    ".design-cheat .bl-sub{padding-left:9px;font-size:9.4px;color:#4b5563;line-height:1.38}",
    ".design-cheat .bl-sub::before{content:\"└\";left:-9px;top:0;color:#9ca3af}",
    ".design-cheat .card-grid{gap:5px}",
    ".design-cheat .card-grid.has-arrow{gap:0 16px}",
    ".design-cheat .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-cheat .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-12px;top:50%;transform:translateY(-50%);color:#e0432f;font:800 10px \"Noto Sans KR\",sans-serif}",
    ".design-cheat .mini-card{background:#f7f8fa;border:none;border-left:3px solid var(--ac2);border-radius:2px;padding:4px 7px}",
    ".design-cheat .mini-card.tone-rose,.design-cheat .mini-card.tone-amber{border-left-color:#e0432f}",
    ".design-cheat .mc-bar{display:none}",
    ".design-cheat .mc-title{font-size:9.4px;font-weight:800;color:#0f172a;line-height:1.36}",
    ".design-cheat .mc-big{font-size:11px;font-weight:900;color:#0f172a;line-height:1.36;margin:0}",
    ".design-cheat .mc-only .mc-big{text-align:center}",
    ".design-cheat .mc-line{font-size:9.8px;line-height:1.42;color:#0f172a}",
    ".design-cheat .mc-sub{font-size:9.2px;color:#374151;line-height:1.38;margin-top:1px}",
    ".design-cheat .mc-small{font-size:8.6px;font-weight:500;color:#6b7280;line-height:1.36}",
    ".design-cheat .mc-ex{font-size:8.8px;font-weight:700;color:#1d4ed8;margin-top:1px;line-height:1.36}",
    ".design-cheat .mc-warn{font-size:9px;font-weight:800;color:#d92d20;margin-top:1px}",
    ".design-cheat .blk-foot{display:inline-block;font-size:9px;font-weight:700;color:#374151;margin:2px 0 0;padding:1.5px 5px;background:#f1f3f6;border-radius:2px;line-height:1.38}",
    ".design-cheat .tbl-wrap{border:1px solid #0f172a;border-radius:2px}",
    ".design-cheat .ntbl th{background:#0f172a;color:#ffe94a;font:800 8.6px \"Noto Sans KR\",sans-serif;padding:2.5px 5px;border-bottom:none}",
    ".design-cheat .ntbl td{padding:2.5px 5px;font-size:9.6px;border-top:1px solid #e2e5ea;color:#0f172a}",
    ".design-cheat .ntbl tbody tr:nth-child(even) td{background:#f7f8fa}",
    ".design-cheat .blk-lead{font-size:10.2px;color:#0f172a;margin:1px 0 0;line-height:1.44}",
    ".design-cheat .flow-row{justify-content:center;gap:4px;margin:4px 0 1px}",
    ".design-cheat .flow-pill{font-size:10.2px;font-weight:800;padding:2.5px 9px;border-radius:2px;background:#eef2ff;color:#0f172a}",
    ".design-cheat .flow-arrow{color:#e0432f;font-weight:900}",
    ".design-cheat .tf-row{gap:5px;margin:2px 0}",
    ".design-cheat .tf-box{background:#f7f8fa;border:none;border-top:2px solid #0f172a;border-radius:2px;padding:4px 6px}",
    ".design-cheat .tf-box.tf-to{background:#fffbe0;border-top-color:#2563eb}",
    ".design-cheat .tf-main{font-size:10.4px;font-weight:800;color:#0f172a;line-height:1.36}",
    ".design-cheat .tf-pill{font-size:8.6px;font-weight:800;background:#ffe94a;color:#0f172a;padding:0.5px 5px;border-radius:2px}",
    ".design-cheat .tf-note{font-size:8.6px;font-weight:700;color:#d92d20}",
    ".design-cheat .tf-arrow{flex:0 0 16px;color:#e0432f;font-weight:900}",
    ".design-cheat .ex-list{gap:5px}",
    ".design-cheat .ex-box{border:none;border-left:3px solid var(--ac2);background:#f7f8fa;border-radius:2px;padding:4px 7px}",
    ".design-cheat .ex-en{font-size:11.6px;font-weight:800;color:#0f172a}",
    ".design-cheat .ex-tag{font-size:8.6px;font-weight:800;background:#0f172a;color:#ffe94a;padding:1px 6px;border-radius:2px}",
    ".design-cheat .ex-sub{font-size:8.6px;font-weight:500;color:#4b5563;line-height:1.36}",
    ".design-cheat .tree-q{margin:2px auto 4px;background:#0f172a;color:#ffe94a;font-size:10.2px;font-weight:800;padding:2px 10px 2px 3px;border-radius:3px;gap:5px}",
    ".design-cheat .tq-mark{width:15px;height:15px;border-radius:2px;background:#e0432f;color:#fff;font:900 8px \"Noto Sans KR\",sans-serif}",
    ".design-cheat .tree-branches{gap:6px}",
    ".design-cheat .tree-branch{background:#f7f8fa;border:none;border-top:2.5px solid var(--ac2);border-radius:2px;padding:5px 7px}",
    ".design-cheat .tree-branch.branch-yes{--ac2:#2563eb;--tint:#eef2ff;--tint2:#c7d2fe;--deep:#1d4ed8}",
    ".design-cheat .tree-branch.branch-no{--ac2:#e0432f;--tint:#fff1ee;--tint2:#fdbfb6;--deep:#b42318}",
    ".design-cheat .tb-top{gap:4px;margin-bottom:3px}",
    ".design-cheat .tb-label{background:var(--ac2);color:#fff;font:900 7.8px \"Noto Sans KR\",sans-serif;padding:1.5px 5px;border-radius:2px}",
    ".design-cheat .tb-head{font-size:10px;font-weight:800;color:#0f172a;line-height:1.34}",
    ".design-cheat .tb-item{background:transparent;border:none;border-top:1px solid #e2e5ea;border-radius:0;padding:2px 0 0;margin-top:2px}",
    ".design-cheat .tb-cond{font-size:8.2px;font-weight:800;color:#6b7280}",
    ".design-cheat .tb-res{font-size:9.6px;font-weight:800;color:#0f172a;line-height:1.32}",
    ".design-cheat .tb-ex{font-size:8.6px;font-weight:500;color:#2563eb}",
    ".design-cheat .check-box{display:none}",
    ".design-cheat .blk-check{display:none}",
    ".design-cheat .bl-sub,.design-cheat .mc-small,.design-cheat .ex-sub,.design-cheat .tf-from .tf-note,.design-cheat .ox-ex{display:none}",
    ".design-cheat .blk-notitle .bl-list>li:not(.li-bdg){display:none}",
    ".design-cheat .blk.blk-callout{background:#fff4ea;border:none;border-left:4px solid #ff5a47;border-radius:2px;padding:5px 8px;margin-top:5px;font-size:10.2px}",
    ".design-cheat .co-label{font-size:9px;font-weight:900;color:#b42318;margin-bottom:1px}",
    ".design-cheat .final-band{background:#0f172a;border-bottom:2.5px solid #ffe94a;border-radius:3px;padding:3px 8px 3px 4px;margin-bottom:0}",
    ".design-cheat .final-band .pb-badge{background:#ff5a47;color:#fff}",
    ".design-cheat .final-band .pb-title{color:#ffe94a}",
    ".design-cheat .note-final{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:9px;row-gap:7px;align-items:start;margin-top:8px;break-inside:avoid}",
    ".design-cheat .note-final .final-band{grid-column:1 / -1}",
    ".design-cheat .note-final .blk{grid-column:1;grid-row:2;margin-top:0}",
    ".design-cheat .note-final .ox-box{grid-column:2;grid-row:2;margin-top:0}",
    ".design-cheat .note-final .fix-box{grid-column:1 / -1;margin-top:0}",
    ".design-cheat .cheat-table{border:1px solid #0f172a;border-radius:3px}",
    ".design-cheat .ct-row{grid-template-columns:118px 1fr;border-top:1px solid #e2e5ea}",
    ".design-cheat .ct-key{font-size:9.8px;font-weight:900;color:#0f172a;background:#fff3b0;padding:3px 6px}",
    ".design-cheat .ct-val{font-size:10px;padding:3px 8px;line-height:1.42;color:#0f172a}",
    ".design-cheat .ox-box{border:1px solid #fdbfb6;border-radius:3px;background:#fffaf9;padding:6px 9px 7px;margin-top:6px}",
    ".design-cheat .ox-title{font-size:10.8px;font-weight:900;color:#b42318;margin-bottom:1px}",
    ".design-cheat .ox-hint{font-size:8.2px;font-weight:600;color:#6b7280;margin-left:6px}",
    ".design-cheat .ox-list li{grid-template-columns:11px 17px 1fr 16px;column-gap:4px;padding:2px 0}",
    ".design-cheat .ox-check{width:9.5px;height:9.5px;border:1.2px solid #6b7280;border-radius:2px}",
    ".design-cheat .ox-num{font-size:8.4px;font-weight:700;color:#6b7280}",
    ".design-cheat .ox-stmt{font-size:9.8px;line-height:1.38;color:#0f172a}",
    ".design-cheat .ox-ans{width:14px;height:14px;border-radius:2px;font:900 8px \"Noto Sans KR\",sans-serif}",
    ".design-cheat .ox-ans.ans-o{background:#15803d;color:#fff}",
    ".design-cheat .ox-ans.ans-x{background:#e0432f;color:#fff}",
    ".design-cheat .fix-box{border:1px dashed #9ca3af;border-radius:3px;padding:6px 9px 7px;margin-top:5px;background:#fafafa}",
    ".design-cheat .fix-title{font-size:10.4px;font-weight:900;color:#0f172a}",
    ".design-cheat .fix-note{font-size:8.2px;font-weight:600;color:#6b7280;margin-left:6px}",
    ".design-cheat .fix-list{gap:2px 12px;margin-top:3px}",
    ".design-cheat .fix-list li{font-size:9.6px;line-height:1.42;color:#0f172a}",
    ".design-cheat .fx-check{width:9.5px;height:9.5px;border:1.2px solid #6b7280;border-radius:2px;margin-top:2.5px}",
    ".design-cheat .note-foot{display:none}",
    "",
    "/* ============ ④ INFOGRAPHIC — 딥그린×오커골드 에디토리얼 매거진 ============ */",
    ".sheet.design-infographic{--ink:#173c35;--ink-soft:#4b6a63;--faint:#7d968f;--hl:#ffe08a;--hl-warn:#ffd0c7;--hl-ok:#c6efdc;--deep-g:#124c38;--gold:#c98a1e;--line:#d5e5df;--ac:#159a7f;--ac2:#0e6b58;--tint:#edf5f1;--tint2:#cfe3dc;--deep:#0e6b58;background:#f7f9f6;color:#173c35;font-family:\"Noto Sans KR\",sans-serif;font-size:12px;line-height:1.62;padding:0 11mm 11mm}",
    ".design-infographic .tone-sky{--ac:#3a9fd4;--ac2:#2b8cc0;--tint:#edf6fb;--tint2:#c5e4f4;--deep:#1d6f9c}",
    ".design-infographic .tone-mint{--ac:#3c9d78;--ac2:#2f8a68;--tint:#eaf6f1;--tint2:#bfe3d6;--deep:#1d6b55}",
    ".design-infographic .tone-rose{--ac:#e0616f;--ac2:#cc4f5f;--tint:#fdefee;--tint2:#f6c9c9;--deep:#a33a48}",
    ".design-infographic .tone-lavender{--ac:#7c6bc0;--ac2:#6a59ad;--tint:#f1eefb;--tint2:#d3cbee;--deep:#54448f}",
    ".design-infographic .tone-amber{--ac:#e0a11f;--ac2:#c98d12;--tint:#fbf3e0;--tint2:#eed9a8;--deep:#8a5a00}",
    ".design-infographic .tone-plain{--ac:#8aa0a8;--ac2:#7a9099;--tint:#f2f6f5;--tint2:#d2dedb;--deep:#56696f}",
    ".design-infographic mark.hl{background:var(--hl);color:#173c35;border-radius:2px;padding:0 2px;font-weight:700}",
    ".design-infographic mark.hl-warn{background:var(--hl-warn);color:#9c2f1c}",
    ".design-infographic mark.hl-ok{background:var(--hl-ok);color:#0b6b4a}",
    ".design-infographic .bdg{border-radius:999px;font-size:8.4px;padding:1.5px 6px}",
    ".design-infographic .note-cover{margin:0 -11mm 16px;background:#124c38;color:#fff;padding:10mm 11mm 7mm;border-radius:0;border-bottom:5px solid #c98a1e}",
    ".design-infographic .cov-top{margin-bottom:7px;border-bottom:1px solid rgba(255,255,255,.22);padding-bottom:4px}",
    ".design-infographic .cov-source{font-size:9.6px;font-weight:700;color:#bcdccf;letter-spacing:1.2px}",
    ".design-infographic .cov-chip{font:700 9px \"Noto Sans KR\",sans-serif;color:#fff;background:transparent;border:1px solid rgba(255,255,255,.45);padding:2px 10px;border-radius:999px}",
    ".design-infographic .cov-title-row{gap:11px}",
    ".design-infographic .cov-title{font-size:38px;font-weight:900;line-height:1.1;letter-spacing:-1.3px;color:#fff}",
    ".design-infographic .cov-sub{font-size:16px;font-weight:700;color:#e8c37a;letter-spacing:.2px}",
    ".design-infographic .cov-tagline{margin-top:5px;font-size:10.8px;font-weight:500;color:#bcdccf;letter-spacing:.2px}",
    ".design-infographic .note-legend{margin-top:9px;font:600 9.2px \"Noto Sans KR\",sans-serif;color:#bcdccf;gap:4px}",
    ".design-infographic .lg{padding:2px 9px;border-radius:999px;font-weight:700}",
    ".design-infographic .lg-key{background:#ffe08a;color:#4a3200}",
    ".design-infographic .lg-ok{background:#c6efdc;color:#0b5b41}",
    ".design-infographic .lg-warn{background:#ffd0c7;color:#8c2a19}",
    ".design-infographic .lg-tip{background:#ddd6fe;color:#3f2f80}",
    ".design-infographic .cov-fixes{gap:7px;margin-top:12px}",
    ".design-infographic .cf-tile{flex:0 0 92px;background:#c98a1e;color:#fff;border-radius:6px;padding:7px 5px}",
    ".design-infographic .cf-tile strong{font-size:12px;font-weight:900;letter-spacing:.2px}",
    ".design-infographic .cf-tile span{font:600 8.4px \"Noto Sans KR\",sans-serif;color:#fbe6c2}",
    ".design-infographic .cf-list{gap:5px;grid-template-columns:repeat(auto-fit,minmax(112px,1fr))}",
    ".design-infographic .cf-list li{background:rgba(255,255,255,.08);border:none;border-left:2px solid #c98a1e;border-radius:3px;padding:5px 8px;align-items:center}",
    ".design-infographic .cf-num{width:14px;height:14px;background:#c98a1e;color:#fff;font:800 8px \"Noto Sans KR\",sans-serif;border-radius:2px}",
    ".design-infographic .cf-label{font-size:10px;font-weight:800;color:#fff;line-height:1.3}",
    ".design-infographic .cf-sub{font:500 8.4px \"Noto Sans KR\",sans-serif;color:#bcdccf;line-height:1.3}",
    ".design-infographic .note-sections{counter-reset:infosec}",
    ".design-infographic .note-section{counter-increment:infosec;margin-top:18px}",
    ".design-infographic .part-band{align-items:baseline;gap:11px;border-bottom:1px solid #cfe3dc;padding:0 0 6px;margin-bottom:7px}",
    ".design-infographic .pb-badge{background:none;color:#c98a1e;font-size:0;padding:0;border-radius:0;flex:none;line-height:1}",
    ".design-infographic .pb-badge::before{content:counter(infosec,decimal-leading-zero);font:900 31px/0.86 \"Noto Sans KR\",sans-serif;letter-spacing:-1.2px;color:#c98a1e}",
    ".design-infographic .pb-title{font-size:21px;font-weight:800;color:#0b3f34;letter-spacing:-.4px;line-height:1.25}",
    ".design-infographic .pb-en{margin-left:auto;font:700 8px \"Noto Sans KR\",sans-serif;letter-spacing:1.8px;color:#7d968f}",
    ".design-infographic .blk{background:transparent;border:none;border-radius:0;padding:0;margin-top:13px;box-shadow:none}",
    ".design-infographic .blk-head{align-items:baseline;margin-bottom:5px}",
    ".design-infographic .blk-title{font-size:13.6px;font-weight:800;color:#12433a;letter-spacing:-.2px;line-height:1.4}",
    ".design-infographic .blk-title::before{content:\"\";display:inline-block;width:7px;height:7px;background:#c98a1e;margin-right:6px;vertical-align:2px}",
    ".design-infographic .blk-tag{font:700 8.4px \"Noto Sans KR\",sans-serif;background:#c98a1e;color:#fff;padding:1.5px 8px;border-radius:999px;border:none;letter-spacing:.2px}",
    ".design-infographic .blk-lead{font-size:11px;color:#4b6a63;line-height:1.55}",
    ".design-infographic .formula-box{background:#eaf3ef;border:none;border-radius:9px;padding:11px 13px;text-align:center}",
    ".design-infographic .formula-main{font-size:18.5px;font-weight:800;color:#0b3f34;line-height:1.45}",
    ".design-infographic .formula-note{font-size:10.2px;font-weight:600;color:#55766e;margin-top:4px}",
    ".design-infographic .bl-list>li{padding-left:16px;font-size:11.6px;line-height:1.58;margin:2.5px 0}",
    ".design-infographic .bl-list>li::before{content:\"\";position:absolute;left:3px;top:7px;width:6px;height:6px;border-radius:0;background:#c98a1e}",
    ".design-infographic .bl-sub{padding-left:11px;font-size:10.6px;color:#55766e;line-height:1.52}",
    ".design-infographic .bl-sub::before{content:\"↳ \";color:#9bb5ad}",
    ".design-infographic .card-grid{gap:8px}",
    ".design-infographic .card-grid.has-arrow{gap:0 20px}",
    ".design-infographic .mini-card{background:var(--tint);border:none;border-radius:8px;padding:8px 11px 8px 12px;overflow:hidden}",
    ".design-infographic .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-infographic .card-grid.has-arrow .mini-card + .mini-card::after{content:\"⇄\";position:absolute;left:-16px;top:50%;transform:translateY(-50%);color:#c98a1e;font:800 13px \"Noto Sans KR\",sans-serif}",
    ".design-infographic .mc-bar{display:block;left:0;top:0;bottom:0;width:3px;background:var(--ac);border-radius:0}",
    ".design-infographic .mc-title{font-size:11px;font-weight:800;color:var(--deep);line-height:1.4}",
    ".design-infographic .mc-big{font-size:14px;font-weight:800;color:#0b3f34;line-height:1.42;margin:1px 0}",
    ".design-infographic .mc-line{font-size:10.8px;line-height:1.54;color:#1e4a41}",
    ".design-infographic .mc-sub{font-size:10.4px;color:#55766e;line-height:1.5;margin-top:1px}",
    ".design-infographic .mc-small{font-size:9.4px;color:#7d968f;line-height:1.46}",
    ".design-infographic .mc-ex{font-size:10px;font-weight:700;color:#1d6f9c;margin-top:2px}",
    ".design-infographic .mc-warn{font-size:10px;font-weight:700;color:#b4462f;margin-top:2px}",
    ".design-infographic .mc-warn::before{content:\"TIP\";display:inline-block;background:#c98a1e;color:#fff;font:800 7.6px \"Noto Sans KR\",sans-serif;padding:1px 6px;border-radius:999px;margin-right:5px;vertical-align:1px;letter-spacing:.3px}",
    ".design-infographic .blk-foot{margin:6px 0 0;font-size:10.6px;color:#4b6a63}",
    ".design-infographic .tbl-wrap{border:none;border-top:1.5px solid #124c38;border-bottom:1.5px solid #124c38;border-radius:0}",
    ".design-infographic .ntbl th{background:transparent;color:#124c38;font:800 9.6px \"Noto Sans KR\",sans-serif;padding:5px 8px;border-bottom:1px solid #bcd6cc}",
    ".design-infographic .ntbl td{padding:5px 8px;font-size:10.8px;border-top:1px solid #dbe9e4;background:transparent;color:#173c35}",
    ".design-infographic .ntbl td.td-c0{font-weight:800;color:#124c38}",
    ".design-infographic .flow-row{gap:6px;margin:6px 0 2px}",
    ".design-infographic .flow-pill{padding:5px 14px;border-radius:999px;font-size:11.6px;font-weight:800;border:none;background:var(--tint);color:var(--deep)}",
    ".design-infographic .flow-arrow{color:#c98a1e;font:800 13px \"Noto Sans KR\",sans-serif}",
    ".design-infographic .tf-row{gap:6px}",
    ".design-infographic .tf-box{background:#eef3f0;border:none;border-radius:8px;padding:8px 10px}",
    ".design-infographic .tf-box.tf-to{background:var(--tint);border:none}",
    ".design-infographic .tf-main{font-size:12.8px;font-weight:800;color:#0b3f34;line-height:1.42}",
    ".design-infographic .tf-pill{font:700 9px \"Noto Sans KR\",sans-serif;background:#c98a1e;color:#fff;padding:1.5px 8px;border-radius:999px}",
    ".design-infographic .tf-note{font:700 9.4px \"Noto Sans KR\",sans-serif;color:#b4462f}",
    ".design-infographic .tf-arrow{color:#c98a1e;font:800 17px \"Noto Sans KR\",sans-serif}",
    ".design-infographic .ex-list{gap:6px}",
    ".design-infographic .ex-box{border:none;border-left:3px solid var(--ac);background:var(--tint);border-radius:0 8px 8px 0;padding:7px 11px}",
    ".design-infographic .ex-en{font-size:14.4px;font-weight:800;color:#0b3f34;line-height:1.4}",
    ".design-infographic .ex-tag{font:700 9px \"Noto Sans KR\",sans-serif;background:#124c38;color:#fff;padding:2px 8px;border-radius:999px}",
    ".design-infographic .ex-sub{font:500 10.2px \"Noto Sans KR\",sans-serif;color:#55766e;margin-top:2px}",
    ".design-infographic .tree-q{background:#124c38;color:#fff;padding:5px 14px 5px 5px;border-radius:999px;font-size:11.6px;font-weight:800;gap:6px}",
    ".design-infographic .tq-mark{width:18px;height:18px;background:#c98a1e;color:#fff;font:800 9px \"Noto Sans KR\",sans-serif}",
    ".design-infographic .tree-branches{gap:8px}",
    ".design-infographic .tree-branch{border:none;border-top:3px solid var(--ac2);border-radius:0 0 8px 8px;padding:7px 9px 8px;background:var(--tint)}",
    ".design-infographic .tree-branch.branch-yes{--ac2:#0e6b58;--tint:#e6f3ee;--tint2:#bfe3d6;--deep:#0b6b55}",
    ".design-infographic .tree-branch.branch-no{--ac2:#c98a1e;--tint:#fbf3e2;--tint2:#eed9a8;--deep:#8a5a00}",
    ".design-infographic .tb-top{gap:5px;margin-bottom:4px}",
    ".design-infographic .tb-label{background:var(--ac2);color:#fff;font:800 8.2px \"Noto Sans KR\",sans-serif;padding:1.5px 6px;border-radius:999px}",
    ".design-infographic .tb-head{font-size:11.2px;font-weight:800;color:#0b3f34}",
    ".design-infographic .tb-item{background:rgba(255,255,255,.6);border:none;border-radius:6px;padding:4px 7px;margin-top:4px}",
    ".design-infographic .tb-cond{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#7d968f}",
    ".design-infographic .tb-res{font-size:11px;font-weight:800;color:#0b3f34;line-height:1.36}",
    ".design-infographic .tb-ex{font:600 9.4px \"Noto Sans KR\",sans-serif;color:#1d6f9c;margin-top:1px}",
    ".design-infographic .check-box{background:#eaf3ef;border:none;border-left:3px solid #159a7f;border-radius:0 8px 8px 0;padding:8px 11px;margin-top:2px}",
    ".design-infographic .check-label{font:800 9.2px \"Noto Sans KR\",sans-serif;color:#0e6b58;letter-spacing:.5px;margin-bottom:2px}",
    ".design-infographic .check-list li{font-size:11.2px;line-height:1.66;color:#173c35}",
    ".design-infographic .ck-arrow{color:#c98a1e;margin:0 4px;font-weight:800}",
    ".design-infographic .blk.blk-callout{background:#fbf3e2;border:none;border-left:4px solid #c98a1e;border-radius:0 8px 8px 0;padding:8px 12px;font-size:11.2px;margin-top:10px}",
    ".design-infographic .co-label{font:800 10.2px \"Noto Sans KR\",sans-serif;color:#8a5a00;letter-spacing:.2px;margin-bottom:2px}",
    ".design-infographic .note-final{margin-top:20px;background:#eef3f0;border:none;border-radius:10px;padding:0 0 11px;overflow:hidden;color:#173c35}",
    ".design-infographic .final-band{background:#124c38;border-bottom:3px solid #c98a1e;padding:9px 13px;gap:9px;margin-bottom:9px}",
    ".design-infographic .final-band .pb-badge{font-size:8.4px;font-weight:800;color:#124c38;background:#c98a1e;padding:2px 8px;border-radius:999px;letter-spacing:.4px}",
    ".design-infographic .final-band .pb-title{font-size:17.5px;color:#fff}",
    ".design-infographic .final-band .pb-en{color:#bcdccf}",
    ".design-infographic .note-final .blk{background:transparent;border:none;border-radius:0;padding:0 13px;margin-top:9px}",
    ".design-infographic .note-final .blk-head{margin-bottom:5px}",
    ".design-infographic .note-final .blk-title{font-size:12.6px;color:#0b5848}",
    ".design-infographic .cheat-table{border-top:1.5px solid #124c38;border-bottom:1.5px solid #124c38;border-radius:0;background:transparent}",
    ".design-infographic .ct-row{grid-template-columns:118px 1fr;border-top:1px solid #d5e5df}",
    ".design-infographic .ct-key{font:800 10px \"Noto Sans KR\",sans-serif;background:transparent;color:#124c38;border-right:1px solid #d5e5df;padding:5px 8px}",
    ".design-infographic .ct-val{padding:5px 10px;font-size:10.4px;line-height:1.48;color:#173c35}",
    ".design-infographic .ox-box{background:transparent;border:none;border-top:1px solid #cfe3dc;border-radius:0;padding:9px 13px 0;margin-top:9px}",
    ".design-infographic .ox-title{font-size:12.2px;font-weight:800;color:#0b3f34;margin-bottom:3px}",
    ".design-infographic .ox-hint{font:500 8.8px \"Noto Sans KR\",sans-serif;color:#7d968f;margin-left:7px}",
    ".design-infographic .ox-list li{padding:2.6px 0;border-bottom:1px dashed #cfe3dc}",
    ".design-infographic .ox-list li:last-child{border-bottom:none}",
    ".design-infographic .ox-check{width:11px;height:11px;border:1.4px solid #8aa69e;border-radius:2px}",
    ".design-infographic .ox-stmt{font-size:10.8px;line-height:1.48;color:#173c35}",
    ".design-infographic .ox-ans{width:17px;height:17px;border-radius:50%;font:800 8.6px \"Noto Sans KR\",sans-serif}",
    ".design-infographic .ox-ans.ans-o{background:#c9efd9;color:#0b6b4a}",
    ".design-infographic .ox-ans.ans-x{background:#ffd9d4;color:#a83a2a}",
    ".design-infographic .fix-box{background:transparent;border:none;border-top:1px solid #cfe3dc;border-radius:0;padding:9px 13px 0;margin-top:9px}",
    ".design-infographic .fix-title{font-size:12px;font-weight:800;color:#0b3f34;border-left:3px solid #c98a1e;padding-left:8px;line-height:1.3}",
    ".design-infographic .fix-note{font:500 8.8px \"Noto Sans KR\",sans-serif;color:#7d968f;margin-left:6px}",
    ".design-infographic .fix-list{gap:2px 12px;margin-top:5px}",
    ".design-infographic .fix-list li{font-size:10.4px;line-height:1.52;color:#173c35}",
    ".design-infographic .fx-check{width:10.5px;height:10.5px;border:1.4px solid #8aa69e;border-radius:2px}",
    ".design-infographic .note-foot{margin-top:14px;background:#124c38;color:#bcdccf;border-top:none;border-radius:6px;padding:6px 12px;font:600 8.4px \"Noto Sans KR\",sans-serif}",
    "",
    "/* ============ ⑤ SAGE GRAMMAR — 딥세이지 어법 끝 워크북 (테라코타 강조 · 열린 2단) ============ */",
    ".sheet.design-sage_grammar{--ink:#233b36;--ink-soft:#4f645d;--faint:#6b8079;--hl:#ffe98a;--hl-warn:#fbdad3;--hl-ok:#cfeede;--sage:#3d6b59;--sage2:#4a7a67;--coral:#c95747;--mauve:#8b5b9e;--line:#b9d2c5;background-color:#f7f9f7;background-image:linear-gradient(rgba(80,120,105,.11) 1px,transparent 1px),linear-gradient(90deg,rgba(80,120,105,.11) 1px,transparent 1px);background-size:4mm 4mm;color:#233b36;font-family:\"Noto Sans KR\",sans-serif;font-size:11.2px;line-height:1.64;padding:0 10mm 10mm}",
    ".design-sage_grammar .tone-sky{--ac:#4a8fb5;--ac2:#3f83a9;--tint:#e8f2f8;--tint2:#c2dbea;--deep:#2c6b8f}",
    ".design-sage_grammar .tone-mint{--ac:#4d8f77;--ac2:#3d6b59;--tint:#e4f0ea;--tint2:#bcd8cb;--deep:#2c5a49}",
    ".design-sage_grammar .tone-rose{--ac:#c95747;--ac2:#b04a3b;--tint:#fbeae6;--tint2:#efc8c0;--deep:#9c4031}",
    ".design-sage_grammar .tone-lavender{--ac:#8b5b9e;--ac2:#7a4b8c;--tint:#f1eaf7;--tint2:#d7c6e6;--deep:#6d4280}",
    ".design-sage_grammar .tone-amber{--ac:#c58a2a;--ac2:#b27a1d;--tint:#fbf1dd;--tint2:#ecd3a4;--deep:#8a5f12}",
    ".design-sage_grammar .tone-plain{--ac:#8aa69a;--ac2:#7d9a8e;--tint:#f1f6f3;--tint2:#d2e0d9;--deep:#566b63}",
    ".design-sage_grammar mark.hl{background:var(--hl);color:#233b36;border-radius:2px;padding:0 2px}",
    ".design-sage_grammar mark.hl-warn{background:var(--hl-warn);color:#b03a2a}",
    ".design-sage_grammar mark.hl-ok{background:var(--hl-ok);color:#1d6b4f}",
    ".design-sage_grammar .bdg{border-radius:999px;font-size:8px;padding:1.5px 6px;background:#7d9a8e}",
    ".design-sage_grammar .bdg[data-badge=\"수정\"]{background:#c95747}",
    ".design-sage_grammar .bdg[data-badge=\"추가\"]{background:#3d6b59}",
    ".design-sage_grammar .note-cover{margin:0 -10mm 12px;background:#3d6b59;color:#fff;padding:6mm 10mm 5.5mm;border-radius:0 0 12px 12px}",
    ".design-sage_grammar .cov-top{margin-bottom:6px}",
    ".design-sage_grammar .cov-source{font-size:9.4px;font-weight:600;color:#cfe2d9;letter-spacing:.2px}",
    ".design-sage_grammar .cov-chip{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#fff;background:rgba(0,0,0,.2);border:1px solid rgba(255,255,255,.34);padding:2px 9px;border-radius:999px}",
    ".design-sage_grammar .cov-title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
    ".design-sage_grammar .cov-title-row::before{content:\"Study Title\";font:500 11px \"Noto Sans KR\",sans-serif;color:#e4f0ea;letter-spacing:.2px;margin-right:2px}",
    ".design-sage_grammar .cov-title-row::after{content:\"Date ____________\";margin-left:auto;font:500 11.5px \"Noto Sans KR\",sans-serif;color:#e4f0ea;letter-spacing:.3px;line-height:1.2;padding:0 4px 2px;border-bottom:1px solid rgba(255,255,255,.6)}",
    ".design-sage_grammar .cov-title{display:inline-block;background:#1f3a31;color:#fff;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:25px;font-weight:400;line-height:1.2;padding:3px 16px 5px;border-radius:8px;letter-spacing:.5px}",
    ".design-sage_grammar .cov-sub{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:14.5px;color:#eaf4ef;line-height:1.2}",
    ".design-sage_grammar .cov-tagline{font:500 9.6px \"Noto Sans KR\",sans-serif;color:#cfe2d9;margin-top:4px}",
    ".design-sage_grammar .note-legend{margin-top:7px;font:600 8.6px \"Noto Sans KR\",sans-serif;color:#eaf4ef;gap:4px}",
    ".design-sage_grammar .lg{padding:1.5px 8px;border-radius:999px;font-weight:700;border:1px solid rgba(255,255,255,.34);background:rgba(255,255,255,.12);color:#fff}",
    ".design-sage_grammar .cov-fixes{gap:4px;margin-top:8px;align-items:center}",
    ".design-sage_grammar .cf-tile{display:inline-flex;flex-direction:row;gap:4px;align-items:baseline;background:#1f3a31;color:#fff;padding:2px 8px;border-radius:5px}",
    ".design-sage_grammar .cf-tile strong{font-size:9.4px;font-weight:800}",
    ".design-sage_grammar .cf-tile span{font-size:8px;color:#cfe2d9}",
    ".design-sage_grammar .cf-list{gap:3px;grid-template-columns:repeat(auto-fit,minmax(112px,1fr))}",
    ".design-sage_grammar .cf-list li{background:rgba(255,255,255,.12);border:none;border-left:2px solid #e08170;border-radius:3px;padding:2px 6px;gap:4px;align-items:center}",
    ".design-sage_grammar .cf-body{flex-direction:row;align-items:baseline;gap:3px}",
    ".design-sage_grammar .cf-num{width:12px;height:12px;border-radius:2px;background:#e08170;color:#fff;font:800 7px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .cf-label{font-size:8.6px;font-weight:800;color:#fff}",
    ".design-sage_grammar .cf-sub{font-size:7.8px;font-weight:600;color:#cfe2d9}",
    ".design-sage_grammar .note-sections{column-count:2;column-gap:9mm;column-rule:1px solid rgba(61,107,89,.22);padding-top:5px}",
    ".design-sage_grammar .note-section{margin:0 0 13px;break-inside:auto}",
    ".design-sage_grammar .part-band{align-items:baseline;gap:7px;flex-wrap:wrap;border-bottom:1px solid rgba(61,107,89,.3);padding:0 0 3px;margin:0 0 5px;break-after:avoid}",
    ".design-sage_grammar .pb-badge{font:800 8px \"Noto Sans KR\",sans-serif;color:#fff;background:#3d6b59;padding:1.5px 7px;border-radius:999px;letter-spacing:.3px}",
    ".design-sage_grammar .pb-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:19.5px;font-weight:400;line-height:1.3;color:#233b36;background:linear-gradient(transparent 66%,#f0cfc7 66%);padding:0 3px}",
    ".design-sage_grammar .pb-en{display:none}",
    ".design-sage_grammar .blk{margin-top:9px;break-inside:avoid}",
    ".design-sage_grammar .blk-head{align-items:baseline;justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-bottom:3px}",
    ".design-sage_grammar .blk-title{display:inline;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:14.5px;font-weight:400;color:#233b36;line-height:1.4;background:linear-gradient(transparent 68%,#d9e8e0 68%);padding:0 3px}",
    ".design-sage_grammar .blk-tag{font:700 8.2px \"Noto Sans KR\",sans-serif;color:#3d6b59;border:1px solid #b9d2c5;border-radius:999px;padding:0.5px 6px;background:#f2f7f4;margin-left:auto}",
    ".design-sage_grammar .formula-box{background:rgba(236,244,240,.9);border:none;border-left:4px solid #3d6b59;border-radius:0 6px 6px 0;padding:8px 11px;text-align:left}",
    ".design-sage_grammar .formula-main{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:15.8px;color:#233b36;line-height:1.44}",
    ".design-sage_grammar .formula-main mark.hl{background:#ffe98a}",
    ".design-sage_grammar .formula-note{font:600 9.4px \"Noto Sans KR\",sans-serif;color:#4f645d;margin-top:2px;line-height:1.5}",
    ".design-sage_grammar .bl-list>li{padding-left:13px;font-size:10.9px;line-height:1.64;margin:2.5px 0}",
    ".design-sage_grammar .bl-list>li::before{content:\"·\";left:2px;top:-1px;color:#c95747;font-weight:900;font-size:14px;line-height:1.2}",
    ".design-sage_grammar .bl-sub{padding-left:9px;font-size:10px;color:#4f645d;line-height:1.56;margin-top:1px}",
    ".design-sage_grammar .bl-sub::before{content:\"↳ \";color:#c95747;font-weight:700}",
    ".design-sage_grammar .card-grid{gap:6px}",
    ".design-sage_grammar .card-grid.has-arrow{gap:0 14px}",
    ".design-sage_grammar .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-sage_grammar .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-12px;top:50%;transform:translateY(-50%);color:#c95747;font:800 10px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .mini-card{background:transparent;border:none;border-left:3px solid var(--ac2);border-radius:0;padding:1px 2px 1px 8px;overflow:visible}",
    ".design-sage_grammar .mc-bar{display:none}",
    ".design-sage_grammar .mc-title{font-size:9.8px;font-weight:800;color:#2c4a42;line-height:1.4}",
    ".design-sage_grammar .mc-big{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.8px;color:#233b36;line-height:1.4;margin:1px 0}",
    ".design-sage_grammar .mc-line{font-size:10px;line-height:1.56;color:#2f453f}",
    ".design-sage_grammar .mc-sub{font-size:9.4px;color:#4f645d;line-height:1.5;margin-top:1px}",
    ".design-sage_grammar .mc-small{font-size:8.6px;color:#6b8079;line-height:1.45}",
    ".design-sage_grammar .mc-ex{font:700 9.2px \"Noto Sans KR\",sans-serif;color:#c95747;margin-top:2px;line-height:1.45}",
    ".design-sage_grammar .mc-warn{font-size:9.2px;font-weight:800;color:#c0392b;margin-top:2px;line-height:1.45}",
    ".design-sage_grammar .blk-foot{margin:4px 0 0;font-size:9.6px;color:#4f645d;line-height:1.5}",
    ".design-sage_grammar .tbl-wrap{border-top:1.5px solid #3d6b59;border-bottom:1.5px solid #3d6b59;border-radius:0;background:transparent}",
    ".design-sage_grammar .ntbl th{background:transparent;color:#2c4a42;font:800 9px \"Noto Sans KR\",sans-serif;padding:4px 6px;border-bottom:1px solid #a9c6b8}",
    ".design-sage_grammar .ntbl td{padding:4px 6px;font-size:10px;border-top:1px solid #cbdbd3;color:#2f453f}",
    ".design-sage_grammar .ntbl td.td-c0{font-weight:800;color:#233b36}",
    ".design-sage_grammar .blk-lead{font-size:10.2px;color:#4f645d;line-height:1.52}",
    ".design-sage_grammar .flow-row{justify-content:flex-start;gap:5px;margin:5px 0 2px}",
    ".design-sage_grammar .flow-pill{padding:4px 11px;border-radius:999px;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:12.6px;border:1px solid #b9d2c5;background:rgba(236,244,240,.85);color:#233b36}",
    ".design-sage_grammar .flow-arrow{color:#c95747;font:800 12px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .tf-row{gap:5px}",
    ".design-sage_grammar .tf-box{background:transparent;border:none;border-bottom:1.5px solid #b9d2c5;border-radius:0;padding:5px 7px}",
    ".design-sage_grammar .tf-box.tf-to{background:rgba(236,244,240,.85);border-bottom-color:#3d6b59}",
    ".design-sage_grammar .tf-main{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13px;color:#233b36;line-height:1.4}",
    ".design-sage_grammar .tf-pill{font:700 8.6px \"Noto Sans KR\",sans-serif;background:#ffe98a;color:#5a4708;padding:1.5px 7px;border-radius:999px}",
    ".design-sage_grammar .tf-note{font:800 8.8px \"Noto Sans KR\",sans-serif;color:#c0392b}",
    ".design-sage_grammar .tf-arrow{flex:0 0 20px;color:#c95747;font:800 15px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .ex-list{gap:5px}",
    ".design-sage_grammar .ex-box{border:none;border-left:3px solid #3d6b59;background:rgba(255,255,255,.72);border-radius:0 6px 6px 0;padding:6px 9px}",
    ".design-sage_grammar .ex-en{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:14.5px;color:#233b36;line-height:1.38}",
    ".design-sage_grammar .ex-tag{font:700 8.4px \"Noto Sans KR\",sans-serif;background:#eee6f5;color:#6d4280;padding:2px 7px;border-radius:999px}",
    ".design-sage_grammar .ex-sub{font:500 9.2px \"Noto Sans KR\",sans-serif;color:#4f645d;margin-top:1px;line-height:1.48}",
    ".design-sage_grammar .tree-q{background:#1f3a31;color:#fff;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:12.4px;padding:4px 12px 4px 5px;border-radius:999px;gap:5px}",
    ".design-sage_grammar .tq-mark{width:17px;height:17px;border-radius:50%;background:#c95747;font:800 8.2px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .tree-branches{gap:6px}",
    ".design-sage_grammar .tree-branch{background:rgba(255,255,255,.72);border:none;border-top:2px solid #3d6b59;border-radius:0 0 5px 5px;padding:5px 7px}",
    ".design-sage_grammar .tree-branch.branch-yes{--ac2:#c95747;--tint:#fbebe7;--tint2:#eac4bb;--deep:#a3402f}",
    ".design-sage_grammar .tree-branch.branch-no{--ac2:#8b5b9e;--tint:#f1eaf7;--tint2:#d7c6e6;--deep:#6d4280}",
    ".design-sage_grammar .tb-top{gap:4px;margin-bottom:2px}",
    ".design-sage_grammar .tb-label{background:var(--ac2);color:#fff;font:800 7.8px \"Noto Sans KR\",sans-serif;padding:1.5px 5px;border-radius:999px}",
    ".design-sage_grammar .tb-head{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:11.4px;color:#233b36;line-height:1.32}",
    ".design-sage_grammar .tb-item{border-top:1px dashed #c5d7cd;padding-top:3px;margin-top:3px}",
    ".design-sage_grammar .tb-cond{font:700 8.2px \"Noto Sans KR\",sans-serif;color:#6b8079}",
    ".design-sage_grammar .tb-res{font-size:10.2px;font-weight:800;color:#233b36;line-height:1.36}",
    ".design-sage_grammar .tb-ex{font:600 8.6px \"Noto Sans KR\",sans-serif;color:#c95747;margin-top:1px}",
    ".design-sage_grammar .check-box{border:none;border-top:1px dashed #9fbfb0;border-bottom:1px dashed #9fbfb0;border-radius:0;background:transparent;padding:6px 2px;margin-top:4px}",
    ".design-sage_grammar .check-label{font:800 8.6px \"Noto Sans KR\",sans-serif;color:#3d6b59;letter-spacing:.4px;margin-bottom:1px}",
    ".design-sage_grammar .check-list li{font-size:10.2px;line-height:1.64;color:#233b36}",
    ".design-sage_grammar .ck-arrow{color:#c95747;margin:0 3px;font-weight:800}",
    ".design-sage_grammar .blk.blk-callout{background:#fbf3e2;border:none;border-left:3px solid #c58a2a;border-radius:0 6px 6px 0;padding:6px 9px;font-size:10.2px;margin-top:9px}",
    ".design-sage_grammar .co-label{font:800 9.2px \"Noto Sans KR\",sans-serif;color:#a8681a;margin-bottom:1px}",
    ".design-sage_grammar .note-final{margin-top:12px;border-top:2px solid #3d6b59;padding-top:8px;clear:both}",
    ".design-sage_grammar .final-band{align-items:baseline;gap:6px;margin-bottom:5px}",
    ".design-sage_grammar .final-band .pb-badge{background:#1f3a31}",
    ".design-sage_grammar .final-band .pb-title{font-size:19.5px;color:#233b36;background:linear-gradient(transparent 66%,#cfe2da 66%)}",
    ".design-sage_grammar .final-band .pb-en{display:none}",
    ".design-sage_grammar .note-final .blk{margin-top:7px}",
    ".design-sage_grammar .cheat-table{border-top:1.5px solid #3d6b59;border-bottom:1.5px solid #3d6b59;border-radius:0;background:transparent}",
    ".design-sage_grammar .ct-row{grid-template-columns:124px 1fr;border-top:1px solid #cbdbd3}",
    ".design-sage_grammar .ct-key{padding:4px 7px;font:800 9.6px \"Noto Sans KR\",sans-serif;background:transparent;color:#2c4a42;border-right:1px solid #cbdbd3}",
    ".design-sage_grammar .ct-val{padding:4px 9px;font-size:10px;line-height:1.48;color:#2f453f}",
    ".design-sage_grammar .ox-box{border:1px dashed #d9a79c;border-radius:5px;background:rgba(255,251,250,.85);padding:6px 10px;margin-top:8px}",
    ".design-sage_grammar .ox-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:12.6px;color:#233b36;margin-bottom:2px}",
    ".design-sage_grammar .ox-hint{font:500 8.4px \"Noto Sans KR\",sans-serif;color:#6b8079;margin-left:7px}",
    ".design-sage_grammar .ox-list li{grid-template-columns:13px 19px 1fr 19px;column-gap:4px;padding:2px 0}",
    ".design-sage_grammar .ox-check{width:10.5px;height:10.5px;border:1.4px solid #7d9a8f;border-radius:2px}",
    ".design-sage_grammar .ox-num{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#6b8079}",
    ".design-sage_grammar .ox-stmt{font-size:10px;line-height:1.48;color:#2f453f}",
    ".design-sage_grammar .ox-ans{width:16px;height:16px;border-radius:50%;font:800 8.2px \"Noto Sans KR\",sans-serif}",
    ".design-sage_grammar .ox-ans.ans-o{background:#cfeede;color:#1d6b4f}",
    ".design-sage_grammar .ox-ans.ans-x{background:#fbdad3;color:#a3402f}",
    ".design-sage_grammar .fix-box{border:1px dashed #a9c6b8;border-radius:5px;padding:6px 10px;margin-top:8px;background:rgba(240,247,244,.75)}",
    ".design-sage_grammar .fix-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:12.2px;color:#233b36}",
    ".design-sage_grammar .fix-note{font:500 8.4px \"Noto Sans KR\",sans-serif;color:#6b8079;margin-left:6px}",
    ".design-sage_grammar .fix-list{gap:1px 10px;margin-top:3px}",
    ".design-sage_grammar .fix-list li{font-size:9.6px;line-height:1.48;color:#2f453f}",
    ".design-sage_grammar .fx-check{width:10px;height:10px;border:1.4px solid #7d9a8f;border-radius:2px}",
    ".design-sage_grammar .note-foot{margin-top:10px;border-top:1px solid #a9c6b8;padding-top:4px;font:600 8.2px \"Noto Sans KR\",sans-serif;color:#6b8079}",
    "",
    "/* ============ ⑥ CORE POINT — 아치 헤더 · 4색 펜 판서 노트 ============ */",
    ".sheet.design-core_point{--ink:#111827;--ink-soft:#4b5563;--faint:#6b7280;--hl:#fef08a;--hl-warn:#fee2e2;--hl-ok:#dbeafe;--blue:#1d4ed8;--red:#dc2626;--black:#111827;--ac:#1d4ed8;--ac2:#1d4ed8;--tint:#eff6ff;--tint2:#bfdbfe;--deep:#1d4ed8;background:#ffffff;color:#111827;font-family:\"Noto Sans KR\",sans-serif;font-size:10.8px;line-height:1.58;padding:8mm 10mm 9mm}",
    ".design-core_point .tone-sky{--ac:#1d4ed8;--ac2:#1d4ed8;--tint:#eff6ff;--tint2:#bfdbfe;--deep:#1d4ed8}",
    ".design-core_point .tone-mint{--ac:#047857;--ac2:#047857;--tint:#ecfdf5;--tint2:#a7f3d0;--deep:#047857}",
    ".design-core_point .tone-rose{--ac:#dc2626;--ac2:#dc2626;--tint:#fef2f2;--tint2:#fecaca;--deep:#b91c1c}",
    ".design-core_point .tone-lavender{--ac:#6d28d9;--ac2:#6d28d9;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}",
    ".design-core_point .tone-amber{--ac:#b45309;--ac2:#b45309;--tint:#fffbeb;--tint2:#fde68a;--deep:#92400e}",
    ".design-core_point .tone-plain{--ac:#374151;--ac2:#374151;--tint:#f9fafb;--tint2:#d1d5db;--deep:#374151}",
    ".design-core_point mark.hl{background:#fef08a;color:#111827;border-radius:2px;padding:0 2px}",
    ".design-core_point mark.hl-warn{background:#fee2e2;color:#dc2626}",
    ".design-core_point mark.hl-ok{background:#dbeafe;color:#1d4ed8}",
    ".design-core_point .bdg{border-radius:3px;font-size:7.6px;padding:1px 5px;margin-left:4px;vertical-align:1px;background:#111827}",
    ".design-core_point .bdg[data-badge=\"수정\"]{background:#dc2626}",
    ".design-core_point .bdg[data-badge=\"추가\"]{background:#1d4ed8}",
    ".design-core_point .note-cover{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:10px;align-items:center;background:#111827;color:#fff;border:none;border-radius:110px 110px 0 0 / 52px 52px 0 0;padding:22px 16px 11px;margin-bottom:12px}",
    ".design-core_point .note-cover>*:not(.cp-box){grid-column:1}",
    ".design-core_point .cp-box{grid-column:2;grid-row:1 / span 6;align-self:center;background:#fff;color:#111827;border:none;border-radius:6px;padding:6px 10px 7px;max-width:76mm}",
    ".design-core_point .cp-label{display:block;font:900 10.4px \"Noto Sans KR\",sans-serif;letter-spacing:.4px;color:#111827;border-bottom:2px solid #111827;padding-bottom:1px;margin-bottom:3px}",
    ".design-core_point .cp-goal{display:block;font-size:9.4px;font-weight:700;color:#1d4ed8;line-height:1.42}",
    ".design-core_point .cov-top{gap:6px}",
    ".design-core_point .cov-source{font:800 10px \"Noto Sans KR\",sans-serif;color:#93c5fd;letter-spacing:.2px}",
    ".design-core_point .cov-chip{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#fff;border:1px solid rgba(255,255,255,.5);background:transparent;padding:0.5px 8px;border-radius:999px}",
    ".design-core_point .cov-title-row{gap:7px}",
    ".design-core_point .cov-title-row::before{content:\"01\";font:900 21px \"Noto Sans KR\",sans-serif;color:#fef08a;letter-spacing:-.5px;line-height:1}",
    ".design-core_point .cov-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:26px;font-weight:400;line-height:1.2;color:#fff}",
    ".design-core_point .cov-sub{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.6px;color:#93c5fd;line-height:1.2}",
    ".design-core_point .cov-tagline{font:700 9.4px \"Noto Sans KR\",sans-serif;color:#cbd5e1;line-height:1.45}",
    ".design-core_point .note-legend{margin-top:5px;font:700 8.2px \"Noto Sans KR\",sans-serif;gap:4px}",
    ".design-core_point .lg-label{color:#cbd5e1}",
    ".design-core_point .lg{padding:1.5px 8px;border-radius:999px;border:none;font-weight:700}",
    ".design-core_point .lg-key{background:#fef08a;color:#111827}",
    ".design-core_point .lg-ok{background:#dbeafe;color:#1d4ed8}",
    ".design-core_point .lg-warn{background:#fecaca;color:#b91c1c}",
    ".design-core_point .lg-tip{background:#fff;color:#1d4ed8}",
    ".design-core_point .cov-fixes{gap:4px;margin-top:7px;align-items:center}",
    ".design-core_point .cf-tile{display:inline-flex;flex-direction:row;gap:4px;align-items:baseline;background:#fef08a;color:#111827;padding:2px 8px;border-radius:4px}",
    ".design-core_point .cf-tile strong{font-size:9px;font-weight:900}",
    ".design-core_point .cf-tile span{font-size:7.8px;color:#5a4a00}",
    ".design-core_point .cf-list{gap:3px;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))}",
    ".design-core_point .cf-list li{background:#fff;border:none;border-left:3px solid #1d4ed8;border-radius:2px;padding:2px 6px;gap:4px;align-items:center}",
    ".design-core_point .cf-body{flex-direction:row;align-items:baseline;gap:3px}",
    ".design-core_point .cf-num{width:11px;height:11px;border-radius:50%;background:#1d4ed8;color:#fff;font:800 7px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .cf-label{font-size:8.4px;font-weight:800;color:#111827}",
    ".design-core_point .cf-sub{font-size:7.8px;font-weight:600;color:#4b5563}",
    ".design-core_point .note-section{counter-reset:cpblk;column-count:2;column-gap:7mm;column-rule:1px solid #cbd5e1;margin-top:13px}",
    ".design-core_point .part-band{column-span:all;display:flex;align-items:center;gap:8px;border-bottom:2px solid #111827;padding:0 0 3px;margin-bottom:6px;break-after:avoid}",
    ".design-core_point .pb-badge{background:#111827;color:#fff;font:800 9px \"Noto Sans KR\",sans-serif;padding:1.5px 6px;border-radius:3px;letter-spacing:.2px}",
    ".design-core_point .pb-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:18.5px;font-weight:400;color:#111827;line-height:1.25}",
    ".design-core_point .pb-en{margin-left:auto;font:800 7.4px \"Noto Sans KR\",sans-serif;letter-spacing:1.2px;color:#1d4ed8}",
    ".design-core_point .blk{margin-top:8px;break-inside:avoid}",
    ".design-core_point .blk-head{align-items:baseline;justify-content:space-between;gap:5px;margin-bottom:2px}",
    ".design-core_point .blk-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.2px;font-weight:400;color:#111827;line-height:1.38}",
    ".design-core_point .blk-title::before{counter-increment:cpblk;content:counter(cpblk) \". \";font-family:\"Noto Sans KR\",sans-serif;font-weight:900;font-size:10.4px;color:#1d4ed8;margin-right:1px}",
    ".design-core_point .blk-tag{font:800 8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;border:1px solid #93c5fd;border-radius:3px;padding:0 4px;background:#eff6ff}",
    ".design-core_point .formula-box{background:transparent;border:none;border-radius:0;padding:3px 6px;text-align:center}",
    ".design-core_point .formula-main{font-size:15.4px;font-weight:900;color:#111827;line-height:1.75;background:linear-gradient(transparent 60%,#fef08a 60%);-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 2px}",
    ".design-core_point .formula-main mark.hl{background:#fef08a}",
    ".design-core_point .formula-note{font:700 8.8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.45}",
    ".design-core_point .bl-list>li{padding-left:11px;font-size:10.2px;line-height:1.58;margin:2px 0}",
    ".design-core_point .bl-list>li::before{content:\"•\";left:1px;top:-1px;color:#1d4ed8;font-weight:900;font-size:12px;line-height:1.3}",
    ".design-core_point .bl-sub{padding-left:8px;font-size:9.4px;color:#4b5563;line-height:1.5}",
    ".design-core_point .bl-sub::before{content:\"↳ \";color:#1d4ed8;font-weight:800}",
    ".design-core_point .card-grid{gap:5px}",
    ".design-core_point .card-grid.has-arrow{gap:0 14px}",
    ".design-core_point .mini-card{background:transparent;border:none;border-left:3px solid #2563eb;border-radius:0;padding:1px 2px 1px 8px;overflow:visible}",
    ".design-core_point .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-11px;top:50%;transform:translateY(-50%);color:#111827;font:800 10px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .mc-bar{display:none}",
    ".design-core_point .mc-title{font-size:9.4px;font-weight:900;color:#1d4ed8;line-height:1.38}",
    ".design-core_point .mc-big{font-size:12.4px;font-weight:900;color:#111827;line-height:1.42}",
    ".design-core_point .mc-line{font-size:9.8px;line-height:1.5;color:#111827}",
    ".design-core_point .mc-sub{font-size:9.2px;color:#1d4ed8;font-weight:700;line-height:1.45;margin-top:1px}",
    ".design-core_point .mc-small{font-size:8.6px;color:#4b5563;line-height:1.42}",
    ".design-core_point .mc-ex{font:700 8.8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.42}",
    ".design-core_point .mc-warn{font-size:9px;font-weight:800;color:#dc2626;margin-top:1px;line-height:1.42}",
    ".design-core_point .blk-foot{margin:3px 0 0;font-size:9.4px;font-weight:700;color:#1d4ed8;line-height:1.48}",
    ".design-core_point .tbl-wrap{border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;border-radius:0}",
    ".design-core_point .ntbl th{background:#fef9c3;font:900 8.8px \"Noto Sans KR\",sans-serif;color:#111827;padding:3px 5px;border-bottom:1.5px solid #111827}",
    ".design-core_point .ntbl td{padding:3px 5px;font-size:9.8px;border-top:1px solid #d1d5db;color:#111827}",
    ".design-core_point .ntbl td.td-c0{font-weight:900}",
    ".design-core_point .blk-lead{font-size:9.8px;color:#4b5563;line-height:1.5}",
    ".design-core_point .flow-row{justify-content:flex-start;gap:4px;margin:4px 0 1px}",
    ".design-core_point .flow-pill{padding:3px 10px;border-radius:3px;border:none;font-size:10.4px;font-weight:800;background:#fef08a;color:#111827}",
    ".design-core_point .flow-arrow{color:#111827;font:900 12px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .tf-row{gap:5px}",
    ".design-core_point .tf-box{background:transparent;border:none;border-bottom:1.5px solid #111827;border-radius:0;padding:4px 6px}",
    ".design-core_point .tf-box.tf-to{background:#eff6ff;border-bottom-color:#1d4ed8}",
    ".design-core_point .tf-main{font-size:11.2px;font-weight:900;color:#111827;line-height:1.4}",
    ".design-core_point .tf-pill{font:800 8.4px \"Noto Sans KR\",sans-serif;background:#fef08a;color:#111827;padding:0.5px 5px;border-radius:2px}",
    ".design-core_point .tf-note{font:800 8.6px \"Noto Sans KR\",sans-serif;color:#dc2626}",
    ".design-core_point .tf-arrow{flex:0 0 17px;color:#1d4ed8;font:900 14px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .ex-list{gap:4px}",
    ".design-core_point .ex-box{border:none;border-left:3px solid #1d4ed8;background:transparent;border-radius:0;padding:3px 2px 3px 8px}",
    ".design-core_point .ex-en{font-size:12.4px;font-weight:900;color:#111827;line-height:1.4}",
    ".design-core_point .ex-tag{font:800 8.2px \"Noto Sans KR\",sans-serif;background:#dbeafe;color:#1d4ed8;padding:1px 5px;border-radius:3px}",
    ".design-core_point .ex-sub{font:500 9px \"Noto Sans KR\",sans-serif;color:#4b5563;margin-top:1px;line-height:1.46}",
    ".design-core_point .tree-q{background:#111827;color:#fff;font-size:10px;font-weight:800;padding:3px 9px 3px 4px;border-radius:4px;gap:4px}",
    ".design-core_point .tq-mark{width:14px;height:14px;border-radius:2px;background:#1d4ed8;font:900 7.6px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .tree-branches{gap:5px}",
    ".design-core_point .tree-branch{background:transparent;border:none;border-top:1.5px dashed #9ca3af;border-radius:0;padding:4px 3px 2px}",
    ".design-core_point .tree-branch.branch-yes{--ac2:#1d4ed8;--tint:#eff6ff;--tint2:#bfdbfe;--deep:#1d4ed8}",
    ".design-core_point .tree-branch.branch-no{--ac2:#dc2626;--tint:#fef2f2;--tint2:#fecaca;--deep:#b91c1c}",
    ".design-core_point .tb-top{gap:4px;margin-bottom:2px}",
    ".design-core_point .tb-label{background:var(--ac2);color:#fff;font:900 7.4px \"Noto Sans KR\",sans-serif;padding:1px 5px;border-radius:2.5px}",
    ".design-core_point .tb-head{font-size:9.6px;font-weight:900;color:#111827;line-height:1.34}",
    ".design-core_point .tb-item{border-top:1px dashed #cbd5e1;padding-top:2px;margin-top:2px}",
    ".design-core_point .tb-cond{font:800 8px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    ".design-core_point .tb-res{font-size:9.6px;font-weight:900;color:#111827;line-height:1.36}",
    ".design-core_point .tb-ex{font:700 8.4px \"Noto Sans KR\",sans-serif;color:#1d4ed8}",
    ".design-core_point .check-box{border:none;border-top:1.5px dashed #111827;border-bottom:1.5px dashed #111827;border-radius:0;background:transparent;padding:5px 3px;margin-top:3px}",
    ".design-core_point .check-label{font:900 8.4px \"Noto Sans KR\",sans-serif;color:#1d4ed8;letter-spacing:.2px;margin-bottom:1px}",
    ".design-core_point .check-list li{font-size:9.6px;line-height:1.56;color:#111827}",
    ".design-core_point .ck-arrow{color:#dc2626;margin:0 3px;font-weight:800}",
    ".design-core_point .blk.blk-callout{border:none;border-left:4px solid #dc2626;border-radius:0;padding:4px 2px 4px 8px;font-size:10px;margin-top:8px;background:transparent}",
    ".design-core_point .co-label{font:900 9.2px \"Noto Sans KR\",sans-serif;color:#dc2626;margin-bottom:1px}",
    ".design-core_point .note-final{margin-top:13px}",
    ".design-core_point .final-band{border-bottom:2px solid #111827;padding-bottom:3px;margin-bottom:5px}",
    ".design-core_point .final-band .pb-badge{background:#dc2626;color:#fff}",
    ".design-core_point .final-band .pb-title{font-size:18.5px}",
    ".design-core_point .final-band .pb-en{color:#dc2626}",
    ".design-core_point .note-final .blk{margin-top:7px}",
    ".design-core_point .note-final .blk-title::before{content:none}",
    ".design-core_point .note-final .blk-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.2px}",
    ".design-core_point .cheat-table{border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;border-radius:0}",
    ".design-core_point .ct-row{grid-template-columns:118px 1fr;border-top:1px solid #d1d5db}",
    ".design-core_point .ct-key{padding:3px 6px;font:900 9.2px \"Noto Sans KR\",sans-serif;background:#fef9c3;color:#111827;border-right:1px solid #e5e7eb}",
    ".design-core_point .ct-val{padding:3px 8px;font-size:9.6px;line-height:1.44;color:#111827}",
    ".design-core_point .ox-box{border:none;border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;border-radius:0;padding:5px 2px;margin-top:8px;background:transparent}",
    ".design-core_point .ox-title{font-size:10.6px;font-weight:900;color:#111827}",
    ".design-core_point .ox-hint{font:600 8px \"Noto Sans KR\",sans-serif;color:#6b7280;margin-left:6px}",
    ".design-core_point .ox-list li{grid-template-columns:12px 18px 1fr 18px;column-gap:4px;padding:1.8px 0}",
    ".design-core_point .ox-check{width:10px;height:10px;border:1.2px solid #111827;border-radius:2px}",
    ".design-core_point .ox-num{font:700 8.4px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    ".design-core_point .ox-stmt{font-size:9.6px;line-height:1.44;color:#111827}",
    ".design-core_point .ox-ex{font:600 8.4px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-left:4px}",
    ".design-core_point .ox-ans{width:15px;height:15px;border-radius:50%;font:900 8px \"Noto Sans KR\",sans-serif}",
    ".design-core_point .ox-ans.ans-o{background:#1d4ed8;color:#fff}",
    ".design-core_point .ox-ans.ans-x{background:#dc2626;color:#fff}",
    ".design-core_point .fix-box{border:none;border-top:1.5px dashed #111827;border-radius:0;padding:5px 2px 0;margin-top:8px;background:transparent}",
    ".design-core_point .fix-title{font-size:10.4px;font-weight:900;color:#111827}",
    ".design-core_point .fix-note{font:600 8px \"Noto Sans KR\",sans-serif;color:#6b7280;margin-left:6px}",
    ".design-core_point .fix-list{gap:1px 10px;margin-top:3px}",
    ".design-core_point .fix-list li{font-size:9.2px;line-height:1.46;color:#111827}",
    ".design-core_point .fx-check{width:9.5px;height:9.5px;border:1.2px solid #111827;border-radius:2px}",
    ".design-core_point .note-foot{margin-top:10px;border-top:1.5px solid #111827;padding-top:3px;font:700 8.2px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    "",
    "/* ============ ⑦ FLOWCHART — 논리 도식 워크북 (노드·화살표·빨간 밑줄 결론) ============ */",
    ".sheet.design-flowchart{--ink:#1f2937;--ink-soft:#4b5563;--faint:#6b7280;--hl:#fde68a;--hl-warn:#fde2e7;--hl-ok:#bae6fd;--anno:#1d4ed8;--red:#dc2626;--ac:#a5f3fc;--ac2:#0e7490;--tint:#ecfeff;--tint2:#a5f3fc;--deep:#0e7490;background:#fdfcf7;color:#1f2937;font-family:\"Noto Sans KR\",sans-serif;font-size:10.6px;line-height:1.55;padding:9mm 10mm 9mm}",
    ".design-flowchart .tone-sky{--ac:#a5f3fc;--ac2:#0891b2;--tint:#ecfeff;--tint2:#a5f3fc;--deep:#0e7490}",
    ".design-flowchart .tone-mint{--ac:#a7f3d0;--ac2:#059669;--tint:#ecfdf5;--tint2:#a7f3d0;--deep:#047857}",
    ".design-flowchart .tone-lavender{--ac:#ddd6fe;--ac2:#7c3aed;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}",
    ".design-flowchart .tone-rose{--ac:#fce7f3;--ac2:#db2777;--tint:#fdf2f8;--tint2:#fce7f3;--deep:#9d174d}",
    ".design-flowchart .tone-amber{--ac:#fcd34d;--ac2:#d97706;--tint:#fefce8;--tint2:#fcd34d;--deep:#92400e}",
    ".design-flowchart .tone-plain{--ac:#fed7aa;--ac2:#ea580c;--tint:#fff7ed;--tint2:#fed7aa;--deep:#9a3412}",
    ".design-flowchart mark.hl{background:#fde68a;color:#111827;border-radius:2px;padding:0 2px}",
    ".design-flowchart mark.hl-warn{background:#fde2e7;color:#be123c}",
    ".design-flowchart mark.hl-ok{background:#bae6fd;color:#0e7490}",
    ".design-flowchart .bdg{border-radius:999px;font-size:7.4px;padding:1px 5px;margin-left:4px;background:#1f2937}",
    ".design-flowchart .bdg[data-badge=\"수정\"]{background:#dc2626}",
    ".design-flowchart .bdg[data-badge=\"추가\"]{background:#1d4ed8}",
    ".design-flowchart .note-cover{margin-bottom:9px}",
    ".design-flowchart .cov-top{margin-bottom:2px}",
    ".design-flowchart .cov-source{font:700 9.2px \"Noto Sans KR\",sans-serif;color:#1d4ed8;letter-spacing:.3px}",
    ".design-flowchart .cov-chip{font:800 8.4px \"Noto Sans KR\",sans-serif;color:#111827;background:#fcd34d;border:1.2px solid #1f2937;padding:1px 9px;border-radius:999px}",
    ".design-flowchart .cov-title-row{gap:8px;border-bottom:2px solid #1f2937;padding-bottom:3px}",
    ".design-flowchart .cov-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:29px;font-weight:400;color:#111827;line-height:1.14}",
    ".design-flowchart .cov-sub{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:15px;color:#1d4ed8;line-height:1.2}",
    ".design-flowchart .cov-tagline{font:600 9.2px \"Noto Sans KR\",sans-serif;color:#4b5563;margin-top:3px}",
    ".design-flowchart .note-legend{margin-top:6px;font:600 8.2px \"Noto Sans KR\",sans-serif;color:#4b5563;gap:4px}",
    ".design-flowchart .lg{padding:1.5px 8px;border:1.2px solid #1f2937;border-radius:999px;font-weight:700;color:#1f2937}",
    ".design-flowchart .lg-key{background:#fcd34d}",
    ".design-flowchart .lg-ok{background:#a5f3fc}",
    ".design-flowchart .lg-warn{background:#fce7f3;color:#be123c}",
    ".design-flowchart .lg-tip{background:#ddd6fe}",
    ".design-flowchart .cov-fixes{gap:4px;margin-top:7px;align-items:center}",
    ".design-flowchart .cf-tile{display:inline-flex;flex-direction:row;gap:4px;align-items:baseline;background:#1f2937;color:#fff;border-radius:999px;padding:2px 9px}",
    ".design-flowchart .cf-tile strong{font-size:8.8px;font-weight:800}",
    ".design-flowchart .cf-tile span{font-size:7.6px;color:#fcd34d}",
    ".design-flowchart .cf-list{gap:4px;grid-template-columns:repeat(auto-fit,minmax(118px,1fr))}",
    ".design-flowchart .cf-list li{background:#fff;border:1.2px solid #1f2937;border-radius:999px;padding:1.5px 8px;gap:4px;align-items:center}",
    ".design-flowchart .cf-body{flex-direction:row;align-items:baseline;gap:3px}",
    ".design-flowchart .cf-num{width:12px;height:12px;border-radius:50%;background:#1f2937;color:#fff;font:800 6.8px \"Noto Sans KR\",sans-serif}",
    ".design-flowchart .cf-label{font-size:8.2px;font-weight:800;color:#111827}",
    ".design-flowchart .cf-sub{font-size:7.6px;font-weight:600;color:#4b5563}",
    ".design-flowchart .note-sections{counter-reset:fsec}",
    ".design-flowchart .note-section{counter-increment:fsec;margin-top:12px}",
    ".design-flowchart .part-band{align-items:center;gap:8px;border-bottom:1.5px solid #1f2937;padding:0 0 3px;margin-bottom:6px}",
    ".design-flowchart .pb-badge{background:#1f2937;color:#fcd34d;font:800 8.6px \"Noto Sans KR\",sans-serif;padding:1.5px 8px;border-radius:999px;letter-spacing:.2px}",
    ".design-flowchart .pb-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:18.5px;font-weight:400;color:#111827;line-height:1.25}",
    ".design-flowchart .pb-title::before{content:counter(fsec) \". \";font-family:\"Noto Sans KR\",sans-serif;font-weight:900;font-size:13px;color:#1d4ed8;letter-spacing:-.2px}",
    ".design-flowchart .pb-en{margin-left:auto;font:700 7.2px \"Noto Sans KR\",sans-serif;letter-spacing:1.4px;color:#6b7280}",
    ".design-flowchart .blk{margin-top:9px;break-inside:avoid}",
    ".design-flowchart .blk-head{align-items:baseline;gap:6px;margin-bottom:3px}",
    ".design-flowchart .blk-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.6px;font-weight:400;color:#111827;line-height:1.36}",
    ".design-flowchart .blk-tag{font:800 7.8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:999px;padding:0.5px 7px}",
    ".design-flowchart .blk-lead{font-size:9.8px;color:#1d4ed8;font-weight:600;line-height:1.5}",
    ".design-flowchart .formula-box{background:transparent;border:none;border-bottom:2.5px solid #dc2626;border-radius:0;padding:5px 10px 7px;text-align:center}",
    ".design-flowchart .formula-main{font-size:14.8px;font-weight:800;color:#111827;line-height:1.42}",
    ".design-flowchart .formula-main mark.hl{background:#fde68a}",
    ".design-flowchart .formula-note{font:700 8.8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.45}",
    ".design-flowchart .bl-list>li{padding-left:11px;font-size:10px;line-height:1.54;margin:2px 0}",
    ".design-flowchart .bl-list>li::before{content:\"▸\";left:0;top:0;color:#1f2937;font-size:9px}",
    ".design-flowchart .bl-sub{padding-left:8px;font-size:9.2px;color:#1d4ed8;font-weight:600;line-height:1.46;margin-top:1px}",
    ".design-flowchart .bl-sub::before{content:\"↳ \";color:#1d4ed8}",
    ".design-flowchart .card-grid{gap:6px}",
    ".design-flowchart .card-grid.has-arrow{gap:0 22px}",
    ".design-flowchart .card-grid.has-arrow .mini-card{overflow:visible}",
    ".design-flowchart .card-grid.has-arrow .mini-card + .mini-card::after{content:\"→\";position:absolute;left:-17px;top:50%;transform:translateY(-50%);color:#1d4ed8;font:900 14px \"Noto Sans KR\",sans-serif}",
    ".design-flowchart .mini-card{position:relative;background:var(--tint);border:1.6px solid #1f2937;border-radius:10px;padding:6px 9px;overflow:visible}",
    ".design-flowchart .mc-bar{display:none}",
    ".design-flowchart .mc-head{margin-bottom:1px}",
    ".design-flowchart .mc-title{font-size:9.4px;font-weight:800;color:#111827;line-height:1.36}",
    ".design-flowchart .mc-big{font-size:12px;font-weight:800;color:#111827;line-height:1.38}",
    ".design-flowchart .mc-only .mc-big{text-align:center}",
    ".design-flowchart .mc-line{font-size:9.8px;line-height:1.48;color:#111827}",
    ".design-flowchart .mc-sub{font-size:9px;color:#1e3a8a;font-weight:700;line-height:1.42;margin-top:1px}",
    ".design-flowchart .mc-small{font-size:8.4px;color:#374151;line-height:1.4}",
    ".design-flowchart .mc-ex{font:700 8.6px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.4}",
    ".design-flowchart .mc-warn{font-size:8.8px;font-weight:800;color:#dc2626;margin-top:1px;line-height:1.4}",
    ".design-flowchart .blk-foot{display:inline-block;margin:4px 0 0;font-size:9.4px;color:#111827;font-weight:700;line-height:1.5;border-bottom:2px solid #dc2626}",
    ".design-flowchart .tbl-wrap{border-top:1.5px solid #1f2937;border-bottom:1.5px solid #1f2937;border-radius:0}",
    ".design-flowchart .ntbl th{background:#fde68a;color:#111827;font:800 8.6px \"Noto Sans KR\",sans-serif;padding:3px 5px;border-bottom:1.5px solid #1f2937}",
    ".design-flowchart .ntbl td{padding:3px 5px;font-size:9.4px;border-top:1px solid #e5e7eb;color:#1f2937}",
    ".design-flowchart .ntbl td.td-c0{font-weight:800}",
    ".design-flowchart .flow-row{justify-content:flex-start;gap:0;margin:4px 0 1px}",
    ".design-flowchart .flow-pill{padding:3px 11px;border-radius:999px;border:1.6px solid #1f2937;background:var(--tint);font-size:10.2px;font-weight:800;color:#111827}",
    ".design-flowchart .flow-arrow{color:#1d4ed8;font:900 14px \"Noto Sans KR\",sans-serif;padding:0 5px}",
    ".design-flowchart .tf-row{gap:0;margin:3px 0 1px}",
    ".design-flowchart .tf-box{background:#fff7ed;border:1.6px solid #1f2937;border-radius:10px;padding:5px 8px}",
    ".design-flowchart .tf-box.tf-to{background:#ecfeff}",
    ".design-flowchart .tf-main{font-size:11px;font-weight:800;color:#111827;line-height:1.38}",
    ".design-flowchart .tf-pill{font:800 8.2px \"Noto Sans KR\",sans-serif;background:#fcd34d;border:1px solid #1f2937;color:#111827;padding:0.5px 6px;border-radius:999px}",
    ".design-flowchart .tf-note{font:800 8.4px \"Noto Sans KR\",sans-serif;color:#dc2626}",
    ".design-flowchart .tf-arrow{flex:0 0 24px;color:#1d4ed8;font:900 17px \"Noto Sans KR\",sans-serif}",
    ".design-flowchart .ex-list{gap:5px}",
    ".design-flowchart .ex-box{background:var(--tint);border:1.6px solid #1f2937;border-radius:10px;padding:5px 9px}",
    ".design-flowchart .ex-en{font-size:12.2px;font-weight:800;color:#111827;line-height:1.36}",
    ".design-flowchart .ex-tag{font:800 7.8px \"Noto Sans KR\",sans-serif;background:#fff;border:1.2px solid #1f2937;padding:0.5px 6px;border-radius:999px}",
    ".design-flowchart .ex-sub{font:600 8.8px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-top:1px;line-height:1.42}",
    ".design-flowchart .tree-q{background:#fcd34d;border:1.6px solid #1f2937;color:#111827;font-size:10.2px;font-weight:800;padding:3px 11px 3px 4px;border-radius:999px;gap:5px}",
    ".design-flowchart .tq-mark{width:15px;height:15px;border-radius:50%;background:#1f2937;color:#fcd34d;font:900 7.6px \"Noto Sans KR\",sans-serif}",
    ".design-flowchart .tree-branches{gap:8px}",
    ".design-flowchart .tree-branch{border:1.6px solid #1f2937;border-radius:10px;padding:5px 8px;background:var(--tint2)}",
    ".design-flowchart .tree-branch.branch-yes{--ac2:#0891b2;--tint:#ecfeff;--tint2:#a5f3fc;--deep:#0e7490}",
    ".design-flowchart .tree-branch.branch-no{--ac2:#7c3aed;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}",
    ".design-flowchart .tb-top{gap:4px;margin-bottom:2px}",
    ".design-flowchart .tb-label{background:#1f2937;color:#fff;font:800 7.4px \"Noto Sans KR\",sans-serif;padding:1px 6px;border-radius:999px}",
    ".design-flowchart .tb-head{font-size:9.8px;font-weight:800;color:#111827;line-height:1.34}",
    ".design-flowchart .tb-item{background:#fff;border:1.2px solid #1f2937;border-radius:7px;padding:2.5px 6px;margin-top:3px}",
    ".design-flowchart .tb-cond{font:800 8px \"Noto Sans KR\",sans-serif;color:#1d4ed8}",
    ".design-flowchart .tb-res{font-size:9.4px;font-weight:800;color:#111827;line-height:1.34}",
    ".design-flowchart .tb-ex{font:600 8.2px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    ".design-flowchart .check-box{background:#fef9c3;border:1.6px solid #1f2937;border-radius:10px;padding:5px 9px;margin-top:3px}",
    ".design-flowchart .check-label{font:800 8.4px \"Noto Sans KR\",sans-serif;color:#111827;letter-spacing:.2px;margin-bottom:1px}",
    ".design-flowchart .check-list li{font-size:9.4px;line-height:1.52;color:#111827}",
    ".design-flowchart .ck-arrow{color:#dc2626;margin:0 3px;font-weight:800}",
    ".design-flowchart .blk.blk-callout{border:none;border-bottom:2.5px solid #dc2626;border-radius:0;padding:3px 1px 5px;font-size:10px;margin-top:8px;background:transparent}",
    ".design-flowchart .co-label{font:800 9px \"Noto Sans KR\",sans-serif;color:#dc2626;margin-bottom:1px}",
    ".design-flowchart .note-final{margin-top:13px}",
    ".design-flowchart .final-band{border-bottom:2px solid #1f2937;padding-bottom:3px;margin-bottom:5px}",
    ".design-flowchart .final-band .pb-badge{background:#dc2626;color:#fff}",
    ".design-flowchart .final-band .pb-title::before{content:none}",
    ".design-flowchart .final-band .pb-title{font-size:18.5px}",
    ".design-flowchart .note-final .blk{margin-top:7px}",
    ".design-flowchart .cheat-table{border-top:1.5px solid #1f2937;border-bottom:1.5px solid #1f2937;border-radius:0}",
    ".design-flowchart .ct-row{grid-template-columns:118px 1fr;border-top:1px solid #e5e7eb}",
    ".design-flowchart .ct-key{padding:3px 6px;font:800 9px \"Noto Sans KR\",sans-serif;background:#fef08a;color:#111827;border-right:1px solid #e5e7eb}",
    ".design-flowchart .ct-val{padding:3px 8px;font-size:9.4px;line-height:1.44;color:#1f2937}",
    ".design-flowchart .ox-box{border:none;border-top:1.5px solid #1f2937;border-bottom:1.5px solid #1f2937;border-radius:0;padding:5px 2px;margin-top:8px;background:transparent}",
    ".design-flowchart .ox-title{font-size:10.4px;font-weight:800;color:#111827}",
    ".design-flowchart .ox-hint{font:600 8px \"Noto Sans KR\",sans-serif;color:#6b7280;margin-left:6px}",
    ".design-flowchart .ox-list li{grid-template-columns:11px 17px 1fr 17px;column-gap:4px;padding:1.8px 0}",
    ".design-flowchart .ox-check{width:9.5px;height:9.5px;border:1.3px solid #1f2937;border-radius:2px}",
    ".design-flowchart .ox-num{font:700 8.2px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    ".design-flowchart .ox-stmt{font-size:9.4px;line-height:1.44;color:#111827}",
    ".design-flowchart .ox-ex{font:600 8.2px \"Noto Sans KR\",sans-serif;color:#1d4ed8;margin-left:4px}",
    ".design-flowchart .ox-ans{width:15px;height:15px;border-radius:50%;font:800 8px \"Noto Sans KR\",sans-serif}",
    ".design-flowchart .ox-ans.ans-o{background:#a5f3fc;color:#0e7490;border:1px solid #1f2937}",
    ".design-flowchart .ox-ans.ans-x{background:#fce7f3;color:#be123c;border:1px solid #1f2937}",
    ".design-flowchart .fix-box{border:none;border-top:1.5px dashed #1f2937;border-radius:0;padding:5px 2px 0;margin-top:8px;background:transparent}",
    ".design-flowchart .fix-title{font-size:10.2px;font-weight:800;color:#111827}",
    ".design-flowchart .fix-note{font:600 8px \"Noto Sans KR\",sans-serif;color:#6b7280;margin-left:6px}",
    ".design-flowchart .fix-list{gap:1px 10px;margin-top:3px}",
    ".design-flowchart .fix-list li{font-size:9px;line-height:1.46;color:#111827}",
    ".design-flowchart .fx-check{width:9.5px;height:9.5px;border:1.3px solid #1f2937;border-radius:2px}",
    ".design-flowchart .note-foot{margin-top:10px;border-top:1.5px solid #1f2937;padding-top:3px;font:700 8.2px \"Noto Sans KR\",sans-serif;color:#4b5563}",
    "",
    "/* ============ ⑧ CORNELL — 종이 코넬 줄노트 (오른쪽 가로 줄 · 키워드 큐 · SUMMARY) ============ */",
    ".sheet.design-cornell{--ink:#24324a;--ink-soft:#586a84;--faint:#8a99ad;--hl:#ffe680;--hl-warn:#ffd0d8;--hl-ok:#c4ecd4;--cn-blue:#2f5d9e;--cn-blue2:#3f74bd;--cn-cue:#f4f7fb;--cn-line:#c9d6e8;--cn-red:#d86565;--cn-deep:#1f3f72;background-color:#fffdf8;color:#24324a;font-family:\"Noto Sans KR\",sans-serif;font-size:11px;line-height:1.55;padding:9mm 10mm 8mm}",
    ".design-cornell .tone-sky{--ac:#3f86bb;--ac2:#4e8fbf;--tint:#eaf4fc;--tint2:#c2ddf2;--deep:#2c6b9c}",
    ".design-cornell .tone-mint{--ac:#2f9066;--ac2:#3f9a6e;--tint:#e4f5ec;--tint2:#b9e2cd;--deep:#1f6e4b}",
    ".design-cornell .tone-rose{--ac:#c05a70;--ac2:#c96b7c;--tint:#fce8ec;--tint2:#f3c1cb;--deep:#9c3a50}",
    ".design-cornell .tone-lavender{--ac:#6a55a8;--ac2:#7763b0;--tint:#eeeaf9;--tint2:#d0c5ec;--deep:#53418c}",
    ".design-cornell .tone-amber{--ac:#b98522;--ac2:#c8952f;--tint:#fff4d6;--tint2:#f2d998;--deep:#8a6112}",
    ".design-cornell .tone-plain{--ac:#8ea2ba;--ac2:#9fb3c9;--tint:#f4f7fb;--tint2:#d3deeb;--deep:#56677d}",
    ".design-cornell mark.hl{background:var(--hl);color:#24324a;border-radius:2px;padding:0 2px}",
    ".design-cornell mark.hl-warn{background:var(--hl-warn);color:#a33548}",
    ".design-cornell mark.hl-ok{background:var(--hl-ok);color:#1d6b4f}",
    ".design-cornell .bdg{border-radius:3px;font-size:7.2px;padding:1px 4px;margin-left:4px;background:#7c8ca3;vertical-align:1px}",
    ".design-cornell .bdg[data-badge=\"수정\"]{background:#d0697d}",
    ".design-cornell .bdg[data-badge=\"추가\"]{background:#3f9a6e}",
    ".design-cornell .bdg[data-badge=\"예외\"],.design-cornell .bdg[data-badge=\"함정\"]{background:#c8952f}",
    "/* 상단 헤더 — 열린 종이 헤더 + 우측 복습 체크 3칸 */",
    ".design-cornell .cn-head{background:transparent;border:none;border-bottom:2px solid #2f5d9e;border-radius:0;padding:0 0 4px;margin-bottom:0}",
    ".design-cornell .cn-head-grid{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:14px}",
    ".design-cornell .cn-head-main{padding:0;min-width:0}",
    ".design-cornell .cn-head-meta{display:flex;flex-wrap:wrap;align-items:center;gap:2px 12px;margin-bottom:3px}",
    ".design-cornell .cn-chip{font:600 8.8px \"Noto Sans KR\",sans-serif;color:#3b5478;line-height:1.45}",
    ".design-cornell .cn-chip b{display:inline-block;background:#2f5d9e;color:#fff;font:800 7px \"Noto Sans KR\",sans-serif;letter-spacing:.6px;padding:1.5px 5px;border-radius:2px;margin-right:4px;vertical-align:1px}",
    ".design-cornell .cn-title-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
    ".design-cornell .cov-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:32px;font-weight:400;color:#1f3f72;line-height:1.12;letter-spacing:-.2px}",
    ".design-cornell .cov-sub{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:16px;color:#c95858;line-height:1.2}",
    ".design-cornell .cn-head-sub{display:flex;align-items:center;flex-wrap:wrap;gap:3px 10px;margin-top:3px;font:600 8.8px \"Noto Sans KR\",sans-serif;color:#5c6d86}",
    ".design-cornell .cn-grade{color:#2f5d9e;font-weight:700}",
    ".design-cornell .cn-date{display:inline-flex;align-items:center;gap:5px;color:#5c6d86;font-weight:700}",
    ".design-cornell .cn-date i{display:inline-block;width:70px;height:10px;border-bottom:1.3px solid #8ea4c4}",
    ".design-cornell .cn-source{color:#7c8ba1;font-weight:500}",
    ".design-cornell .cn-tagline{margin-top:3px;font:500 9px \"Noto Sans KR\",sans-serif;color:#5c6d86}",
    ".design-cornell .cn-review{border-left:none;background:transparent;padding:0 0 2px;display:flex;flex-direction:column;gap:4px;min-width:0}",
    ".design-cornell .cn-review-head{font:800 7.8px \"Noto Sans KR\",sans-serif;letter-spacing:1.2px;color:#2f5d9e}",
    ".design-cornell .cn-review-head span{letter-spacing:0;margin-left:5px;color:#5c6d86;font-weight:700}",
    ".design-cornell .cn-review-boxes{display:flex;gap:10px}",
    ".design-cornell .cn-rv{display:flex;align-items:center;gap:5px;border:none;background:transparent;padding:0;font:700 9px \"Noto Sans KR\",sans-serif;color:#24324a;white-space:nowrap}",
    ".design-cornell .cn-rv-box{display:inline-block;width:13px;height:13px;border:1.6px solid #2f5d9e;border-radius:2.5px;background:#fff;flex:none}",
    ".design-cornell .cn-rv-lbl{line-height:1}",
    ".design-cornell .cn-review-note{font:500 7.8px \"Noto Sans KR\",sans-serif;color:#7b8ca4}",
    ".design-cornell .cn-head-foot{padding:4px 0 0;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:4px 10px;background:transparent}",
    ".design-cornell .note-legend{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font:600 8px \"Noto Sans KR\",sans-serif;color:#5c6d86;margin-top:0}",
    ".design-cornell .lg-label{color:#7c8ba1;margin-right:2px}",
    ".design-cornell .lg{padding:1.5px 7px;border-radius:999px;font-weight:700;color:#3b4a62}",
    ".design-cornell .cov-fixes{display:flex;align-items:center;gap:4px;flex-wrap:wrap;flex:1;min-width:0;margin-top:0}",
    ".design-cornell .cf-tile{display:inline-flex;flex-direction:row;align-items:baseline;gap:4px;background:#1f3f72;color:#fff;border-radius:4px;padding:2px 7px;white-space:nowrap}",
    ".design-cornell .cf-tile strong{font-size:8.4px;font-weight:800}",
    ".design-cornell .cf-tile span{font-size:7.4px;color:#cfe0f5}",
    ".design-cornell .cf-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(62px,1fr));gap:3px;flex:1}",
    ".design-cornell .cf-list li{background:#f4f7fb;border:none;border-radius:4px;padding:1.5px 4px;gap:3px;align-items:center;min-height:22px}",
    ".design-cornell .cf-body{flex-direction:column;align-items:flex-start;gap:0}",
    ".design-cornell .cf-num{width:12px;height:12px;border-radius:50%;background:#d86565;color:#fff;font:800 7px \"Noto Sans KR\",sans-serif}",
    ".design-cornell .cf-label{font-size:7.6px;font-weight:800;color:#24324a;line-height:1.25}",
    ".design-cornell .cf-sub{font-size:7px;font-weight:600;color:#6a7c96;line-height:1.25}",
    "/* 좌측 큐 / 우측 줄노트 2단 */",
    ".design-cornell .note-sections{margin-top:0;border:none;border-radius:0;overflow:visible;background:transparent}",
    ".design-cornell .note-section{margin:0}",
    ".design-cornell .cn-part,.design-cornell .cn-row{display:grid;grid-template-columns:26.5% minmax(0,1fr);align-items:stretch}",
    ".design-cornell .cn-part{border-top:none;border-bottom:1.5px solid #2f5d9e;margin-top:1px;padding:0}",
    ".design-cornell .cn-row{border-top:none;box-shadow:inset 0 1px 0 #e3eaf4}",
    ".design-cornell .cn-part+.cn-row{box-shadow:none}",
    ".design-cornell .cn-cue{background:#f4f7fb;border-right:3px double #d86565;padding:0 10px 0 11px;min-width:0}",
    ".design-cornell .cn-note{padding:0 6px 0 13px;min-width:0;line-height:24px;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 23px,rgba(86,122,172,.26) 23px,rgba(86,122,172,.26) 24px)}",
    ".design-cornell .cn-part-cue{display:flex;align-items:center;padding:0 10px 0 11px;height:24px;min-height:24px}",
    ".design-cornell .cn-part-badge{display:inline-block;background:var(--ac2);color:#fff;font:800 8px \"Noto Sans KR\",sans-serif;letter-spacing:.5px;padding:2.5px 7px;border-radius:4px;white-space:nowrap}",
    ".design-cornell .cn-part-note{background:#eef3fb;background-image:none;display:flex;align-items:center;gap:8px;flex-wrap:nowrap;padding:0 12px;height:24px;min-height:24px;line-height:1.3;overflow:hidden}",
    ".design-cornell .pb-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:16.5px;font-weight:400;color:#1f3f72;line-height:24px}",
    ".design-cornell .pb-en{margin-left:auto;font:700 7.4px \"Noto Sans KR\",sans-serif;letter-spacing:1.4px;color:#6a7c96;white-space:nowrap}",
    "/* 큐 — 번호 반복 없이 키워드·질문만 여백 있게 */",
    ".design-cornell .cn-cue-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13px;font-weight:400;line-height:1.42;color:#1f3f72;word-break:keep-all}",
    ".design-cornell .cn-cue-typeonly{color:#2f5d9e}",
    ".design-cornell .cn-cue .bdg{margin-left:4px}",
    ".design-cornell .cn-cue-tag{display:block;margin-top:2px;font:600 8.2px \"Noto Sans KR\",sans-serif;color:#3f6090;background:none;border:none;padding:0;line-height:1.4}",
    ".design-cornell .cn-cue-tag::before{content:\"· \";color:#8a99ad}",
    ".design-cornell .cn-cue-hint{margin-top:1px;font:600 8px \"Noto Sans KR\",sans-serif;color:#8a99ad;line-height:1.4}",
    ".design-cornell .cn-cue-q{margin-top:3px;font:700 9.4px/1.45 \"Noto Sans KR\",sans-serif;color:#a33548}",
    ".design-cornell .cn-cue-sub{margin-top:3px;font:600 8px/1.4 \"Noto Sans KR\",sans-serif;color:#7b8ca4}",
    "/* 우측 필기 — 배경/테두리 없는 잉크 텍스트 (24px 줄 격자) */",
    ".design-cornell .cn-body>.blk{margin:0}",
    ".design-cornell .cn-body .blk-head{display:none}",
    ".design-cornell .cn-body .formula-box{background:transparent;border:none;border-radius:0;padding:0;text-align:left}",
    ".design-cornell .cn-body .formula-main{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:15px;font-weight:400;line-height:24px;color:#1f3f72}",
    ".design-cornell .cn-body .formula-note{font:600 9.2px \"Noto Sans KR\",sans-serif;line-height:24px;color:#586a84;margin:0}",
    ".design-cornell .cn-body .bl-list{margin:0;padding:0}",
    ".design-cornell .cn-body .bl-list>li{padding-left:13px;font-size:10.8px;line-height:24px;margin:0;color:#24324a}",
    ".design-cornell .cn-body .bl-list>li::before{content:\"•\";left:1px;top:0;line-height:24px;color:var(--ac2);font-weight:900}",
    ".design-cornell .cn-body .bl-sub{display:inline;padding-left:0;font-size:10px;line-height:24px;color:#586a84;margin:0}",
    ".design-cornell .cn-body .bl-sub::before{content:\"  ↳ \";color:#d86565;font-weight:700}",
    ".design-cornell .cn-body .card-grid{gap:0 16px;margin:0}",
    ".design-cornell .cn-body .card-grid.has-arrow{gap:0 24px}",
    ".design-cornell .cn-body .mini-card{background:transparent;border:none;border-radius:0;padding:0;overflow:visible;min-width:0}",
    ".design-cornell .cn-body .card-grid.has-arrow .mini-card + .mini-card::after{content:\"↔\";position:absolute;left:-19px;top:50%;transform:translateY(-50%);color:#d86565;font:700 11px \"Noto Sans KR\",sans-serif;line-height:24px}",
    ".design-cornell .cn-body .mc-bar{display:none}",
    ".design-cornell .cn-body .mc-head{margin:0;display:inline}",
    ".design-cornell .cn-body .mc-title{font-size:10.4px;font-weight:800;color:var(--ac);line-height:24px}",
    ".design-cornell .cn-body .mc-title::before{content:\"▸ \";font-weight:700}",
    ".design-cornell .cn-body .mc-big{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.2px;font-weight:400;line-height:24px;color:#1f3f72;margin:0}",
    ".design-cornell .cn-body .mc-only .mc-big{text-align:left;margin:0}",
    ".design-cornell .cn-body .mc-line{font-size:10.6px;line-height:24px;color:#24324a}",
    ".design-cornell .cn-body .mc-sub{font-size:10px;line-height:24px;color:#586a84;margin:0}",
    ".design-cornell .cn-body .mc-small{font-size:9.6px;line-height:24px;color:#6a7c96;margin:0}",
    ".design-cornell .cn-body .mc-ex{font:600 9.8px \"Noto Sans KR\",sans-serif;line-height:24px;color:#2f5d9e;margin:0}",
    ".design-cornell .cn-body .mc-warn{font-size:9.8px;font-weight:800;line-height:24px;color:#b03040;margin:0}",
    ".design-cornell .cn-body .blk-foot{margin:0;font-size:9.8px;line-height:24px;color:#586a84;font-weight:500}",
    ".design-cornell .cn-body .tbl-wrap{border:none;border-radius:0;overflow:visible}",
    ".design-cornell .cn-body .ntbl{width:100%;border-collapse:collapse}",
    ".design-cornell .cn-body .ntbl th{background:transparent;color:#2f4a72;font:800 9px \"Noto Sans KR\",sans-serif;padding:0 4px;height:24px;line-height:24px;text-align:center;border:none;box-shadow:inset 0 -1.5px 0 #92a9c7;text-wrap:balance}",
    ".design-cornell .cn-body .ntbl td{padding:0 4px;height:24px;line-height:24px;text-align:center;font-size:10px;border:none;box-shadow:inset 0 1px 0 #cfdcee;background:transparent;color:#24324a;text-wrap:balance}",
    ".design-cornell .cn-body .ntbl td:first-child,.design-cornell .cn-body .ntbl th:first-child{white-space:nowrap}",
    ".design-cornell .cn-body .ntbl td.td-c0{font-weight:800}",
    ".design-cornell .cn-body .flow-row{display:flex;align-items:center;justify-content:flex-start;gap:0;flex-wrap:wrap;margin:0}",
    ".design-cornell .cn-body .flow-pill{padding:0 4px;border:none;background:transparent;font-size:10.6px;font-weight:700;line-height:24px;color:#1f3f72}",
    ".design-cornell .cn-body .flow-arrow{color:#d86565;font:700 12px \"Noto Sans KR\",sans-serif;line-height:24px;padding:0 3px}",
    ".design-cornell .cn-body .tf-row{display:flex;align-items:flex-start;gap:8px;margin:0}",
    ".design-cornell .cn-body .tf-box{display:block;flex:1 1 0;min-width:0;background:transparent;border:none;border-radius:0;padding:0;text-align:left}",
    ".design-cornell .cn-body .tf-main{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:12.6px;font-weight:400;line-height:24px;color:#1f3f72}",
    ".design-cornell .cn-body .tf-pill{display:inline-block;font:700 8px/1.5 \"Noto Sans KR\",sans-serif;background:#ffe680;color:#5a4708;padding:0.5px 5px;border-radius:3px;vertical-align:middle}",
    ".design-cornell .cn-body .tf-note{display:inline;font:700 8.8px/24px \"Noto Sans KR\",sans-serif;color:#b03040}",
    ".design-cornell .cn-body .tf-arrow{flex:0 0 18px;display:flex;align-items:center;justify-content:center;color:#d86565;font:700 15px \"Noto Sans KR\",sans-serif;line-height:24px}",
    ".design-cornell .cn-body .ex-list{display:block;gap:0}",
    ".design-cornell .cn-body .ex-box{display:block;background:transparent;border:none;border-radius:0;padding:0}",
    ".design-cornell .cn-body .ex-main{display:block;line-height:24px;height:24px}",
    ".design-cornell .cn-body .ex-en{display:inline;font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:13.6px;font-weight:400;line-height:24px;color:#1f3f72}",
    ".design-cornell .cn-body .ex-tag{display:inline-block;font:700 8.2px/1.5 \"Noto Sans KR\",sans-serif;background:none;border:none;color:#2f5d9e;padding:0 0 0 6px;vertical-align:middle}",
    ".design-cornell .cn-body .ex-sub{font:500 9.8px \"Noto Sans KR\",sans-serif;line-height:24px;color:#586a84;margin:0}",
    ".design-cornell .cn-body .tree-q{display:block;width:auto;max-width:none;margin:0;background:transparent;color:#a33548;font-size:10.6px;font-weight:700;padding:0;border-radius:0;line-height:24px}",
    ".design-cornell .cn-body .tq-mark{display:inline-block;width:15px;height:15px;border-radius:50%;background:#d86565;color:#fff;font:800 8px \"Noto Sans KR\",sans-serif;line-height:15px;text-align:center;vertical-align:middle;margin-right:4px}",
    ".design-cornell .cn-body .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}",
    ".design-cornell .cn-body .tree-branch{background:transparent;border:none;border-left:1.2px solid #c3d3ea;border-radius:0;padding:0 0 0 8px}",
    ".design-cornell .cn-body .tb-top{display:block;margin:0;line-height:24px;height:24px}",
    ".design-cornell .cn-body .tb-label{display:inline-block;background:var(--ac2);color:#fff;font:800 7.4px/1.5 \"Noto Sans KR\",sans-serif;padding:0.5px 5px;border-radius:3px;vertical-align:middle;margin-right:3px}",
    ".design-cornell .cn-body .tb-head{display:inline;font-size:10px;font-weight:800;color:#1f3f72;line-height:24px}",
    ".design-cornell .cn-body .tb-item{border:none;box-shadow:inset 0 1px 0 #d7e1ee;padding:0;margin:0;line-height:24px}",
    ".design-cornell .cn-body .tb-cond{display:inline;font:800 8.6px \"Noto Sans KR\",sans-serif;color:#586a84}",
    ".design-cornell .cn-body .tb-cond::after{content:\" · \";color:#8a99ad}",
    ".design-cornell .cn-body .tb-res{display:inline;font-size:9.8px;font-weight:800;color:#24324a}",
    ".design-cornell .cn-body .tb-ex{display:inline;font:600 8.4px/24px \"Noto Sans KR\",sans-serif;color:#2f5d9e;margin:0}",
    ".design-cornell .cn-body .tb-ex::before{content:\" · \";color:#8a99ad;font-weight:700}",
    ".design-cornell .cn-body .tb-res::after{content:\" \";white-space:pre}",
    ".design-cornell .cn-body .check-box{border:none;border-top:1px dashed #b9cbe4;border-bottom:1px dashed #b9cbe4;border-radius:0;background:transparent;padding:0;margin:0}",
    ".design-cornell .cn-body .check-label{font:800 8.6px \"Noto Sans KR\",sans-serif;color:#2f5d9e;letter-spacing:.4px;margin:0;line-height:24px}",
    ".design-cornell .cn-body .check-list li{font-size:10.4px;line-height:24px;color:#24324a}",
    ".design-cornell .cn-body .ck-num{margin-right:3px;color:#2f5d9e;font-weight:700}",
    ".design-cornell .cn-body .ck-arrow{color:#d86565;margin:0 4px;font-weight:800}",
    ".design-cornell .cn-body .blk-callout{border:none;border-left:3px solid #d86565;border-radius:0;background:transparent;padding:0 0 0 9px;font-size:10.8px;margin:0;line-height:24px}",
    ".design-cornell .cn-body .co-text{line-height:24px}",
    "/* 하단 FINAL + SUMMARY(줄노트 요약 칸) + OX + 체크리스트 */",
    ".design-cornell .note-final{margin-top:0;border:none;border-radius:0;overflow:visible;background:transparent}",
    ".design-cornell .cn-final .cn-part{border-top:none;border-bottom:1.5px solid #2f5d9e;margin-top:0}",
    ".design-cornell .cn-final .cn-part-badge{background:#1f3f72}",
    ".design-cornell .cn-final .cn-part-note{background:#eef3fb}",
    ".design-cornell .cn-summary{padding:0;background-color:transparent;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 23px,rgba(86,122,172,.22) 23px,rgba(86,122,172,.22) 24px);border-top:none}",
    ".design-cornell .cn-summary-head{height:24px;display:flex;align-items:center;gap:5px;margin:0;padding:0 0 0 2px}",
    ".design-cornell .cn-summary-label{font:900 7.6px \"Noto Sans KR\",sans-serif;letter-spacing:1.4px;color:#fff;background:#1f3f72;padding:2px 7px;border-radius:3px;line-height:1.3}",
    ".design-cornell .cn-summary-dot{color:#8a99ad;font-weight:800}",
    ".design-cornell .cn-summary-title{font-family:\"Yeon Sung\",\"Noto Sans KR\",sans-serif;font-size:15px;color:#1f3f72;line-height:1.2}",
    ".design-cornell .cn-summary-hint{margin-left:auto;font:600 8px \"Noto Sans KR\",sans-serif;color:#8a99ad;padding-right:6px}",
    ".design-cornell .cn-sum-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:0 8px;padding:0 0 0 2px}",
    ".design-cornell .cn-sum-list li{position:relative;padding:0 0 0 12px;font-size:9.1px;line-height:24px;color:#24324a;border-bottom:none}",
    ".design-cornell .cn-sum-list li::before{content:\"\";position:absolute;left:1px;top:9px;width:6px;height:6px;border-radius:50%;background:#d86565}",
    ".design-cornell .cn-sum-key{font-weight:800;color:#2f5d9e;margin-right:4px}",
    ".design-cornell .cn-sum-key::after{content:\"—\";color:#8a99ad;margin-left:4px;font-weight:700}",
    ".design-cornell .note-final .ox-box{border:none;border-top:1px dashed #b9cbe4;border-radius:0;margin:0;padding:0;background:transparent}",
    ".design-cornell .note-final .ox-title{font-size:10.4px;font-weight:800;color:#1f3f72;line-height:24px;margin:0}",
    ".design-cornell .note-final .ox-hint{font:600 8px \"Noto Sans KR\",sans-serif;color:#6a7c96;margin-left:6px}",
    ".design-cornell .note-final .ox-list li{grid-template-columns:12px 18px 1fr 17px;column-gap:4px;align-items:center;padding:0;line-height:24px;height:24px}",
    ".design-cornell .note-final .ox-check{width:10px;height:10px;border:1.4px solid #2f5d9e;border-radius:2px;background:#fff}",
    ".design-cornell .note-final .ox-num{font:700 8.4px \"Noto Sans KR\",sans-serif;color:#5c6d86;line-height:24px}",
    ".design-cornell .note-final .ox-stmt{font-size:9.8px;line-height:24px;color:#24324a}",
    ".design-cornell .note-final .ox-ex{font:600 8.4px \"Noto Sans KR\",sans-serif;color:#5c6d86;margin-left:4px}",
    ".design-cornell .note-final .ox-ans{width:15px;height:15px;border-radius:4px;font:800 8px \"Noto Sans KR\",sans-serif}",
    ".design-cornell .note-final .ox-ans.ans-o{background:#d6f0e0;color:#1d6b4f;border:1px solid #9fd3b4}",
    ".design-cornell .note-final .ox-ans.ans-x{background:#fde0e5;color:#a33548;border:1px solid #eeb0bc}",
    ".design-cornell .note-final .fix-box{border:none;border-top:1px dashed #b9cbe4;border-radius:0;margin:0;padding:0 0 2px;background:transparent}",
    ".design-cornell .note-final .fix-title{font-size:10.4px;font-weight:800;color:#1f3f72;line-height:24px}",
    ".design-cornell .note-final .fix-note{font:600 8px \"Noto Sans KR\",sans-serif;color:#6a7c96;margin-left:6px}",
    ".design-cornell .note-final .fix-list{gap:0 14px;margin:0}",
    ".design-cornell .note-final .fix-list li{display:flex;align-items:flex-start;gap:5px;font-size:9.6px;line-height:24px;color:#24324a}",
    ".design-cornell .note-final .fx-check{flex:none;width:10px;height:10px;border:1.4px solid #2f5d9e;border-radius:2px;margin-top:7px;background:#fff}",
    ".design-cornell .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:2px;border-top:1px solid #c9d6e8;padding-top:2px;font:600 8.2px \"Noto Sans KR\",sans-serif;color:#6a7c96}",
    "/* 모바일 640px 이하 — 큐 열을 블록 위쪽 라벨·질문 헤더로 쌓기 */",
    "@media screen and (max-width:640px){",
    ".design-cornell .cn-head-grid{grid-template-columns:1fr}",
    ".design-cornell .cn-review{border-top:1.4px solid #b9cbe4;padding-top:5px;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px 8px}",
    ".design-cornell .cn-review-note{display:none}",
    ".design-cornell .cn-part,.design-cornell .cn-row{grid-template-columns:1fr}",
    ".design-cornell .cn-cue{border-right:none;border-bottom:1.4px solid #e2b1b1;padding:5px 9px;display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 8px}",
    ".design-cornell .cn-cue-title{font-size:12.5px}",
    ".design-cornell .cn-cue-tag,.design-cornell .cn-cue-hint,.design-cornell .cn-cue-q,.design-cornell .cn-cue-sub{margin-top:0}",
    ".design-cornell .cn-cue-q{flex-basis:100%}",
    ".design-cornell .cn-part-cue{display:flex;align-items:center;padding:4px 9px}",
    ".design-cornell .cn-note{padding:0 10px 4px 12px}",
    ".design-cornell .cn-part-note{padding:5px 9px;background-image:none}",
    ".design-cornell .cn-summary{padding:0 4px}",
    "}",
    "/* 인쇄 (A4 · 배경/줄노트 유지) */",
    "@media print{",
    ".sheet{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-shadow:none!important;margin:0!important;width:210mm!important;max-width:none!important}",
    ".sheet .blk,.sheet .part-band,.sheet .note-cover,.sheet .note-foot,.sheet .mini-card,.sheet .tb-item,.sheet .ct-row,.sheet .ex-box,.sheet .tf-row,.sheet .flow-row,.sheet .check-box,.sheet .ox-box,.sheet .fix-box,.sheet .formula-box,.sheet .tbl-wrap{break-inside:avoid;page-break-inside:avoid}",
    ".sheet .blk-head{break-after:avoid;page-break-after:avoid}",
    ".sheet.design-cheat .note-sections{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:8mm;row-gap:4px;column-rule:none}",
    ".sheet.design-cheat .note-section{margin:0}",
    ".sheet.design-cornell{padding:8mm 10mm 3mm}",
    ".sheet.design-cornell .cn-head{break-inside:avoid;break-after:avoid;page-break-inside:avoid;page-break-after:avoid}",
    ".sheet.design-cornell .cn-row,.sheet.design-cornell .cn-part{break-inside:avoid;page-break-inside:avoid}",
    ".sheet.design-cornell .cn-part{break-after:avoid;page-break-after:avoid}",
    ".sheet.design-cornell .cn-summary,.sheet.design-cornell .cn-summary li{break-inside:avoid;page-break-inside:avoid}",
    "/* 세이지 어법 끝 정리: 인쇄 2쪽 안착 · 고아 체크리스트 방지 — 여백·블록 간격 미세 축소(글자 크기 유지) */",
    ".sheet.design-sage_grammar{padding:0 9mm 5mm}",
    ".sheet.design-sage_grammar .note-cover{padding:4.5mm 9mm 4mm;margin:0 -9mm 7px}",
    ".sheet.design-sage_grammar .note-sections{column-gap:8mm;padding-top:2px}",
    ".sheet.design-sage_grammar .note-section{margin:0 0 7px}",
    ".sheet.design-sage_grammar .part-band{padding-bottom:2px;margin-bottom:3px}",
    ".sheet.design-sage_grammar .blk{margin-top:4px}",
    ".sheet.design-sage_grammar .check-box{padding:2.5px 2px;margin-top:2px}",
    ".sheet.design-sage_grammar .note-final{margin-top:6px;padding-top:4px}",
    ".sheet.design-sage_grammar .note-final .blk{margin-top:4px}",
    ".sheet.design-sage_grammar .ox-box{padding:3px 10px;margin-top:4px}",
    ".sheet.design-sage_grammar .ox-list li{padding:1px 0}",
    ".sheet.design-sage_grammar .fix-box{padding:3px 9px;margin-top:4px}",
    ".sheet.design-sage_grammar .fix-list{margin-top:2px}",
    ".sheet.design-sage_grammar .note-foot{margin-top:4px;padding-top:2px}",
    "}",
    "/* ============ 시험지 모드(정답 숨김) — 빈칸·작성선·[ O / X ] ============ */",
    ".sheet .ck-a-blank{display:inline-block;min-width:96px;max-width:46%;vertical-align:baseline}",
    ".sheet .ck-write{display:inline-block;width:100%;min-width:96px;height:1em;border-bottom:1.3px solid #9aa7bb;vertical-align:-2px}",
    ".sheet .ox-ex-blank{display:inline-block;min-width:55%;max-width:100%;vertical-align:middle}",
    ".sheet .ox-write{display:inline-block;width:100%;min-width:110px;height:0.95em;border-bottom:1.2px dotted #a7b3c4;vertical-align:-2px}",
    ".sheet[data-exam=\"1\"] .ox-list li{grid-template-columns:14px 19px minmax(0,1fr) auto !important;column-gap:6px}",
    ".sheet[data-exam=\"1\"] .ox-ans.ox-blank{width:auto !important;height:auto !important;min-width:0 !important;padding:1px 5px !important;border:1.2px solid #94a3b8 !important;border-radius:4px !important;background:#fff !important;color:#475569 !important;display:inline-flex !important;align-items:center;justify-content:center;font:800 8px \"Noto Sans KR\",sans-serif !important;white-space:nowrap;line-height:1.5}",
    ".sheet[data-exam=\"1\"] .ox-check{background:transparent !important;border:1.3px solid #94a3b8}",
    ".sheet[data-exam=\"1\"] .ck-write{min-width:72px}",
    ".sheet[data-exam=\"1\"] .design-cheat .ox-ex-blank{display:none}",
    ".sheet.design-cheat[data-exam=\"1\"] .ox-ex-blank{display:none}",
    ".sheet.design-cheat[data-exam=\"1\"] .ox-ans.ox-blank{font-size:7px !important;padding:1px 3px !important}"
  ].join('\n');

  function injectNoteCSS() {
    if (document.getElementById('note-css')) return;
    var st = document.createElement('style');
    st.id = 'note-css';
    st.textContent = NOTE_CSS;
    document.head.appendChild(st);
  }

  window.NoteRender = {
    TONES: TONES,
    DESIGN_ORDER: DESIGN_ORDER,
    DESIGN_NAMES: DESIGN_NAMES,
    normDesign: normDesign,
    NOTE_CSS: NOTE_CSS,
    escHtml: escHtml,
    fmtText: fmtText,
    buildSheet: buildSheet,
    renderNoteInner: renderNoteInner,
    countNote: countNote,
    injectNoteCSS: injectNoteCSS
  };
})();
