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

  /* **노랑 형광펜** / !!빨강 주의!! / ++민트 정답++ */
  function fmtText(s) {
    var t = escHtml(s);
    t = t.replace(/\*\*([^*]+?)\*\*/g, '<mark class="hl">$1</mark>');
    t = t.replace(/!!([^!]+?)!!/g, '<mark class="hl hl-warn">$1</mark>');
    t = t.replace(/\+\+([^+]+?)\+\+/g, '<mark class="hl hl-ok">$1</mark>');
    t = t.replace(/\r?\n/g, '<br>');
    return t;
  }

  function tone(t) { return TONES.indexOf(t) >= 0 ? t : 'sky'; }
  function badge(b) { return b ? '<span class="bdg" data-badge="' + escHtml(b) + '">' + escHtml(b) + '</span>' : ''; }

  /* ---------------- 블록 렌더러 ---------------- */
  function blockHead(b) {
    if (!b.title && !b.tag) return '';
    return '<div class="blk-head">' +
      (b.title ? '<h3 class="blk-title">' + fmtText(b.title) + badge(b.badge) + '</h3>' : (b.badge ? '<span class="blk-title">' + badge(b.badge) + '</span>' : '')) +
      (b.tag ? '<span class="blk-tag">' + escHtml(b.tag) + '</span>' : '') +
      '</div>';
  }

  function foot(b) {
    return b.foot ? '<div class="blk-foot">' + fmtText(b.foot) + '</div>' : '';
  }

  function cardHtml(c) {
    var t = tone(c.tone || 'plain');
    var only = !!(c.head && !c.title && !(c.lines || []).length && !c.sub && !c.ex && !(c.small || []).length && !c.warn);
    return '<div class="mini-card tone-' + t + (only ? ' mc-only' : '') + '">' +
      '<span class="mc-bar"></span>' +
      (c.title ? '<div class="mc-head"><span class="mc-title">' + fmtText(c.title) + '</span>' + badge(c.badge) + '</div>' : '') +
      (c.head ? '<div class="mc-big">' + fmtText(c.head) + (c.title ? '' : badge(c.badge)) + '</div>' : '') +
      (c.lines || []).map(function (l) { return '<div class="mc-line">' + fmtText(l) + '</div>'; }).join('') +
      (c.sub ? '<div class="mc-sub">' + fmtText(c.sub) + '</div>' : '') +
      (c.small || []).map(function (l) { return '<div class="mc-small">' + fmtText(l) + '</div>'; }).join('') +
      (c.ex ? '<div class="mc-ex">' + fmtText(c.ex) + '</div>' : '') +
      (c.warn ? '<div class="mc-warn">' + fmtText(c.warn) + '</div>' : '') +
      '</div>';
  }

  function renderBlock(b) {
    if (!b || typeof b !== 'object') return '';
    var t = tone(b.tone);
    switch (b.type) {
      case 'formula':
        return '<section class="blk blk-formula tone-' + t + '">' + blockHead(b) +
          '<div class="formula-box"><div class="formula-main">' + fmtText(b.formula || '') + '</div>' +
          (b.formulaNote ? '<div class="formula-note">' + fmtText(b.formulaNote) + '</div>' : '') + '</div>' + foot(b) + '</section>';

      case 'bullets': {
        /* 제목·태그 없는 서술형 bullets에 배지 항목이 섞여 있으면 blk-notitle — 치트시트에서 배지 없는 중복 서술만 숨기는 데 쓴다 */
        var blItems = b.items || [];
        var blNotitle = !b.title && !b.tag && !b.badge && blItems.some(function (it) { return it && it.badge; });
        return '<section class="blk blk-bullets tone-' + t + (blNotitle ? ' blk-notitle' : '') + '">' + blockHead(b) +
          '<ul class="bl-list">' + blItems.map(function (it) {
            return '<li' + (it.badge ? ' class="li-bdg"' : '') + '>' + badge(it.badge) + '<span class="bl-txt">' + fmtText(it.text || '') + '</span>' +
              (it.sub ? '<div class="bl-sub">' + fmtText(it.sub) + '</div>' : '') + '</li>';
          }).join('') + '</ul>' + foot(b) + '</section>';
      }

      case 'cards': {
        var cols = Math.min(3, Math.max(2, parseInt(b.cols, 10) || 2));
        return '<section class="blk blk-cards tone-' + t + '">' + blockHead(b) +
          '<div class="card-grid cols-' + cols + (b.arrow ? ' has-arrow' : '') + '">' +
          (b.cards || []).map(cardHtml).join('') + '</div>' + foot(b) + '</section>';
      }

      case 'table':
        return '<section class="blk blk-table tone-' + t + '">' + blockHead(b) +
          '<div class="tbl-wrap"><table class="ntbl"><thead><tr>' +
          (b.headers || []).map(function (h) { return '<th>' + fmtText(h) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          (b.rows || []).map(function (r) {
            return '<tr>' + (r || []).map(function (c, i) { return '<td class="td-c' + i + '">' + fmtText(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>' + foot(b) + '</section>';

      case 'flow':
        return '<section class="blk blk-flow tone-' + t + '">' + blockHead(b) +
          (b.lead ? '<p class="blk-lead">' + fmtText(b.lead) + '</p>' : '') +
          '<div class="flow-row">' + (b.steps || []).map(function (s, i) {
            return (i ? '<span class="flow-arrow">→</span>' : '') +
              '<span class="flow-pill tone-' + ['sky', 'mint', 'lavender', 'amber', 'rose'][i % 5] + '">' + fmtText(s) + '</span>';
          }).join('') + '</div>' + foot(b) + '</section>';

      case 'transform':
        return '<section class="blk blk-transform tone-' + t + '">' + blockHead(b) +
          '<div class="tf-row">' +
          '<div class="tf-box tf-from"><div class="tf-main">' + fmtText(b.from || '') + '</div>' +
          (b.fromBadge ? '<span class="tf-pill">' + fmtText(b.fromBadge) + '</span>' : '') +
          (b.fromNote ? '<div class="tf-note">' + fmtText(b.fromNote) + '</div>' : '') + '</div>' +
          '<div class="tf-arrow"><span>→</span></div>' +
          '<div class="tf-box tf-to"><div class="tf-main">' + fmtText(b.to || '') + '</div>' +
          (b.toBadge ? '<span class="tf-pill">' + fmtText(b.toBadge) + '</span>' : '') +
          (b.toNote ? '<div class="tf-note">' + fmtText(b.toNote) + '</div>' : '') + '</div>' +
          '</div>' + foot(b) + '</section>';

      case 'example':
        return '<section class="blk blk-example tone-' + t + '">' + blockHead(b) +
          '<div class="ex-list">' + (b.items || []).map(function (it) {
            return '<div class="ex-box tone-' + tone(it.tone) + '">' +
              '<div class="ex-main"><span class="ex-en">' + fmtText(it.en || '') + '</span>' +
              (it.tag ? '<span class="ex-tag">' + fmtText(it.tag) + '</span>' : '') + '</div>' +
              (it.sub ? '<div class="ex-sub">' + fmtText(it.sub) + '</div>' : '') + '</div>';
          }).join('') + '</div>' + foot(b) + '</section>';

      case 'tree':
        return '<section class="blk blk-tree tone-' + t + '">' + blockHead(b) +
          '<div class="tree-q"><span class="tq-mark">Q</span>' + fmtText(b.question || '') + '</div>' +
          '<div class="tree-branches">' + (b.branches || []).map(function (br) {
            var isNo = String(br.label || '').trim().toUpperCase() === 'NO';
            return '<div class="tree-branch ' + (isNo ? 'branch-no' : 'branch-yes') + '">' +
              '<div class="tb-top"><span class="tb-label">' + fmtText(br.label || '') + '</span><span class="tb-head">' + fmtText(br.head || '') + '</span></div>' +
              (br.items || []).map(function (it) {
                return '<div class="tb-item"><div class="tb-cond">' + fmtText(it.cond || '') + '</div><div class="tb-res">' + fmtText(it.result || '') + '</div>' +
                  (it.ex ? '<div class="tb-ex">' + fmtText(it.ex) + '</div>' : '') + '</div>';
              }).join('') + '</div>';
          }).join('') + '</div>' + foot(b) + '</section>';

      case 'check':
        return '<section class="blk blk-check"><div class="check-box"><div class="check-label">스스로 확인</div><ol class="check-list">' +
          (b.items || []).map(function (it, i) {
            return '<li><span class="ck-q"><span class="ck-num">' + (CIRC[i] || '·') + '</span>' + fmtText(it.q || '') + '</span>' +
              '<span class="ck-arrow">→</span><span class="ck-a">' + fmtText(it.a || '') + '</span></li>';
          }).join('') + '</ol></div></section>';

      case 'callout':
        return '<section class="blk blk-callout tone-' + t + '">' +
          (b.label ? '<div class="co-label">' + fmtText(b.label) + '</div>' : '') +
          '<div class="co-text">' + fmtText(b.text || '') + '</div></section>';

      default:
        return '<section class="blk blk-callout tone-' + t + '"><div class="co-text">' + fmtText(b.text || b.title || '') + '</div></section>';
    }
  }

  /* ---------------- 표지 · 섹션 · 최종 점검 ---------------- */
  function corePointBox(m) {
    var goal = m.tagline || m.subtitle || m.unit || '이 단원의 핵심만 한눈에 정리';
    return '<div class="cp-box"><span class="cp-label">CORE POINT</span><span class="cp-goal">' + fmtText(goal) + '</span></div>';
  }
  function renderCover(doc, design) {
    var m = doc.meta || {};
    var fixes = (doc.corrections || []).filter(function (f) { return f && (f.label || f.sub); });
    var sections = doc.sections || [];
    var chip = m.chip || [m.grade, sections.length ? sections.length + '파트' : ''].filter(Boolean).join(' · ');
    return '<header class="note-cover">' +
      (design === 'core_point' ? corePointBox(m) : '') +
      '<div class="cov-top"><span class="cov-source">' + fmtText(m.source || '') + '</span>' +
      (chip ? '<span class="cov-chip">' + fmtText(chip) + '</span>' : '') + '</div>' +
      '<div class="cov-title-row"><h1 class="cov-title">' + fmtText(m.title || '학습 노트') + '</h1>' +
      (m.subtitle ? '<span class="cov-sub">' + fmtText(m.subtitle) + '</span>' : '') + '</div>' +
      (m.tagline ? '<p class="cov-tagline">' + fmtText(m.tagline) + '</p>' : '') +
      '<div class="note-legend"><span class="lg-label">형광펜</span>' +
      '<span class="lg lg-key">핵심 어구·공식</span><span class="lg lg-ok">정답 포인트</span>' +
      '<span class="lg lg-warn">함정·오답 주의</span><span class="lg lg-tip">예외·팁</span></div>' +
      (fixes.length ? '<div class="cov-fixes"><div class="cf-tile"><strong>핵심 수정</strong><span>' + fixes.length + '가지 한눈에</span></div>' +
        '<ol class="cf-list" style="grid-template-columns:repeat(' + Math.min(fixes.length, 4) + ',minmax(0,1fr))">' +
        fixes.map(function (f, i) {
          return '<li><span class="cf-num">' + (i + 1) + '</span><div class="cf-body"><strong class="cf-label">' + fmtText(f.label || '') + '</strong>' +
            (f.sub ? '<span class="cf-sub">' + fmtText(f.sub) + '</span>' : '') + '</div></li>';
        }).join('') + '</ol></div>' : '') +
      '</header>';
  }

  function renderSection(sec, design) {
    var acc = TONES.indexOf(sec.accent) >= 0 ? sec.accent : 'sky';
    return '<section class="note-section tone-' + acc + '">' +
      '<div class="part-band"><span class="pb-badge">' + fmtText(sec.badge || 'PART') + '</span>' +
      '<h2 class="pb-title">' + fmtText(sec.title || '') + '</h2>' +
      (sec.titleEn ? '<span class="pb-en">' + escHtml(sec.titleEn) + '</span>' : '') + '</div>' +
      (sec.blocks || []).map(renderBlock).join('') + '</section>';
  }

  function renderFinal(f, design) {
    if (!f || typeof f !== 'object') return '';
    var ox = (f.ox || []).filter(function (o) { return o && o.statement; });
    var list = (f.checklist || []).filter(Boolean);
    var rows = (f.cheatRows || []).filter(function (r) { return r && (r.key || r.value); });
    var summaryTitles = { infographic: '한눈에 보기', sage_grammar: '핵심 한눈에', core_point: 'CORE POINT 정리', flowchart: '핵심 공식 총정리' };
    var out = '<section class="note-final tone-amber">' +
      '<div class="part-band final-band"><span class="pb-badge">' + fmtText(f.badge || 'FINAL') + '</span>' +
      '<h2 class="pb-title">' + fmtText(f.title || '시험 직전 10초 점검') + '</h2>' +
      (f.titleEn ? '<span class="pb-en">' + escHtml(f.titleEn) + '</span>' : '') + '</div>';
    if (rows.length) {
      out += '<div class="blk blk-table"><div class="blk-head"><h3 class="blk-title">' + fmtText(f.cheatTitle || summaryTitles[design] || '시험 직전 10초 치트시트') + '</h3></div>' +
        '<div class="cheat-table">' + rows.map(function (r) {
          return '<div class="ct-row"><div class="ct-key">' + fmtText(r.key || '') + '</div><div class="ct-val">' + fmtText(r.value || '') + '</div></div>';
        }).join('') + '</div></div>';
    }
    if (ox.length) {
      out += '<div class="ox-box"><div class="ox-title">' + fmtText(f.oxTitle || ('빈출 함정 OX ' + ox.length + ' — 스스로 확인')) +
        '<span class="ox-hint">맞으면 O · 틀리면 X</span></div><ol class="ox-list">' +
        ox.map(function (o, i) {
          var ans = String(o.answer || '').trim().toUpperCase() === 'O' ? 'o' : 'x';
          return '<li><span class="ox-check"></span><span class="ox-num">' + (i + 1) + '.</span>' +
            '<span class="ox-main"><span class="ox-stmt">' + fmtText(o.statement) + '</span>' +
            (o.explain ? '<span class="ox-ex">→ ' + fmtText(o.explain) + '</span>' : '') + '</span>' +
            '<span class="ox-ans ans-' + ans + '">' + ans.toUpperCase() + '</span></li>';
        }).join('') + '</ol></div>';
    }
    if (list.length) {
      out += '<div class="fix-box"><div class="fix-title">' + fmtText(f.checklistTitle || ('핵심 수정 ' + list.length + '가지 체크리스트')) +
        (f.checklistNote ? '<span class="fix-note">' + fmtText(f.checklistNote) + '</span>' : '') + '</div>' +
        '<ul class="fix-list">' + list.map(function (c) {
          return '<li><span class="fx-check"></span><span>' + fmtText(c) + '</span></li>';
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
  function cornellCue(b, idx) {
    var title = b.title || (b.type === 'callout' ? b.label : '') || '';
    var typeLabel = CORNELL_TYPE_LABEL[b.type] || '개념';
    var out = '<div class="cn-cue-top"><span class="cn-cue-no">CUE ' + cnNo(idx) + '</span>' + badge(b.badge) + '</div>';
    if (title) out += '<div class="cn-cue-title">' + fmtText(title) + '</div>';
    else out += '<div class="cn-cue-title cn-cue-typeonly">' + typeLabel + '</div>';
    if (b.tag) out += '<div class="cn-cue-tag">' + escHtml(b.tag) + '</div>';
    if (b.type === 'formula' && b.formula) out += '<div class="cn-cue-gist">' + fmtText(b.formula) + '</div>';
    else if (b.type === 'tree' && b.question) out += '<div class="cn-cue-gist cn-cue-q">Q. ' + fmtText(b.question) + '</div>';
    else if (b.type === 'check' && (b.items || []).length) out += '<div class="cn-cue-sub">문답 ' + (b.items || []).length + '개 · 오른쪽을 가리고 답해 보세요</div>';
    return out;
  }

  /* 한 블록 = 큐 열 + 필기 열. 본문은 renderBlock을 그대로 재사용하되 제목·태그·배지는 큐로 옮긴다. */
  function renderCornellBlock(b, idx) {
    if (!b || typeof b !== 'object') return '';
    var t = tone(b.tone);
    var copy = {};
    for (var k in b) { if (Object.prototype.hasOwnProperty.call(b, k)) copy[k] = b[k]; }
    copy.title = ''; copy.tag = ''; copy.badge = '';
    if (b.type === 'callout') copy.label = '';
    return '<div class="cn-row cn-' + escHtml(b.type || 'note') + ' tone-' + t + '">' +
      '<aside class="cn-cue">' + cornellCue(b, idx) + '</aside>' +
      '<div class="cn-note cn-body">' + renderBlock(copy) + '</div></div>';
  }

  function renderCornellCover(doc) {
    var m = doc.meta || {};
    var fixes = (doc.corrections || []).filter(function (f) { return f && (f.label || f.sub); });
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
          '<div class="cn-title-row"><h1 class="cov-title">' + fmtText(title) + '</h1>' +
            (subtitle ? '<span class="cov-sub">' + fmtText(subtitle) + '</span>' : '') + '</div>' +
          '<div class="cn-head-sub">' +
            (chip ? '<span class="cn-grade">' + fmtText(chip) + '</span>' : '') +
            '<span class="cn-date">DATE<i></i></span>' +
            (m.source ? '<span class="cn-source">' + fmtText(m.source) + '</span>' : '') +
          '</div>' +
          (m.tagline ? '<p class="cn-tagline">' + fmtText(m.tagline) + '</p>' : '') +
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
          '<ol class="cf-list">' + fixes.map(function (f, i) {
            return '<li><span class="cf-num">' + (i + 1) + '</span><div class="cf-body"><strong class="cf-label">' + fmtText(f.label || '') + '</strong>' +
              (f.sub ? '<span class="cf-sub">' + fmtText(f.sub) + '</span>' : '') + '</div></li>';
          }).join('') + '</ol></div>' : '') +
      '</div>' +
    '</header>';
  }

  function renderCornellSection(sec) {
    var s = sec || {};
    var acc = TONES.indexOf(s.accent) >= 0 ? s.accent : 'sky';
    return '<section class="note-section cn-section tone-' + acc + '">' +
      '<div class="part-band cn-part">' +
        '<div class="cn-cue cn-part-cue"><span class="cn-part-badge">' + fmtText(s.badge || 'PART') + '</span></div>' +
        '<div class="cn-note cn-part-note"><h2 class="pb-title">' + fmtText(s.title || '') + '</h2>' +
          (s.titleEn ? '<span class="pb-en">' + escHtml(s.titleEn) + '</span>' : '') + '</div>' +
      '</div>' +
      (s.blocks || []).map(function (b, i) { return renderCornellBlock(b, i + 1); }).join('') +
      '</section>';
  }

  function renderCornellFinal(f, doc) {
    if (!f || typeof f !== 'object') return '';
    doc = doc || {};
    var ox = (f.ox || []).filter(function (o) { return o && o.statement; });
    var list = (f.checklist || []).filter(Boolean);
    var rows = (f.cheatRows || []).filter(function (r) { return r && (r.key || r.value); });
    var fixes = (doc.corrections || []).filter(function (c) { return c && (c.label || c.sub); });
    var out = '<section class="note-final cn-final tone-amber">' +
      '<div class="part-band final-band cn-part">' +
        '<div class="cn-cue cn-part-cue"><span class="cn-part-badge">' + fmtText(f.badge || 'FINAL') + '</span></div>' +
        '<div class="cn-note cn-part-note"><h2 class="pb-title">' + fmtText(f.title || '시험 직전 10초 점검') + '</h2>' +
          (f.titleEn ? '<span class="pb-en">' + escHtml(f.titleEn) + '</span>' : '') + '</div>' +
      '</div>';
    /* 하단 요약 박스 — final.cheatRows 우선, 없으면 핵심 수정 → 체크리스트 순으로 간단 정리 */
    var sumItems = rows.length ? rows.map(function (r) { return { key: r.key || '', val: r.value || '' }; })
      : (fixes.length ? fixes.map(function (c) { return { key: c.label || '', val: c.sub || '' }; })
        : list.map(function (c) { return { key: '', val: c }; }));
    if (sumItems.length) {
      out += '<div class="cn-summary"><div class="cn-summary-head">' +
        '<span class="cn-summary-label">SUMMARY</span><span class="cn-summary-dot">·</span><span class="cn-summary-title">핵심 요약</span>' +
        '<span class="cn-summary-hint">' + (rows.length ? '한 줄씩 떠올려 보세요' : (fixes.length ? '핵심 수정 모음' : '마지막 체크')) + '</span></div>' +
        '<ol class="cn-sum-list">' + sumItems.map(function (it) {
          return '<li>' + (it.key ? '<span class="cn-sum-key">' + fmtText(it.key) + '</span>' : '') +
            '<span class="cn-sum-val">' + fmtText(it.val) + '</span></li>';
        }).join('') + '</ol></div>';
    }
    if (ox.length) {
      out += '<div class="ox-box"><div class="ox-title">' + fmtText(f.oxTitle || ('빈출 함정 OX ' + ox.length + ' — 스스로 확인')) +
        '<span class="ox-hint">맞으면 O · 틀리면 X</span></div><ol class="ox-list">' +
        ox.map(function (o, i) {
          var ans = String(o.answer || '').trim().toUpperCase() === 'O' ? 'o' : 'x';
          return '<li><span class="ox-check"></span><span class="ox-num">' + (i + 1) + '.</span>' +
            '<span class="ox-main"><span class="ox-stmt">' + fmtText(o.statement) + '</span>' +
            (o.explain ? '<span class="ox-ex">→ ' + fmtText(o.explain) + '</span>' : '') + '</span>' +
            '<span class="ox-ans ans-' + ans + '">' + ans.toUpperCase() + '</span></li>';
        }).join('') + '</ol></div>';
    }
    if (list.length) {
      out += '<div class="fix-box"><div class="fix-title">' + fmtText(f.checklistTitle || ('핵심 수정 ' + list.length + '가지 체크리스트')) +
        (f.checklistNote ? '<span class="fix-note">' + fmtText(f.checklistNote) + '</span>' : '') + '</div>' +
        '<ul class="fix-list">' + list.map(function (c) {
          return '<li><span class="fx-check"></span><span>' + fmtText(c) + '</span></li>';
        }).join('') + '</ul></div>';
    }
    return out + '</section>';
  }

  function renderCornell(doc) {
    doc = doc || {};
    return renderCornellCover(doc) +
      '<div class="note-sections">' + (doc.sections || []).map(renderCornellSection).join('') + '</div>' +
      renderCornellFinal(doc.final, doc) + renderFoot(doc);
  }

  function renderNoteInner(doc, design) {
    doc = doc || {};
    var d = normDesign(design);
    if (d === 'cornell') return renderCornell(doc);
    return renderCover(doc, d) +
      '<div class="note-sections">' + (doc.sections || []).map(function (s) { return renderSection(s, d); }).join('') + '</div>' +
      renderFinal(doc.final, d) + renderFoot(doc);
  }

  function buildSheet(doc, design) {
    var d = normDesign(design);
    return '<div class="sheet design-' + d + '" data-design="' + d + '">' + renderNoteInner(doc, d) + '</div>';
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
    /* base */
    '.sheet{width:210mm;min-height:297mm;box-sizing:border-box;position:relative;margin:0 auto;padding:13mm 12mm 11mm;overflow-wrap:break-word;word-break:keep-all;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}',
    '.sheet *,.sheet *::before,.sheet *::after{box-sizing:border-box}',
    '.sheet h1,.sheet h2,.sheet h3,.sheet p,.sheet ul,.sheet ol{margin:0;padding:0}',
    '.sheet .tone-sky{--ac:#3f86bb;--ac2:#4e8fbf;--tint:#e3f1fb;--tint2:#bcdaf2;--deep:#2c6b9c}',
    '.sheet .tone-mint{--ac:#2f9066;--ac2:#3f9a6e;--tint:#e0f4e9;--tint2:#b4e0c8;--deep:#1f6e4b}',
    '.sheet .tone-rose{--ac:#c05a70;--ac2:#c96b7c;--tint:#fbe3e8;--tint2:#f2b9c4;--deep:#9c3a50}',
    '.sheet .tone-lavender{--ac:#6a55a8;--ac2:#7763b0;--tint:#ece7f8;--tint2:#cbbfea;--deep:#53418c}',
    '.sheet .tone-amber{--ac:#b98522;--ac2:#c8952f;--tint:#fff2cd;--tint2:#f1d58e;--deep:#8a6112}',
    '.sheet .tone-plain{--ac:#8ea2ba;--ac2:#9fb3c9;--tint:#f4f7fb;--tint2:#d3deeb;--deep:#56677d}',
    '.sheet .bdg{display:inline-block;font:700 9px "Noto Sans KR",sans-serif;color:#fff;background:#7c8ca3;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:2px;letter-spacing:.4px;line-height:1.35;white-space:nowrap}',
    '.sheet .bdg[data-badge="수정"]{background:#d0697d}.sheet .bdg[data-badge="추가"]{background:#3f9a6e}.sheet .bdg[data-badge="예외"]{background:#c8952f}.sheet .bdg[data-badge="함정"]{background:#c8952f}',
    '.sheet .cf-body{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0}',

    /* ============ ① GOODNOTE ============ */
    '.sheet.design-goodnote{--ink:#2c384c;--ink-soft:#58677d;--faint:#8d99ab;--hl:#ffe27a;--hl-warn:#ffc4cd;--hl-ok:#bfe9cf;--ac:#3f86bb;--ac2:#4e8fbf;--tint:#e3f1fb;--tint2:#bcdaf2;--deep:#2c6b9c;',
    'background-color:#fdfdf6;background-image:linear-gradient(rgba(110,145,190,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(110,145,190,.18) 1px,transparent 1px),linear-gradient(rgba(110,145,190,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(110,145,190,.09) 1px,transparent 1px);background-size:75px 75px,75px 75px,15px 15px,15px 15px;',
    'color:var(--ink);font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:14px;line-height:1.55;padding:14mm 12mm 11mm}',
    '.design-goodnote mark.hl{background:var(--hl);border-radius:3px;padding:0 3px;color:inherit;-webkit-box-decoration-break:clone;box-decoration-break:clone}',
    '.design-goodnote mark.hl-warn{background:var(--hl-warn)}',
    '.design-goodnote mark.hl-ok{background:var(--hl-ok)}',
    '.design-goodnote .note-cover{margin-bottom:4px}',
    '.design-goodnote .cov-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}',
    '.design-goodnote .cov-source{font-size:12.5px;color:var(--ink-soft);letter-spacing:.2px}',
    '.design-goodnote .cov-chip{font:500 10.5px "Noto Sans KR",sans-serif;color:var(--ink-soft);border:1.2px solid #c4d2e3;background:rgba(255,255,255,.72);padding:4px 13px;border-radius:999px;white-space:nowrap}',
    '.design-goodnote .cov-title-row{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}',
    '.design-goodnote .cov-title{font-size:46px;font-weight:400;line-height:1.1;letter-spacing:-.5px;color:var(--ink)}',
    '.design-goodnote .cov-sub{font-size:27px;color:#c4573f;line-height:1.1}',
    '.design-goodnote .cov-tagline{margin-top:4px;font:500 12px "Noto Sans KR",sans-serif;color:var(--ink-soft);letter-spacing:.6px}',
    '.design-goodnote .note-legend{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:12px;font:500 10.5px "Noto Sans KR",sans-serif}',
    '.design-goodnote .lg-label{color:var(--ink-soft);margin-right:2px}',
    '.design-goodnote .lg{padding:3px 12px;border-radius:999px;color:#3b4658;font-weight:500}',
    '.design-goodnote .lg-key{background:#fff0b8}.design-goodnote .lg-ok{background:#c9eed8}.design-goodnote .lg-warn{background:#ffd3da}.design-goodnote .lg-tip{background:#dcd3f4}',
    '.design-goodnote .cov-fixes{display:flex;gap:8px;margin-top:12px;align-items:stretch}',
    '.design-goodnote .cf-tile{flex:0 0 106px;background:#2c3648;color:#fff;border-radius:11px;padding:8px 6px;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:2px}',
    '.design-goodnote .cf-tile strong{font-size:14px;letter-spacing:.5px;font-weight:400}',
    '.design-goodnote .cf-tile span{font:500 9.5px "Noto Sans KR",sans-serif;color:#c3cedd}',
    '.design-goodnote .cf-list{flex:1;display:grid;gap:7px;list-style:none}',
    '.design-goodnote .cf-list li{position:relative;border:1.4px solid #f0a8b5;background:rgba(255,255,255,.84);border-radius:11px;padding:19px 4px 6px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
    '.design-goodnote .cf-num{position:absolute;top:2px;left:5px;width:15px;height:15px;border-radius:50%;background:#d0697d;color:#fff;font:700 9px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center}',
    '.design-goodnote .cf-label{font-size:12.6px;line-height:1.22;color:var(--ink);font-weight:400}',
    '.design-goodnote .cf-sub{font:500 9px "Noto Sans KR",sans-serif;color:#b95368;line-height:1.25}',
    '.design-goodnote .note-section{margin-top:13px}',
    '.design-goodnote .part-band{display:flex;align-items:center;gap:12px;background:var(--tint);border-radius:13px;padding:6px 14px 6px 6px;margin-bottom:3px}',
    '.design-goodnote .pb-badge{background:var(--ac2);color:#fff;font:700 11.5px "Noto Sans KR",sans-serif;letter-spacing:.4px;padding:7px 12px;border-radius:9px;white-space:nowrap}',
    '.design-goodnote .pb-title{font-size:21px;font-weight:400;color:var(--ink);line-height:1.3}',
    '.design-goodnote .pb-en{margin-left:auto;font:500 9px "Noto Sans KR",sans-serif;letter-spacing:2.2px;color:var(--ac);opacity:.85;white-space:nowrap}',
    '.design-goodnote .blk{margin-top:10px}',
    '.design-goodnote .blk-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 5px;padding:0 2px}',
    '.design-goodnote .blk-title{font-size:16.5px;font-weight:400;color:var(--ink);line-height:1.35}',
    '.design-goodnote .blk-title::before{content:"*";color:var(--ac2);margin-right:2px;font-weight:700}',
    '.design-goodnote .blk-tag{font:500 9.5px "Noto Sans KR",sans-serif;color:var(--faint);white-space:nowrap}',
    '.design-goodnote .formula-box{background:linear-gradient(90deg,var(--tint),rgba(255,255,255,.72));border:1.4px solid var(--tint2);border-left:6px solid #4fae84;border-radius:12px;padding:10px 16px 9px;text-align:center}',
    '.design-goodnote .formula-main{font-size:22px;line-height:1.4;color:var(--ink)}',
    '.design-goodnote .formula-main mark.hl{background:transparent;color:#c4573f;padding:0}',
    '.design-goodnote .formula-note{margin-top:4px;font:500 11px "Noto Sans KR",sans-serif;color:var(--ink-soft)}',
    '.design-goodnote .bl-list{list-style:none;margin:2px 0 0;padding:0 2px}',
    '.design-goodnote .bl-list>li{position:relative;padding-left:17px;font-size:14.2px;line-height:1.58;margin:2px 0}',
    '.design-goodnote .bl-list>li::before{content:"—";position:absolute;left:1px;top:0;color:var(--ink-soft)}',
    '.design-goodnote .bl-sub{position:relative;margin-top:1px;padding-left:13px;font-size:13px;color:var(--ink-soft);line-height:1.5}',
    '.design-goodnote .bl-sub::before{content:"└";position:absolute;left:-1px;top:0;color:#9fb0c4;font-size:11px}',
    '.design-goodnote .card-grid{display:grid;gap:9px}',
    '.design-goodnote .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-goodnote .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-goodnote .card-grid.has-arrow{gap:0 26px}',
    '.design-goodnote .card-grid.has-arrow .mini-card{position:relative}',
    '.design-goodnote .card-grid.has-arrow .mini-card + .mini-card::after{content:"↔";position:absolute;left:-21px;top:50%;transform:translateY(-50%);color:#c4573f;font:700 13px "Noto Sans KR",sans-serif}',
    '.design-goodnote .mini-card{position:relative;background:var(--tint);border:1.4px solid var(--tint2);border-radius:12px;padding:8px 11px 8px 16px;overflow:hidden}',
    '.design-goodnote .mini-card.tone-plain{background:rgba(250,252,255,.88)}',
    '.design-goodnote .mc-bar{position:absolute;left:5px;top:10px;bottom:10px;width:4px;border-radius:4px;background:var(--ac2)}',
    '.design-goodnote .mc-head{display:flex;align-items:center;flex-wrap:wrap;gap:2px 0;margin-bottom:1px}',
    '.design-goodnote .mc-title{font-size:14px;color:var(--ink);line-height:1.35}',
    '.design-goodnote .mc-big{font-size:16.5px;color:var(--ink);line-height:1.4;margin:2px 0 2px}',
    '.design-goodnote .mc-only .mc-big{text-align:center;margin:4px 0}',
    '.design-goodnote .mc-line{font-size:12.8px;line-height:1.5;color:var(--ink)}',
    '.design-goodnote .mc-sub{font-size:12.2px;color:var(--ink-soft);line-height:1.5;margin-top:2px}',
    '.design-goodnote .mc-small{font:500 10.6px "Noto Sans KR",sans-serif;color:var(--ink-soft);line-height:1.5;margin-top:2px}',
    '.design-goodnote .mc-warn{font-size:12px;color:#c4573f;margin-top:3px}',
    '.design-goodnote .mc-ex{font:500 11px "Noto Sans KR",sans-serif;color:#3579ab;margin-top:3px;line-height:1.5}',
    '.design-goodnote .blk-foot{margin:4px 2px 0;font-size:12.8px;color:var(--ink-soft);line-height:1.5}',
    '.design-goodnote .tbl-wrap{border-radius:12px;overflow:hidden;border:1.4px solid var(--tint2)}',
    '.design-goodnote .ntbl{width:100%;border-collapse:collapse}',
    '.design-goodnote .ntbl th{background:var(--tint);font:700 10.8px "Noto Sans KR",sans-serif;color:var(--ink-soft);padding:6px 10px;text-align:center;border-bottom:1px solid var(--tint2)}',
    '.design-goodnote .ntbl td{padding:6px 10px;text-align:center;font-size:13.6px;border-top:1px solid var(--tint2);background:rgba(255,255,255,.55);color:var(--ink)}',
    '.design-goodnote .ntbl tbody tr:first-child td{border-top:none}',
    '.design-goodnote .blk-lead{position:relative;margin:2px 2px 0;padding-left:15px;font-size:13.6px;line-height:1.55}',
    '.design-goodnote .blk-lead::before{content:"—";position:absolute;left:0;color:var(--ink-soft)}',
    '.design-goodnote .flow-row{display:flex;align-items:center;justify-content:center;gap:7px;flex-wrap:wrap;margin:8px 0 2px}',
    '.design-goodnote .flow-pill{padding:5px 18px;border-radius:999px;font-size:14.5px;border:1.4px solid var(--tint2);background:var(--tint);color:var(--ink)}',
    '.design-goodnote .flow-arrow{color:#c4573f;font:700 14px "Noto Sans KR",sans-serif}',
    '.design-goodnote .tf-row{display:flex;align-items:stretch;gap:8px;margin:5px 0 2px}',
    '.design-goodnote .tf-box{flex:1 1 0;min-width:0;border:1.4px solid #cbd8e7;background:rgba(250,252,255,.9);border-radius:12px;padding:10px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}',
    '.design-goodnote .tf-box.tf-to{background:var(--tint);border-color:var(--tint2)}',
    '.design-goodnote .tf-main{font-size:15.5px;line-height:1.45;color:var(--ink)}',
    '.design-goodnote .tf-pill{display:inline-block;font:700 10.5px "Noto Sans KR",sans-serif;background:#ffe9a8;color:#5a4708;padding:3px 10px;border-radius:7px}',
    '.design-goodnote .tf-note{font:500 10.8px "Noto Sans KR",sans-serif;color:#c4573f}',
    '.design-goodnote .tf-arrow{flex:0 0 26px;display:flex;align-items:center;justify-content:center;color:#c4573f;font:700 20px "Noto Sans KR",sans-serif}',
    '.design-goodnote .ex-list{display:flex;flex-direction:column;gap:7px}',
    '.design-goodnote .ex-box{border:1.4px solid var(--tint2);background:var(--tint);border-radius:12px;padding:8px 14px}',
    '.design-goodnote .ex-main{display:flex;justify-content:space-between;align-items:center;gap:10px}',
    '.design-goodnote .ex-en{font-size:19px;line-height:1.4;color:var(--ink)}',
    '.design-goodnote .ex-tag{font:700 10.5px "Noto Sans KR",sans-serif;background:#ffe9a8;color:#4d3d0a;padding:4px 11px;border-radius:8px;white-space:nowrap}',
    '.design-goodnote .ex-sub{font:500 11.2px "Noto Sans KR",sans-serif;color:var(--ink-soft);margin-top:2px;line-height:1.5}',
    '.design-goodnote .tree-q{display:flex;align-items:center;justify-content:center;gap:7px;width:max-content;margin:4px auto 8px;background:#e6f1fb;border:1.4px solid #b5d6ef;border-radius:999px;padding:5px 18px 5px 8px;font-size:14.5px}',
    '.design-goodnote .tq-mark{width:20px;height:20px;border-radius:50%;background:#4e8fbf;color:#fff;font:700 10px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center}',
    '.design-goodnote .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.design-goodnote .tree-branch{border-radius:12px;padding:8px 10px 9px;border:1.4px solid var(--tint2);background:var(--tint)}',
    '.design-goodnote .tree-branch.branch-yes{--ac2:#4e8fbf;--tint:#e6f2fc;--tint2:#b5d6ef;--deep:#2c6b9c}',
    '.design-goodnote .tree-branch.branch-no{--ac2:#d08a3e;--tint:#fff1e0;--tint2:#f3cda3;--deep:#9a5f1d}',
    '.design-goodnote .tb-top{display:flex;align-items:center;gap:6px;margin-bottom:4px}',
    '.design-goodnote .tb-label{background:var(--ac2);color:#fff;font:700 9px "Noto Sans KR",sans-serif;padding:2.5px 7px;border-radius:6px;letter-spacing:.3px;flex:none}',
    '.design-goodnote .tb-head{font-size:13px;color:var(--ink);line-height:1.35}',
    '.design-goodnote .tb-item{background:rgba(255,255,255,.84);border:1px solid var(--tint2);border-radius:9px;padding:5px 9px;margin-top:5px}',
    '.design-goodnote .tb-cond{font:700 9.8px "Noto Sans KR",sans-serif;color:var(--ink-soft)}',
    '.design-goodnote .tb-res{font-size:13.6px;color:var(--ink);line-height:1.4}',
    '.design-goodnote .tb-ex{font:500 10.5px "Noto Sans KR",sans-serif;color:var(--deep);margin-top:1px}',
    '.design-goodnote .check-box{background:rgba(235,245,253,.84);border:1.5px dashed #a7c9e6;border-radius:12px;padding:8px 14px 9px;margin-top:4px}',
    '.design-goodnote .check-label{font:700 10.5px "Noto Sans KR",sans-serif;color:#4e8fbf;letter-spacing:.6px;margin-bottom:2px}',
    '.design-goodnote .check-list{list-style:none}',
    '.design-goodnote .check-list li{font-size:13.4px;line-height:1.68}',
    '.design-goodnote .ck-num{margin-right:4px}',
    '.design-goodnote .ck-arrow{color:#c4573f;margin:0 4px}',
    '.design-goodnote .blk-callout{background:var(--tint);border:1.4px solid var(--tint2);border-radius:12px;padding:8px 14px;font-size:13.4px;margin-top:8px}',
    '.design-goodnote .co-label{font:700 10.5px "Noto Sans KR",sans-serif;color:var(--ac);letter-spacing:.4px;margin-bottom:2px}',
    '.design-goodnote .final-band .pb-badge{background:#c8952f}',
    '.design-goodnote .cheat-table{border:1.4px solid #cfdbea;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.74)}',
    '.design-goodnote .ct-row{display:grid;grid-template-columns:150px 1fr;border-top:1px solid #d7e2ee}',
    '.design-goodnote .ct-row:first-child{border-top:none}',
    '.design-goodnote .ct-key{padding:5px 10px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:13.6px;background:#e7f1fb;border-right:1px solid #d7e2ee}',
    '.design-goodnote .ct-val{padding:5px 12px;display:flex;align-items:center;font-size:12.8px;line-height:1.5}',
    '.design-goodnote .ox-box{border:1.5px dashed #e59eac;border-radius:12px;padding:8px 13px 9px;margin-top:8px;background:rgba(255,253,247,.8)}',
    '.design-goodnote .ox-title{font-size:15px;color:var(--ink);margin-bottom:3px}',
    '.design-goodnote .ox-title::before{content:"*";color:#d0697d;margin-right:2px;font-weight:700}',
    '.design-goodnote .ox-hint{font:500 9.5px "Noto Sans KR",sans-serif;color:var(--faint);margin-left:8px}',
    '.design-goodnote .ox-list{list-style:none}',
    '.design-goodnote .ox-list li{display:grid;grid-template-columns:15px 20px 1fr 22px;column-gap:5px;align-items:center;padding:2.2px 0}',
    '.design-goodnote .ox-check{width:12px;height:12px;border:1.4px solid #7f8da3;border-radius:3px;background:#fff}',
    '.design-goodnote .ox-num{font:500 10.5px "Noto Sans KR",sans-serif;color:var(--ink-soft);text-align:right}',
    '.design-goodnote .ox-stmt{font-size:12.6px;line-height:1.45;color:var(--ink)}',
    '.design-goodnote .ox-ex{font:500 10px "Noto Sans KR",sans-serif;color:var(--ink-soft);margin-left:5px}',
    '.design-goodnote .ox-ans{width:19px;height:19px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 10px "Noto Sans KR",sans-serif}',
    '.design-goodnote .ox-ans.ans-o{background:#bfe9d2;color:#1c6a49}',
    '.design-goodnote .ox-ans.ans-x{background:#f8c6ce;color:#a23c4f}',
    '.design-goodnote .fix-box{border:1.5px dashed #9dbfdd;border-radius:12px;padding:8px 13px 9px;margin-top:8px;background:rgba(250,253,255,.84)}',
    '.design-goodnote .fix-title{font-size:14px;color:var(--ink);border-left:4px solid #c4573f;padding-left:8px;line-height:1.3}',
    '.design-goodnote .fix-note{font:500 9.5px "Noto Sans KR",sans-serif;color:var(--faint);margin-left:8px}',
    '.design-goodnote .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:5px}',
    '.design-goodnote .fix-list li{display:flex;align-items:flex-start;gap:6px;font-size:12.3px;line-height:1.5}',
    '.design-goodnote .fx-check{flex:none;width:11.5px;height:11.5px;border:1.4px solid #7f8da3;border-radius:3px;margin-top:3px;background:#fff}',
    '.design-goodnote .note-foot{display:flex;justify-content:space-between;gap:12px;margin-top:14px;padding-top:5px;border-top:1px solid #cfdbe8;font:500 9.3px "Noto Sans KR",sans-serif;color:var(--faint)}',

    /* ============ ② TEXTBOOK ============ */
    '.sheet.design-textbook{--ink:#16233b;--ink-soft:#4d5d76;--faint:#8090a8;--hl:#e2ecff;--hl-warn:#ffe6e6;--hl-ok:#dff5e8;--ac:#1d4ed8;--ac2:#1d4ed8;--tint:#eef4ff;--tint2:#c7d9f7;--deep:#1440a8;',
    'background:#ffffff;color:#16233b;font-family:"Noto Sans KR",sans-serif;font-size:12.6px;line-height:1.62;padding:13mm 12mm 11mm}',
    '.design-textbook mark.hl{background:var(--hl);color:#1440a8;font-weight:700;border-radius:3px;padding:0 3px}',
    '.design-textbook mark.hl-warn{background:var(--hl-warn);color:#b42336}',
    '.design-textbook mark.hl-ok{background:var(--hl-ok);color:#0f6b45}',
    '.design-textbook .note-cover{border-top:5px solid #16233b;padding-top:10px}',
    '.design-textbook .cov-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}',
    '.design-textbook .cov-source{font-size:10.5px;font-weight:600;color:#5b6a82;letter-spacing:.4px}',
    '.design-textbook .cov-chip{font-size:10px;font-weight:700;color:#1d4ed8;border:1.2px solid #bcd0f2;background:#f4f8ff;padding:3px 11px;border-radius:999px;white-space:nowrap}',
    '.design-textbook .cov-title-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
    '.design-textbook .cov-title{font-size:35px;font-weight:900;line-height:1.15;letter-spacing:-1px;color:#101f3c}',
    '.design-textbook .cov-sub{font-size:15px;font-weight:800;color:#1d4ed8;letter-spacing:.2px}',
    '.design-textbook .cov-tagline{margin-top:4px;font-size:11.4px;font-weight:500;color:#5b6a82}',
    '.design-textbook .note-legend{display:none}',
    '.design-textbook .cov-fixes{display:block;margin-top:12px;border:1px solid #d7e1ee;border-radius:8px;background:#f7f9fc;padding:9px 12px 10px}',
    '.design-textbook .cf-tile{display:inline-flex;align-items:baseline;gap:5px}',
    '.design-textbook .cf-tile strong{font-size:12px;font-weight:800;color:#1d4ed8}',
    '.design-textbook .cf-tile span{font-size:10px;font-weight:600;color:#8090a8}',
    '.design-textbook .cf-list{display:grid;gap:6px 12px;list-style:none;margin-top:6px}',
    '.design-textbook .cf-list li{display:flex;gap:7px;align-items:flex-start}',
    '.design-textbook .cf-body{display:block;align-items:flex-start}',
    '.design-textbook .cf-num{flex:none;width:15px;height:15px;border-radius:50%;background:#16233b;color:#fff;font:700 8.5px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center;margin-top:1.5px}',
    '.design-textbook .cf-label{display:block;font-size:10.6px;font-weight:700;color:#16233b;line-height:1.35}',
    '.design-textbook .cf-sub{display:block;font-size:9.6px;color:#5b6a82;line-height:1.35}',
    '.design-textbook .note-section{margin-top:14px}',
    '.design-textbook .part-band{display:flex;align-items:center;gap:10px;border-bottom:2.5px solid var(--ac2);padding:2px 0 7px}',
    '.design-textbook .pb-badge{background:var(--ac2);color:#fff;font:800 10.5px "Noto Sans KR",sans-serif;letter-spacing:.6px;padding:4px 9px;border-radius:4px;white-space:nowrap}',
    '.design-textbook .pb-title{font-size:19px;font-weight:900;color:#101f3c;letter-spacing:-.4px;line-height:1.3}',
    '.design-textbook .pb-en{margin-left:auto;font:600 8.8px "Noto Sans KR",sans-serif;letter-spacing:1.9px;color:#8090a8;white-space:nowrap}',
    '.design-textbook .blk{margin-top:12px}',
    '.design-textbook .blk-head{display:flex;align-items:center;justify-content:space-between;gap:8px;border-left:4px solid var(--ac2);padding-left:9px;margin-bottom:5px}',
    '.design-textbook .blk-title{font-size:14.2px;font-weight:800;color:#101f3c;letter-spacing:-.2px;line-height:1.4}',
    '.design-textbook .blk-title::before{display:none}',
    '.design-textbook .blk-tag{font:600 9.2px "Noto Sans KR",sans-serif;color:#6b7b93;border:1px solid #d7e1ee;border-radius:4px;padding:1.5px 6px;white-space:nowrap;background:#fff}',
    '.design-textbook .bdg{border-radius:4px;font-size:8.8px;padding:2px 6px}',
    '.design-textbook .formula-box{background:#f4f7fc;border:1px solid #d7e1ee;border-top:3px solid var(--ac2);border-radius:6px;padding:10px 14px}',
    '.design-textbook .formula-main{font-size:18px;font-weight:800;color:#101f3c;line-height:1.45}',
    '.design-textbook .formula-main mark.hl{background:transparent;color:#1d4ed8;font-weight:900;padding:0}',
    '.design-textbook .formula-note{font-size:10.6px;font-weight:500;color:#5b6a82;margin-top:3px}',
    '.design-textbook .bl-list{list-style:none;padding:0 2px}',
    '.design-textbook .bl-list>li{position:relative;padding-left:14px;font-size:12.4px;line-height:1.62;margin:2px 0}',
    '.design-textbook .bl-list>li::before{content:"▪";position:absolute;left:0;top:0;color:var(--ac2);font-size:9px}',
    '.design-textbook .bl-sub{position:relative;padding-left:11px;font-size:11.6px;color:var(--ink-soft);line-height:1.55}',
    '.design-textbook .bl-sub::before{content:"└";position:absolute;left:-10px;top:0;color:#9aabc0}',
    '.design-textbook .card-grid{display:grid;gap:10px}',
    '.design-textbook .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-textbook .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-textbook .card-grid.has-arrow{gap:0 24px}',
    '.design-textbook .card-grid.has-arrow .mini-card{position:relative}',
    '.design-textbook .card-grid.has-arrow .mini-card + .mini-card::after{content:"↔";position:absolute;left:-19px;top:50%;transform:translateY(-50%);color:#8090a8;font:700 12px "Noto Sans KR",sans-serif}',
    '.design-textbook .mini-card{position:relative;background:#fff;border:1px solid #d7e1ee;border-radius:7px;padding:8px 11px 8px 15px;overflow:hidden}',
    '.design-textbook .mc-bar{position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ac2)}',
    '.design-textbook .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:2px}',
    '.design-textbook .mc-title{font-size:12.2px;font-weight:800;color:#14264a;line-height:1.4}',
    '.design-textbook .mc-big{font-size:14px;font-weight:800;color:#14264a;line-height:1.45;margin:2px 0}',
    '.design-textbook .mc-line{font-size:11.6px;line-height:1.55;color:#22324d}',
    '.design-textbook .mc-sub{font-size:11.2px;color:var(--ink-soft);line-height:1.5;margin-top:2px}',
    '.design-textbook .mc-small{font-size:10.2px;font-weight:500;color:#64748b;line-height:1.5;margin-top:2px}',
    '.design-textbook .mc-warn{font-size:10.6px;font-weight:700;color:#b42336;margin-top:2px}',
    '.design-textbook .mc-ex{font-size:10.8px;font-weight:600;color:#1d4ed8;margin-top:2px;line-height:1.5}',
    '.design-textbook .blk-foot{font-size:11.4px;color:#4d5d76;margin:5px 2px 0;line-height:1.5}',
    '.design-textbook .tbl-wrap{border:1px solid #d7e1ee;border-radius:6px;overflow:hidden}',
    '.design-textbook .ntbl{width:100%;border-collapse:collapse}',
    '.design-textbook .ntbl th{background:#16233b;color:#fff;font:700 10.4px "Noto Sans KR",sans-serif;padding:6px 10px;text-align:center}',
    '.design-textbook .ntbl td{padding:5.5px 10px;font-size:11.6px;text-align:center;border-top:1px solid #e3e9f2;color:#22324d}',
    '.design-textbook .ntbl tbody tr:nth-child(even) td{background:#f6f9fd}',
    '.design-textbook .ntbl td.td-c0{font-weight:700;color:#14264a}',
    '.design-textbook .blk-lead{font-size:12.2px;color:#22324d;margin:2px 2px 0}',
    '.design-textbook .flow-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 2px}',
    '.design-textbook .flow-pill{border:1px solid var(--tint2);background:var(--tint);color:#14264a;font-size:11.8px;font-weight:700;border-radius:5px;padding:5px 14px}',
    '.design-textbook .flow-arrow{color:#8090a8;font-weight:700}',
    '.design-textbook .tf-row{display:flex;gap:8px;align-items:stretch;margin:4px 0 2px}',
    '.design-textbook .tf-box{flex:1 1 0;min-width:0;border:1px solid #d7e1ee;border-radius:6px;padding:9px 12px;text-align:center;background:#f8fafd;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}',
    '.design-textbook .tf-to{background:#eef4ff;border-color:#bcd0f2}',
    '.design-textbook .tf-main{font-size:14px;font-weight:800;color:#101f3c;line-height:1.45}',
    '.design-textbook .tf-pill{display:inline-block;font-size:9.8px;font-weight:700;background:#dbe8ff;color:#1440a8;padding:2px 8px;border-radius:4px}',
    '.design-textbook .tf-to .tf-pill{background:#1d4ed8;color:#fff}',
    '.design-textbook .tf-note{font-size:10px;font-weight:600;color:#b42336}',
    '.design-textbook .tf-arrow{flex:0 0 22px;display:flex;align-items:center;justify-content:center;color:#1d4ed8;font-weight:800;font-size:16px}',
    '.design-textbook .ex-list{display:flex;flex-direction:column;gap:7px}',
    '.design-textbook .ex-box{border:1px solid #d7e1ee;border-left:4px solid var(--ac2);background:#f8fafd;border-radius:6px;padding:8px 12px}',
    '.design-textbook .ex-main{display:flex;justify-content:space-between;align-items:center;gap:10px}',
    '.design-textbook .ex-en{font-size:16px;font-weight:800;color:#101f3c}',
    '.design-textbook .ex-tag{font-size:9.8px;font-weight:700;background:#16233b;color:#fff;padding:3px 9px;border-radius:4px;white-space:nowrap}',
    '.design-textbook .ex-sub{font-size:10.8px;color:#4d5d76;margin-top:2px;line-height:1.5}',
    '.design-textbook .tree-q{display:flex;width:max-content;max-width:100%;margin:4px auto 8px;align-items:center;gap:7px;background:#16233b;color:#fff;font-size:12.5px;font-weight:800;padding:5px 16px 5px 6px;border-radius:5px}',
    '.design-textbook .tq-mark{width:19px;height:19px;border-radius:4px;background:#1d4ed8;display:flex;align-items:center;justify-content:center;font:800 9.5px "Noto Sans KR",sans-serif;flex:none}',
    '.design-textbook .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.design-textbook .tree-branch{border:1px solid var(--tint2);border-top:3px solid var(--ac2);border-radius:6px;padding:8px 10px;background:#f8fafd}',
    '.design-textbook .tree-branch.branch-yes{--ac2:#2563eb;--tint:#e8efff;--tint2:#bfd3fa;--deep:#1d4ed8}',
    '.design-textbook .tree-branch.branch-no{--ac2:#d97706;--tint:#fff4e0;--tint2:#f3d09a;--deep:#b45309}',
    '.design-textbook .tb-top{display:flex;align-items:center;gap:6px;margin-bottom:4px}',
    '.design-textbook .tb-label{background:var(--ac2);color:#fff;font:800 8.8px "Noto Sans KR",sans-serif;padding:2px 6px;border-radius:3px;flex:none}',
    '.design-textbook .tb-head{font-size:11.6px;font-weight:800;color:#14264a;line-height:1.35}',
    '.design-textbook .tb-item{background:#fff;border:1px solid #dbe4f0;border-radius:5px;padding:5px 8px;margin-top:5px}',
    '.design-textbook .tb-cond{font-size:9.4px;font-weight:700;color:#64748b}',
    '.design-textbook .tb-res{font-size:12px;font-weight:700;color:#101f3c;line-height:1.4}',
    '.design-textbook .tb-ex{font-size:10.2px;font-weight:500;color:#1d4ed8}',
    '.design-textbook .check-box{background:#f7fafc;border:1px solid #d7e1ee;border-left:4px solid #0f766e;border-radius:6px;padding:8px 12px;margin-top:6px}',
    '.design-textbook .check-label{font-size:10.2px;font-weight:800;color:#0f766e;letter-spacing:.4px;margin-bottom:2px}',
    '.design-textbook .check-list{list-style:none}',
    '.design-textbook .check-list li{font-size:11.8px;line-height:1.65;color:#22324d}',
    '.design-textbook .ck-num{margin-right:4px}',
    '.design-textbook .ck-arrow{color:#1d4ed8;margin:0 4px}',
    '.design-textbook .blk-callout{background:#fff8e8;border:1px solid #f1d894;border-left:4px solid #d97706;border-radius:6px;padding:8px 12px;margin-top:9px;font-size:11.9px}',
    '.design-textbook .co-label{font-size:10.2px;font-weight:800;color:#b45309;margin-bottom:1px}',
    '.design-textbook .final-band{background:#16233b;border-bottom:none;border-radius:6px;padding:8px 12px;margin-top:18px}',
    '.design-textbook .final-band .pb-badge{background:#f59e0b;color:#1f2937}',
    '.design-textbook .final-band .pb-title{color:#fff}',
    '.design-textbook .final-band .pb-en{color:#9fb0c9}',
    '.design-textbook .note-final .blk{margin-top:11px}',
    '.design-textbook .cheat-table{border:1px solid #d7e1ee;border-radius:6px;overflow:hidden}',
    '.design-textbook .ct-row{display:grid;grid-template-columns:140px 1fr;border-top:1px solid #e3e9f2}',
    '.design-textbook .ct-row:first-child{border-top:none}',
    '.design-textbook .ct-key{background:#f1f5fb;border-right:1px solid #e3e9f2;padding:5px 8px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11.2px;font-weight:800;color:#14264a}',
    '.design-textbook .ct-val{padding:5px 10px;display:flex;align-items:center;font-size:11.4px;line-height:1.5;color:#22324d}',
    '.design-textbook .ox-box{border:1px solid #f2c4cc;border-radius:6px;background:#fffafa;padding:8px 12px;margin-top:10px}',
    '.design-textbook .ox-title{font-size:12.4px;font-weight:800;color:#9f1239}',
    '.design-textbook .ox-title::before{display:none}',
    '.design-textbook .ox-hint{font-size:9.4px;font-weight:500;color:#94a3b8;margin-left:7px}',
    '.design-textbook .ox-list{list-style:none;margin-top:2px}',
    '.design-textbook .ox-list li{display:grid;grid-template-columns:14px 20px 1fr 20px;column-gap:5px;align-items:center;padding:2.4px 0;border-bottom:1px dashed #f3dfe3}',
    '.design-textbook .ox-list li:last-child{border-bottom:none}',
    '.design-textbook .ox-check{width:11.5px;height:11.5px;border:1.4px solid #94a3b8;border-radius:2.5px;background:#fff}',
    '.design-textbook .ox-num{font-size:9.6px;font-weight:600;color:#64748b;text-align:right}',
    '.design-textbook .ox-stmt{font-size:11.3px;line-height:1.45;color:#22324d}',
    '.design-textbook .ox-ex{font-size:9.4px;font-weight:500;color:#64748b;margin-left:5px}',
    '.design-textbook .ox-ans{width:17px;height:17px;border-radius:4px;display:flex;align-items:center;justify-content:center;font:800 9.5px "Noto Sans KR",sans-serif}',
    '.design-textbook .ox-ans.ans-o{background:#0f766e;color:#fff}',
    '.design-textbook .ox-ans.ans-x{background:#dc2626;color:#fff}',
    '.design-textbook .fix-box{border:1px solid #d7e1ee;border-radius:6px;background:#f7f9fc;padding:8px 12px;margin-top:10px}',
    '.design-textbook .fix-title{font-size:12px;font-weight:800;color:#101f3c}',
    '.design-textbook .fix-note{font-size:9.4px;font-weight:500;color:#8090a8;margin-left:7px}',
    '.design-textbook .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 12px;margin-top:5px}',
    '.design-textbook .fix-list li{display:flex;gap:6px;font-size:11.2px;line-height:1.5;color:#22324d}',
    '.design-textbook .fx-check{flex:none;width:11px;height:11px;border:1.4px solid #94a3b8;border-radius:2.5px;margin-top:2.5px;background:#fff}',
    '.design-textbook .note-foot{display:flex;justify-content:space-between;gap:10px;border-top:2px solid #16233b;margin-top:16px;padding-top:5px;font-size:9px;font-weight:500;color:#8090a8}',

    /* ============ ③ CHEAT SHEET ============ */
    '.sheet.design-cheat{--ink:#111827;--ink-soft:#374151;--faint:#6b7280;--hl:#ffe94a;--hl-warn:#ffd1d1;--hl-ok:#cff5dc;--ac:#2563eb;--ac2:#2563eb;--tint:#e8efff;--tint2:#bfd3fa;--deep:#1d4ed8;',
    'background:#ffffff;color:#111827;font-family:"Noto Sans KR",sans-serif;font-size:10.6px;line-height:1.4;padding:8mm 8mm 8mm}',
    '.design-cheat mark.hl{background:var(--hl);color:#111;font-weight:700;border-radius:2px;padding:0 2px}',
    '.design-cheat mark.hl-warn{background:var(--hl-warn);color:#c81e1e}',
    '.design-cheat mark.hl-ok{background:var(--hl-ok);color:#0b7a45}',
    '.design-cheat .cov-top{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:2.5px solid #111827;padding-bottom:4px}',
    '.design-cheat .cov-source{font-size:10px;font-weight:700;color:#4b5563;letter-spacing:.2px}',
    '.design-cheat .cov-chip{font-size:9.4px;font-weight:800;background:#111827;color:#ffe94a;padding:2px 8px;border-radius:3px;white-space:nowrap}',
    '.design-cheat .cov-title-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:5px}',
    '.design-cheat .cov-title{font-size:24px;font-weight:900;line-height:1.1;letter-spacing:-.8px;color:#111827}',
    '.design-cheat .cov-sub{font-size:13px;font-weight:900;color:#dc2626;letter-spacing:.2px}',
    '.design-cheat .cov-tagline{display:none}',
    '.design-cheat .note-legend{display:none}',
    '.design-cheat .cov-fixes{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;align-items:center}',
    '.design-cheat .cf-tile{display:inline-flex;gap:4px;align-items:baseline;background:#111827;color:#ffe94a;padding:2px 7px;border-radius:3px}',
    '.design-cheat .cf-tile strong{font-size:9.6px;font-weight:900}',
    '.design-cheat .cf-tile span{font-size:8.4px;font-weight:700;color:#fde68a}',
    '.design-cheat .cf-list{display:contents;list-style:none}',
    '.design-cheat .cf-list li{display:inline-flex;align-items:center;gap:3px;background:#fff7cc;border:1px solid #f2d64b;border-radius:3px;padding:1.5px 6px}',
    '.design-cheat .cf-body{display:inline-flex;flex-direction:row;align-items:baseline;gap:3px}',
    '.design-cheat .cf-num{width:12px;height:12px;border-radius:50%;background:#111;color:#fff;font:800 8px "Noto Sans KR",sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '.design-cheat .cf-label{font-size:9.2px;font-weight:800;color:#111827}',
    '.design-cheat .cf-sub{font-size:8.4px;font-weight:600;color:#6b5d00}',
    '.design-cheat .note-cover{margin-bottom:2px}',
    '.design-cheat .note-sections{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:7mm;row-gap:4px;align-items:start}',
    '.design-cheat .note-section{margin-top:0;min-width:0}',
    '.design-cheat .note-section + .note-section{margin-top:0}',
    '.design-cheat .note-section:last-child:nth-child(odd){grid-column:1 / -1}',
    '.design-cheat .part-band{display:flex;align-items:center;gap:7px;background:#111827;border-radius:4px;padding:3px 8px 3px 4px;break-after:avoid;-webkit-column-break-after:avoid}',
    '.design-cheat .pb-badge{background:#ffe94a;color:#111;font:900 8.6px "Noto Sans KR",sans-serif;letter-spacing:.3px;padding:2.5px 6px;border-radius:3px;white-space:nowrap}',
    '.design-cheat .pb-title{font-size:13.5px;font-weight:900;color:#fff;letter-spacing:-.1px;line-height:1.3}',
    '.design-cheat .pb-en{margin-left:auto;font:700 7.4px "Noto Sans KR",sans-serif;letter-spacing:1.6px;color:#9ca3af;white-space:nowrap}',
    '.design-cheat .blk{margin-top:5px;break-inside:avoid;-webkit-column-break-inside:avoid}',
    '.design-cheat .blk-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:2px;break-after:avoid}',
    '.design-cheat .blk-title{display:inline-block;font-size:11px;font-weight:900;color:#111827;padding:0 4px;background:#ffe94a;border-radius:2px;line-height:1.45}',
    '.design-cheat .blk-title::before{display:none}',
    '.design-cheat .blk-tag{font:700 8.8px "Noto Sans KR",sans-serif;color:#6b7280;white-space:nowrap}',
    '.design-cheat .bdg{border-radius:3px;font-size:8px;padding:1.5px 5px;margin-left:4px;vertical-align:1px}',
    '.design-cheat .bdg[data-badge="예외"],.design-cheat .bdg[data-badge="함정"]{background:#b91c1c}',
    '.design-cheat .formula-box{background:#fffbe0;border:1.2px solid #f0d43c;border-left:4px solid #111827;border-radius:4px;padding:4px 8px;text-align:center}',
    '.design-cheat .formula-main{font-size:13px;font-weight:900;color:#111827;line-height:1.35}',
    '.design-cheat .formula-main mark.hl{background:transparent;color:#dc2626;font-weight:900;padding:0}',
    '.design-cheat .formula-note{font-size:8.8px;font-weight:500;color:#4b5563;margin-top:1px;line-height:1.38}',
    '.design-cheat .bl-list{list-style:none}',
    '.design-cheat .bl-list>li{position:relative;padding-left:10px;font-size:10.4px;line-height:1.42;margin:1px 0}',
    '.design-cheat .bl-list>li::before{content:"▪";position:absolute;left:0;top:0;color:#dc2626;font-size:8.5px}',
    '.design-cheat .bl-sub{position:relative;padding-left:9px;font-size:9.6px;color:#4b5563;line-height:1.38}',
    '.design-cheat .bl-sub::before{content:"└";position:absolute;left:-9px;top:0;color:#9ca3af}',
    '.design-cheat .card-grid{display:grid;gap:5px}',
    '.design-cheat .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-cheat .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-cheat .card-grid.has-arrow{gap:0 16px}',
    '.design-cheat .mini-card{position:relative;background:#fafafa;border:1px solid #e5e7eb;border-radius:4px;padding:4px 7px 4px 10px;overflow:hidden}',
    '.design-cheat .mc-bar{position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--ac2)}',
    '.design-cheat .mc-title{font-size:9.8px;font-weight:800;color:#111827;line-height:1.35}',
    '.design-cheat .mc-big{font-size:10.6px;font-weight:800;color:#111827;line-height:1.35;margin:0}',
    '.design-cheat .mc-only .mc-big{text-align:center}',
    '.design-cheat .mc-line{font-size:9.6px;line-height:1.4;color:#111827}',
    '.design-cheat .mc-sub{font-size:9.2px;color:#374151;line-height:1.38;margin-top:1px}',
    '.design-cheat .mc-small{font-size:8.6px;font-weight:500;color:#6b7280;line-height:1.35}',
    '.design-cheat .mc-warn{font-size:9px;font-weight:800;color:#dc2626;margin-top:1px}',
    '.design-cheat .mc-ex{font-size:8.8px;font-weight:600;color:#1d4ed8;margin-top:1px;line-height:1.35}',
    '.design-cheat .blk-foot{display:inline-block;font-size:9.2px;font-weight:600;color:#374151;margin:2px 0 0;padding:1.5px 5px;background:#f3f4f6;border-radius:3px;line-height:1.38}',
    '.design-cheat .tbl-wrap{border:1.2px solid #d1d5db;border-radius:4px;overflow:hidden}',
    '.design-cheat .ntbl{width:100%;border-collapse:collapse}',
    '.design-cheat .ntbl th{background:#111827;color:#fff;font:800 8.8px "Noto Sans KR",sans-serif;padding:2px 5px;text-align:center}',
    '.design-cheat .ntbl td{padding:2px 5px;text-align:center;font-size:9.6px;border-top:1px solid #e5e7eb;color:#111827}',
    '.design-cheat .ntbl tbody tr:nth-child(even) td{background:#f9fafb}',
    '.design-cheat .ntbl td.td-c0{font-weight:700}',
    '.design-cheat .blk-lead{font-size:10.4px;color:#111827;margin:1px 0 0;line-height:1.45}',
    '.design-cheat .flow-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px;margin:4px 0 2px}',
    '.design-cheat .flow-pill{font-size:10.4px;font-weight:800;padding:2.5px 10px;border-radius:3px;background:var(--tint);border:1px solid var(--tint2);color:#111827}',
    '.design-cheat .flow-arrow{color:#dc2626;font-weight:900}',
    '.design-cheat .tf-row{display:flex;gap:5px;align-items:stretch;margin:2px 0}',
    '.design-cheat .tf-box{flex:1 1 0;min-width:0;border:1px solid #d1d5db;border-radius:4px;padding:5px 7px;text-align:center;background:#fafafa;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}',
    '.design-cheat .tf-to{background:#fffbe0;border-color:#f0d43c}',
    '.design-cheat .tf-main{font-size:10.4px;font-weight:800;color:#111827;line-height:1.35}',
    '.design-cheat .tf-pill{display:inline-block;font-size:8.8px;font-weight:800;background:#ffe94a;color:#111;padding:1px 6px;border-radius:3px}',
    '.design-cheat .tf-note{font-size:8.8px;font-weight:700;color:#dc2626}',
    '.design-cheat .tf-arrow{flex:0 0 16px;display:flex;align-items:center;justify-content:center;color:#dc2626;font-weight:900}',
    '.design-cheat .ex-list{display:flex;flex-direction:column;gap:5px}',
    '.design-cheat .ex-box{border:1px solid #d1d5db;border-left:3px solid var(--ac2);background:#fafafa;border-radius:4px;padding:4px 7px}',
    '.design-cheat .ex-main{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.design-cheat .ex-en{font-size:11.6px;font-weight:800;color:#111827}',
    '.design-cheat .ex-tag{font-size:8.8px;font-weight:800;background:#111827;color:#ffe94a;padding:1.5px 7px;border-radius:3px;white-space:nowrap}',
    '.design-cheat .ex-sub{font-size:8.8px;font-weight:500;color:#4b5563;line-height:1.35}',
    '.design-cheat .tree-q{display:flex;width:max-content;max-width:100%;margin:2px auto 4px;align-items:center;gap:5px;background:#111827;color:#ffe94a;font-size:10.2px;font-weight:800;padding:2px 10px 2px 3px;border-radius:3px}',
    '.design-cheat .tq-mark{width:15px;height:15px;border-radius:3px;background:#dc2626;color:#fff;display:flex;align-items:center;justify-content:center;font:900 8px "Noto Sans KR",sans-serif;flex:none}',
    '.design-cheat .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.design-cheat .tree-branch{border:1px solid var(--tint2);border-top:3px solid var(--ac2);border-radius:4px;padding:5px 7px;background:#fafafa}',
    '.design-cheat .tree-branch.branch-yes{--ac2:#2563eb;--tint:#e8efff;--tint2:#bfd3fa;--deep:#1d4ed8}',
    '.design-cheat .tree-branch.branch-no{--ac2:#d97706;--tint:#fff4e0;--tint2:#f3d09a;--deep:#b45309}',
    '.design-cheat .tb-top{display:flex;gap:4px;align-items:center;margin-bottom:3px}',
    '.design-cheat .tb-label{background:var(--ac2);color:#fff;font:900 8px "Noto Sans KR",sans-serif;padding:1.5px 5px;border-radius:2.5px;flex:none}',
    '.design-cheat .tb-head{font-size:10.2px;font-weight:800;color:#111827;line-height:1.35}',
    '.design-cheat .tb-item{background:#fff;border:1px solid #e5e7eb;border-radius:3px;padding:2px 5px;margin-top:2px}',
    '.design-cheat .tb-cond{font-size:8.2px;font-weight:800;color:#6b7280;line-height:1.3}',
    '.design-cheat .tb-res{font-size:9.8px;font-weight:800;color:#111827;line-height:1.3}',
    '.design-cheat .tb-ex{font-size:8.8px;font-weight:500;color:#2563eb}',
    '.design-cheat .check-box{background:#f0f7ff;border:1.2px dashed #93c5fd;border-radius:4px;padding:4px 8px;margin-top:3px}',
    '.design-cheat .check-label{font-size:9px;font-weight:900;color:#1d4ed8;margin-bottom:0}',
    '.design-cheat .check-list{list-style:none}',
    '.design-cheat .check-list li{font-size:9.6px;line-height:1.45;color:#111827}',
    '.design-cheat .ck-num{margin-right:3px}',
    '.design-cheat .ck-arrow{color:#dc2626;margin:0 3px}',
    '.design-cheat .blk-callout{background:#fff8e1;border:1px solid #f0d43c;border-left:4px solid #dc2626;border-radius:4px;padding:5px 9px;margin-top:5px;font-size:10.4px}',
    '.design-cheat .co-label{font-size:9.2px;font-weight:900;color:#b91c1c;margin-bottom:1px}',
    '.design-cheat .final-band{background:#111827}',
    '.design-cheat .final-band .pb-badge{background:#dc2626;color:#fff}',
    '.design-cheat .final-band .pb-title{color:#ffe94a}',
    '.design-cheat .final-band .pb-en{color:#9ca3af}',
    '.design-cheat .note-final .blk{margin-top:6px}',
    '.design-cheat .cheat-table{border:1.2px solid #111827;border-radius:4px;overflow:hidden}',
    '.design-cheat .ct-row{display:grid;grid-template-columns:112px 1fr;border-top:1px solid #e5e7eb}',
    '.design-cheat .ct-row:first-child{border-top:none}',
    '.design-cheat .ct-key{background:#fff3b0;border-right:1px solid #e5e7eb;padding:2px 5px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:9.4px;font-weight:900;color:#111}',
    '.design-cheat .ct-val{padding:2px 7px;display:flex;align-items:center;font-size:9.6px;line-height:1.38;color:#111827}',
    '.design-cheat .ox-box{border:1.2px solid #fca5a5;border-radius:4px;background:#fffafa;padding:5px 8px;margin-top:6px}',
    '.design-cheat .ox-title{font-size:11px;font-weight:900;color:#b91c1c;margin-bottom:1px}',
    '.design-cheat .ox-title::before{display:none}',
    '.design-cheat .ox-hint{font-size:8.4px;font-weight:600;color:#6b7280;margin-left:6px}',
    '.design-cheat .ox-list{list-style:none}',
    '.design-cheat .ox-list li{display:grid;grid-template-columns:11px 17px 1fr 16px;column-gap:4px;align-items:center;padding:1px 0}',
    '.design-cheat .ox-check{width:9.5px;height:9.5px;border:1.2px solid #6b7280;border-radius:2px;background:#fff}',
    '.design-cheat .ox-num{font-size:8.8px;font-weight:700;color:#6b7280;text-align:right}',
    '.design-cheat .ox-stmt{font-size:9.4px;line-height:1.35;color:#111827}',
    '.design-cheat .ox-ex{font-size:8.2px;font-weight:500;color:#6b7280;margin-left:4px}',
    '.design-cheat .ox-ans{width:14px;height:14px;border-radius:3px;display:flex;align-items:center;justify-content:center;font:900 8.4px "Noto Sans KR",sans-serif}',
    '.design-cheat .ox-ans.ans-o{background:#15803d;color:#fff}',
    '.design-cheat .ox-ans.ans-x{background:#dc2626;color:#fff}',
    '.design-cheat .fix-box{border:1.2px dashed #9ca3af;border-radius:4px;padding:4px 8px;margin-top:5px;background:#fafafa}',
    '.design-cheat .fix-title{font-size:10.2px;font-weight:900;color:#111827}',
    '.design-cheat .fix-note{font-size:8.4px;font-weight:600;color:#6b7280;margin-left:6px}',
    '.design-cheat .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}',
    '.design-cheat .fix-list li{display:flex;gap:5px;font-size:9.2px;line-height:1.4;color:#111827}',
    '.design-cheat .fx-check{flex:none;width:9.5px;height:9.5px;border:1.2px solid #6b7280;border-radius:2px;margin-top:2.5px;background:#fff}',
    '.design-cheat .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:8px;padding-top:3px;border-top:1.5px solid #111827;font-size:8.2px;font-weight:600;color:#6b7280}',

    '/* ============ ③ CHEAT — 10초 스캔 경량화 (v7) ============ */',
    '.design-cheat{font-size:10.8px;line-height:1.42;padding:8mm 8mm 8mm}',
    '.design-cheat .blk-check{display:none}',
    '.design-cheat .bl-sub,.design-cheat .mc-small,.design-cheat .ex-sub,.design-cheat .tf-from .tf-note,.design-cheat .ox-ex{display:none}',
    '.design-cheat .blk-notitle .bl-list>li:not(.li-bdg){display:none}',
    '.design-cheat .note-sections{display:block;column-count:2;column-gap:8mm;column-rule:1px solid #e5e7eb}',
    '.design-cheat .note-section{margin-top:0;margin-bottom:10px;break-inside:auto}',
    '.design-cheat .blk{break-inside:avoid;-webkit-column-break-inside:avoid;margin-top:6px}',
    '.design-cheat .part-band{break-after:avoid}',
    '.design-cheat .part-band{padding:4px 9px 4px 5px;border-radius:5px;gap:8px}',
    '.design-cheat .pb-title{font-size:14.5px}',
    '.design-cheat .blk-head{margin-bottom:4px}',
    '.design-cheat .blk-title{font-size:11.4px;padding:1px 5px}',
    '.design-cheat .formula-box{padding:6px 10px}',
    '.design-cheat .formula-main{font-size:14px}',
    '.design-cheat .formula-note{font-size:8.8px;margin-top:3px}',
    '.design-cheat .bl-list>li{font-size:10.8px;line-height:1.45;margin:2.5px 0}',
    '.design-cheat .card-grid{gap:7px}',
    '.design-cheat .card-grid.has-arrow{gap:0 18px}',
    '.design-cheat .mini-card{padding:6px 8px 6px 11px}',
    '.design-cheat .mc-title{font-size:10.2px}',
    '.design-cheat .mc-big{font-size:11.2px}',
    '.design-cheat .mc-line{font-size:10.1px;line-height:1.45}',
    '.design-cheat .mc-sub{font-size:9.6px;line-height:1.45;margin-top:2px}',
    '.design-cheat .mc-ex{font-size:9.2px;margin-top:2px}',
    '.design-cheat .mc-warn{font-size:9.5px;margin-top:2px}',
    '.design-cheat .ntbl th{padding:3px 6px}',
    '.design-cheat .ntbl td{padding:3px 6px;font-size:10px}',
    '.design-cheat .tf-row{gap:6px;margin:4px 0 2px}',
    '.design-cheat .tf-box{padding:6px 8px}',
    '.design-cheat .tf-main{font-size:10.6px}',
    '.design-cheat .tf-note{font-size:8.8px}',
    '.design-cheat .ex-list{gap:6px}',
    '.design-cheat .ex-box{padding:5px 8px}',
    '.design-cheat .ex-en{font-size:11.8px}',
    '.design-cheat .tree-q{margin:4px auto 6px;padding:3px 12px 3px 4px}',
    '.design-cheat .tree-branches{gap:8px}',
    '.design-cheat .tree-branch{padding:6px 8px}',
    '.design-cheat .tb-item{padding:3px 6px;margin-top:4px}',
    '.design-cheat .blk-foot{font-size:9.5px;margin:4px 0 0;padding:2px 5px}',
    '.design-cheat .blk-callout{padding:6px 10px;margin-top:7px}',
    '.design-cheat .final-band{padding:4px 9px 4px 5px}',
    '.design-cheat .note-final{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:9px;row-gap:9px;align-items:start}',
    '.design-cheat .note-final .final-band{grid-column:1 / -1;margin:0}',
    '.design-cheat .note-final .blk{grid-column:1;grid-row:2;margin-top:0}',
    '.design-cheat .note-final .ox-box{grid-column:2;grid-row:2;margin-top:0}',
    '.design-cheat .note-final .fix-box{grid-column:1 / -1;margin-top:0}',
    '.design-cheat .cheat-table{border-radius:5px}',
    '.design-cheat .ct-row{grid-template-columns:118px 1fr}',
    '.design-cheat .ct-key{font-size:9.8px;padding:4px 6px}',
    '.design-cheat .ct-val{font-size:10.2px;padding:4px 8px;line-height:1.42}',
    '.design-cheat .ox-box{padding:6px 10px 7px}',
    '.design-cheat .ox-title{font-size:11.2px}',
    '.design-cheat .ox-list li{padding:2.4px 0}',
    '.design-cheat .ox-stmt{font-size:10.2px}',
    '.design-cheat .ox-ex{font-size:8.8px}',
    '.design-cheat .fix-box{padding:6px 10px 7px}',
    '.design-cheat .fix-list{gap:2px 12px;margin-top:4px}',
    '.design-cheat .fix-list li{font-size:9.8px;line-height:1.42}',
    '/* ============ ④ INFOGRAPHIC — 딥그린 인포그래픽 ============ */',
    '.sheet.design-infographic{--ink:#173c35;--ink-soft:#4b6a63;--faint:#7d968f;--hl:#ffe58a;--hl-warn:#ffd0c7;--hl-ok:#c6efdc;--deep-g:#0e6b58;--deep-g2:#0b5848;--line:#d5e5df;--accent:#159a7f;background:#f6faf8;color:#173c35;font-family:"Noto Sans KR",sans-serif;font-size:12px;line-height:1.58;padding:0 11mm 11mm}',
    '.design-infographic .tone-sky{--ac:#3a9fd4;--ac2:#2b8cc0;--tint:#eef8fd;--tint2:#c5e4f4;--deep:#1d6f9c}',
    '.design-infographic .tone-mint{--ac:#3c9d78;--ac2:#2f8a68;--tint:#e9f7f1;--tint2:#bfe3d6;--deep:#1d6b55}',
    '.design-infographic .tone-rose{--ac:#e0616f;--ac2:#cc4f5f;--tint:#fdeef0;--tint2:#f6c9cf;--deep:#a33a48}',
    '.design-infographic .tone-lavender{--ac:#7c6bc0;--ac2:#6a59ad;--tint:#f1eefb;--tint2:#d3cbee;--deep:#54448f}',
    '.design-infographic .tone-amber{--ac:#e0a11f;--ac2:#c98d12;--tint:#fff6e2;--tint2:#f2d79a;--deep:#8a5a00}',
    '.design-infographic .tone-plain{--ac:#8aa0a8;--ac2:#7a9099;--tint:#f2f6f5;--tint2:#d2dedb;--deep:#56696f}',
    '.design-infographic mark.hl{background:var(--hl);color:#173c35;border-radius:3px;padding:0 2px;font-weight:700}',
    '.design-infographic mark.hl-warn{background:var(--hl-warn);color:#9c2f1c}',
    '.design-infographic mark.hl-ok{background:var(--hl-ok);color:#0b6b4a}',
    '.design-infographic .bdg{border-radius:999px;font-size:8.6px;padding:1.5px 6px}',
    '.design-infographic .note-cover{margin:0 -11mm 14px;background:linear-gradient(135deg,#0e6b58 0%,#0b5848 70%,#0a5143 100%);color:#fff;padding:9mm 11mm 7mm;border-radius:0 0 26px 26px}',
    '.design-infographic .cov-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:7px}',
    '.design-infographic .cov-source{font-size:10.6px;font-weight:600;color:#c9e8df;letter-spacing:.2px}',
    '.design-infographic .cov-chip{font:700 9.4px "Noto Sans KR",sans-serif;color:#fff;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.38);padding:3px 11px;border-radius:999px;white-space:nowrap}',
    '.design-infographic .cov-title-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
    '.design-infographic .cov-title{font-size:34px;font-weight:900;line-height:1.14;letter-spacing:-1px;color:#fff}',
    '.design-infographic .cov-sub{font-size:15px;font-weight:700;color:#a9ded0;letter-spacing:.2px}',
    '.design-infographic .cov-tagline{margin-top:5px;font-size:11px;font-weight:500;color:#c9e8df;letter-spacing:.2px}',
    '.design-infographic .note-legend{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:9px;font:600 9.6px "Noto Sans KR",sans-serif;color:#c9e8df}',
    '.design-infographic .lg{padding:2.5px 10px;border-radius:999px;font-weight:700}',
    '.design-infographic .lg-key{background:#ffe58a;color:#4a3200}',
    '.design-infographic .lg-ok{background:#c6efdc;color:#0b5b41}',
    '.design-infographic .lg-warn{background:#ffd0c7;color:#8c2a19}',
    '.design-infographic .lg-tip{background:#ddd6fe;color:#3f2f80}',
    '.design-infographic .cov-fixes{display:flex;gap:7px;margin-top:11px;align-items:stretch}',
    '.design-infographic .cf-tile{flex:0 0 96px;background:#ffc247;color:#4a2f00;border-radius:11px;padding:7px 5px;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:1px}',
    '.design-infographic .cf-tile strong{font-size:12.4px;font-weight:900;letter-spacing:.2px}',
    '.design-infographic .cf-tile span{font:600 8.6px "Noto Sans KR",sans-serif;color:#6b4700}',
    '.design-infographic .cf-list{flex:1;display:grid;gap:6px;list-style:none}',
    '.design-infographic .cf-list li{position:relative;background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.3);border-radius:10px;padding:7px 4px 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;text-align:center}',
    '.design-infographic .cf-num{position:absolute;top:-5px;left:-4px;width:15px;height:15px;border-radius:50%;background:#ffc247;color:#4a2f00;font:800 8.6px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center}',
    '.design-infographic .cf-label{font-size:11.2px;font-weight:800;line-height:1.25;color:#fff}',
    '.design-infographic .cf-sub{font:500 8.6px "Noto Sans KR",sans-serif;color:#bfe3d8;line-height:1.25}',
    '.design-infographic .note-sections{counter-reset:infosec}',
    '.design-infographic .note-section{counter-increment:infosec;margin-top:15px}',
    '.design-infographic .part-band{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
    '.design-infographic .pb-badge{width:26px;height:26px;border-radius:50%;background:#0e6b58;color:#fff;font-size:0;display:inline-flex;align-items:center;justify-content:center;flex:none;padding:0;letter-spacing:0}',
    '.design-infographic .pb-badge::before{content:counter(infosec);font:800 12.6px "Noto Sans KR",sans-serif}',
    '.design-infographic .pb-title{font-size:18px;font-weight:800;color:#0b3f34;letter-spacing:-.4px;line-height:1.3}',
    '.design-infographic .pb-en{margin-left:auto;font:700 8.2px "Noto Sans KR",sans-serif;letter-spacing:1.8px;color:#7d968f;white-space:nowrap}',
    '.design-infographic .blk{position:relative;background:#fff;border:1px solid #d5e5df;border-top:4px solid var(--ac);border-radius:12px;padding:10px 13px 11px;margin-top:9px;box-shadow:0 1px 3px rgba(14,107,88,.07)}',
    '.design-infographic .blk-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}',
    '.design-infographic .blk-title{font-size:13.4px;font-weight:800;color:#12433a;letter-spacing:-.2px;line-height:1.4}',
    '.design-infographic .blk-tag{font:700 8.8px "Noto Sans KR",sans-serif;background:#ffc247;color:#4a2f00;padding:2px 8px;border-radius:999px;white-space:nowrap;letter-spacing:.2px}',
    '.design-infographic .formula-box{background:#f2f9f6;border:1px solid #cfe3dc;border-radius:10px;padding:10px 12px;text-align:center}',
    '.design-infographic .formula-main{font-size:16.6px;font-weight:800;color:#0b3f34;line-height:1.45}',
    '.design-infographic .formula-main mark.hl{background:#ffe58a;color:#0b3f34}',
    '.design-infographic .formula-note{font-size:10.2px;font-weight:500;color:#55766e;margin-top:4px}',
    '.design-infographic .bl-list{list-style:none;margin:0;padding:0}',
    '.design-infographic .bl-list>li{position:relative;padding-left:17px;font-size:11.6px;line-height:1.55;margin:3px 0;color:#173c35}',
    '.design-infographic .bl-list>li::before{content:"";position:absolute;left:3px;top:6px;width:6px;height:6px;border-radius:50%;background:#159a7f}',
    '.design-infographic .bl-sub{padding-left:10px;font-size:10.6px;color:#55766e;line-height:1.5;margin-top:1px}',
    '.design-infographic .bl-sub::before{content:"↳ ";color:#9bb5ad}',
    '.design-infographic .card-grid{display:grid;gap:8px}',
    '.design-infographic .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-infographic .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-infographic .card-grid.has-arrow{gap:0 20px}',
    '.design-infographic .mini-card{position:relative;background:#fbfdfc;border:1px solid #d9e8e3;border-radius:10px;padding:8px 10px 8px 13px;overflow:hidden}',
    '.design-infographic .card-grid.has-arrow .mini-card{overflow:visible}',
    '.design-infographic .card-grid.has-arrow .mini-card + .mini-card::after{content:"⇄";position:absolute;left:-16px;top:50%;transform:translateY(-50%);color:#159a7f;font:800 12px "Noto Sans KR",sans-serif}',
    '.design-infographic .mc-bar{position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ac)}',
    '.design-infographic .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:1px}',
    '.design-infographic .mc-title{font-size:11px;font-weight:800;color:#12433a;line-height:1.4}',
    '.design-infographic .mc-big{font-size:13.4px;font-weight:800;color:#0b3f34;line-height:1.4;margin:1px 0}',
    '.design-infographic .mc-only .mc-big{text-align:center;margin:3px 0}',
    '.design-infographic .mc-line{font-size:10.8px;line-height:1.5;color:#1e4a41}',
    '.design-infographic .mc-sub{font-size:10.4px;color:#55766e;line-height:1.48;margin-top:2px}',
    '.design-infographic .mc-small{font-size:9.4px;color:#7d968f;line-height:1.45;margin-top:1px}',
    '.design-infographic .mc-ex{font-size:10px;font-weight:700;color:#1d6f9c;margin-top:2px;line-height:1.45}',
    '.design-infographic .mc-warn{font-size:10px;font-weight:700;color:#b4462f;margin-top:3px;line-height:1.45}',
    '.design-infographic .mc-warn::before{content:"TIP";display:inline-block;background:#ffc247;color:#4a2f00;font:800 8px "Noto Sans KR",sans-serif;padding:1px 6px;border-radius:999px;margin-right:5px;vertical-align:1px;letter-spacing:.3px}',
    '.design-infographic .blk-foot{margin:6px 0 0;font-size:10.6px;color:#4b6a63;line-height:1.5}',
    '.design-infographic .tbl-wrap{border:1px solid #cfe3dc;border-radius:10px;overflow:hidden}',
    '.design-infographic .ntbl{width:100%;border-collapse:collapse}',
    '.design-infographic .ntbl th{background:#e8f4f0;color:#0b5848;font:800 9.8px "Noto Sans KR",sans-serif;padding:5px 8px;text-align:center;border-bottom:1px solid #cfe3dc}',
    '.design-infographic .ntbl td{padding:5px 8px;text-align:center;font-size:11px;border-top:1px solid #e1eeea;background:#fff;color:#173c35}',
    '.design-infographic .ntbl td.td-c0{font-weight:800;color:#0b5848}',
    '.design-infographic .blk-lead{margin:0 0 2px;font-size:10.8px;color:#4b6a63;line-height:1.5}',
    '.design-infographic .flow-row{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:6px 0 2px}',
    '.design-infographic .flow-pill{padding:5px 14px;border-radius:999px;font-size:11.8px;font-weight:800;border:1px solid var(--tint2);background:var(--tint);color:var(--deep)}',
    '.design-infographic .flow-arrow{color:#0e6b58;font:800 13px "Noto Sans KR",sans-serif}',
    '.design-infographic .tf-row{display:flex;align-items:stretch;gap:6px;margin:4px 0 2px}',
    '.design-infographic .tf-box{flex:1 1 0;min-width:0;border:1px solid #cfe3dc;background:#f6faf8;border-radius:10px;padding:8px 10px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
    '.design-infographic .tf-box.tf-to{background:var(--tint);border-color:var(--tint2)}',
    '.design-infographic .tf-main{font-size:12.8px;font-weight:800;color:#0b3f34;line-height:1.4}',
    '.design-infographic .tf-pill{display:inline-block;font:700 9.2px "Noto Sans KR",sans-serif;background:#ffc247;color:#4a2f00;padding:2px 8px;border-radius:999px}',
    '.design-infographic .tf-note{font:700 9.6px "Noto Sans KR",sans-serif;color:#b4462f}',
    '.design-infographic .tf-arrow{flex:0 0 22px;display:flex;align-items:center;justify-content:center;color:#0e6b58;font:800 16px "Noto Sans KR",sans-serif}',
    '.design-infographic .ex-list{display:flex;flex-direction:column;gap:6px}',
    '.design-infographic .ex-box{border:1px solid #d5e5df;border-left:4px solid var(--ac);background:#f8fbfa;border-radius:9px;padding:7px 11px}',
    '.design-infographic .ex-main{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.design-infographic .ex-en{font-size:14.2px;font-weight:800;color:#0b3f34;line-height:1.4}',
    '.design-infographic .ex-tag{font:700 9.2px "Noto Sans KR",sans-serif;background:#0e6b58;color:#fff;padding:2.5px 8px;border-radius:999px;white-space:nowrap}',
    '.design-infographic .ex-sub{font:500 10.2px "Noto Sans KR",sans-serif;color:#55766e;margin-top:2px;line-height:1.5}',
    '.design-infographic .tree-q{display:flex;align-items:center;justify-content:center;gap:6px;width:max-content;max-width:100%;margin:2px auto 8px;background:#0e6b58;color:#fff;padding:5px 14px 5px 5px;border-radius:999px;font-size:11.8px;font-weight:800}',
    '.design-infographic .tq-mark{width:18px;height:18px;border-radius:50%;background:#ffc247;color:#4a2f00;font:800 9px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center;flex:none}',
    '.design-infographic .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
    '.design-infographic .tree-branch{border:1px solid var(--tint2);border-top:4px solid var(--ac2);border-radius:10px;padding:7px 9px 8px;background:var(--tint)}',
    '.design-infographic .tree-branch.branch-yes{--ac2:#159a7f;--tint:#e9f7f2;--tint2:#bfe3d6;--deep:#0b6b55}',
    '.design-infographic .tree-branch.branch-no{--ac2:#e0a11f;--tint:#fff6e2;--tint2:#f2d79a;--deep:#8a5a00}',
    '.design-infographic .tb-top{display:flex;align-items:center;gap:5px;margin-bottom:4px}',
    '.design-infographic .tb-label{background:var(--ac2);color:#fff;font:800 8.4px "Noto Sans KR",sans-serif;padding:2px 6px;border-radius:999px;flex:none}',
    '.design-infographic .tb-head{font-size:11.4px;font-weight:800;color:#0b3f34;line-height:1.35}',
    '.design-infographic .tb-item{background:#fff;border:1px solid #d9e8e3;border-radius:8px;padding:4px 7px;margin-top:4px}',
    '.design-infographic .tb-cond{font:700 8.8px "Noto Sans KR",sans-serif;color:#7d968f}',
    '.design-infographic .tb-res{font-size:11.2px;font-weight:800;color:#0b3f34;line-height:1.35}',
    '.design-infographic .tb-ex{font:600 9.6px "Noto Sans KR",sans-serif;color:#1d6f9c;margin-top:1px}',
    '.design-infographic .check-box{background:#f1faf6;border:1px dashed #9bc9b9;border-radius:10px;padding:8px 11px;margin-top:2px}',
    '.design-infographic .check-label{font:800 9.4px "Noto Sans KR",sans-serif;color:#0e6b58;letter-spacing:.5px;margin-bottom:2px}',
    '.design-infographic .check-list{list-style:none}',
    '.design-infographic .check-list li{font-size:11.4px;line-height:1.65;color:#173c35}',
    '.design-infographic .ck-num{margin-right:4px}',
    '.design-infographic .ck-arrow{color:#159a7f;margin:0 4px;font-weight:800}',
    '.design-infographic .blk.blk-callout{background:#fff6e2;border:1px solid #f2d79a;border-top:4px solid #e0a11f;border-radius:12px;padding:8px 12px;font-size:11.4px;margin-top:9px}',
    '.design-infographic .co-label{font:800 10.4px "Noto Sans KR",sans-serif;color:#8a5a00;letter-spacing:.2px;margin-bottom:2px}',
    '.design-infographic .note-final{margin-top:16px;background:linear-gradient(160deg,#0e6b58 0%,#0b5848 100%);border-radius:18px;padding:11px 12px 12px;color:#fff}',
    '.design-infographic .final-band{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
    '.design-infographic .final-band .pb-badge{width:auto;height:auto;border-radius:999px;background:#ffc247;color:#4a2f00;font-size:8.8px;font-weight:800;padding:2px 9px}',
    '.design-infographic .final-band .pb-badge::before{content:none}',
    '.design-infographic .final-band .pb-title{font-size:17px;color:#fff}',
    '.design-infographic .final-band .pb-en{color:#a9ded0}',
    '.design-infographic .note-final .blk{background:#fff;border:none;border-top:none;border-radius:12px;padding:9px 11px 10px;margin-top:9px;box-shadow:none;color:#173c35}',
    '.design-infographic .note-final .blk-head{margin-bottom:5px}',
    '.design-infographic .note-final .blk-title{font-size:12.6px;color:#0b5848}',
    '.design-infographic .cheat-table{border:1px solid #cfe3dc;border-radius:9px;overflow:hidden;background:#fff}',
    '.design-infographic .ct-row{display:grid;grid-template-columns:118px 1fr;border-top:1px solid #e1eeea}',
    '.design-infographic .ct-row:first-child{border-top:none}',
    '.design-infographic .ct-key{padding:5px 8px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 10.2px "Noto Sans KR",sans-serif;background:#e8f4f0;color:#0b5848;border-right:1px solid #e1eeea}',
    '.design-infographic .ct-val{padding:5px 10px;display:flex;align-items:center;font-size:10.4px;line-height:1.45;color:#173c35}',
    '.design-infographic .ox-box{background:#fff;border:none;border-radius:12px;padding:9px 11px 10px;margin-top:9px}',
    '.design-infographic .ox-title{font-size:12.4px;font-weight:800;color:#0b3f34;margin-bottom:3px}',
    '.design-infographic .ox-hint{font:500 9px "Noto Sans KR",sans-serif;color:#7d968f;margin-left:7px}',
    '.design-infographic .ox-list{list-style:none}',
    '.design-infographic .ox-list li{display:grid;grid-template-columns:14px 20px 1fr 20px;column-gap:5px;align-items:center;padding:2.6px 0;border-bottom:1px dashed #dcebe6}',
    '.design-infographic .ox-list li:last-child{border-bottom:none}',
    '.design-infographic .ox-check{width:11px;height:11px;border:1.4px solid #8aa69e;border-radius:3px;background:#fff}',
    '.design-infographic .ox-num{font:700 9.2px "Noto Sans KR",sans-serif;color:#7d968f;text-align:right}',
    '.design-infographic .ox-stmt{font-size:10.8px;line-height:1.45;color:#173c35}',
    '.design-infographic .ox-ex{font:500 9.2px "Noto Sans KR",sans-serif;color:#55766e;margin-left:4px}',
    '.design-infographic .ox-ans{width:17px;height:17px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:800 8.8px "Noto Sans KR",sans-serif}',
    '.design-infographic .ox-ans.ans-o{background:#c9efd9;color:#0b6b4a}',
    '.design-infographic .ox-ans.ans-x{background:#ffd9d4;color:#a83a2a}',
    '.design-infographic .fix-box{background:#fff;border:none;border-radius:12px;padding:9px 11px 10px;margin-top:9px}',
    '.design-infographic .fix-title{font-size:12px;font-weight:800;color:#0b3f34;border-left:4px solid #159a7f;padding-left:8px;line-height:1.3}',
    '.design-infographic .fix-note{font:500 9px "Noto Sans KR",sans-serif;color:#7d968f;margin-left:6px}',
    '.design-infographic .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 12px;margin-top:5px}',
    '.design-infographic .fix-list li{display:flex;align-items:flex-start;gap:6px;font-size:10.4px;line-height:1.5;color:#173c35}',
    '.design-infographic .fx-check{flex:none;width:10.5px;height:10.5px;border:1.4px solid #8aa69e;border-radius:3px;margin-top:2.5px;background:#fff}',
    '.design-infographic .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:12px;background:#0b5848;color:#a9ded0;border:none;border-radius:8px;padding:6px 12px;font:600 8.6px "Noto Sans KR",sans-serif}',
    '/* ============ ⑤ SAGE GRAMMAR — 세이지그린 어법 끝 정리 ============ */',
    '.sheet.design-sage_grammar{--ink:#233b36;--ink-soft:#4f645d;--faint:#6b8079;--hl:#ffe98a;--hl-warn:#fbdad3;--hl-ok:#cfeede;--sage:#7da996;--sage2:#8eb6a3;--coral:#c85a48;--mauve:#8b5b9e;--line:#b9d2c5;background-color:#f8faf9;background-image:linear-gradient(rgba(120,150,140,.11) 1px,transparent 1px),linear-gradient(90deg,rgba(120,150,140,.11) 1px,transparent 1px);background-size:4mm 4mm;color:#233b36;font-family:"Noto Sans KR",sans-serif;font-size:11.2px;line-height:1.55;padding:0 10mm 10mm}',
    '.design-sage_grammar .tone-sky{--ac:#4a8fb5;--ac2:#3f83a9;--tint:#e8f2f8;--tint2:#c2dbea;--deep:#2c6b8f}',
    '.design-sage_grammar .tone-mint{--ac:#5a9d84;--ac2:#4d9077;--tint:#e6f3ed;--tint2:#bfdccf;--deep:#35705b}',
    '.design-sage_grammar .tone-rose{--ac:#c85a48;--ac2:#b54c3b;--tint:#fbeae6;--tint2:#efc8c0;--deep:#9c4031}',
    '.design-sage_grammar .tone-lavender{--ac:#8b5b9e;--ac2:#7a4b8c;--tint:#f1eaf7;--tint2:#d7c6e6;--deep:#6d4280}',
    '.design-sage_grammar .tone-amber{--ac:#c58a2a;--ac2:#b27a1d;--tint:#fbf1dd;--tint2:#ecd3a4;--deep:#8a5f12}',
    '.design-sage_grammar .tone-plain{--ac:#8aa69a;--ac2:#7d9a8e;--tint:#f1f6f3;--tint2:#d2e0d9;--deep:#566b63}',
    '.design-sage_grammar mark.hl{background:var(--hl);color:#233b36;border-radius:3px;padding:0 2px}',
    '.design-sage_grammar mark.hl-warn{background:var(--hl-warn);color:#b03a2a}',
    '.design-sage_grammar mark.hl-ok{background:var(--hl-ok);color:#1d6b4f}',
    '.design-sage_grammar .bdg{border-radius:999px;font-size:8.2px;padding:1.5px 6px;background:#8aa69a}',
    '.design-sage_grammar .bdg[data-badge="수정"]{background:#c85a48}',
    '.design-sage_grammar .bdg[data-badge="추가"]{background:#5a9d84}',
    '.design-sage_grammar .note-cover{position:relative;margin:0 -10mm 12px;background:linear-gradient(96deg,#7da996 0%,#8eb6a3 55%,#9ac2b0 100%);color:#fff;padding:6mm 10mm 6mm;border-radius:0 0 16px 16px}',
    '.design-sage_grammar .cov-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}',
    '.design-sage_grammar .cov-source{font-size:9.6px;font-weight:600;color:#e6f2ec;letter-spacing:.2px}',
    '.design-sage_grammar .cov-chip{font:700 8.8px "Noto Sans KR",sans-serif;color:#fff;background:rgba(30,60,50,.28);border:1px solid rgba(255,255,255,.4);padding:2.5px 9px;border-radius:999px;white-space:nowrap}',
    '.design-sage_grammar .cov-title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '.design-sage_grammar .cov-title-row::before{content:"Study Title";font:500 11.4px "Noto Sans KR",sans-serif;color:#f2faf6;letter-spacing:.2px;margin-right:2px}',
    '.design-sage_grammar .cov-title-row::after{content:"Date ____________";margin-left:auto;font:500 12px "Noto Sans KR",sans-serif;color:#f2faf6;letter-spacing:.3px;line-height:1.2;padding:0 4px 2px;border-bottom:1px solid rgba(255,255,255,.7)}',
    '.design-sage_grammar .cov-title{display:inline-block;background:#233b36;color:#fff;font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:25px;font-weight:400;line-height:1.2;padding:3px 16px 5px;border-radius:10px;letter-spacing:.5px}',
    '.design-sage_grammar .cov-sub{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:14.5px;color:#fff;line-height:1.2}',
    '.design-sage_grammar .cov-tagline{font:500 9.8px "Noto Sans KR",sans-serif;color:#e6f2ec;margin-top:4px}',
    '.design-sage_grammar .note-legend{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px;font:600 8.8px "Noto Sans KR",sans-serif;color:#eef7f2}',
    '.design-sage_grammar .lg{padding:1.5px 8px;border-radius:999px;font-weight:700;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.14);color:#fff}',
    '.design-sage_grammar .cov-fixes{display:flex;gap:5px;margin-top:8px;align-items:center;flex-wrap:wrap}',
    '.design-sage_grammar .cf-tile{display:inline-flex;gap:4px;align-items:baseline;background:#233b36;color:#fff;padding:2.5px 8px;border-radius:8px}',
    '.design-sage_grammar .cf-tile strong{font-size:9.6px;font-weight:800}',
    '.design-sage_grammar .cf-tile span{font-size:8.2px;color:#cfe6da}',
    '.design-sage_grammar .cf-list{display:contents;list-style:none}',
    '.design-sage_grammar .cf-list li{display:inline-flex;align-items:center;gap:3px;background:#fff;border:1px solid #b9d2c5;border-radius:8px;padding:1.5px 6px}',
    '.design-sage_grammar .cf-body{display:inline-flex;flex-direction:row;align-items:baseline;gap:3px}',
    '.design-sage_grammar .cf-num{width:12px;height:12px;border-radius:50%;background:#c85a48;color:#fff;font:800 7.4px "Noto Sans KR",sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '.design-sage_grammar .cf-label{font-size:8.6px;font-weight:800;color:#233b36}',
    '.design-sage_grammar .cf-sub{font-size:8px;font-weight:600;color:#4f645d}',
    '.design-sage_grammar .note-sections{column-count:2;column-gap:8mm;column-rule:1.2px solid #a7c4b6;padding-top:4px}',
    '.design-sage_grammar .note-section{margin-top:0;margin-bottom:12px;break-inside:auto}',
    '.design-sage_grammar .part-band{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;margin:0 0 5px;break-after:avoid}',
    '.design-sage_grammar .pb-badge{font:800 8.4px "Noto Sans KR",sans-serif;color:#fff;background:#c85a48;padding:2px 7px;border-radius:999px;white-space:nowrap;flex:none;letter-spacing:.2px}',
    '.design-sage_grammar .pb-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:18.5px;font-weight:400;line-height:1.3;color:#c85a48;padding:0 2px;background:linear-gradient(transparent 64%,#f8dcd4 64%)}',
    '.design-sage_grammar .note-section:nth-child(even) .pb-badge{background:#8b5b9e}',
    '.design-sage_grammar .note-section:nth-child(even) .pb-title{color:#8b5b9e;background:linear-gradient(transparent 64%,#e7ddf3 64%)}',
    '.design-sage_grammar .pb-en{display:none}',
    '.design-sage_grammar .blk{margin-top:8px;break-inside:avoid}',
    '.design-sage_grammar .blk-head{display:flex;align-items:center;justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-bottom:3px}',
    '.design-sage_grammar .blk-title{display:inline;font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:13.8px;font-weight:400;color:#233b36;line-height:1.4;background:linear-gradient(transparent 60%,#dbe6f0 60%);padding:0 3px}',
    '.design-sage_grammar .blk-tag{font:700 8.4px "Noto Sans KR",sans-serif;color:#8b5b9e;border:1px solid #d7c6e6;border-radius:999px;padding:0.5px 6px;background:#f5f1fa;white-space:nowrap;margin-left:auto}',
    '.design-sage_grammar .formula-box{border:1px solid #b9d2c5;border-left:4px solid #7da996;background:rgba(238,246,242,.92);border-radius:8px;padding:7px 10px;text-align:left}',
    '.design-sage_grammar .formula-main{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:15px;color:#233b36;line-height:1.42}',
    '.design-sage_grammar .formula-main mark.hl{background:#ffe98a}',
    '.design-sage_grammar .formula-note{font:500 9.4px "Noto Sans KR",sans-serif;color:#4f645d;margin-top:2px;line-height:1.45}',
    '.design-sage_grammar .bl-list{list-style:none;margin:0;padding:0}',
    '.design-sage_grammar .bl-list>li{position:relative;padding-left:13px;font-size:10.8px;line-height:1.55;margin:2.5px 0;color:#233b36}',
    '.design-sage_grammar .bl-list>li::before{content:"·";position:absolute;left:2px;top:-1px;color:#c85a48;font-weight:900;font-size:14px;line-height:1.2}',
    '.design-sage_grammar .bl-sub{padding-left:9px;font-size:10px;color:#4f645d;line-height:1.5;margin-top:1px}',
    '.design-sage_grammar .bl-sub::before{content:"↳ ";color:#c85a48;font-weight:700}',
    '.design-sage_grammar .card-grid{display:grid;gap:6px}',
    '.design-sage_grammar .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-sage_grammar .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-sage_grammar .card-grid.has-arrow{gap:0 14px}',
    '.design-sage_grammar .mini-card{position:relative;background:rgba(255,255,255,.9);border:1px solid #c5d7cd;border-top:3px solid var(--ac);border-radius:8px;padding:6px 8px 6px 9px;overflow:hidden}',
    '.design-sage_grammar .card-grid.has-arrow .mini-card{overflow:visible}',
    '.design-sage_grammar .card-grid.has-arrow .mini-card + .mini-card::after{content:"↔";position:absolute;left:-12px;top:50%;transform:translateY(-50%);color:#c85a48;font:800 10px "Noto Sans KR",sans-serif}',
    '.design-sage_grammar .mc-bar{display:none}',
    '.design-sage_grammar .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:1px}',
    '.design-sage_grammar .mc-title{font-size:9.8px;font-weight:800;color:#2c4a42;line-height:1.35}',
    '.design-sage_grammar .mc-big{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:13.4px;color:#233b36;line-height:1.38;margin:1px 0}',
    '.design-sage_grammar .mc-line{font-size:10px;line-height:1.5;color:#2f453f}',
    '.design-sage_grammar .mc-sub{font-size:9.6px;color:#4f645d;line-height:1.45;margin-top:1px}',
    '.design-sage_grammar .mc-small{font-size:8.8px;color:#6b8079;line-height:1.4;margin-top:1px}',
    '.design-sage_grammar .mc-ex{font:700 9.2px "Noto Sans KR",sans-serif;color:#8b5b9e;margin-top:2px;line-height:1.42}',
    '.design-sage_grammar .mc-warn{font-size:9.4px;font-weight:800;color:#c0392b;margin-top:2px;line-height:1.42}',
    '.design-sage_grammar .blk-foot{margin:4px 0 0;font-size:9.6px;color:#4f645d;line-height:1.48}',
    '.design-sage_grammar .tbl-wrap{border:1px solid #a9c6b8;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.92)}',
    '.design-sage_grammar .ntbl{width:100%;border-collapse:collapse}',
    '.design-sage_grammar .ntbl th{background:#e3efe9;color:#2c4a42;font:800 9.2px "Noto Sans KR",sans-serif;padding:4px 6px;text-align:center;border-bottom:1px solid #a9c6b8}',
    '.design-sage_grammar .ntbl td{padding:4px 6px;text-align:center;font-size:10px;border-top:1px solid #cbdbd3;color:#2f453f}',
    '.design-sage_grammar .ntbl td.td-c0{font-weight:800;color:#233b36}',
    '.design-sage_grammar .blk-lead{margin:0 0 2px;font-size:10.4px;color:#4f645d;line-height:1.5}',
    '.design-sage_grammar .flow-row{display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;margin:5px 0 2px}',
    '.design-sage_grammar .flow-pill{padding:4px 11px;border-radius:999px;font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.4px;border:1px solid var(--tint2);background:var(--tint);color:#233b36}',
    '.design-sage_grammar .flow-arrow{color:#c85a48;font:800 12px "Noto Sans KR",sans-serif}',
    '.design-sage_grammar .tf-row{display:flex;align-items:stretch;gap:5px;margin:3px 0 2px}',
    '.design-sage_grammar .tf-box{flex:1 1 0;min-width:0;border:1px solid #b9d2c5;background:rgba(255,255,255,.9);border-radius:8px;padding:6px 8px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
    '.design-sage_grammar .tf-box.tf-to{background:#eef6f2;border-color:#a9c6b8}',
    '.design-sage_grammar .tf-main{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.6px;color:#233b36;line-height:1.38}',
    '.design-sage_grammar .tf-pill{display:inline-block;font:700 8.8px "Noto Sans KR",sans-serif;background:#ffe98a;color:#5a4708;padding:1.5px 7px;border-radius:999px}',
    '.design-sage_grammar .tf-note{font:800 9px "Noto Sans KR",sans-serif;color:#c0392b}',
    '.design-sage_grammar .tf-arrow{flex:0 0 20px;display:flex;align-items:center;justify-content:center;color:#c85a48;font:800 15px "Noto Sans KR",sans-serif}',
    '.design-sage_grammar .ex-list{display:flex;flex-direction:column;gap:5px}',
    '.design-sage_grammar .ex-box{border:1px solid #c5d7cd;border-left:4px solid #7da996;background:rgba(255,255,255,.92);border-radius:8px;padding:6px 9px}',
    '.design-sage_grammar .ex-main{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.design-sage_grammar .ex-en{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:14px;color:#233b36;line-height:1.35}',
    '.design-sage_grammar .ex-tag{font:700 8.6px "Noto Sans KR",sans-serif;background:#e7ddf3;color:#6d4280;padding:2px 7px;border-radius:999px;white-space:nowrap}',
    '.design-sage_grammar .ex-sub{font:500 9.4px "Noto Sans KR",sans-serif;color:#4f645d;margin-top:1px;line-height:1.45}',
    '.design-sage_grammar .tree-q{display:flex;align-items:center;justify-content:center;gap:5px;width:max-content;max-width:100%;margin:2px auto 6px;background:#233b36;color:#fff;font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.4px;padding:4px 12px 4px 5px;border-radius:999px}',
    '.design-sage_grammar .tq-mark{width:17px;height:17px;border-radius:50%;background:#c85a48;display:flex;align-items:center;justify-content:center;font:800 8.4px "Noto Sans KR",sans-serif;flex:none}',
    '.design-sage_grammar .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.design-sage_grammar .tree-branch{border:1px solid #b9d2c5;border-radius:8px;padding:5px 7px;background:rgba(255,255,255,.9)}',
    '.design-sage_grammar .tree-branch.branch-yes{--ac2:#c85a48;--tint:#fbebe7;--tint2:#eac4bb;--deep:#a3402f}',
    '.design-sage_grammar .tree-branch.branch-no{--ac2:#8b5b9e;--tint:#f1eaf7;--tint2:#d7c6e6;--deep:#6d4280}',
    '.design-sage_grammar .tb-top{display:flex;align-items:center;gap:4px;margin-bottom:2px}',
    '.design-sage_grammar .tb-label{background:var(--ac2);color:#fff;font:800 8px "Noto Sans KR",sans-serif;padding:1.5px 5px;border-radius:999px;flex:none}',
    '.design-sage_grammar .tb-head{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:11.2px;color:#233b36;line-height:1.3}',
    '.design-sage_grammar .tb-item{border-top:1px dashed #c5d7cd;padding-top:3px;margin-top:3px}',
    '.design-sage_grammar .tb-cond{font:700 8.4px "Noto Sans KR",sans-serif;color:#6b8079}',
    '.design-sage_grammar .tb-res{font-size:10.2px;font-weight:800;color:#233b36;line-height:1.35}',
    '.design-sage_grammar .tb-ex{font:600 8.8px "Noto Sans KR",sans-serif;color:#8b5b9e;margin-top:1px}',
    '.design-sage_grammar .check-box{border:1.2px dashed #a9c6b8;border-radius:8px;background:rgba(240,247,244,.82);padding:6px 9px;margin-top:2px}',
    '.design-sage_grammar .check-label{font:800 8.8px "Noto Sans KR",sans-serif;color:#4c8a72;letter-spacing:.4px;margin-bottom:1px}',
    '.design-sage_grammar .check-list{list-style:none}',
    '.design-sage_grammar .check-list li{font-size:10.2px;line-height:1.6;color:#233b36}',
    '.design-sage_grammar .ck-num{margin-right:3px}',
    '.design-sage_grammar .ck-arrow{color:#c85a48;margin:0 3px;font-weight:800}',
    '.design-sage_grammar .blk.blk-callout{background:#fff6e8;border:1px solid #f2d7a6;border-left:4px solid #d99a3a;border-radius:8px;padding:6px 9px;font-size:10.4px;margin-top:8px}',
    '.design-sage_grammar .co-label{font:800 9.6px "Noto Sans KR",sans-serif;color:#a8681a;margin-bottom:1px}',
    '.design-sage_grammar .note-final{margin-top:12px;border-top:2px solid #7da996;padding-top:8px;clear:both}',
    '.design-sage_grammar .final-band{display:flex;align-items:baseline;gap:6px;margin-bottom:5px}',
    '.design-sage_grammar .final-band .pb-badge{background:#233b36}',
    '.design-sage_grammar .final-band .pb-title{font-size:18.5px;color:#233b36;background:linear-gradient(transparent 64%,#cfe6da 64%)}',
    '.design-sage_grammar .final-band .pb-en{display:none}',
    '.design-sage_grammar .note-final .blk{margin-top:7px}',
    '.design-sage_grammar .cheat-table{border:1px solid #a9c6b8;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.94)}',
    '.design-sage_grammar .ct-row{display:grid;grid-template-columns:124px 1fr;border-top:1px solid #cbdbd3}',
    '.design-sage_grammar .ct-row:first-child{border-top:none}',
    '.design-sage_grammar .ct-key{padding:4px 7px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 9.8px "Noto Sans KR",sans-serif;background:#e3efe9;color:#2c4a42;border-right:1px solid #cbdbd3}',
    '.design-sage_grammar .ct-val{padding:4px 9px;display:flex;align-items:center;font-size:10px;line-height:1.45;color:#2f453f}',
    '.design-sage_grammar .ox-box{border:1.2px dashed #e2b0a6;border-radius:8px;background:rgba(255,251,250,.92);padding:6px 10px;margin-top:8px}',
    '.design-sage_grammar .ox-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.4px;color:#233b36;margin-bottom:2px}',
    '.design-sage_grammar .ox-hint{font:500 8.6px "Noto Sans KR",sans-serif;color:#6b8079;margin-left:7px}',
    '.design-sage_grammar .ox-list{list-style:none}',
    '.design-sage_grammar .ox-list li{display:grid;grid-template-columns:13px 19px 1fr 19px;column-gap:4px;align-items:center;padding:2px 0}',
    '.design-sage_grammar .ox-check{width:10.5px;height:10.5px;border:1.4px solid #7d9a8f;border-radius:2.5px;background:#fff}',
    '.design-sage_grammar .ox-num{font:700 8.8px "Noto Sans KR",sans-serif;color:#6b8079;text-align:right}',
    '.design-sage_grammar .ox-stmt{font-size:10px;line-height:1.45;color:#2f453f}',
    '.design-sage_grammar .ox-ex{font:500 8.8px "Noto Sans KR",sans-serif;color:#6b8079;margin-left:4px}',
    '.design-sage_grammar .ox-ans{width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:800 8.4px "Noto Sans KR",sans-serif}',
    '.design-sage_grammar .ox-ans.ans-o{background:#cfeede;color:#1d6b4f}',
    '.design-sage_grammar .ox-ans.ans-x{background:#fbdad3;color:#a3402f}',
    '.design-sage_grammar .fix-box{border:1.2px dashed #a9c6b8;border-radius:8px;padding:6px 10px;margin-top:8px;background:rgba(240,247,244,.8)}',
    '.design-sage_grammar .fix-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12px;color:#233b36}',
    '.design-sage_grammar .fix-note{font:500 8.6px "Noto Sans KR",sans-serif;color:#6b8079;margin-left:6px}',
    '.design-sage_grammar .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}',
    '.design-sage_grammar .fix-list li{display:flex;align-items:flex-start;gap:5px;font-size:9.6px;line-height:1.45;color:#2f453f}',
    '.design-sage_grammar .fx-check{flex:none;width:10px;height:10px;border:1.4px solid #7d9a8f;border-radius:2.5px;margin-top:2.5px;background:#fff}',
    '.design-sage_grammar .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:10px;border-top:1px solid #a9c6b8;padding-top:4px;font:600 8.4px "Noto Sans KR",sans-serif;color:#6b8079}',
    '/* ============ ⑥ CORE POINT — 2단 손필기 ============ */',
    '.sheet.design-core_point{--ink:#111827;--ink-soft:#4b5563;--faint:#6b7280;--hl:#fef08a;--hl-warn:#fee2e2;--hl-ok:#dbeafe;--blue:#2563eb;--blue2:#1d4ed8;--red:#dc2626;--black:#111827;background:#fff;color:#111827;font-family:"Noto Sans KR",sans-serif;font-size:10.8px;line-height:1.52;padding:9mm 10mm 9mm}',
    '.design-core_point .tone-sky{--ac:#2563eb;--ac2:#2563eb;--tint:#eff6ff;--tint2:#bfdbfe;--deep:#1d4ed8}',
    '.design-core_point .tone-mint{--ac:#059669;--ac2:#059669;--tint:#ecfdf5;--tint2:#a7f3d0;--deep:#047857}',
    '.design-core_point .tone-rose{--ac:#dc2626;--ac2:#dc2626;--tint:#fef2f2;--tint2:#fecaca;--deep:#b91c1c}',
    '.design-core_point .tone-lavender{--ac:#7c3aed;--ac2:#7c3aed;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}',
    '.design-core_point .tone-amber{--ac:#d97706;--ac2:#d97706;--tint:#fffbeb;--tint2:#fde68a;--deep:#b45309}',
    '.design-core_point .tone-plain{--ac:#4b5563;--ac2:#4b5563;--tint:#f9fafb;--tint2:#d1d5db;--deep:#374151}',
    '.design-core_point mark.hl{background:#fef08a;color:#111827;border-radius:2px;padding:0 2px}',
    '.design-core_point mark.hl-warn{background:#fee2e2;color:#dc2626}',
    '.design-core_point mark.hl-ok{background:#dbeafe;color:#1d4ed8}',
    '.design-core_point .bdg{border-radius:3px;font-size:7.8px;padding:1px 5px;margin-left:4px;vertical-align:1px;background:#111827}',
    '.design-core_point .bdg[data-badge="수정"]{background:#dc2626}',
    '.design-core_point .bdg[data-badge="추가"]{background:#2563eb}',
    '.design-core_point .note-cover{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;align-items:center;border:1.6px solid #111827;border-radius:0 0 24px 24px / 0 0 18px 18px;padding:7px 11px 9px;margin-bottom:10px}',
    '.design-core_point .note-cover > *:not(.cp-box){grid-column:1}',
    '.design-core_point .cp-box{grid-column:2;grid-row:1 / span 6;align-self:center;border:1.5px solid #111827;border-radius:7px;padding:5px 9px 6px;max-width:78mm;background:#fff}',
    '.design-core_point .cp-label{display:block;font:900 10.4px "Noto Sans KR",sans-serif;letter-spacing:.4px;color:#111827;border-bottom:1.5px solid #111827;padding-bottom:1px;margin-bottom:3px}',
    '.design-core_point .cp-goal{display:block;font-size:9.4px;font-weight:700;color:#1d4ed8;line-height:1.4}',
    '.design-core_point .cov-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
    '.design-core_point .cov-source{font:800 10px "Noto Sans KR",sans-serif;color:#2563eb;letter-spacing:.2px}',
    '.design-core_point .cov-chip{font:700 8.8px "Noto Sans KR",sans-serif;color:#111827;border:1.2px solid #111827;border-radius:999px;padding:0.5px 8px;white-space:nowrap}',
    '.design-core_point .cov-title-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
    '.design-core_point .cov-title-row::before{content:"01";font:900 20px "Noto Sans KR",sans-serif;color:#111827;letter-spacing:-.5px;line-height:1}',
    '.design-core_point .cov-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:25px;font-weight:400;line-height:1.2;color:#111827}',
    '.design-core_point .cov-sub{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:13.4px;color:#4b5563;line-height:1.2}',
    '.design-core_point .cov-tagline{font:700 9.6px "Noto Sans KR",sans-serif;color:#4b5563;line-height:1.45}',
    '.design-core_point .note-legend{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:4px;font:700 8.4px "Noto Sans KR",sans-serif}',
    '.design-core_point .lg-label{color:#4b5563}',
    '.design-core_point .lg{padding:1.5px 8px;border-radius:999px;border:1.2px solid #111827;background:#fff;color:#111827}',
    '.design-core_point .lg-key{background:#fef08a}',
    '.design-core_point .lg-ok{background:#dbeafe;color:#1d4ed8}',
    '.design-core_point .lg-warn{background:#fee2e2;color:#dc2626}',
    '.design-core_point .lg-tip{background:#fff;color:#2563eb}',
    '.design-core_point .cov-fixes{display:flex;gap:5px;margin-top:6px;align-items:center;flex-wrap:wrap}',
    '.design-core_point .cf-tile{display:inline-flex;gap:4px;align-items:baseline;background:#111827;color:#fff;padding:2px 7px;border-radius:4px}',
    '.design-core_point .cf-tile strong{font-size:9px;font-weight:900}',
    '.design-core_point .cf-tile span{font-size:7.8px;color:#fde68a}',
    '.design-core_point .cf-list{display:contents;list-style:none}',
    '.design-core_point .cf-list li{display:inline-flex;align-items:center;gap:3px;border:1.2px solid #111827;border-radius:4px;padding:1px 5px;background:#fff}',
    '.design-core_point .cf-body{display:inline-flex;flex-direction:row;align-items:baseline;gap:3px}',
    '.design-core_point .cf-num{width:11px;height:11px;border-radius:50%;background:#111827;color:#fff;font:800 7px "Noto Sans KR",sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '.design-core_point .cf-label{font-size:8.4px;font-weight:800;color:#111827}',
    '.design-core_point .cf-sub{font-size:7.8px;font-weight:600;color:#4b5563}',
    '.design-core_point .note-section{counter-reset:cpblk;column-count:2;column-gap:6.5mm;column-rule:1px solid #9ca3af;margin-top:11px}',
    '.design-core_point .part-band{column-span:all;display:flex;align-items:center;gap:7px;border-bottom:2.2px solid #111827;padding-bottom:2px;margin-bottom:5px;break-after:avoid}',
    '.design-core_point .pb-badge{background:#111827;color:#fff;font:800 9px "Noto Sans KR",sans-serif;padding:1.5px 6px;border-radius:3px;white-space:nowrap;flex:none;letter-spacing:.2px}',
    '.design-core_point .pb-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:17.5px;font-weight:400;color:#111827;line-height:1.25}',
    '.design-core_point .pb-en{margin-left:auto;font:800 7.4px "Noto Sans KR",sans-serif;letter-spacing:1.2px;color:#2563eb;white-space:nowrap}',
    '.design-core_point .blk{margin-top:7px;break-inside:avoid}',
    '.design-core_point .blk-head{display:flex;align-items:baseline;justify-content:space-between;gap:5px;margin-bottom:2px}',
    '.design-core_point .blk-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.8px;font-weight:400;color:#111827;line-height:1.35}',
    '.design-core_point .blk-title::before{counter-increment:cpblk;content:counter(cpblk) ". ";font-family:"Noto Sans KR",sans-serif;font-weight:900;font-size:10.4px;color:#2563eb;margin-right:1px}',
    '.design-core_point .blk-tag{font:800 8px "Noto Sans KR",sans-serif;color:#2563eb;border:1.2px solid #2563eb;border-radius:3px;padding:0 4px;white-space:nowrap;background:#fff}',
    '.design-core_point .formula-box{border:1.5px solid #111827;border-radius:5px;padding:6px 9px;background:#fff;text-align:center}',
    '.design-core_point .formula-main{font-size:14px;font-weight:900;color:#111827;line-height:1.38}',
    '.design-core_point .formula-main mark.hl{background:#fef08a}',
    '.design-core_point .formula-note{font:700 8.8px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.42}',
    '.design-core_point .bl-list{list-style:none;margin:0;padding:0}',
    '.design-core_point .bl-list>li{position:relative;padding-left:11px;font-size:10.2px;line-height:1.52;margin:2px 0;color:#111827}',
    '.design-core_point .bl-list>li::before{content:"•";position:absolute;left:1px;top:-1px;color:#2563eb;font-weight:900;font-size:12px;line-height:1.3}',
    '.design-core_point .bl-sub{padding-left:8px;font-size:9.4px;color:#4b5563;line-height:1.45;margin-top:1px}',
    '.design-core_point .bl-sub::before{content:"↳ ";color:#2563eb;font-weight:800}',
    '.design-core_point .card-grid{display:grid;gap:5px}',
    '.design-core_point .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-core_point .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-core_point .card-grid.has-arrow{gap:0 13px}',
    '.design-core_point .mini-card{position:relative;background:#fff;border:1.4px solid #111827;border-radius:4px;padding:5px 7px;overflow:hidden}',
    '.design-core_point .card-grid.has-arrow .mini-card{overflow:visible}',
    '.design-core_point .card-grid.has-arrow .mini-card + .mini-card::after{content:"↔";position:absolute;left:-11px;top:50%;transform:translateY(-50%);color:#111827;font:800 10px "Noto Sans KR",sans-serif}',
    '.design-core_point .mc-bar{display:none}',
    '.design-core_point .mc-head{display:flex;align-items:center;flex-wrap:wrap}',
    '.design-core_point .mc-title{font-size:9.4px;font-weight:900;color:#2563eb;line-height:1.35}',
    '.design-core_point .mc-big{font-size:12px;font-weight:900;color:#111827;line-height:1.38}',
    '.design-core_point .mc-line{font-size:9.8px;line-height:1.46;color:#111827}',
    '.design-core_point .mc-sub{font-size:9.2px;color:#1d4ed8;font-weight:700;line-height:1.42;margin-top:1px}',
    '.design-core_point .mc-small{font-size:8.6px;color:#4b5563;line-height:1.4;margin-top:1px}',
    '.design-core_point .mc-ex{font:700 8.8px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.4}',
    '.design-core_point .mc-warn{font-size:9px;font-weight:800;color:#dc2626;margin-top:1px;line-height:1.4}',
    '.design-core_point .blk-foot{margin:3px 0 0;font-size:9.2px;font-weight:700;color:#1d4ed8;line-height:1.44}',
    '.design-core_point .tbl-wrap{border:1.4px solid #111827;border-radius:3px;overflow:hidden}',
    '.design-core_point .ntbl{width:100%;border-collapse:collapse}',
    '.design-core_point .ntbl th{background:#f3f4f6;font:900 8.8px "Noto Sans KR",sans-serif;color:#111827;padding:3px 5px;text-align:center;border-bottom:1.4px solid #111827}',
    '.design-core_point .ntbl td{padding:3px 5px;text-align:center;font-size:9.8px;border-top:1px solid #9ca3af;color:#111827}',
    '.design-core_point .ntbl td.td-c0{font-weight:900}',
    '.design-core_point .blk-lead{margin:0 0 1px;font-size:9.8px;color:#4b5563;line-height:1.45}',
    '.design-core_point .flow-row{display:flex;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap;margin:4px 0 1px}',
    '.design-core_point .flow-pill{padding:3px 9px;border-radius:3px;border:1.4px solid #111827;font-size:10.2px;font-weight:800;background:var(--tint);color:#111827}',
    '.design-core_point .flow-arrow{color:#111827;font:900 12px "Noto Sans KR",sans-serif}',
    '.design-core_point .tf-row{display:flex;align-items:stretch;gap:5px;margin:3px 0 1px}',
    '.design-core_point .tf-box{flex:1 1 0;min-width:0;border:1.4px solid #111827;border-radius:4px;padding:5px 7px;text-align:center;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}',
    '.design-core_point .tf-box.tf-to{background:#eff6ff;border-color:#2563eb}',
    '.design-core_point .tf-main{font-size:11px;font-weight:900;color:#111827;line-height:1.35}',
    '.design-core_point .tf-pill{display:inline-block;font:800 8.4px "Noto Sans KR",sans-serif;background:#fef08a;color:#111827;padding:0.5px 5px;border-radius:2px;border:1px solid #111827}',
    '.design-core_point .tf-note{font:800 8.6px "Noto Sans KR",sans-serif;color:#dc2626}',
    '.design-core_point .tf-arrow{flex:0 0 17px;display:flex;align-items:center;justify-content:center;color:#2563eb;font:900 14px "Noto Sans KR",sans-serif}',
    '.design-core_point .ex-list{display:flex;flex-direction:column;gap:4px}',
    '.design-core_point .ex-box{border:1.4px solid #111827;border-left:4px solid #2563eb;border-radius:4px;padding:4px 7px;background:#fff}',
    '.design-core_point .ex-main{display:flex;justify-content:space-between;align-items:center;gap:6px}',
    '.design-core_point .ex-en{font-size:12px;font-weight:900;color:#111827;line-height:1.35}',
    '.design-core_point .ex-tag{font:800 8.2px "Noto Sans KR",sans-serif;background:#dbeafe;color:#1d4ed8;padding:1px 5px;border-radius:3px;white-space:nowrap}',
    '.design-core_point .ex-sub{font:500 9px "Noto Sans KR",sans-serif;color:#4b5563;margin-top:1px;line-height:1.42}',
    '.design-core_point .tree-q{display:flex;align-items:center;justify-content:center;gap:4px;width:max-content;max-width:100%;margin:2px auto 5px;background:#111827;color:#fff;font-size:10px;font-weight:800;padding:3px 9px 3px 4px;border-radius:4px}',
    '.design-core_point .tq-mark{width:14px;height:14px;border-radius:3px;background:#2563eb;display:flex;align-items:center;justify-content:center;font:900 7.6px "Noto Sans KR",sans-serif;flex:none}',
    '.design-core_point .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:5px}',
    '.design-core_point .tree-branch{border:1.4px solid #111827;border-radius:4px;padding:4px 6px;background:#fff}',
    '.design-core_point .tree-branch.branch-yes{--ac2:#2563eb;--tint:#eff6ff;--tint2:#bfdbfe;--deep:#1d4ed8}',
    '.design-core_point .tree-branch.branch-no{--ac2:#d97706;--tint:#fff7ed;--tint2:#fed7aa;--deep:#b45309}',
    '.design-core_point .tb-top{display:flex;align-items:center;gap:4px;margin-bottom:2px}',
    '.design-core_point .tb-label{background:var(--ac2);color:#fff;font:900 7.6px "Noto Sans KR",sans-serif;padding:1px 5px;border-radius:2.5px;flex:none}',
    '.design-core_point .tb-head{font-size:9.6px;font-weight:900;color:#111827;line-height:1.3}',
    '.design-core_point .tb-item{border-top:1px dashed #9ca3af;padding-top:2px;margin-top:2px}',
    '.design-core_point .tb-cond{font:800 8px "Noto Sans KR",sans-serif;color:#4b5563}',
    '.design-core_point .tb-res{font-size:9.6px;font-weight:900;color:#111827;line-height:1.32}',
    '.design-core_point .tb-ex{font:700 8.4px "Noto Sans KR",sans-serif;color:#1d4ed8}',
    '.design-core_point .check-box{border:1.4px dashed #111827;border-radius:4px;padding:5px 7px;margin-top:2px}',
    '.design-core_point .check-label{font:900 8.4px "Noto Sans KR",sans-serif;color:#2563eb;letter-spacing:.2px;margin-bottom:1px}',
    '.design-core_point .check-list{list-style:none}',
    '.design-core_point .check-list li{font-size:9.6px;line-height:1.52;color:#111827}',
    '.design-core_point .ck-num{margin-right:3px}',
    '.design-core_point .ck-arrow{color:#dc2626;margin:0 3px;font-weight:800}',
    '.design-core_point .blk.blk-callout{border:1.4px solid #111827;border-left:5px solid #dc2626;border-radius:4px;padding:5px 8px;font-size:10px;margin-top:8px;background:#fff}',
    '.design-core_point .co-label{font:900 9.2px "Noto Sans KR",sans-serif;color:#dc2626;margin-bottom:1px}',
    '.design-core_point .note-final{margin-top:12px}',
    '.design-core_point .final-band{display:flex;align-items:center;gap:7px;border-bottom:2.2px solid #111827;padding-bottom:2px;margin-bottom:5px}',
    '.design-core_point .final-band .pb-badge{background:#dc2626;color:#fff}',
    '.design-core_point .final-band .pb-title{font-size:17.5px}',
    '.design-core_point .final-band .pb-en{color:#dc2626}',
    '.design-core_point .note-final .blk{margin-top:6px}',
    '.design-core_point .note-final .blk-title::before{content:none}',
    '.design-core_point .note-final .blk-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:13px}',
    '.design-core_point .cheat-table{border:1.4px solid #111827;border-radius:3px;overflow:hidden}',
    '.design-core_point .ct-row{display:grid;grid-template-columns:118px 1fr;border-top:1px solid #9ca3af}',
    '.design-core_point .ct-row:first-child{border-top:none}',
    '.design-core_point .ct-key{padding:3px 6px;display:flex;align-items:center;justify-content:center;text-align:center;font:900 9.2px "Noto Sans KR",sans-serif;background:#f3f4f6;color:#111827;border-right:1px solid #9ca3af}',
    '.design-core_point .ct-val{padding:3px 8px;display:flex;align-items:center;font-size:9.6px;line-height:1.4;color:#111827}',
    '.design-core_point .ox-box{border:1.4px solid #111827;border-radius:4px;padding:5px 8px;margin-top:7px}',
    '.design-core_point .ox-title{font-size:10.6px;font-weight:900;color:#111827}',
    '.design-core_point .ox-hint{font:600 8.2px "Noto Sans KR",sans-serif;color:#6b7280;margin-left:6px}',
    '.design-core_point .ox-list{list-style:none}',
    '.design-core_point .ox-list li{display:grid;grid-template-columns:12px 18px 1fr 18px;column-gap:4px;align-items:center;padding:1.6px 0}',
    '.design-core_point .ox-check{width:10px;height:10px;border:1.2px solid #111827;border-radius:2px;background:#fff}',
    '.design-core_point .ox-num{font:700 8.4px "Noto Sans KR",sans-serif;color:#4b5563;text-align:right}',
    '.design-core_point .ox-stmt{font-size:9.6px;line-height:1.4;color:#111827}',
    '.design-core_point .ox-ex{font:600 8.4px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-left:4px}',
    '.design-core_point .ox-ans{width:15px;height:15px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 8px "Noto Sans KR",sans-serif}',
    '.design-core_point .ox-ans.ans-o{background:#2563eb;color:#fff}',
    '.design-core_point .ox-ans.ans-x{background:#dc2626;color:#fff}',
    '.design-core_point .fix-box{border:1.4px dashed #111827;border-radius:4px;padding:5px 8px;margin-top:7px}',
    '.design-core_point .fix-title{font-size:10.4px;font-weight:900;color:#111827}',
    '.design-core_point .fix-note{font:600 8.2px "Noto Sans KR",sans-serif;color:#6b7280;margin-left:6px}',
    '.design-core_point .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}',
    '.design-core_point .fix-list li{display:flex;align-items:flex-start;gap:5px;font-size:9.2px;line-height:1.42;color:#111827}',
    '.design-core_point .fx-check{flex:none;width:9.5px;height:9.5px;border:1.2px solid #111827;border-radius:2px;margin-top:2.5px;background:#fff}',
    '.design-core_point .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:10px;border-top:1.5px solid #111827;padding-top:3px;font:700 8.2px "Noto Sans KR",sans-serif;color:#4b5563}',
    '/* ============ ⑦ FLOWCHART — 플로우차트 손필기 ============ */',
    '.sheet.design-flowchart{--ink:#1f2937;--ink-soft:#4b5563;--faint:#6b7280;--hl:#fef08a;--hl-warn:#fce7f3;--hl-ok:#a5f3fc;--line:#1f2937;--anno:#1d4ed8;--red:#dc2626;background:#fff;color:#1f2937;font-family:"Noto Sans KR",sans-serif;font-size:10.6px;line-height:1.5;padding:9mm 10mm 9mm}',
    '.design-flowchart .tone-sky{--ac:#a5f3fc;--ac2:#67e8f9;--tint:#ecfeff;--tint2:#a5f3fc;--deep:#0e7490}',
    '.design-flowchart .tone-mint{--ac:#a7f3d0;--ac2:#6ee7b7;--tint:#ecfdf5;--tint2:#a7f3d0;--deep:#047857}',
    '.design-flowchart .tone-lavender{--ac:#ddd6fe;--ac2:#c4b5fd;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}',
    '.design-flowchart .tone-rose{--ac:#fce7f3;--ac2:#fbcfe8;--tint:#fdf2f8;--tint2:#fce7f3;--deep:#9d174d}',
    '.design-flowchart .tone-amber{--ac:#fcd34d;--ac2:#fbbf24;--tint:#fefce8;--tint2:#fcd34d;--deep:#92400e}',
    '.design-flowchart .tone-plain{--ac:#fed7aa;--ac2:#fdba74;--tint:#fff7ed;--tint2:#fed7aa;--deep:#9a3412}',
    '.design-flowchart mark.hl{background:#fef08a;color:#111827;border-radius:2px;padding:0 2px}',
    '.design-flowchart mark.hl-warn{background:#fce7f3;color:#be123c}',
    '.design-flowchart mark.hl-ok{background:#a5f3fc;color:#0e7490}',
    '.design-flowchart .bdg{border-radius:2px;font-size:7.6px;padding:1px 4px;margin-left:4px;background:#1f2937}',
    '.design-flowchart .bdg[data-badge="수정"]{background:#dc2626}',
    '.design-flowchart .bdg[data-badge="추가"]{background:#1d4ed8}',
    '.design-flowchart .note-cover{margin-bottom:8px}',
    '.design-flowchart .cov-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:2px}',
    '.design-flowchart .cov-source{font:700 9.4px "Noto Sans KR",sans-serif;color:#1d4ed8;letter-spacing:.2px}',
    '.design-flowchart .cov-chip{font:800 8.6px "Noto Sans KR",sans-serif;color:#1f2937;background:#fcd34d;border:1.4px solid #1f2937;padding:1px 8px;border-radius:2px;white-space:nowrap}',
    '.design-flowchart .cov-title-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;border-bottom:2px solid #1f2937;padding-bottom:3px}',
    '.design-flowchart .cov-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:28px;font-weight:400;color:#111827;line-height:1.14}',
    '.design-flowchart .cov-sub{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:15px;color:#1d4ed8;line-height:1.2}',
    '.design-flowchart .cov-tagline{font:600 9.4px "Noto Sans KR",sans-serif;color:#4b5563;margin-top:3px}',
    '.design-flowchart .note-legend{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:5px;font:600 8.4px "Noto Sans KR",sans-serif;color:#4b5563}',
    '.design-flowchart .lg{padding:1.5px 7px;border:1.2px solid #1f2937;border-radius:2px;font-weight:700;color:#1f2937}',
    '.design-flowchart .lg-key{background:#fcd34d}',
    '.design-flowchart .lg-ok{background:#a5f3fc}',
    '.design-flowchart .lg-warn{background:#fce7f3;color:#be123c}',
    '.design-flowchart .lg-tip{background:#ddd6fe}',
    '.design-flowchart .cov-fixes{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;align-items:center}',
    '.design-flowchart .cf-tile{display:inline-flex;gap:4px;align-items:baseline;background:#1f2937;color:#fff;border-radius:2px;padding:2px 7px}',
    '.design-flowchart .cf-tile strong{font-size:8.8px;font-weight:800}',
    '.design-flowchart .cf-tile span{font-size:7.6px;color:#fcd34d}',
    '.design-flowchart .cf-list{display:contents;list-style:none}',
    '.design-flowchart .cf-list li{display:inline-flex;align-items:center;gap:3px;border:1.3px solid #1f2937;border-radius:2px;padding:1px 5px;background:#fef9c3}',
    '.design-flowchart .cf-body{display:inline-flex;flex-direction:row;align-items:baseline;gap:3px}',
    '.design-flowchart .cf-num{width:11px;height:11px;border-radius:50%;background:#1f2937;color:#fff;font:800 6.8px "Noto Sans KR",sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '.design-flowchart .cf-label{font-size:8.2px;font-weight:800;color:#111827}',
    '.design-flowchart .cf-sub{font-size:7.6px;font-weight:600;color:#4b5563}',
    '.design-flowchart .note-sections{counter-reset:fsec}',
    '.design-flowchart .note-section{counter-increment:fsec;margin-top:11px}',
    '.design-flowchart .part-band{display:flex;align-items:center;gap:7px;border-bottom:1.5px solid #1f2937;padding-bottom:2px;margin-bottom:5px}',
    '.design-flowchart .pb-badge{background:#1f2937;color:#fcd34d;font:800 8.8px "Noto Sans KR",sans-serif;padding:1.5px 6px;border-radius:2px;white-space:nowrap;flex:none;letter-spacing:.2px}',
    '.design-flowchart .pb-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:18px;font-weight:400;color:#111827;line-height:1.25}',
    '.design-flowchart .pb-title::before{content:"1." counter(fsec) "  ";font-family:"Noto Sans KR",sans-serif;font-weight:900;font-size:12px;color:#1d4ed8;letter-spacing:-.2px}',
    '.design-flowchart .pb-en{margin-left:auto;font:700 7.4px "Noto Sans KR",sans-serif;letter-spacing:1.4px;color:#6b7280;white-space:nowrap}',
    '.design-flowchart .blk{margin-top:8px;break-inside:avoid}',
    '.design-flowchart .blk-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px}',
    '.design-flowchart .blk-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:13.2px;font-weight:400;color:#111827;line-height:1.35}',
    '.design-flowchart .blk-tag{font:800 8.2px "Noto Sans KR",sans-serif;color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:2px;padding:0.5px 5px;white-space:nowrap}',
    '.design-flowchart .formula-box{border:1.5px solid #1f2937;border-bottom:2.5px solid #dc2626;border-radius:2px;padding:7px 10px;background:#fff;text-align:center}',
    '.design-flowchart .formula-main{font-size:14px;font-weight:800;color:#111827;line-height:1.38}',
    '.design-flowchart .formula-main mark.hl{background:#fef08a}',
    '.design-flowchart .formula-note{font:700 8.8px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.42}',
    '.design-flowchart .bl-list{list-style:none;margin:0;padding:0}',
    '.design-flowchart .bl-list>li{position:relative;padding-left:11px;font-size:10px;line-height:1.5;margin:2px 0;color:#1f2937}',
    '.design-flowchart .bl-list>li::before{content:"▸";position:absolute;left:0;top:0;color:#1f2937;font-size:9px}',
    '.design-flowchart .bl-sub{padding-left:8px;font-size:9.2px;color:#1d4ed8;font-weight:600;line-height:1.42;margin-top:1px}',
    '.design-flowchart .bl-sub::before{content:"↳ ";color:#1d4ed8}',
    '.design-flowchart .card-grid{display:grid;gap:6px}',
    '.design-flowchart .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-flowchart .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-flowchart .card-grid.has-arrow{gap:0 16px}',
    '.design-flowchart .mini-card{position:relative;background:var(--ac);border:1.5px solid #1f2937;border-radius:2px;padding:5px 7px;overflow:hidden}',
    '.design-flowchart .card-grid.has-arrow .mini-card{overflow:visible}',
    '.design-flowchart .card-grid.has-arrow .mini-card + .mini-card::after{content:"→";position:absolute;left:-13px;top:50%;transform:translateY(-50%);color:#1f2937;font:800 12px "Noto Sans KR",sans-serif}',
    '.design-flowchart .mc-bar{display:none}',
    '.design-flowchart .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:1px}',
    '.design-flowchart .mc-title{font-size:9.2px;font-weight:800;color:#111827;line-height:1.32;background:rgba(255,255,255,.62);padding:0 3px;border-radius:2px}',
    '.design-flowchart .mc-big{font-size:11.8px;font-weight:800;color:#111827;line-height:1.34}',
    '.design-flowchart .mc-only .mc-big{text-align:center}',
    '.design-flowchart .mc-line{font-size:9.6px;line-height:1.45;color:#111827}',
    '.design-flowchart .mc-sub{font-size:9px;color:#1e3a8a;font-weight:700;line-height:1.4;margin-top:1px}',
    '.design-flowchart .mc-small{font-size:8.4px;color:#374151;line-height:1.38;margin-top:1px}',
    '.design-flowchart .mc-ex{font:700 8.6px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-top:2px;line-height:1.38}',
    '.design-flowchart .mc-warn{font-size:8.8px;font-weight:800;color:#dc2626;margin-top:1px;line-height:1.38}',
    '.design-flowchart .blk-foot{margin:3px 0 0;font-size:9.2px;color:#1d4ed8;font-weight:600;line-height:1.44}',
    '.design-flowchart .tbl-wrap{border:1.5px solid #1f2937;border-radius:2px;overflow:hidden}',
    '.design-flowchart .ntbl{width:100%;border-collapse:collapse}',
    '.design-flowchart .ntbl th{background:#fcd34d;color:#111827;font:800 8.6px "Noto Sans KR",sans-serif;padding:3px 5px;text-align:center;border-bottom:1.5px solid #1f2937}',
    '.design-flowchart .ntbl td{padding:3px 5px;text-align:center;font-size:9.4px;border-top:1px solid #1f2937;color:#1f2937}',
    '.design-flowchart .ntbl td.td-c0{font-weight:800}',
    '.design-flowchart .blk-lead{margin:0 0 1px;font-size:9.6px;color:#1d4ed8;font-weight:600;line-height:1.45}',
    '.design-flowchart .flow-row{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;margin:4px 0 1px}',
    '.design-flowchart .flow-pill{padding:3px 9px;border-radius:2px;border:1.5px solid #1f2937;background:var(--ac);font-size:10px;font-weight:800;color:#111827}',
    '.design-flowchart .flow-arrow{color:#1f2937;font:900 12px "Noto Sans KR",sans-serif;padding:0 3px}',
    '.design-flowchart .tf-row{display:flex;align-items:stretch;margin:3px 0 1px}',
    '.design-flowchart .tf-box{flex:1 1 0;min-width:0;border:1.5px solid #1f2937;border-radius:2px;padding:5px 7px;text-align:center;background:#fed7aa;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}',
    '.design-flowchart .tf-box.tf-to{background:#a5f3fc}',
    '.design-flowchart .tf-main{font-size:10.8px;font-weight:800;color:#111827;line-height:1.34}',
    '.design-flowchart .tf-pill{display:inline-block;font:800 8.2px "Noto Sans KR",sans-serif;background:#fcd34d;border:1px solid #1f2937;color:#111827;padding:0 5px;border-radius:2px}',
    '.design-flowchart .tf-note{font:800 8.4px "Noto Sans KR",sans-serif;color:#dc2626}',
    '.design-flowchart .tf-arrow{flex:0 0 20px;display:flex;align-items:center;justify-content:center;color:#1f2937;font:900 14px "Noto Sans KR",sans-serif}',
    '.design-flowchart .ex-list{display:flex;flex-direction:column;gap:4px}',
    '.design-flowchart .ex-box{background:var(--ac);border:1.5px solid #1f2937;border-radius:2px;padding:4px 7px}',
    '.design-flowchart .ex-main{display:flex;justify-content:space-between;align-items:center;gap:6px}',
    '.design-flowchart .ex-en{font-size:11.8px;font-weight:800;color:#111827;line-height:1.34}',
    '.design-flowchart .ex-tag{font:800 8px "Noto Sans KR",sans-serif;background:#fff;border:1.2px solid #1f2937;padding:0 5px;border-radius:2px;white-space:nowrap}',
    '.design-flowchart .ex-sub{font:600 8.8px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-top:1px;line-height:1.4}',
    '.design-flowchart .tree-q{display:flex;align-items:center;justify-content:center;gap:4px;width:max-content;max-width:100%;margin:2px auto 6px;background:#fcd34d;border:1.5px solid #1f2937;color:#111827;font-size:10px;font-weight:800;padding:3px 10px 3px 4px;border-radius:2px}',
    '.design-flowchart .tq-mark{width:14px;height:14px;border-radius:2px;background:#1f2937;color:#fcd34d;display:flex;align-items:center;justify-content:center;font:900 7.6px "Noto Sans KR",sans-serif;flex:none}',
    '.design-flowchart .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.design-flowchart .tree-branch{border:1.5px solid #1f2937;border-radius:2px;padding:4px 6px;background:var(--tint2)}',
    '.design-flowchart .tree-branch.branch-yes{--ac2:#a5f3fc;--tint:#ecfeff;--tint2:#a5f3fc;--deep:#0e7490}',
    '.design-flowchart .tree-branch.branch-no{--ac2:#ddd6fe;--tint:#f5f3ff;--tint2:#ddd6fe;--deep:#5b21b6}',
    '.design-flowchart .tb-top{display:flex;align-items:center;gap:4px;margin-bottom:2px}',
    '.design-flowchart .tb-label{background:#1f2937;color:#fff;font:800 7.6px "Noto Sans KR",sans-serif;padding:1px 5px;border-radius:2px;flex:none}',
    '.design-flowchart .tb-head{font-size:9.6px;font-weight:800;color:#111827;line-height:1.3}',
    '.design-flowchart .tb-item{border:1.2px solid #1f2937;background:#fff;padding:2px 5px;margin-top:3px;border-radius:2px}',
    '.design-flowchart .tb-cond{font:800 8px "Noto Sans KR",sans-serif;color:#1d4ed8}',
    '.design-flowchart .tb-res{font-size:9.4px;font-weight:800;color:#111827;line-height:1.3}',
    '.design-flowchart .tb-ex{font:600 8.2px "Noto Sans KR",sans-serif;color:#4b5563}',
    '.design-flowchart .check-box{border:1.5px solid #1f2937;border-radius:2px;padding:4px 7px;margin-top:2px;background:#fef9c3}',
    '.design-flowchart .check-label{font:800 8.4px "Noto Sans KR",sans-serif;color:#1f2937;letter-spacing:.2px;margin-bottom:1px}',
    '.design-flowchart .check-list{list-style:none}',
    '.design-flowchart .check-list li{font-size:9.4px;line-height:1.48;color:#111827}',
    '.design-flowchart .ck-num{margin-right:3px}',
    '.design-flowchart .ck-arrow{color:#dc2626;margin:0 3px;font-weight:800}',
    '.design-flowchart .blk.blk-callout{border:1.5px solid #1f2937;border-radius:2px;padding:5px 8px;font-size:9.8px;margin-top:8px;background:#fcd34d;border-top:1.5px solid #1f2937}',
    '.design-flowchart .co-label{font:800 9px "Noto Sans KR",sans-serif;color:#111827;margin-bottom:1px}',
    '.design-flowchart .note-final{margin-top:12px}',
    '.design-flowchart .final-band{display:flex;align-items:center;gap:7px;border-bottom:2px solid #1f2937;padding-bottom:2px;margin-bottom:5px}',
    '.design-flowchart .final-band .pb-badge{background:#dc2626;color:#fff}',
    '.design-flowchart .final-band .pb-title::before{content:none}',
    '.design-flowchart .final-band .pb-title{font-size:18px}',
    '.design-flowchart .note-final .blk{margin-top:6px}',
    '.design-flowchart .cheat-table{border:1.5px solid #1f2937;border-radius:2px;overflow:hidden}',
    '.design-flowchart .ct-row{display:grid;grid-template-columns:118px 1fr;border-top:1px solid #1f2937}',
    '.design-flowchart .ct-row:first-child{border-top:none}',
    '.design-flowchart .ct-key{padding:3px 6px;display:flex;align-items:center;justify-content:center;text-align:center;font:800 9px "Noto Sans KR",sans-serif;background:#fef08a;color:#111827;border-right:1px solid #1f2937}',
    '.design-flowchart .ct-val{padding:3px 8px;display:flex;align-items:center;font-size:9.4px;line-height:1.4;color:#1f2937}',
    '.design-flowchart .ox-box{border:1.5px solid #1f2937;border-radius:2px;padding:5px 8px;margin-top:7px;background:#fff}',
    '.design-flowchart .ox-title{font-size:10.4px;font-weight:800;color:#111827}',
    '.design-flowchart .ox-hint{font:600 8px "Noto Sans KR",sans-serif;color:#6b7280;margin-left:6px}',
    '.design-flowchart .ox-list{list-style:none}',
    '.design-flowchart .ox-list li{display:grid;grid-template-columns:11px 17px 1fr 17px;column-gap:4px;align-items:center;padding:1.5px 0}',
    '.design-flowchart .ox-check{width:9.5px;height:9.5px;border:1.3px solid #1f2937;border-radius:2px;background:#fff}',
    '.design-flowchart .ox-num{font:700 8.2px "Noto Sans KR",sans-serif;color:#4b5563;text-align:right}',
    '.design-flowchart .ox-stmt{font-size:9.4px;line-height:1.4;color:#111827}',
    '.design-flowchart .ox-ex{font:600 8.2px "Noto Sans KR",sans-serif;color:#1d4ed8;margin-left:4px}',
    '.design-flowchart .ox-ans{width:14px;height:14px;border-radius:2px;display:flex;align-items:center;justify-content:center;font:800 8px "Noto Sans KR",sans-serif}',
    '.design-flowchart .ox-ans.ans-o{background:#a5f3fc;color:#0e7490;border:1px solid #1f2937}',
    '.design-flowchart .ox-ans.ans-x{background:#fce7f3;color:#be123c;border:1px solid #1f2937}',
    '.design-flowchart .fix-box{border:1.5px dashed #1f2937;border-radius:2px;padding:5px 8px;margin-top:7px}',
    '.design-flowchart .fix-title{font-size:10.2px;font-weight:800;color:#111827}',
    '.design-flowchart .fix-note{font:600 8px "Noto Sans KR",sans-serif;color:#6b7280;margin-left:6px}',
    '.design-flowchart .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}',
    '.design-flowchart .fix-list li{display:flex;align-items:flex-start;gap:5px;font-size:9px;line-height:1.42;color:#111827}',
    '.design-flowchart .fx-check{flex:none;width:9.5px;height:9.5px;border:1.3px solid #1f2937;border-radius:2px;margin-top:2.5px;background:#fff}',
    '.design-flowchart .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:10px;border-top:1.5px solid #1f2937;padding-top:3px;font:700 8.2px "Noto Sans KR",sans-serif;color:#4b5563}',

    '/* ============ ⑧ CORNELL — 코넬 복습 노트 (큐 · 필기 · 요약) ============ */',
    '.sheet.design-cornell{--ink:#24324a;--ink-soft:#5c6d86;--faint:#8a99ad;--hl:#ffe680;--hl-warn:#ffd0d8;--hl-ok:#c4ecd4;--cn-blue:#2f5d9e;--cn-blue2:#3f74bd;--cn-cue:#f3f7ff;--cn-line:#cfdcee;--cn-red:#d96b6b;--cn-deep:#1f3f72;background-color:#fff;background-image:radial-gradient(rgba(88,124,174,.15) 1px,transparent 1.1px);background-size:14px 14px;color:#24324a;font-family:"Noto Sans KR",sans-serif;font-size:10.6px;line-height:1.52;padding:9mm 10mm 9mm}',
    '.design-cornell .tone-sky{--ac:#3f86bb;--ac2:#4e8fbf;--tint:#eaf4fc;--tint2:#c2ddf2;--deep:#2c6b9c}',
    '.design-cornell .tone-mint{--ac:#2f9066;--ac2:#3f9a6e;--tint:#e4f5ec;--tint2:#b9e2cd;--deep:#1f6e4b}',
    '.design-cornell .tone-rose{--ac:#c05a70;--ac2:#c96b7c;--tint:#fce8ec;--tint2:#f3c1cb;--deep:#9c3a50}',
    '.design-cornell .tone-lavender{--ac:#6a55a8;--ac2:#7763b0;--tint:#eeeaf9;--tint2:#d0c5ec;--deep:#53418c}',
    '.design-cornell .tone-amber{--ac:#b98522;--ac2:#c8952f;--tint:#fff4d6;--tint2:#f2d998;--deep:#8a6112}',
    '.design-cornell .tone-plain{--ac:#8ea2ba;--ac2:#9fb3c9;--tint:#f4f7fb;--tint2:#d3deeb;--deep:#56677d}',
    '.design-cornell mark.hl{background:var(--hl);color:#24324a;border-radius:2px;padding:0 2px}',
    '.design-cornell mark.hl-warn{background:var(--hl-warn);color:#a33548}',
    '.design-cornell mark.hl-ok{background:var(--hl-ok);color:#1d6b4f}',
    '.design-cornell .bdg{border-radius:4px;font-size:7.8px;padding:1px 5px;margin-left:4px;background:#7c8ca3}',
    '.design-cornell .bdg[data-badge="수정"]{background:#d0697d}',
    '.design-cornell .bdg[data-badge="추가"]{background:#3f9a6e}',
    '.design-cornell .bdg[data-badge="예외"],.design-cornell .bdg[data-badge="함정"]{background:#c8952f}',
    /* 상단 헤더 바 — 과목·단원·날짜 + 우측 복습 체크 3칸 */
    '.design-cornell .cn-head{background:#fff;border:1.6px solid #b9cbe4;border-top:5px solid #2f5d9e;border-radius:9px;overflow:hidden}',
    '.design-cornell .cn-head-grid{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:stretch}',
    '.design-cornell .cn-head-main{padding:8px 12px 7px;min-width:0}',
    '.design-cornell .cn-head-meta{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;margin-bottom:2px}',
    '.design-cornell .cn-chip{font:600 8.8px "Noto Sans KR",sans-serif;color:#3b5478;line-height:1.45}',
    '.design-cornell .cn-chip b{display:inline-block;background:#2f5d9e;color:#fff;font:800 7.2px "Noto Sans KR",sans-serif;letter-spacing:.6px;padding:1.5px 5px;border-radius:3px;margin-right:4px;vertical-align:1px}',
    '.design-cornell .cn-title-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
    '.design-cornell .cov-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:29px;font-weight:400;color:#1f3f72;line-height:1.14;letter-spacing:-.2px}',
    '.design-cornell .cov-sub{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:16px;color:#d96b6b;line-height:1.2}',
    '.design-cornell .cn-head-sub{display:flex;align-items:center;flex-wrap:wrap;gap:3px 10px;margin-top:3px;font:600 8.8px "Noto Sans KR",sans-serif;color:#5c6d86}',
    '.design-cornell .cn-grade{background:#eaf2ff;border:1px solid #b9cbe4;color:#2f5d9e;border-radius:999px;padding:1px 8px;font-weight:700}',
    '.design-cornell .cn-date{display:inline-flex;align-items:center;gap:5px;color:#5c6d86;font-weight:700}',
    '.design-cornell .cn-date i{display:inline-block;width:72px;height:11px;border-bottom:1.3px solid #8ea4c4}',
    '.design-cornell .cn-source{color:#7c8ba1;font-weight:500}',
    '.design-cornell .cn-tagline{margin-top:3px;font:500 9px "Noto Sans KR",sans-serif;color:#5c6d86}',
    '.design-cornell .cn-review{border-left:1.6px solid #b9cbe4;background:#eef5ff;padding:8px 11px;display:flex;flex-direction:column;justify-content:center;gap:5px;min-width:212px}',
    '.design-cornell .cn-review-head{font:800 8px "Noto Sans KR",sans-serif;letter-spacing:1.1px;color:#2f5d9e}',
    '.design-cornell .cn-review-head span{letter-spacing:0;margin-left:4px;color:#5c6d86;font-weight:700}',
    '.design-cornell .cn-review-boxes{display:flex;gap:5px}',
    '.design-cornell .cn-rv{display:flex;align-items:center;gap:4px;background:#fff;border:1.4px solid #b4c7e2;border-radius:5px;padding:5px 6px;flex:1 1 0;white-space:nowrap;font:700 8.8px "Noto Sans KR",sans-serif;color:#24324a}',
    '.design-cornell .cn-rv-box{display:inline-block;width:11px;height:11px;border:1.6px solid #2f5d9e;border-radius:2px;background:#fff;flex:none}',
    '.design-cornell .cn-rv-lbl{line-height:1}',
    '.design-cornell .cn-review-note{font:500 7.8px "Noto Sans KR",sans-serif;color:#6a7c96}',
    '.design-cornell .cn-head-foot{border-top:1.2px solid #d5e0ef;padding:5px 12px 6px;display:flex;align-items:center;gap:5px 12px;flex-wrap:wrap;background:#fbfdff}',
    '.design-cornell .note-legend{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font:600 8.2px "Noto Sans KR",sans-serif;color:#5c6d86}',
    '.design-cornell .lg-label{color:#7c8ba1;margin-right:2px}',
    '.design-cornell .lg{padding:1.5px 7px;border-radius:999px;font-weight:700;color:#3b4a62}',
    '.design-cornell .lg-key{background:#ffe680}.design-cornell .lg-ok{background:#c4ecd4}.design-cornell .lg-warn{background:#ffd0d8}.design-cornell .lg-tip{background:#ddd6f5}',
    '.design-cornell .cov-fixes{display:flex;align-items:center;gap:4px;flex-wrap:wrap;flex:1;min-width:0}',
    '.design-cornell .cf-tile{display:inline-flex;align-items:baseline;gap:4px;background:#1f3f72;color:#fff;border-radius:5px;padding:2.5px 7px;white-space:nowrap}',
    '.design-cornell .cf-tile strong{font-size:8.6px;font-weight:800}',
    '.design-cornell .cf-tile span{font-size:7.6px;color:#cfe0f5}',
    '.design-cornell .cf-list{display:contents;list-style:none}',
    '.design-cornell .cf-list li{display:inline-flex;align-items:center;gap:3px;border:1.2px solid #c9d6ea;border-radius:5px;padding:1.5px 5px;background:#fff}',
    '.design-cornell .cf-body{display:inline-flex;flex-direction:row;align-items:baseline;gap:3px}',
    '.design-cornell .cf-num{width:12px;height:12px;border-radius:50%;background:#d96b6b;color:#fff;font:800 7.2px "Noto Sans KR",sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '.design-cornell .cf-label{font-size:8.4px;font-weight:800;color:#24324a}',
    '.design-cornell .cf-sub{font-size:7.6px;font-weight:600;color:#6a7c96}',
    /* 3단 구조 — 좌측 큐(26.5%) / 우측 필기(73.5%) + 붉은 세로 구분선 */
    '.design-cornell .note-sections{margin-top:9px;border:1.4px solid #c3d3ea;border-radius:8px;overflow:hidden;background:#fff}',
    '.design-cornell .note-section{margin:0}',
    '.design-cornell .cn-part,.design-cornell .cn-row{display:grid;grid-template-columns:26.5% minmax(0,1fr);align-items:stretch}',
    '.design-cornell .cn-row{border-top:1px solid #dbe5f2}',
    '.design-cornell .cn-part{border-top:1.6px solid #c3d3ea}',
    '.design-cornell .note-section:first-child .cn-part{border-top:none}',
    '.design-cornell .cn-cue{background:#f3f7ff;border-right:3px double #d96b6b;padding:5px 9px 5px 10px;min-width:0}',
    '.design-cornell .cn-note{padding:5px 10px 5px 11px;min-width:0}',
    '.design-cornell .cn-part-cue{display:flex;align-items:center}',
    '.design-cornell .cn-part-badge{display:inline-block;background:var(--ac2);color:#fff;font:800 8.4px "Noto Sans KR",sans-serif;letter-spacing:.5px;padding:2.5px 7px;border-radius:5px;white-space:nowrap}',
    '.design-cornell .cn-part-note{background:var(--tint);display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;padding:5px 11px}',
    '.design-cornell .pb-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:16.5px;font-weight:400;color:#1f3f72;line-height:1.3}',
    '.design-cornell .pb-en{margin-left:auto;font:700 7.2px "Noto Sans KR",sans-serif;letter-spacing:1.4px;color:#6a7c96;white-space:nowrap}',
    '.design-cornell .cn-cue-top{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:2px}',
    '.design-cornell .cn-cue-no{font:800 7.2px "Noto Sans KR",sans-serif;letter-spacing:.7px;color:var(--ac)}',
    '.design-cornell .cn-cue .bdg{margin-left:0}',
    '.design-cornell .cn-cue-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.2px;font-weight:400;line-height:1.38;color:#1f3f72;word-break:keep-all}',
    '.design-cornell .cn-cue-typeonly{color:#2f5d9e}',
    '.design-cornell .cn-cue-tag{display:inline-block;margin-top:3px;font:700 7.6px "Noto Sans KR",sans-serif;color:#2f5d9e;background:#e5efff;border:1px solid #c3d6f0;border-radius:999px;padding:1px 6px;line-height:1.35}',
    '.design-cornell .cn-cue-gist{margin-top:4px;padding-top:3px;border-top:1px dashed #b7c8e2;font:700 9px "Noto Sans KR",sans-serif;color:#24324a;line-height:1.42}',
    '.design-cornell .cn-cue-gist mark.hl{background:#ffe680}',
    '.design-cornell .cn-cue-q{color:#9c3a50}',
    '.design-cornell .cn-cue-sub{margin-top:3px;font:600 7.8px "Noto Sans KR",sans-serif;color:#6a7c96;line-height:1.4}',
    /* 우측 필기 열 내부 블록 (renderBlock 공통 마크업) */
    '.design-cornell .cn-body>.blk{margin-top:0}',
    '.design-cornell .formula-box{background:linear-gradient(90deg,var(--tint),#fbfdff);border:1.2px solid var(--tint2);border-left:4px solid var(--ac2);border-radius:7px;padding:6px 10px;text-align:left}',
    '.design-cornell .formula-main{font-size:13.2px;font-weight:800;color:#1f3f72;line-height:1.4}',
    '.design-cornell .formula-note{font:600 8.8px "Noto Sans KR",sans-serif;color:#5c6d86;margin-top:2px;line-height:1.44}',
    '.design-cornell .bl-list{list-style:none;margin:0;padding:0}',
    '.design-cornell .bl-list>li{position:relative;padding-left:12px;font-size:10.2px;line-height:1.52;margin:2px 0;color:#24324a}',
    '.design-cornell .bl-list>li::before{content:"•";position:absolute;left:1px;top:0;color:var(--ac2);font-weight:900}',
    '.design-cornell .bl-sub{padding-left:8px;font-size:9.4px;color:#5c6d86;line-height:1.45;margin-top:1px}',
    '.design-cornell .bl-sub::before{content:"↳ ";color:#d96b6b;font-weight:700}',
    '.design-cornell .card-grid{display:grid;gap:6px}',
    '.design-cornell .card-grid.cols-2{grid-template-columns:1fr 1fr}',
    '.design-cornell .card-grid.cols-3{grid-template-columns:repeat(3,1fr)}',
    '.design-cornell .card-grid.has-arrow{gap:0 16px}',
    '.design-cornell .mini-card{position:relative;background:var(--tint);border:1.2px solid var(--tint2);border-left:4px solid var(--ac2);border-radius:7px;padding:5px 7px 5px 8px;overflow:hidden}',
    '.design-cornell .card-grid.has-arrow .mini-card{overflow:visible}',
    '.design-cornell .card-grid.has-arrow .mini-card + .mini-card::after{content:"↔";position:absolute;left:-13px;top:50%;transform:translateY(-50%);color:#d96b6b;font:800 11px "Noto Sans KR",sans-serif}',
    '.design-cornell .mc-bar{display:none}',
    '.design-cornell .mc-head{display:flex;align-items:center;flex-wrap:wrap;margin-bottom:1px}',
    '.design-cornell .mc-title{font-size:9.4px;font-weight:800;color:#2f4a72;line-height:1.35}',
    '.design-cornell .mc-big{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:12.6px;color:#1f3f72;line-height:1.38;margin:1px 0}',
    '.design-cornell .mc-only .mc-big{text-align:center}',
    '.design-cornell .mc-line{font-size:9.6px;line-height:1.48;color:#24324a}',
    '.design-cornell .mc-sub{font-size:9.2px;color:#5c6d86;line-height:1.42;margin-top:1px}',
    '.design-cornell .mc-small{font-size:8.6px;color:#7c8ba1;line-height:1.4;margin-top:1px}',
    '.design-cornell .mc-ex{font:700 8.8px "Noto Sans KR",sans-serif;color:#2f5d9e;margin-top:2px;line-height:1.42}',
    '.design-cornell .mc-warn{font-size:9px;font-weight:800;color:#c0392b;margin-top:1px;line-height:1.42}',
    '.design-cornell .blk-foot{margin:3px 0 0;font-size:9px;color:#5c6d86;line-height:1.45}',
    '.design-cornell .tbl-wrap{border:1.2px solid #b9cbe4;border-radius:6px;overflow:hidden}',
    '.design-cornell .ntbl{width:100%;border-collapse:collapse}',
    '.design-cornell .ntbl th{background:#e5efff;color:#2f4a72;font:800 8.8px "Noto Sans KR",sans-serif;padding:3.5px 6px;text-align:center;border-bottom:1.2px solid #b9cbe4}',
    '.design-cornell .ntbl td{padding:3.5px 6px;text-align:center;font-size:9.4px;border-top:1px solid #d5e0ef;color:#24324a}',
    '.design-cornell .ntbl td.td-c0{font-weight:800}',
    '.design-cornell .blk-lead{margin:0 0 2px;font-size:9.8px;color:#5c6d86;line-height:1.48}',
    '.design-cornell .flow-row{display:flex;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap;margin:4px 0 1px}',
    '.design-cornell .flow-pill{padding:3px 10px;border-radius:999px;font-size:10px;font-weight:700;border:1.2px solid var(--tint2);background:var(--tint);color:#1f3f72}',
    '.design-cornell .flow-arrow{color:#d96b6b;font:800 12px "Noto Sans KR",sans-serif}',
    '.design-cornell .tf-row{display:flex;align-items:stretch;gap:5px;margin:2px 0 1px}',
    '.design-cornell .tf-box{flex:1 1 0;min-width:0;border:1.2px solid #c9d6ea;background:#f8fbff;border-radius:7px;padding:5px 7px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
    '.design-cornell .tf-box.tf-to{background:var(--tint);border-color:var(--tint2)}',
    '.design-cornell .tf-main{font-size:11px;font-weight:800;color:#1f3f72;line-height:1.36}',
    '.design-cornell .tf-pill{display:inline-block;font:800 8px "Noto Sans KR",sans-serif;background:#ffe680;color:#5a4708;padding:1px 6px;border-radius:4px}',
    '.design-cornell .tf-note{font:800 8.4px "Noto Sans KR",sans-serif;color:#c0392b}',
    '.design-cornell .tf-arrow{flex:0 0 20px;display:flex;align-items:center;justify-content:center;color:#d96b6b;font:800 14px "Noto Sans KR",sans-serif}',
    '.design-cornell .ex-list{display:flex;flex-direction:column;gap:4px}',
    '.design-cornell .ex-box{background:var(--tint);border:1.2px solid var(--tint2);border-radius:7px;padding:5px 8px}',
    '.design-cornell .ex-main{display:flex;justify-content:space-between;align-items:center;gap:6px}',
    '.design-cornell .ex-en{font-size:12px;font-weight:800;color:#1f3f72;line-height:1.36}',
    '.design-cornell .ex-tag{font:800 8px "Noto Sans KR",sans-serif;background:#fff;border:1px solid #b9cbe4;color:#2f5d9e;padding:0.5px 5px;border-radius:4px;white-space:nowrap}',
    '.design-cornell .ex-sub{font:600 8.8px "Noto Sans KR",sans-serif;color:#5c6d86;margin-top:1px;line-height:1.42}',
    '.design-cornell .tree-q{display:flex;align-items:center;justify-content:center;gap:4px;width:max-content;max-width:100%;margin:2px auto 6px;background:#1f3f72;color:#fff;font-size:10px;font-weight:800;padding:3px 10px 3px 4px;border-radius:999px}',
    '.design-cornell .tq-mark{width:15px;height:15px;border-radius:50%;background:#d96b6b;display:flex;align-items:center;justify-content:center;font:900 7.6px "Noto Sans KR",sans-serif;flex:none}',
    '.design-cornell .tree-branches{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.design-cornell .tree-branch{border:1.2px solid #c9d6ea;border-radius:7px;padding:5px 7px;background:#f8fbff}',
    '.design-cornell .tree-branch.branch-yes{--ac2:#3f9a6e;--tint:#e4f5ec;--tint2:#b9e2cd;--deep:#1f6e4b}',
    '.design-cornell .tree-branch.branch-no{--ac2:#c05a70;--tint:#fce8ec;--tint2:#f3c1cb;--deep:#9c3a50}',
    '.design-cornell .tb-top{display:flex;align-items:center;gap:4px;margin-bottom:2px}',
    '.design-cornell .tb-label{background:var(--ac2);color:#fff;font:800 7.6px "Noto Sans KR",sans-serif;padding:1px 5px;border-radius:4px;flex:none}',
    '.design-cornell .tb-head{font-size:9.4px;font-weight:800;color:#1f3f72;line-height:1.3}',
    '.design-cornell .tb-item{border-top:1px dashed #c9d6ea;padding-top:2px;margin-top:2px}',
    '.design-cornell .tb-cond{font:800 8px "Noto Sans KR",sans-serif;color:#5c6d86}',
    '.design-cornell .tb-res{font-size:9.4px;font-weight:800;color:#24324a;line-height:1.32}',
    '.design-cornell .tb-ex{font:600 8.2px "Noto Sans KR",sans-serif;color:#2f5d9e;margin-top:1px}',
    '.design-cornell .check-box{border:1.2px dashed #b9cbe4;border-radius:7px;background:#f8fbff;padding:5px 8px;margin-top:2px}',
    '.design-cornell .check-label{font:800 8.4px "Noto Sans KR",sans-serif;color:#2f5d9e;letter-spacing:.2px;margin-bottom:1px}',
    '.design-cornell .check-list{list-style:none}',
    '.design-cornell .check-list li{font-size:9.6px;line-height:1.5;color:#24324a}',
    '.design-cornell .ck-num{margin-right:3px}',
    '.design-cornell .ck-arrow{color:#d96b6b;margin:0 3px;font-weight:800}',
    '.design-cornell .blk.blk-callout{border:1.2px solid #f0d49a;border-left:4px solid #d99a3a;background:#fff8ea;border-radius:7px;padding:5px 8px;font-size:9.8px;margin-top:0}',
    '.design-cornell .co-label{font:800 8.8px "Noto Sans KR",sans-serif;color:#a8681a;margin-bottom:1px}',
    /* 하단 FINAL + SUMMARY · 핵심 요약 */
    '.design-cornell .note-final{margin-top:9px;border:1.4px solid #c3d3ea;border-radius:8px;overflow:hidden;background:#fff}',
    '.design-cornell .note-final .cn-part{border-top:none}',
    '.design-cornell .cn-final .cn-part-badge{background:#1f3f72}',
    '.design-cornell .cn-final .cn-part-note{background:#fff4d6}',
    '.design-cornell .cn-summary{border-top:1px solid #dbe5f2;padding:7px 10px 8px;background:#fff}',
    '.design-cornell .cn-summary-head{display:flex;align-items:baseline;gap:5px;margin-bottom:4px}',
    '.design-cornell .cn-summary-label{font:900 8.4px "Noto Sans KR",sans-serif;letter-spacing:1.4px;color:#fff;background:#1f3f72;padding:2px 7px;border-radius:4px}',
    '.design-cornell .cn-summary-dot{color:#8a99ad;font-weight:800}',
    '.design-cornell .cn-summary-title{font-family:"Yeon Sung","Noto Sans KR",sans-serif;font-size:15px;color:#1f3f72}',
    '.design-cornell .cn-summary-hint{margin-left:auto;font:600 8px "Noto Sans KR",sans-serif;color:#8a99ad}',
    '.design-cornell .cn-sum-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 16px}',
    '.design-cornell .cn-sum-list li{position:relative;padding:2.5px 0 2.5px 13px;font-size:9.4px;line-height:1.45;color:#24324a;border-bottom:1px dotted #cfdcee}',
    '.design-cornell .cn-sum-list li::before{content:"";position:absolute;left:1px;top:6px;width:6px;height:6px;border-radius:50%;background:#d96b6b}',
    '.design-cornell .cn-sum-key{font-weight:800;color:#2f5d9e;margin-right:4px}',
    '.design-cornell .cn-sum-key::after{content:"—";color:#8a99ad;margin-left:4px;font-weight:700}',
    '.design-cornell .ox-box{border:1.2px dashed #b9cbe4;border-radius:7px;margin:7px 9px 0;padding:6px 9px;background:#f8fbff}',
    '.design-cornell .ox-title{font-size:10.6px;font-weight:800;color:#1f3f72}',
    '.design-cornell .ox-hint{font:600 8px "Noto Sans KR",sans-serif;color:#6a7c96;margin-left:6px}',
    '.design-cornell .ox-list{list-style:none}',
    '.design-cornell .ox-list li{display:grid;grid-template-columns:12px 18px 1fr 17px;column-gap:4px;align-items:center;padding:1.6px 0}',
    '.design-cornell .ox-check{width:10px;height:10px;border:1.4px solid #2f5d9e;border-radius:2px;background:#fff}',
    '.design-cornell .ox-num{font:700 8.4px "Noto Sans KR",sans-serif;color:#5c6d86;text-align:right}',
    '.design-cornell .ox-stmt{font-size:9.6px;line-height:1.42;color:#24324a}',
    '.design-cornell .ox-ex{font:600 8.4px "Noto Sans KR",sans-serif;color:#5c6d86;margin-left:4px}',
    '.design-cornell .ox-ans{width:15px;height:15px;border-radius:4px;display:flex;align-items:center;justify-content:center;font:800 8px "Noto Sans KR",sans-serif}',
    '.design-cornell .ox-ans.ans-o{background:#d6f0e0;color:#1d6b4f;border:1px solid #9fd3b4}',
    '.design-cornell .ox-ans.ans-x{background:#fde0e5;color:#a33548;border:1px solid #eeb0bc}',
    '.design-cornell .fix-box{border:1.2px dashed #b9cbe4;border-radius:7px;margin:7px 9px 9px;padding:6px 9px;background:#fff}',
    '.design-cornell .fix-title{font-size:10.4px;font-weight:800;color:#1f3f72}',
    '.design-cornell .fix-note{font:600 8px "Noto Sans KR",sans-serif;color:#6a7c96;margin-left:6px}',
    '.design-cornell .fix-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}',
    '.design-cornell .fix-list li{display:flex;align-items:flex-start;gap:5px;font-size:9.2px;line-height:1.44;color:#24324a}',
    '.design-cornell .fx-check{flex:none;width:9.5px;height:9.5px;border:1.4px solid #2f5d9e;border-radius:2px;margin-top:2.5px;background:#fff}',
    '.design-cornell .note-foot{display:flex;justify-content:space-between;gap:10px;margin-top:9px;border-top:1.4px solid #c3d3ea;padding-top:3px;font:600 8.2px "Noto Sans KR",sans-serif;color:#6a7c96}',
    /* 인쇄 시 블록·큐 행이 쪽 경계에서 잘리지 않게 */
    '.design-cornell .cn-row,.design-cornell .cn-part,.design-cornell .cn-summary,.design-cornell .cn-summary li,.design-cornell .ox-box,.design-cornell .fix-box,.design-cornell .formula-box,.design-cornell .mini-card,.design-cornell .ex-box,.design-cornell .tf-row,.design-cornell .flow-row,.design-cornell .tree-branch,.design-cornell .tb-item,.design-cornell .check-box,.design-cornell .tbl-wrap{break-inside:avoid;page-break-inside:avoid}',
    '.design-cornell .cn-part{break-after:avoid;page-break-after:avoid}',
    /* 모바일 640px 이하 — 큐 열을 블록 위쪽 라벨·질문 헤더로 쌓기 */
    '@media screen and (max-width:640px){',
    '.design-cornell .cn-head-grid{grid-template-columns:1fr}',
    '.design-cornell .cn-review{border-left:none;border-top:1.4px solid #b9cbe4;min-width:0;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px 8px;padding:6px 11px}',
    '.design-cornell .cn-review-note{display:none}',
    '.design-cornell .cn-part,.design-cornell .cn-row{grid-template-columns:1fr}',
    '.design-cornell .cn-cue{border-right:none;border-bottom:1.4px solid #e2b1b1;padding:5px 9px;display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 8px}',
    '.design-cornell .cn-cue-top{margin:0;gap:5px;justify-content:flex-start}',
    '.design-cornell .cn-cue-title{font-size:12px}',
    '.design-cornell .cn-cue-tag{margin-top:0}',
    '.design-cornell .cn-cue-gist{margin:0;padding:0;border-top:none;flex-basis:100%}',
    '.design-cornell .cn-cue-sub{margin:0}',
    '.design-cornell .cn-part-cue{display:flex;align-items:center;padding:4px 9px}',
    '.design-cornell .cn-note{padding:6px 9px}',
    '.design-cornell .cn-part-note{padding:5px 9px}',
    '}',
    /* print (인쇄·PDF 최적화) */
    '@media print{',
    '.sheet{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-shadow:none!important;margin:0!important;width:210mm!important;max-width:none!important}',
    '.sheet .blk,.sheet .part-band,.sheet .note-cover,.sheet .note-foot,.sheet .mini-card,.sheet .tb-item,.sheet .ct-row,.sheet .ex-box,.sheet .tf-row,.sheet .flow-row,.sheet .check-box,.sheet .ox-box,.sheet .fix-box,.sheet .formula-box,.sheet .tbl-wrap{break-inside:avoid;page-break-inside:avoid}',
    '.sheet .blk-head{break-after:avoid;page-break-after:avoid}',
    /* 치트시트는 인쇄할 때 2열 그리드로 고정 (멀티컬럼 페이지 분할 시 빈 열이 생기는 문제 방지) */
    '.sheet.design-cheat .note-sections{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:8mm;row-gap:4px;column-rule:none}',
    '.sheet.design-cheat .note-section{margin:0}',
    '.sheet.design-cornell{padding-bottom:6mm}',
    '.sheet.design-cornell .cn-head{break-inside:avoid;break-after:avoid;page-break-inside:avoid;page-break-after:avoid}',
    '.sheet.design-cornell .cn-row,.sheet.design-cornell .cn-part{break-inside:avoid;page-break-inside:avoid}',
    '.sheet.design-cornell .cn-part{break-after:avoid;page-break-after:avoid}',
    '.sheet.design-cornell .cn-summary,.sheet.design-cornell .cn-summary li{break-inside:avoid;page-break-inside:avoid}',
    '}'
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
