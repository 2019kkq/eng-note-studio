/* ============================================================
   render.js — 노트 JSON(NoteDoc)을 3가지 디자인(A4) HTML로 렌더링
   - window.NoteRender.buildSheet(doc, design) → .sheet HTML 문자열
   - 모든 디자인이 같은 NoteDoc을 공유하므로 재생성 없이 즉시 전환 가능
   - NOTE_CSS는 HTML 내보내기(export)에도 그대로 포함됩니다.
   ============================================================ */
(function () {
  'use strict';

  var TONES = ['sky', 'mint', 'rose', 'lavender', 'amber', 'plain'];
  var CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
  var DESIGN_NAMES = { goodnote: '굿노트 모눈종이', textbook: '깔끔 교과서 요약', cheat: '시험 직전 치트시트' };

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

      case 'bullets':
        return '<section class="blk blk-bullets tone-' + t + '">' + blockHead(b) +
          '<ul class="bl-list">' + (b.items || []).map(function (it) {
            return '<li>' + badge(it.badge) + '<span class="bl-txt">' + fmtText(it.text || '') + '</span>' +
              (it.sub ? '<div class="bl-sub">' + fmtText(it.sub) + '</div>' : '') + '</li>';
          }).join('') + '</ul>' + foot(b) + '</section>';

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
  function renderCover(doc) {
    var m = doc.meta || {};
    var fixes = (doc.corrections || []).filter(function (f) { return f && (f.label || f.sub); });
    var sections = doc.sections || [];
    var chip = m.chip || [m.grade, sections.length ? sections.length + '파트' : ''].filter(Boolean).join(' · ');
    return '<header class="note-cover">' +
      '<div class="cov-top"><span class="cov-source">' + fmtText(m.source || '') + '</span>' +
      (chip ? '<span class="cov-chip">' + fmtText(chip) + '</span>' : '') + '</div>' +
      '<div class="cov-title-row"><h1 class="cov-title">' + fmtText(m.title || '학습 노트') + '</h1>' +
      (m.subtitle ? '<span class="cov-sub">' + fmtText(m.subtitle) + '</span>' : '') + '</div>' +
      (m.tagline ? '<p class="cov-tagline">' + fmtText(m.tagline) + '</p>' : '') +
      '<div class="note-legend"><span class="lg-label">형광펜</span>' +
      '<span class="lg lg-key">핵심 어구·공식</span><span class="lg lg-ok">정답 포인트</span>' +
      '<span class="lg lg-warn">함정·오답 주의</span><span class="lg lg-tip">예외·팁</span></div>' +
      (fixes.length ? '<div class="cov-fixes"><div class="cf-tile"><strong>핵심 수정</strong><span>' + fixes.length + '가지 한눈에</span></div>' +
        '<ol class="cf-list" style="grid-template-columns:repeat(' + fixes.length + ',1fr)">' +
        fixes.map(function (f, i) {
          return '<li><span class="cf-num">' + (i + 1) + '</span><div class="cf-body"><strong class="cf-label">' + fmtText(f.label || '') + '</strong>' +
            (f.sub ? '<span class="cf-sub">' + fmtText(f.sub) + '</span>' : '') + '</div></li>';
        }).join('') + '</ol></div>' : '') +
      '</header>';
  }

  function renderSection(sec) {
    var acc = TONES.indexOf(sec.accent) >= 0 ? sec.accent : 'sky';
    return '<section class="note-section tone-' + acc + '">' +
      '<div class="part-band"><span class="pb-badge">' + fmtText(sec.badge || 'PART') + '</span>' +
      '<h2 class="pb-title">' + fmtText(sec.title || '') + '</h2>' +
      (sec.titleEn ? '<span class="pb-en">' + escHtml(sec.titleEn) + '</span>' : '') + '</div>' +
      (sec.blocks || []).map(renderBlock).join('') + '</section>';
  }

  function renderFinal(f) {
    if (!f || typeof f !== 'object') return '';
    var ox = (f.ox || []).filter(function (o) { return o && o.statement; });
    var list = (f.checklist || []).filter(Boolean);
    var rows = (f.cheatRows || []).filter(function (r) { return r && (r.key || r.value); });
    var out = '<section class="note-final tone-amber">' +
      '<div class="part-band final-band"><span class="pb-badge">' + fmtText(f.badge || 'FINAL') + '</span>' +
      '<h2 class="pb-title">' + fmtText(f.title || '시험 직전 10초 점검') + '</h2>' +
      (f.titleEn ? '<span class="pb-en">' + escHtml(f.titleEn) + '</span>' : '') + '</div>';
    if (rows.length) {
      out += '<div class="blk blk-table"><div class="blk-head"><h3 class="blk-title">' + fmtText(f.cheatTitle || '시험 직전 10초 치트시트') + '</h3></div>' +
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

  function renderNoteInner(doc) {
    doc = doc || {};
    return renderCover(doc) +
      '<div class="note-sections">' + (doc.sections || []).map(renderSection).join('') + '</div>' +
      renderFinal(doc.final) + renderFoot(doc);
  }

  function buildSheet(doc, design) {
    var d = (design === 'textbook' || design === 'cheat') ? design : 'goodnote';
    return '<div class="sheet design-' + d + '" data-design="' + d + '">' + renderNoteInner(doc) + '</div>';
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

  /* ---------------- NOTE_CSS (3종 디자인 + 인쇄 최적화) ---------------- */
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
    '.design-goodnote .cf-list li{position:relative;border:1.4px solid #f0a8b5;background:rgba(255,255,255,.84);border-radius:11px;padding:9px 4px 6px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
    '.design-goodnote .cf-num{position:absolute;top:-1px;left:5px;width:15px;height:15px;border-radius:50%;background:#d0697d;color:#fff;font:700 9px "Noto Sans KR",sans-serif;display:flex;align-items:center;justify-content:center}',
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

    /* print (인쇄·PDF 최적화) */
    '@media print{',
    '.sheet{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-shadow:none!important;margin:0!important;width:210mm!important;max-width:none!important}',
    '.sheet .blk,.sheet .part-band,.sheet .note-cover,.sheet .note-foot,.sheet .mini-card,.sheet .tb-item,.sheet .ct-row,.sheet .ex-box,.sheet .tf-row,.sheet .flow-row,.sheet .check-box,.sheet .ox-box,.sheet .fix-box,.sheet .formula-box,.sheet .tbl-wrap{break-inside:avoid;page-break-inside:avoid}',
    '.sheet .blk-head{break-after:avoid;page-break-after:avoid}',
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
    DESIGN_NAMES: DESIGN_NAMES,
    NOTE_CSS: NOTE_CSS,
    escHtml: escHtml,
    fmtText: fmtText,
    buildSheet: buildSheet,
    renderNoteInner: renderNoteInner,
    countNote: countNote,
    injectNoteCSS: injectNoteCSS
  };
})();
