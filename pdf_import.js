/* ============================================================
   pdf_import.js — 브라우저 안 로컬 PDF 텍스트 추출 (pdf.js · 서버 전송 없음)
   · loadPdfJs()                     : pdf.js 엔진을 CDN에서 한 번만 불러옴 (실패 시 다음 CDN)
   · openPdf(file)                   : 파일 → { pdf, numPages, fileName, fileSize }
   · extractRange(pdf, s, e, cb)     : s~e쪽 텍스트를 순서대로 추출 (쪽마다 진행 콜백)
   · 한국어 PDF: cMapUrl + cMapPacked: true (UniKS CMap)
   ============================================================ */
(function (root) {
  'use strict';

  var PDFJS_VERSION = '3.11.174';
  /* 2026-12-29 실측: jsDelivr · unpkg 모두 pdf.min.js / pdf.worker.min.js / cmaps 200 OK
     (cdnjs는 cmaps 경로가 403이라 엔진·cmap 모두 정상인 두 CDN만 사용) */
  var SOURCES = [
    {
      js: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.min.js',
      worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.worker.min.js',
      cmaps: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/cmaps/'
    },
    {
      js: 'https://unpkg.com/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.min.js',
      worker: 'https://unpkg.com/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.worker.min.js',
      cmaps: 'https://unpkg.com/pdfjs-dist@' + PDFJS_VERSION + '/cmaps/'
    }
  ];

  var activeSource = null;
  var loadPromise = null;

  function makeErr(code, userMessage) {
    var e = new Error(userMessage);
    e.code = code;
    e.userMessage = userMessage;
    return e;
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true;
        reject(new Error((label || 'timeout')));
      }, ms);
      promise.then(function (v) {
        if (done) return; done = true; clearTimeout(timer); resolve(v);
      }, function (err) {
        if (done) return; done = true; clearTimeout(timer); reject(err);
      });
    });
  }

  function loadScript(source, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true; s.remove(); reject(new Error('timeout'));
      }, timeoutMs);
      s.src = source.js;
      s.async = true;
      s.onload = function () {
        if (done) return; done = true; clearTimeout(timer);
        var lib = root.pdfjsLib;
        if (lib && typeof lib.getDocument === 'function') {
          try { lib.GlobalWorkerOptions.workerSrc = source.worker; } catch (e) {}
          activeSource = source;
          resolve(lib);
        } else {
          reject(new Error('missing pdfjsLib'));
        }
      };
      s.onerror = function () {
        if (done) return; done = true; clearTimeout(timer);
        s.remove();
        reject(new Error('network'));
      };
      document.head.appendChild(s);
    });
  }

  function loadPdfJs() {
    if (root.pdfjsLib && typeof root.pdfjsLib.getDocument === 'function' && activeSource) {
      return Promise.resolve(root.pdfjsLib);
    }
    if (loadPromise) return loadPromise;
    var pending = SOURCES.slice();
    loadPromise = new Promise(function (resolve, reject) {
      function tryNext() {
        if (!pending.length) {
          loadPromise = null;
          reject(makeErr('engine', 'PDF 읽기 엔진을 불러오지 못했어요 — 인터넷 연결을 확인한 뒤 다시 시도해 주세요. (급하면 .txt 파일로 바꿔 올려 주세요)'));
          return;
        }
        var src = pending.shift();
        loadScript(src, 12000).then(resolve, tryNext);
      }
      tryNext();
    });
    return loadPromise;
  }

  function readArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
      try {
        var reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = function () { reject(makeErr('read', '파일을 읽지 못했어요 — 파일을 다시 선택해 주세요.')); };
        reader.readAsArrayBuffer(file);
      } catch (e) {
        reject(makeErr('read', '파일을 읽지 못했어요 — 파일을 다시 선택해 주세요.'));
      }
    });
  }

  function mapPdfError(err) {
    if (err && err.code && err.userMessage) return err;
    var name = String((err && err.name) || '');
    var msg = String((err && err.message) || '');
    if (name === 'PasswordException' || /password/i.test(name + ' ' + msg)) {
      return makeErr('password', '비밀번호가 걸린 PDF는 열 수 없어요.');
    }
    if (name === 'InvalidPDFException' || /invalid pdf/i.test(msg)) {
      return makeErr('invalid', 'PDF 파일을 읽지 못했어요 — 파일이 손상됐거나 PDF가 아니에요.');
    }
    if (name === 'MissingPDFException') {
      return makeErr('invalid', 'PDF 파일을 읽지 못했어요 — 파일을 다시 선택해 주세요.');
    }
    return makeErr('unknown', 'PDF를 읽지 못했어요 — 다른 PDF로 다시 시도하거나 .txt 파일로 올려 주세요.');
  }

  function openPdf(file) {
    if (!file) return Promise.reject(makeErr('invalid', 'PDF 파일을 찾지 못했어요.'));
    var name = String(file.name || '');
    if (!/\.pdf$/i.test(name) && file.type !== 'application/pdf') {
      return Promise.reject(makeErr('type', 'PDF 파일(.pdf)만 불러올 수 있어요.'));
    }
    if (!file.size) {
      return Promise.reject(makeErr('invalid', '빈 파일이에요 — 파일을 다시 확인해 주세요.'));
    }
    var fileBuf = null;
    var libRef = null;
    return loadPdfJs().then(function (lib) {
      libRef = lib;
      return readArrayBuffer(file);
    }).then(function (buf) {
      fileBuf = buf;
      var params = {
        data: new Uint8Array(buf),
        cMapUrl: activeSource.cmaps,
        cMapPacked: true
      };
      return withTimeout(libRef.getDocument(params).promise, 30000, 'open-timeout');
    }).then(function (pdf) {
      if (!pdf || !pdf.numPages) throw makeErr('invalid', 'PDF에 쪽이 없어요 — 파일을 다시 확인해 주세요.');
      return { pdf: pdf, numPages: pdf.numPages, fileName: name, fileSize: file.size };
    }).catch(function (err) {
      if (err && err.message === 'open-timeout') {
        throw makeErr('timeout', 'PDF를 여는 데 시간이 너무 오래 걸려요 — 파일이 아주 크다면 쪽이 적은 PDF로 나눠 시도해 주세요.');
      }
      throw mapPdfError(err);
    });
  }

  /* ---------- 텍스트 정리 ---------- */
  function itemsToText(items) {
    var out = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || typeof it.str !== 'string') continue;
      out += it.str;
      if (it.hasEOL) out += '\n';
    }
    return out;
  }

  function normalizePageText(raw) {
    return String(raw == null ? '' : raw)
      .replace(/\u0000/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(function (line) { return line.replace(/[ \t]+$/g, ''); })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /* ---------- 쪽 범위 추출 ---------- */
  function extractRange(pdf, start, end, onProgress) {
    var from = Math.max(1, parseInt(start, 10) || 1);
    var to = Math.min(pdf.numPages, parseInt(end, 10) || pdf.numPages);
    var total = Math.max(0, to - from + 1);
    var pages = [];
    var current = from;

    function step() {
      if (current > to) {
        var joined = pages.map(function (p) { return p.text; })
          .filter(function (t) { return !!t; })
          .join('\n\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        return {
          text: joined, pages: pages, length: joined.length,
          start: from, end: to, count: total
        };
      }
      var pageNo = current;
      if (typeof onProgress === 'function') {
        try {
          onProgress({
            page: pageNo, index: pageNo - from + 1, total: total,
            count: total, from: from, to: to, numPages: pdf.numPages
          });
        } catch (e) {}
      }
      /* 다음 쪽으로 넘어가기 전에 브라우저가 진행 문구를 그릴 틈을 준다 */
      return new Promise(function (resolve) { setTimeout(resolve, 0); }).then(function () {
        return pdf.getPage(pageNo);
      }).then(function (page) {
        return page.getTextContent();
      }).then(function (content) {
        var text = normalizePageText(itemsToText((content && content.items) || []));
        pages.push({ page: pageNo, text: text, length: text.length });
        current++;
        return step();
      });
    }
    return Promise.resolve().then(step);
  }

  function formatSize(bytes) {
    var b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + 'MB';
    return Math.max(1, Math.round(b / 1024)) + 'KB';
  }

  var api = {
    VERSION: PDFJS_VERSION,
    SOURCES: SOURCES,
    loadPdfJs: loadPdfJs,
    openPdf: openPdf,
    extractRange: extractRange,
    normalizePageText: normalizePageText,
    formatSize: formatSize
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PdfImport = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
