/* ============================================================
   note_ops.js — 브라우저 안 순수 JS (AI 호출 0원)
   · splitConcept(text, opts)      : 긴 개념 자동 분할 (2,500자 초과 시 문단/소제목/문장 경계)
   · mergeNotes(notes, opts)       : 파트별 NoteDoc 병합 (PART 번호 재정렬 · 중복 제거 · OX 재정리)
   · applyReviewPatches(note, patch): 2차 검토 최소 변경 패치(before → after) 안전 치환
   ============================================================ */
(function (root) {
  'use strict';

  var ACCENTS = ['sky', 'mint', 'rose', 'lavender', 'amber'];
  var SKIP_KEYS = { type: 1, tone: 1, accent: 1, answer: 1, cols: 1, arrow: 1, version: 1 };
  var SPLIT_DEFAULTS = { threshold: 2500, target: 2000, max: 2400, min: 400 };

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function normKey(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }

  /* ============================================================
     1. 긴 개념 자동 분할
     ============================================================ */
  var HEADING_RE = /^\s*(?:#{1,6}\s+\S|\[[^\n\]]{1,60}\]\s*$|(?:PART|Part)\s*[0-9]+\b|제\s*[0-9]+\s*(?:장|절|단원|강)|[0-9]{1,2}[.)]\s+\S|[①-⑩]\s*|[ⅠⅡⅢⅣⅤⅥ]+\s*[.)]|[IVX]+\.\s)/;

  function splitSentences(block) {
    var out = [], buf = '';
    for (var i = 0; i < block.length; i++) {
      var ch = block[i];
      buf += ch;
      if ((ch === '.' || ch === '?' || ch === '!' || ch === '。') && (i + 1 >= block.length || /\s/.test(block[i + 1]))) {
        out.push(buf); buf = '';
      } else if (ch === '\n') { out.push(buf); buf = ''; }
    }
    if (buf) out.push(buf);
    return out.filter(function (s) { return s.trim(); });
  }

  function sliceLong(block, target) {
    var out = [], rest = block;
    while (rest.length > target) {
      var lo = Math.floor(target * 0.6), hi = Math.min(rest.length, Math.floor(target * 1.1));
      var cut = -1;
      for (var i = hi; i >= lo; i--) {
        if (/\s/.test(rest[i] || '')) { cut = i + 1; break; }
      }
      if (cut <= 0) cut = target;
      out.push(rest.slice(0, cut)); rest = rest.slice(cut);
    }
    if (rest) out.push(rest);
    return out;
  }

  function toBlocks(text, target) {
    var lines = text.split('\n'), blocks = [], cur = [];
    function flush() { var t = cur.join('\n').trim(); if (t) blocks.push(t); cur = []; }
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln.trim()) { flush(); continue; }
      if (HEADING_RE.test(ln) && cur.join('\n').trim()) flush();
      cur.push(ln);
    }
    flush();
    var out = [];
    blocks.forEach(function (b) {
      if (b.length <= target) { out.push(b); return; }
      var sents = splitSentences(b), acc = '';
      sents.forEach(function (s) {
        if (s.length > target) {
          if (acc.trim()) { out.push(acc.trim()); acc = ''; }
          sliceLong(s, target).forEach(function (p) { if (p.trim()) out.push(p.trim()); });
          return;
        }
        if (acc && acc.length + s.length > target) { out.push(acc.trim()); acc = ''; }
        acc += s;
      });
      if (acc.trim()) out.push(acc.trim());
    });
    return out;
  }

  function headOf(t) {
    var first = String(t || '').split('\n')[0].replace(/\s+/g, ' ').trim();
    return first.length > 38 ? first.slice(0, 38) + '…' : first;
  }

  function splitConcept(text, opts) {
    var o = opts || {};
    var threshold = o.threshold || SPLIT_DEFAULTS.threshold;
    var target = o.target || SPLIT_DEFAULTS.target;
    var max = o.max || SPLIT_DEFAULTS.max;
    var min = o.min || SPLIT_DEFAULTS.min;
    var t = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
    if (!t) return { split: false, count: 0, length: 0, threshold: threshold, parts: [] };
    if (t.length <= threshold) {
      return { split: false, count: 1, length: t.length, threshold: threshold, parts: [{ index: 1, text: t, length: t.length, head: headOf(t) }] };
    }
    var blocks = toBlocks(t, target);
    var chunks = [], cur = '';
    blocks.forEach(function (b) {
      if (cur && cur.length + 2 + b.length > target) { chunks.push(cur); cur = ''; }
      cur = cur ? (cur + '\n\n' + b) : b;
    });
    if (cur) chunks.push(cur);

    /* 작은 조각은 이웃과 합치기 (max 이하일 때만) */
    var changed = true;
    while (changed && chunks.length > 1) {
      changed = false;
      for (var i = 0; i < chunks.length; i++) {
        if (chunks[i].length < min) {
          var j = i === 0 ? 1 : i - 1;
          var a = Math.min(i, j), b = Math.max(i, j);
          if (chunks[a].length + 2 + chunks[b].length <= max) {
            chunks[a] = chunks[a] + '\n\n' + chunks[b]; chunks.splice(b, 1); changed = true; break;
          }
        }
      }
    }
    /* 하드 상한 보장 */
    var finalChunks = [];
    chunks.forEach(function (c) {
      if (c.length <= max) finalChunks.push(c);
      else sliceLong(c, target).forEach(function (s) { if (s.trim()) finalChunks.push(s.trim()); });
    });

    var parts = finalChunks.map(function (c, i) {
      return { index: i + 1, text: c, length: c.length, head: headOf(c) };
    });
    return { split: parts.length > 1, count: parts.length, length: t.length, threshold: threshold, parts: parts };
  }

  /* ============================================================
     2. 파트별 NoteDoc 병합
     ============================================================ */
  function mergeNotes(notes, opts) {
    var o = opts || {};
    var list = (Array.isArray(notes) ? notes : []).filter(function (n) { return n && typeof n === 'object' && Array.isArray(n.sections); });
    if (!list.length) return null;
    var copies = clone(list);

    var meta = {};
    ['title', 'subtitle', 'unit', 'subject', 'grade', 'source', 'tagline'].forEach(function (k) {
      for (var i = 0; i < copies.length; i++) {
        var v = copies[i].meta && copies[i].meta[k];
        if (v != null && String(v).trim()) { meta[k] = String(v).trim(); break; }
      }
    });
    if (o.unit) meta.unit = o.unit;
    if (!meta.title) meta.title = '학습 노트';
    meta.grade = meta.grade || '고1~3 전체';

    /* corrections — 중복 제거 */
    var corrections = [], cSeen = {};
    copies.forEach(function (n) {
      (n.corrections || []).forEach(function (c) {
        if (!c) return;
        var label = String(c.label || '').trim(), sub = String(c.sub || '').trim();
        var key = normKey(label || sub);
        if (!key || cSeen[key]) return;
        cSeen[key] = 1; corrections.push({ label: label, sub: sub });
      });
    });
    corrections = corrections.slice(0, 8);

    /* sections — 같은 제목은 합치고, 같은 블록은 한 번만 · 번호 재정렬 */
    var sections = [], byTitle = {}, blockSeen = {};
    function blockSig(b) { try { return JSON.stringify(b); } catch (e) { return String(b); } }
    copies.forEach(function (n) {
      n.sections.forEach(function (s) {
        if (!s || !Array.isArray(s.blocks)) return;
        var blocks = [];
        s.blocks.forEach(function (b) {
          if (!b || typeof b !== 'object') return;
          var sig = blockSig(b);
          if (blockSeen[sig]) return;
          blockSeen[sig] = 1;
          blocks.push(b);
        });
        if (!blocks.length) return;
        var tk = normKey(s.title);
        var ex = byTitle[tk];
        if (ex) { Array.prototype.push.apply(ex.blocks, blocks); return; }
        var sec = { badge: s.badge || '', title: s.title || '', titleEn: s.titleEn || '', accent: s.accent || '', blocks: blocks };
        byTitle[tk] = sec; sections.push(sec);
      });
    });
    sections.forEach(function (s, i) {
      s.badge = 'PART ' + (i + 1);
      s.accent = ACCENTS[i % ACCENTS.length];
    });
    if (!sections.length) return null;

    /* final — cheatRows · checklist · ox 중복 제거 */
    var firstFinal = null;
    for (var fi = 0; fi < copies.length; fi++) {
      if (copies[fi].final && typeof copies[fi].final === 'object') { firstFinal = copies[fi].final; break; }
    }
    var finalObj = firstFinal ? clone(firstFinal) : { badge: 'FINAL', title: '시험 직전 10초 점검', titleEn: '', cheatRows: [], ox: [], checklist: [], checklistNote: '' };

    var cheat = [], chSeen = {};
    copies.forEach(function (n) {
      ((n.final && n.final.cheatRows) || []).forEach(function (r) {
        if (!r) return;
        var key = normKey(r.key) + '|' + normKey(r.value);
        if (chSeen[key]) return;
        chSeen[key] = 1; cheat.push({ key: String(r.key || ''), value: String(r.value || '') });
      });
    });
    finalObj.cheatRows = cheat.slice(0, 12);

    var checklist = [], ckSeen = {};
    copies.forEach(function (n) {
      ((n.final && n.final.checklist) || []).forEach(function (c) {
        var t = String(c == null ? '' : c).trim(), key = normKey(t);
        if (!key || ckSeen[key]) return;
        ckSeen[key] = 1; checklist.push(t);
      });
    });
    finalObj.checklist = checklist.slice(0, 6);

    var oxLists = copies.map(function (n) { return (n.final && Array.isArray(n.final.ox)) ? n.final.ox.filter(Boolean) : []; });
    var ox = [], oxSeen = {}, maxLen = 0;
    oxLists.forEach(function (l) { maxLen = Math.max(maxLen, l.length); });
    for (var k = 0; k < maxLen && ox.length < 10; k++) {
      for (var j = 0; j < oxLists.length && ox.length < 10; j++) {
        var item = oxLists[j][k]; if (!item) continue;
        var stmt = normKey(item.statement);
        if (!stmt || oxSeen[stmt]) continue;
        oxSeen[stmt] = 1; ox.push(clone(item));
      }
    }
    finalObj.ox = ox;
    if (!finalObj.badge) finalObj.badge = 'FINAL';
    if (!finalObj.title) finalObj.title = '시험 직전 10초 점검';

    return { version: 1, meta: meta, corrections: corrections, sections: sections, final: finalObj };
  }

  /* ============================================================
     3. 2차 검토 패치 적용 (before → after)
     ============================================================ */
  function collectSlots(node, prefix, out) {
    out = out || [];
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        var p = prefix + '[' + i + ']';
        if (typeof node[i] === 'string') out.push({ path: p, parent: node, key: i, value: node[i] });
        else if (node[i] && typeof node[i] === 'object') collectSlots(node[i], p, out);
      }
    } else if (node && typeof node === 'object') {
      for (var k in node) {
        if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
        if (SKIP_KEYS[k]) continue;
        var v = node[k], path = prefix ? prefix + '.' + k : k;
        if (typeof v === 'string') out.push({ path: path, parent: node, key: k, value: v });
        else if (v && typeof v === 'object') collectSlots(v, path, out);
      }
    }
    return out;
  }

  function normPath(p) {
    return String(p || '').replace(/\s+/g, '').replace(/\[(\d+)\]/g, '.$1').replace(/^\.+/, '').replace(/\.+/g, '.').toLowerCase();
  }

  function flexibleRegex(before) {
    var toks = String(before).trim().split(/\s+/).filter(Boolean).map(escRe);
    if (!toks.length) return null;
    try { return new RegExp(toks.join('\\s+')); } catch (e) { return null; }
  }

  function applyReviewPatches(note, patches, opts) {
    var o = opts || {};
    var maxPatches = o.maxPatches || 30;
    var work = clone(note);
    if (!work || typeof work !== 'object') {
      return { note: note, total: 0, appliedCount: 0, failedCount: 0, results: [], applied: [], failed: [] };
    }
    var list = (Array.isArray(patches) ? patches : []).filter(function (p) { return p && typeof p === 'object'; }).slice(0, maxPatches);
    var slots = collectSlots(work, '', []);
    var results = [], applied = [], failed = [];

    list.forEach(function (p, idx) {
      var before = typeof p.before === 'string' ? p.before : '';
      var after = typeof p.after === 'string' ? p.after : '';
      if (!before.trim() || after === before) return;   /* 빈 패치·변경 없음은 건너뜀 */
      var base = {
        index: results.length, where: String(p.where || ''), section: String(p.section || ''), path: String(p.path || ''),
        before: before.slice(0, 2000), after: after.slice(0, 2000), reason: String(p.reason || '')
      };

      /* 시도 순서: 지정 path → section 안 → 전체 */
      var candidates = [];
      var want = normPath(p.path);
      if (want) slots.forEach(function (s) { if (normPath(s.path) === want) candidates.push(s); });
      var secHint = normKey(p.section);
      if (secHint) {
        var noteSections = Array.isArray(work.sections) ? work.sections : [];
        noteSections.forEach(function (sec, si) {
          var lab = normKey((sec.badge || '') + ' ' + (sec.title || '') + ' ' + (sec.titleEn || ''));
          var t = normKey(sec.title || '');
          if (lab.indexOf(secHint) >= 0 || (t && secHint.indexOf(t) >= 0)) {
            var pre = 'sections[' + si + ']';
            slots.forEach(function (s) { if (s.path.indexOf(pre) === 0 && candidates.indexOf(s) < 0) candidates.push(s); });
          }
        });
      }
      slots.forEach(function (s) { if (candidates.indexOf(s) < 0) candidates.push(s); });

      var hitSlot = null, hitPos = -1, hitLen = 0, hitMode = '';
      var suffix = after.indexOf(before) === 0 ? after.slice(before.length) : null;
      var flexRe = null;
      for (var ci = 0; ci < candidates.length && hitSlot === null; ci++) {
        var s = candidates[ci];
        var cur = s.parent[s.key];
        if (typeof cur !== 'string') continue;
        var pos = cur.indexOf(before);
        while (pos >= 0) {
          if (suffix && suffix.length && cur.substr(pos + before.length, suffix.length) === suffix) {
            pos = cur.indexOf(before, pos + before.length);
            continue;
          }
          break;
        }
        if (pos >= 0) { hitSlot = s; hitPos = pos; hitLen = before.length; hitMode = 'exact'; break; }
        if (!flexRe) flexRe = flexibleRegex(before);
        if (flexRe) {
          var m = flexRe.exec(cur);
          if (m) {
            if (suffix && suffix.length && cur.substr(m.index + m[0].length, suffix.length) === suffix) continue;
            hitSlot = s; hitPos = m.index; hitLen = m[0].length; hitMode = 'flex'; break;
          }
        }
      }

      if (hitSlot) {
        var curVal = hitSlot.parent[hitSlot.key];
        hitSlot.parent[hitSlot.key] = curVal.slice(0, hitPos) + base.after + curVal.slice(hitPos + hitLen);
        var rec = {};
        for (var kk in base) { if (Object.prototype.hasOwnProperty.call(base, kk)) rec[kk] = base[kk]; }
        rec.applied = true; rec.mode = hitMode; rec.slot = hitSlot.path;
        results.push(rec); applied.push(rec);
      } else {
        var miss = {};
        for (var k2 in base) { if (Object.prototype.hasOwnProperty.call(base, k2)) miss[k2] = base[k2]; }
        miss.applied = false; miss.note = '현재 노트에서 이 문구를 찾지 못했어요 — 직접 확인이 필요해요';
        results.push(miss); failed.push(miss);
      }
    });

    return { note: work, total: results.length, appliedCount: applied.length, failedCount: failed.length, results: results, applied: applied, failed: failed };
  }

  var api = {
    SPLIT_DEFAULTS: SPLIT_DEFAULTS, ACCENTS: ACCENTS,
    splitConcept: splitConcept, mergeNotes: mergeNotes, applyReviewPatches: applyReviewPatches,
    collectSlots: collectSlots, normPath: normPath
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NoteOps = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
