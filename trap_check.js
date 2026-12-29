/* ============================================================
   trap_check.js — AI 부르기 전 0원 단골 어법 함정 사전 체크
   · 브라우저 안 순수 JS 규칙(정규식 + 간단한 수일치 판별). AI/네트워크 호출 없음.
   · 결과는 "오탐 가능성이 있는 의심/확인 포인트"로만 안내한다.
   · window.TrapCheck.checkConcept(text) → { findings, count, length }
   ============================================================ */
(function (root) {
  'use strict';

  function sentenceAround(src, start, end) {
    var a = start, b = end;
    while (a > 0 && end - a < 90 && !/[.!?\n]/.test(src[a - 1])) a--;
    while (b < src.length && b - start < 110 && !/[.!?\n]/.test(src[b])) b++;
    if (b < src.length && /[.!?]/.test(src[b])) b++;
    return src.slice(a, b).replace(/\s+/g, ' ').trim();
  }

  /* Neither A nor B / Either A or B — 동사는 B(가까운 주어)에 맞춘다 */
  var SINGULAR_VERBS = { is: 1, was: 1, has: 1, does: 1, goes: 1, likes: 1 };
  var PLURAL_VERBS = { are: 1, were: 1, have: 1, do: 1, go: 1, like: 1 };
  var PLURAL_WORDS = { people: 1, children: 1, men: 1, women: 1, both: 1, students: 1, friends: 1, books: 1, parents: 1, teachers: 1 };
  function looksPlural(noun) {
    if (PLURAL_WORDS[noun]) return true;
    if (/(?:ss|us|is|sis)$/.test(noun)) return false;
    return /s$/.test(noun);
  }
  function agreementOk(b, verb) {
    b = String(b || '').toLowerCase(); verb = String(verb || '').toLowerCase();
    if (b === 'i') return verb === 'am' || verb === 'was';
    if (b === 'you') return verb === 'are' || verb === 'were';
    if (b === 'he' || b === 'she' || b === 'it' || b === 'this' || b === 'that') return !!SINGULAR_VERBS[verb];
    if (b === 'we' || b === 'they' || b === 'these' || b === 'those') return !!PLURAL_VERBS[verb];
    if (looksPlural(b)) return !!PLURAL_VERBS[verb];
    return !!SINGULAR_VERBS[verb];
  }

  var PATTERNS = [
    {
      id: 'if_past_was', category: '가정법', max: 4,
      title: '가정법 과거 If + 주어 + were 의심',
      re: /\bif\s+(I|he|she|it)\s+was\b/gi,
      advice: '현재 사실과 반대되는 가정(가정법 과거)이면 If I/he/she/it were가 맞아요. 과거에 실제로 있었던 일을 그대로 말할 때만 was를 써요.'
    },
    {
      id: 'wish_was', category: '가정법', max: 3,
      title: 'I wish + 가정법 과거 were 의심',
      re: /\bwish\s+(I|he|she|it)\s+was\b/gi,
      advice: 'I wish 뒤에는 현재 사실과 반대인 가정법 과거(were / 과거동사)를 써요. I wish I were ~'
    },
    {
      id: 'if_would', category: '가정법', max: 3,
      title: 'if절 안에 will/would 의심',
      re: /\bif\b[^.!?\n,]{0,40}\b(will|would|can|could)\b/gi,
      advice: '조건을 나타내는 if절에는 will/would/can 대신 현재시제(또는 과거·were)를 씁니다. 단 “if you would like” 같은 정중한 표현은 예외예요.',
      accept: function (m, src, end) {
        var tail = src.slice(end, end + 12);
        if (/^\s*(like|be\s+so\s+kind|mind)\b/i.test(tail)) return false;
        if (/\bwould\s+you\b/i.test(m[0])) return false;
        return true;
      }
    },
    {
      id: 'person_ing_adj', category: '분사', max: 3,
      title: '감정 분사 혼동 의심 — 사람 + -ing',
      re: /\b(I|we|you|he|she|they)\s+(am|is|are|was|were|feel|feels|felt|get|got|become|became|look|looks|looked)\s+(?:(?:very|so|really|too|quite|pretty|extremely|rather|deeply|totally|a\s+bit|a\s+little)\s+)?(boring|interesting|exciting|surprising|tiring|embarrassing|confusing|disappointing|annoying|frightening|shocking|satisfying|relaxing|amusing)\b/gi,
      advice: '사람이 감정을 “느끼면” -ed(bored, interested, excited), 감정을 “유발하는 사람”이면 -ing예요. “I am boring”은 “나는 지루한 사람”이라는 뜻이 될 수 있어요.'
    },
    {
      id: 'thing_ed_adj', category: '분사', max: 3,
      title: '감정 분사 혼동 의심 — 사물 + -ed',
      re: /\b(it|this|that|the\s+(?:movie|book|game|news|story|class|lesson|speech|match|concert|test|problem|idea|plan|trip|show|video|song|weather))\s+(is|was|are|were|looks?|seems?|sounds?|feels?|tastes?|smells?)\s+(?:(?:very|so|really|too|quite|pretty|extremely|rather|totally|a\s+bit|a\s+little)\s+)?(bored|interested|excited|surprised|tired|embarrassed|confused|disappointed|annoyed|frightened|shocked|satisfied|relaxed|amused)\b/gi,
      advice: '사물·상황은 감정을 “유발”하므로 -ing(boring, interesting, exciting)가 자연스러워요. The movie was boring, so I felt bored.'
    },
    {
      id: 'with_body_ing', category: '분사', max: 3,
      title: 'with + 목적어 + 분사 — 능동/수동 확인',
      re: /\bwith\s+(?:[a-z]+'s\s+|his\s+|her\s+|my\s+|your\s+|their\s+|our\s+|the\s+)?(arms?|legs?|eyes?|hands?|mouth|head|hair|face)\s+(crossing|folding|closing|opening|raising|covering|hiding|holding|biting|shaking)\b/gi,
      advice: '목적어가 “당하는” 동작이면 과거분사(p.p.)를 써요. 팔짱을 낀 상태는 with her arms crossed, 눈을 감은 상태는 with his eyes closed.'
    },
    {
      id: 'neither_either_agree', category: '수일치', max: 4,
      title: 'Neither A nor B / Either A or B 수일치 확인',
      re: /\b(neither|either)\s+([A-Za-z']+)\s+(nor|or)\s+([A-Za-z']+)\s+(is|are|was|were|am|has|have|does|do|goes|go|likes|like)\b/gi,
      advice: '동사는 B(가까운 주어)에 맞춰요. Neither you nor he is / Either you or I am / Neither he nor they are.',
      accept: function (m) { return !agreementOk(m[4], m[5]); }
    },
    {
      id: 'neither_of_plural', category: '수일치', max: 3,
      title: 'neither/either of + 복수명사는 단수동사',
      re: /\b(neither|either)\s+of\s+(?:the|my|his|her|our|their|these|those|us|you|them)?\s*[A-Za-z\s]{0,30}?\s+(are|were|have|do)\b/gi,
      advice: 'neither/either of 뒤에는 복수명사가 와도 동사는 단수(is/was/has)를 써요. Neither of the students is ~'
    },
    {
      id: 'most_of_cs', category: '관계사·대명사', max: 3,
      title: '콤마 + most of them/it — 접속사 없는 이어붙이기 의심',
      re: /,\s+(most|some|many|all|both|half|none|several|few|each|one|two|three)\s+of\s+(them|it|us|you)\b/gi,
      advice: '콤마만으로 두 절을 이으면 안 돼요. and/but을 넣어 “and most of them are ~”로 하거나, 접속사 없이 이으려면 “most of which are ~”처럼 관계대명사를 써요.'
    },
    {
      id: 'be_adv', category: '형용사·부사', max: 4,
      title: '2형식 동사 뒤에는 형용사 (부사 오용 의심)',
      re: /\b(am|is|are|was|were|be|been|become|becomes|became|seem|seems|seemed|look|looks|looked|sound|sounds|smelled|smells|smell|taste|tastes|tasted|feel|feels|felt)\s+(happily|sadly|nicely|quietly|angrily|softly|loudly|sweetly|bitterly|beautifully|wonderfully|kindly|slowly|quickly|carefully|bravely|strongly|weakly|clearly|brightly)\b/gi,
      advice: 'be동사·감각동사(look/sound/smell/taste/feel)·become/seem 뒤 보어는 형용사(happy, kind, quiet)예요. “looked carefully”처럼 동작을 꾸미는 경우만 부사.',
      accept: function (m, src, end) {
        if (!/^(look|looks|looked)$/i.test(m[1])) return true;
        return !/^\s*(at|for|around|into|through|up|down|over|out|back|after|like)\b/i.test(src.slice(end, end + 14));
      }
    },
    {
      id: 'causative_to', category: '5형식·사역', max: 3,
      title: '사역동사 make/have/let + 목적어 + to부정사 의심',
      re: /\b(make|makes|made|making|have|has|had|having|let|lets)\s+(me|you|him|her|us|them|my\s+(?:mom|dad|mother|father|friend|friends|brother|sister|parents|teacher|dog|cat|son|daughter)|his\s+\w+|her\s+\w+|their\s+\w+|the\s+(?:boy|girl|students?|children|kid|baby|man|woman|dog|cat))\s+to\s+(go|come|do|be|stay|study|work|eat|read|write|play|run|finish|buy|see|wait|sit|stand|try|pass|leave|get|take|make|feel)\b/gi,
      advice: '사역동사 make/have/let 뒤 목적격보어는 동사원형이에요(to 없음). He made me go. 단, help는 to를 써도 돼요.'
    },
    {
      id: 'passive_causative_to', category: '5형식·사역', max: 3,
      title: '5형식 수동태: be made + to부정사 확인',
      re: /\b(was|were|is|are|be|been)\s+(made|forced|asked|told|allowed|ordered)\s+(go|do|be|stay|study|work|eat|read|write|play|run|finish|wait|sit|stand|leave|come|try|buy|see|know|feel|make|take|get)\b/gi,
      advice: '능동 “He made me go”를 수동으로 바꾸면 “I was made to go” — be made 뒤에는 to를 붙여요.'
    },
    {
      id: 'be_made_adv', category: '5형식·사역', max: 2,
      title: 'be made + 보어 자리: 형용사 확인',
      re: /\b(am|was|were|is|are|be|been|got)\s+made\s+(happily|sadly|angrily|excitedly|surprisedly|quickly|easily)\b/gi,
      advice: '“I am made happy”처럼 주어의 상태를 말하는 보어 자리에는 형용사(happy, sad)를 써요. 부사(happily)가 아니에요.'
    },
    {
      id: 'ed_ing_by', category: '분사', max: 3,
      title: 'by와 함께 쓰인 -ing 감정형 — 수동(-ed) 의심',
      re: /\b(was|were|is|are|been|be|felt)\s+(surprising|exciting|interesting|shocking|disappointing|confusing|annoying|boring|tiring|satisfying|frightening|amazing|embarrassing)\s+by\b/gi,
      advice: 'by 앞에서 “감정을 느끼는” 주어면 과거분사(-ed)를 써요. I was surprised by the news. / The news was surprising.'
    },
    {
      id: 'suggest_that_s', category: '당위성 should', max: 3,
      title: 'suggest·insist·recommend + that절: (should) + 동사원형',
      re: /\b(suggest|suggests|suggested|insist|insists|insisted|recommend|recommends|recommended|demand|demands|demanded|require|requires|required|propose|proposes|proposed)\s+(?:that\s+)?(?:I|you|he|she|we|they|it|the\s+\w+|my\s+\w+|his\s+\w+|her\s+\w+|\w+)\s+(is|are|goes|does|has|takes|makes|comes|gets|gives|needs|knows|starts|finishes|reads|writes|plays|studies|works|stays)\b/gi,
      advice: '제안·요구·충고 동사 뒤 that절은 “(should) + 동사원형”이에요. He suggested that she (should) go. (goes X)'
    },
    {
      id: 'suggest_o_to', category: '당위성 should', max: 2,
      title: 'suggest/recommend + 목적어 + to부정사 불가',
      re: /\b(suggest|suggests|suggested|recommend|recommends|recommended)\s+(me|you|him|her|us|them|someone)\s+to\b/gi,
      advice: 'suggest는 “suggest + 목적어 + to부정사”를 쓰지 않아요. suggest V-ing / suggest that + 주어 + (should) + 동사원형.'
    },
    {
      id: 'all_which', category: '관계사', max: 3,
      title: 'all/everything/the first + which 의심 → that',
      re: /\b(all|everything|anything|something|nothing|the\s+only|the\s+best|the\s+first|the\s+last|the\s+very)\s+which\b/gi,
      advice: '선행사가 all·everything·anything·nothing·the only·the first·the last·최상급이면 관계대명사는 that(또는 생략)을 써요.'
    },
    {
      id: 'what_that', category: '관계사', max: 2,
      title: 'what + that/which 중복 의심',
      re: /\bwhat\s+(that|which)\b/gi,
      advice: 'what은 “the thing that”을 대신하므로 that/which를 또 붙이지 않아요. what I need (O) / what that I need (X)'
    },
    {
      id: 'prep_that_pron', category: '관계사', max: 3,
      title: '전치사 바로 뒤 that 관계사 의심 → which/whom',
      re: /\b(in|on|at|for|with|from|about|to|of|by)\s+that\s+(I|you|he|she|we|they)\s+[a-z]+\b/gi,
      advice: '전치사 바로 뒤에는 that을 쓰지 못하고 which(사물)·whom(사람)을 써요. the house in which I live. (단 in that ~은 “~라는 점에서”라는 접속사로는 가능)'
    },
    {
      id: 'dangling_participle', category: '분사구문', max: 3,
      title: '분사구문 의미상 주어 불일치 의심 (현수분사)',
      re: /(?:^|[\n.!?]\s*|\d+[.)]\s*|예\)\s*|[①-⑩]\s*|[-*•]\s*|[:：]\s*)((?:Seeing|Walking|Looking|Hearing|Thinking|Running|Standing|Sitting|Waiting|Arriving|Opening|Using|Reading|Writing|Passing|Turning|Being|Having|Taking|Making|Trying|Wanting|Knowing|Not\s+knowing|Born))\b[^.!?\n]{0,60},\s+(?:a\s+|an\s+|the\s+|it\b|there\b|this\b|that\b)[^.!?\n]{0,40}/gi,
      advice: '분사구문의 의미상 주어는 주절의 주어와 같아야 해요. “Walking down the street, a car hit him”은 주절 주어가 a car라서 어색 → “Walking down the street, he was hit by a car.”',
      format: function (m) { return m[0].replace(/^[\s.!?]+/, '').replace(/^(?:예\)|[①-⑩]|\d+[.)])\s*/, '').trim(); }
    },
    {
      id: 'everyone_have', category: '수일치', max: 3,
      title: 'everyone/each는 단수 취급 의심',
      re: /\b(everyone|everybody|someone|somebody|anyone|anybody|no\s+one|nobody|each)\s+(have|are|were|do|don't|weren't)\b/gi,
      advice: 'everyone·everybody·each·nobody는 단수로 취급해요. Everyone has / Each student is.'
    },
    {
      id: 'there_is_plural', category: '수일치', max: 3,
      title: 'There is + 복수 주어 의심',
      re: /\bthere\s+(is|was|'s)\s+(many|several|two|three|four|five|both|few)\b/gi,
      advice: '뒤에 복수 주어가 오면 There are/were를 써요. There are many reasons.'
    },
    {
      id: 'one_of_plural_verb', category: '수일치', max: 3,
      title: 'one of + 복수명사 + 단수동사 확인',
      re: /\bone\s+of\s+(?:the|my|his|her|our|their|these|those|[A-Za-z]+'s)?\s*[A-Za-z]+s\s+(are|were|have|do)\b/gi,
      advice: '“one of + 복수명사”의 핵심은 one이므로 동사는 단수(is/was/has)를 써요. One of my friends is ~'
    },
    {
      id: 'the_number_of', category: '수일치', max: 2,
      title: 'the number of + 복수명사 → 단수동사',
      re: /\bthe\s+number\s+of\b[^.!?\n]{0,40}\b(are|were|have)\b/gi,
      advice: 'the number of(~의 수)는 단수 취급(is/was/has). a number of(~한 수의)는 복수 취급(are/were).'
    },
    {
      id: 'a_number_of', category: '수일치', max: 2,
      title: 'a number of + 복수명사 → 복수동사',
      re: /\ba\s+number\s+of\b[^.!?\n]{0,40}\b(is|was|has)\b/gi,
      advice: 'a number of(~한 수의)는 “많은”이라는 뜻으로 복수 취급해요(are/were/have).'
    },
    {
      id: 'want_to_missing', category: '5형식·사역', max: 3,
      title: '목적격보어 자리에 to부정사(to) 누락 의심',
      re: /\b(want|wants|wanted|ask|asks|asked|tell|tells|told|advise|advises|advised|allow|allows|allowed|encourage|encourages|encouraged|expect|expects|expected|force|forces|forced)\s+(me|you|him|her|us|them|my\s+\w+|the\s+\w+)\s+(go|come|do|be|stay|study|work|eat|read|write|play|run|finish|buy|see|wait|sit|stand|leave|try|pass|get|take|make|feel)\b/gi,
      advice: 'want·ask·tell·allow·encourage·expect·force는 “목적어 + to부정사”를 써요. want me to go. (help·let·make·have는 to 없이 가능)'
    }
  ];

  function checkConcept(text) {
    var src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var findings = [];
    if (!src.trim()) return { findings: [], count: 0, length: 0 };
    PATTERNS.forEach(function (p) {
      var flags = p.re.flags.indexOf('g') >= 0 ? p.re.flags : p.re.flags + 'g';
      var re = new RegExp(p.re.source, flags);
      var m, n = 0;
      var limit = p.max || 3;
      while ((m = re.exec(src)) !== null && n < limit) {
        if (m[0] === '') { re.lastIndex++; continue; }
        var end = m.index + m[0].length;
        if (p.accept && !p.accept(m, src, end)) continue;
        var shown = p.format ? p.format(m) : m[0].replace(/\s+/g, ' ').trim();
        if (!shown) continue;
        var finding = {
          id: p.id, category: p.category, title: p.title, advice: p.advice,
          match: shown, index: m.index, end: end,
          sentence: sentenceAround(src, m.index, end),
          key: p.id + ':' + m.index
        };
        finding.promptLine = '[' + finding.category + '] ' + finding.title + ' — 원문: "' + finding.match + '" · ' + finding.advice;
        findings.push(finding);
        n++;
      }
    });
    findings.sort(function (a, b) { return a.index - b.index; });
    if (findings.length > 24) findings = findings.slice(0, 24);
    return { findings: findings, count: findings.length, length: src.length };
  }

  var api = { PATTERNS: PATTERNS, checkConcept: checkConcept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TrapCheck = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
