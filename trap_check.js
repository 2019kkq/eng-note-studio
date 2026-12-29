/* ============================================================
   trap_check.js — AI 부르기 전 단골 어법 함정 사전 체크 (고등 전 범위 · 70개 패턴)
   · 브라우저 안 순수 JS 규칙(정규식 + 간단한 수일치 판별). AI/네트워크 호출 없음.
   · 수능 어법 29번 · 고등 내신 서술형/객관식 최빈출 함정 70종을 규칙으로 점검한다.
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

  /* ── 자주 쓰는 동사 목록(동사원형) ───────────────────────────── */
  var BASE_V = 'go|come|do|be|stay|study|work|eat|read|write|play|run|finish|buy|see|wait|sit|stand|leave|try|get|take|make|feel|hear|meet|visit|join|start|have|spend|use|talk|speak|watch|learn|travel|move|live|rewrite|submit|clean|wash|cook|sleep|open|close|answer|call|ask|tell|say|know|think|find|keep|give|send|bring|carry|hold|put|turn|walk|ride|drive|wear|sing|dance|draw|paint|build|fix|solve|pass|fail|win|lose|pay|save|share|show|teach|borrow|lend|choose|decide|plan|hope|want|need|like|love|hate|prefer|begin|stop|quit|repeat|practice|improve|change|grow|rise|raise|happen|occur|exist|belong|remain|appear|disappear|arrive|return|reach|enter|approach|discuss|resemble|marry|explain|suggest|recommend|consider|avoid|enjoy|mind|deny|admit|refuse|agree|promise|expect|afford|allow|permit|force|encourage|require|order|persuade|remind|warn|invite|advise|prevent|protect|discourage|enable|cause|forget|remember|understand|accept|worry|smile|cry|laugh|shout|jump|swim|fly|climb|push|pull|pick|drop|throw|catch|hit|kick|touch|smell|taste|look|seem|become|help|wake|complain|reduce|increase|improve|decrease|lower|affect|cure|treat|matter|mean|continue|happen';
  /* devote/dedicate 뒤에는 명사와 모양이 같은 단어(work, study, help 등)를 피하기 위한 목록 */
  var NOUNISH_V = { work: 1, study: 1, play: 1, use: 1, care: 1, love: 1, talk: 1, walk: 1, run: 1, visit: 1, sleep: 1, practice: 1, hope: 1, change: 1, answer: 1, call: 1, show: 1, pay: 1, plan: 1, want: 1, need: 1, dream: 1, rest: 1, test: 1, try: 1, start: 1, stop: 1, look: 1, smell: 1, taste: 1, touch: 1, mind: 1, place: 1, point: 1, question: 1, report: 1, result: 1, sound: 1, waste: 1, watch: 1, wish: 1, support: 1, control: 1, access: 1, benefit: 1, cost: 1, end: 1, face: 1, hand: 1, light: 1, voice: 1, time: 1, money: 1, food: 1, water: 1, house: 1, home: 1, school: 1, book: 1 };

  /* ── 비교급/최상급 목록 ─────────────────────────────────────── */
  var CMP = 'better|worse|bigger|smaller|easier|harder|faster|slower|stronger|weaker|taller|shorter|older|younger|happier|busier|louder|quieter|warmer|cooler|colder|hotter|higher|lower|longer|wider|larger|greater|cheaper|nicer|closer|earlier|later|farther|further|heavier|lighter|brighter|darker|deeper|thinner|thicker|smarter|kinder|prettier|uglier|friendlier|angrier|hungrier|cleaner|healthier|richer|safer';
  var SUP = 'best|worst|biggest|smallest|easiest|hardest|fastest|slowest|strongest|tallest|shortest|oldest|youngest|happiest|busiest|highest|lowest|longest|largest|greatest|cheapest|closest|nearest|heaviest|lightest|brightest|darkest|deepest|smartest|kindest|prettiest|ugliest|friendliest|healthiest|richest|safest|nicest';
  var TOO_ADJ = 'tired|heavy|hard|difficult|easy|hot|cold|big|small|young|old|busy|expensive|weak|strong|slow|fast|late|early|far|careful|careless|kind|noisy|dark|bright|tall|short|loud|quiet|sweet|bitter|salty|spicy|sour|dry|wet|clean|dirty|thick|thin|wide|narrow|deep|high|low|long|dangerous|safe|sick|ill|hungry|thirsty|sleepy|scared|afraid|nervous|excited|bored|confusing|complicated|simple|poor|rich|foolish|silly|serious|important|necessary';
  var MUCH_ADJ = 'important|interesting|difficult|easy|happy|tired|beautiful|kind|nice|big|small|tall|old|young|busy|careful|dangerous|useful|helpful|necessary|popular|famous|serious|heavy|light|hot|cold|warm|fast|slow|strong|weak|hungry|angry|excited|surprised|worried|bored|funny|scary';
  var UNCOUNT = 'money|water|time|information|advice|furniture|homework|news|equipment|luggage|baggage|bread|rice|coffee|tea|sugar|salt|music|weather|traffic|paper|food|air|knowledge|progress|research|evidence|housework|milk|juice|cheese|meat|fruit|chocolate';
  var COUNT_PL = 'books|people|students|friends|apples|cars|pens|things|problems|questions|mistakes|children|boys|girls|cats|dogs|days|hours|times|ways|coins|trees|flowers|chairs|desks|computers|phones|games|movies|songs|stories|ideas|plans|places|rooms|doors|cities|countries|schools|teachers|members|players|options|choices|reasons|examples';
  var GERUND_ACT = 'going|coming|doing|being|having|taking|making|getting|seeing|meeting|buying|eating|reading|writing|playing|studying|working|living|leaving|starting|finishing|joining|visiting|helping|telling|saying|knowing|using|spending|finding|keeping|giving|paying|building|traveling|travelling|moving|learning|watching|hearing|winning|losing|failing|passing|trying|waiting|sitting|standing|sleeping|smoking|drinking|cooking|shopping|swimming|running|walking|dancing|singing|driving|flying|riding|opening|closing|answering|calling|asking|talking|speaking|listening|thinking|feeling|becoming|staying|returning|arriving|entering|marrying|dying|lying|putting|bringing|sending|showing|teaching|borrowing|saving|sharing|wearing|drawing|fixing|solving|choosing|deciding|hoping|planning|promising|refusing|agreeing|expecting|affording|pretending|managing|offering|hesitating|jumping|climbing|cooking';
  var INANIMATE_SUBJ = { evidence: 1, study: 1, studies: 1, data: 1, research: 1, result: 1, results: 1, survey: 1, surveys: 1, experiment: 1, experiments: 1, finding: 1, findings: 1, statistics: 1, fact: 1, facts: 1, information: 1, record: 1, records: 1, analysis: 1, observation: 1, observations: 1, this: 1, that: 1, it: 1, which: 1 };
  var TIME_NONSUBJ = { other: 1, time: 1, day: 1, night: 1, morning: 1, evening: 1, week: 1, month: 1, year: 1, way: 1, one: 1, thing: 1, us: 1, you: 1, them: 1, me: 1, him: 1, her: 1 };

  function rx(s) { return new RegExp(s, 'i'); }
  function wordBefore(src, index) {
    var pre = src.slice(Math.max(0, index - 30), index);
    var wm = pre.match(/([A-Za-z']+)\s*$/);
    return wm ? wm[1] : '';
  }
  function bePassiveBefore(src, index) {
    var pre = src.slice(Math.max(0, index - 40), index);
    return /(?:^|[^A-Za-z])(am|is|are|was|were|be|been|being|get|gets|got|getting)\s+(?:[A-Za-z]+\s+){0,2}$/i.test(pre);
  }

  var PATTERNS = [
    /* ===== 가정법·시제 ===== */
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
        var pre = src.slice(Math.max(0, m.index - 34), m.index).toLowerCase();
        /* 간접의문문(I don't know if he will ~)·as if ~ would는 정상 */
        if (/(know|knows|knew|wonder|wonders|wondered|ask|asks|asked|tell|tells|told|sure|idea|question|unclear|depends?|depended|decide|decided|check|curious|doubt|doubtful)\s*$/.test(pre)) return false;
        if (/\bas\s*$/.test(pre)) return false;
        return true;
      }
    },
    {
      id: 'time_cond_will', category: '가정법', max: 3,
      title: '시간·조건 부사절 안에 will 의심',
      re: /\b(as\s+soon\s+as|unless|until|till|by\s+the\s+time|before|after|when)\s+(I|you|he|she|we|they|it|the\s+[A-Za-z]+)\s+(will|shall)\b/gi,
      advice: '시간·조건을 나타내는 부사절(as soon as, when, until, unless, before, after 등)에서는 미래의 일이라도 현재시제를 써요. I will call you as soon as I arrive. (will arrive X)',
      accept: function (m, src) {
        var cue = String(m[1] || '').toLowerCase();
        if (cue === 'when' || cue === 'before' || cue === 'after') {
          var pre = src.slice(Math.max(0, m.index - 34), m.index).toLowerCase();
          /* 간접의문문(I don't know when he will ~)과 선행사 뒤 when은 정상 */
          if (/(know|knows|knew|wonder|wonders|wondered|ask|asks|asked|tell|tells|told|sure|idea|question|depend|depends|depended|decide|decided|check|see)\s*$/.test(pre)) return false;
          if (/\b(the\s+day|the\s+time|the\s+moment|the\s+night|the\s+year|the\s+month|the\s+week|the\s+hour)\s*$/.test(pre)) return false;
        }
        return true;
      }
    },
    {
      id: 'had_better_rather', category: '가정법', max: 2,
      title: 'had better / would rather 뒤 to부정사 의심',
      re: /\b(had|would|'d)\s+(better|rather)\s+to\s+[a-z]+\b/gi,
      advice: 'had better와 would rather 뒤에는 to 없이 동사원형을 써요. You had better see a doctor. / I would rather stay home.'
    },
    {
      id: 'it_is_time_present', category: '가정법', max: 2,
      title: 'It is time + (that) 주어 + 현재시제 의심',
      re: /\b(it\s+is|it's|it\s+was)\s+(high\s+|about\s+)?time\s+(that\s+)?(I|you|he|she|we|they)\s+(is|are|am|will|go|goes|come|comes|take|takes|get|gets|do|does|have|has|make|makes|start|starts|leave|leaves|study|studies|sleep|sleeps|stop|stops)\b/gi,
      advice: 'It is time (that) 뒤에는 가정법 과거(과거동사)를 써요. It is time you went to bed. (go X) / It is time for you to go.'
    },
    {
      id: 'wish_present', category: '가정법', max: 2,
      title: 'I wish + 주어 + 현재시제 의심',
      re: /\b(I|we|you|he|she|they)\s+wish(?:es)?\s+(I|you|he|she|we|they|it)\s+(have|has|can|is|are|am|do|does|know|knows|live|lives|go|goes|come|comes|want|wants|need|needs|get|gets|make|makes)\b/gi,
      advice: 'I wish 뒤에는 현재 사실과 반대인 가정법 과거(과거동사 / could / were)를 써요. I wish I had more time. / I wish I could fly.'
    },
    {
      id: 'as_if_was', category: '가정법', max: 2,
      title: 'as if / as though + was 의심',
      re: /\b(as\s+if|as\s+though)\s+(I|he|she|it)\s+was\b/gi,
      advice: 'as if / as though 뒤에 현재 사실과 반대되는 가정이 오면 were를 써요. He talks as if he were a doctor.'
    },
    {
      id: 'past_perfect_past', category: '시제', max: 3,
      title: 'have/had + 과거형(past) 의심 — 과거분사 자리',
      re: /\b(have|has|had)\s+(went|came|saw|ate|took|wrote|gave|ran|spoke|swam|drank|sang|began|broke|chose|drove|fell|forgot|grew|hid|knew|rode|rang|rose|threw|wore|became|drew|woke|did|was|were)\b/gi,
      advice: 'have/has/had 뒤에는 과거분사(p.p.)가 와요. have gone / had seen / has written. (have went, had saw X) 불규칙 동사의 과거형과 과거분사를 구분하세요.'
    },

    /* ===== 분사·분사구문 ===== */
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
      id: 'ed_ing_by', category: '분사', max: 3,
      title: 'by와 함께 쓰인 -ing 감정형 — 수동(-ed) 의심',
      re: /\b(was|were|is|are|been|be|felt)\s+(surprising|exciting|interesting|shocking|disappointing|confusing|annoying|boring|tiring|satisfying|frightening|amazing|embarrassing)\s+by\b/gi,
      advice: 'by 앞에서 “감정을 느끼는” 주어면 과거분사(-ed)를 써요. I was surprised by the news. / The news was surprising.'
    },
    {
      id: 'dangling_participle', category: '분사구문', max: 3,
      title: '분사구문 의미상 주어 불일치 의심 (현수분사)',
      re: /(?:^|[\n.!?]\s*|\d+[.)]\s*|예\)\s*|[①-⑩]\s*|[-*•]\s*|[:：]\s*)((?:Seeing|Walking|Looking|Hearing|Thinking|Running|Standing|Sitting|Waiting|Arriving|Opening|Using|Reading|Writing|Passing|Turning|Being|Having|Taking|Making|Trying|Wanting|Knowing|Not\s+knowing|Born))\b[^.!?\n]{0,60},\s+(?:a\s+|an\s+|the\s+|it\b|there\b|this\b|that\b)[^.!?\n]{0,40}/gi,
      advice: '분사구문의 의미상 주어는 주절의 주어와 같아야 해요. “Walking down the street, a car hit him”은 주절 주어가 a car라서 어색 → “Walking down the street, he was hit by a car.”',
      format: function (m) { return m[0].replace(/^[\s.!?]+/, '').replace(/^(?:예\)|[①-⑩]|\d+[.)])\s*/, '').trim(); }
    },

    /* ===== 수일치 ===== */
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
      id: 'everyone_have', category: '수일치', max: 3,
      title: 'everyone/each는 단수 취급 의심',
      re: /\b(everyone|everybody|someone|somebody|anyone|anybody|no\s+one|nobody|each)\s+(have|are|were|do|don't|weren't)\b/gi,
      advice: 'everyone·everybody·each·nobody는 단수로 취급해요. Everyone has / Each student is.'
    },
    {
      id: 'each_every_agree', category: '수일치', max: 3,
      title: 'each/every + 명사 + 복수동사 의심',
      re: /\b(each|every)\s+(?:of\s+)?(?:the\s+|my\s+|his\s+|her\s+|our\s+|their\s+|these\s+|those\s+)?([A-Za-z]+)\s+(are|were|have|do|don't|weren't)\b/gi,
      advice: 'each/every + 단수명사(또는 each of + 복수명사)는 단수 취급해요. Every student is / Each of the students is(has). Each of the students are (X)',
      accept: function (m) {
        var noun = String(m[2] || '').toLowerCase();
        return !TIME_NONSUBJ[noun];
      }
    },
    {
      id: 'both_and_sg', category: '수일치', max: 2,
      title: 'Both A and B + 단수동사 의심',
      re: /\bboth\s+[A-Za-z']+(?:\s+[A-Za-z']+)?\s+and\s+[A-Za-z']+(?:\s+[A-Za-z']+)?\s+(is|was|has|does)\b/gi,
      advice: 'Both A and B는 복수 취급해요. Both Tom and Jerry are / Both my brother and my sister have. (is, has X)'
    },
    {
      id: 'there_is_plural', category: '수일치', max: 3,
      title: 'There is + 복수 주어 의심',
      re: /\bthere\s+(is|was|'s)\s+(many|several|two|three|four|five|both|few)\b/gi,
      advice: '뒤에 복수 주어가 오면 There are/were를 써요. There are many reasons.'
    },
    {
      id: 'there_are_singular', category: '수일치', max: 2,
      title: 'There are + 단수 주어 의심',
      re: /\bthere\s+(are|were)\s+(a|an|one|much|little|this|that)\b(?!\s+(?:lot|number|few|couple|variety|range|great\s+deal|good\s+deal)\b)/gi,
      advice: '뒤에 단수 주어가 오면 There is/was를 써요. There is a book on the desk. (There are a book X) 단, a lot of / a number of / a few 뒤 복수명사는 There are가 맞아요.'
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
      advice: 'the number of(~의 수)는 단수 취급(is/was/has). a number of(~한 수의)는 복수 취급(are/were).',
      /* 관계사절(who/that/which)이 끼면 아래 the_number_of_distant 규칙이 원거리 수일치로 잡는다 */
      accept: function (m) { return !/\b(who|which|that)\b/i.test(m[0]); }
    },
    {
      id: 'the_number_of_distant', category: '수일치', max: 2,
      title: 'the number of + 복수명사 + 관계사절 → 단수동사 (원거리 수일치)',
      re: /\bthe\s+number\s+of\s+([A-Za-z]+)\s+(who|that|which)\s+((?:(?!\b(?:is|am|are|was|were|has|have|had|do|does|did)\b)[^.!?\n]){1,90}?)\s+(are|were|have|do)\b/gi,
      advice: 'the number of(~의 수)의 진짜 주어는 number이므로 관계사절(who/that/which ...)이 중간에 끼어도 동사는 단수(is/was/has)를 써요. 예) The number of students who joined the club is growing fast. (are X)',
      accept: function (m) {
        var noun = String(m[1] || '').toLowerCase();
        if (!looksPlural(noun) && !PLURAL_WORDS[noun] && noun !== 'data' && noun !== 'police') return false;
        return true;
      }
    },
    {
      id: 'a_number_of', category: '수일치', max: 2,
      title: 'a number of + 복수명사 → 복수동사',
      re: /\ba\s+number\s+of\b[^.!?\n]{0,40}\b(is|was|has)\b/gi,
      advice: 'a number of(~한 수의)는 “많은”이라는 뜻으로 복수 취급해요(are/were/have).'
    },

    /* ===== 태 (수동태) ===== */
    {
      id: 'intransitive_passive', category: '수동태', max: 3,
      title: '자동사·비수동 동사의 수동태 의심 (be consisted of / was occurred …)',
      re: /\b(am|is|are|was|were|be|been|being)\s+(consisted\s+of|occurred|happened|taken\s+place|appeared|disappeared|remained|existed|belonged|resembled)\b/gi,
      advice: 'consist of · occur · happen · take place · appear · disappear · remain · exist · belong · resemble은 자동사라 수동태(be + p.p.)로 쓸 수 없어요. The team consists of five members (O) / is consisted of (X), The accident happened (O) / was happened (X)',
      accept: function (m) {
        var v = String(m[2] || '').toLowerCase();
        /* was allowed to ~ 같은 정상 수동태와 겹치지 않도록 remained 등만 그대로 검사 */
        if (v === 'remained' && /\b(have|has|had)\s+been\s+remained\b/.test(m[0].toLowerCase())) return false;
        return true;
      }
    },
    {
      id: 'marry_with', category: '수동태', max: 2,
      title: 'marry with 의심 — marry(타동사) / be married to',
      re: /\b(married|marry|marries|marrying)\s+with\s+(?!two\b|three\b|four\b|five\b|six\b|a\s+child|children\b|kids?\b|no\s+children|\d)/gi,
      advice: '“~와 결혼하다”는 marry + 목적어(타동사) 또는 be married to ~예요. He married her. / He is married to her. (married with her X — 단, married with two children “아이 둘을 둔”은 정상)'
    },
    {
      id: 'enter_into_place', category: '수동태', max: 2,
      title: 'enter into + 장소 의심 — enter는 타동사',
      re: /\benter(ed|s|ing)?\s+into\s+(?:the\s+|a\s+|an\s+|my\s+|his\s+|her\s+|our\s+|their\s+)?(room|house|building|classroom|office|store|shop|restaurant|park|station|library|hospital|city|country|school|company|cafeteria|hall|gym|bank|airport)\b/gi,
      advice: '“~에 들어가다”는 enter + 목적어예요. She entered the room. (entered into the room X) 단, enter into a contract(계약을 맺다)·enter into a discussion은 가능해요.'
    },

    /* ===== 5형식·사역·목적격보어 ===== */
    {
      id: 'causative_to', category: '5형식·사역', max: 3,
      title: '사역동사 make/have/let + 목적어 + to부정사 의심',
      re: /\b(make|makes|made|making|have|has|had|having|let|lets)\s+(me|you|him|her|us|them|my\s+(?:mom|dad|mother|father|friend|friends|brother|sister|parents|teacher|dog|cat|son|daughter)|his\s+\w+|her\s+\w+|our\s+\w+|their\s+\w+|the\s+(?:boy|girl|student|students|children|kid|baby|man|woman|dog|cat|teacher|son|daughter|friend|friends|worker|workers|player|players))\s+to\s+([a-z]+)\b/gi,
      advice: '사역동사 make/have/let 뒤 목적격보어는 동사원형이에요(to 없음). He made me go. / The teacher made him rewrite the essay. 단, help는 to를 써도 돼요.',
      accept: function (m) {
        var aux = String(m[1] || '').toLowerCase();
        var v = String(m[3] || '').toLowerCase();
        /* “have you to thank for” 같은 관용 표현은 정상 */
        if (/^(have|has|had|having)$/.test(aux) && /^(thank|blame|praise)$/.test(v)) return false;
        return true;
      }
    },
    {
      id: 'passive_causative_to', category: '5형식·사역', max: 3,
      title: '5형식 수동태: be made + to부정사 확인',
      re: /\b(was|were|is|are|be|been)\s+(made|forced|asked|told|allowed|ordered)\s+(go|do|be|stay|study|work|eat|read|write|play|run|finish|wait|sit|stand|leave|come|try|buy|see|know|feel|make|take|get)\b/gi,
      advice: '능동 “He made me go”를 수동으로 바꾸면 “I was made to go” — be made 뒤에는 to를 붙여요.'
    },
    {
      id: 'be_made_adv', category: '5형식·사역', max: 3,
      title: '5형식 수동태 보어 자리 부사(-ly) 의심 (be made/kept/found + cleanly …)',
      re: /\b(am|is|are|was|were|be|been|being|got|get)\s+(made|kept|left|found|called|named|considered)\s+(happily|sadly|angrily|excitedly|quietly|calmly|peacefully|warmly|sweetly|gently|kindly|bravely|safely|seriously|silently|cleanly|easily)\b/gi,
      advice: '5형식 수동태(be made/kept/found + 목적어 + 보어)에서 보어 자리에는 형용사(clean, quiet, easy)를 써요. The room was made clean. / The room was kept quiet. (made cleanly·kept quietly X) 단, “빠르게 발견되었다”처럼 동작을 꾸미는 부사로 보면 맞을 수 있으니 뜻을 따져 보세요.'
    },
    {
      id: 'make_o_adv', category: '5형식·사역', max: 3,
      title: '5형식 목적격보어 자리 부사(-ly) 의심 (made him happily …)',
      re: /\b(made|makes|make|making|kept|keeps|keep|keeping|found|finds|find|finding)\s+(me|you|him|her|us|them|the\s+[a-z]+|his\s+[a-z]+|her\s+[a-z]+|my\s+[a-z]+|our\s+[a-z]+|their\s+[a-z]+)\s+(happily|sadly|angrily|excitedly|quietly|calmly|peacefully|warmly|sweetly|gently|kindly|bravely|safely|silently|cleanly)\b/gi,
      advice: 'make·keep·find + 목적어 뒤에 오는 목적격보어는 형용사(happy, quiet, clean)를 써요. The news made him happy. (made him happily X)',
      accept: function (m, src, end) {
        /* “found him happily playing”처럼 뒤에 분사가 이어지면 부사로 보는 게 정상 */
        var tail = src.slice(end, end + 30);
        if (/^\s+[A-Za-z]+(?:ing|ed|en)\b/i.test(tail)) return false;
        return true;
      }
    },
    {
      id: 'want_to_missing', category: '5형식·사역', max: 3,
      title: '목적격보어 자리에 to부정사(to) 누락 의심',
      re: new RegExp('\\b(want|wants|wanted|ask|asks|asked|tell|tells|told|advise|advises|advised|allow|allows|allowed|encourage|encourages|encouraged|expect|expects|expected|force|forces|forced|enable|enables|enabled|cause|causes|caused|persuade|persuades|persuaded|remind|reminds|reminded|warn|warns|warned|invite|invites|invited|order|orders|ordered|require|requires|required)\\s+(me|you|him|her|us|them|my\\s+\\w+|his\\s+\\w+|her\\s+\\w+|our\\s+\\w+|their\\s+\\w+|the\\s+\\w+)\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'want·ask·tell·allow·encourage·expect·force·enable·cause는 “목적어 + to부정사”를 써요. want me to go. (help·let·make·have는 to 없이 가능)'
    },
    {
      id: 'allow_to_missing_obj', category: '5형식·사역', max: 3,
      title: 'allow/tell/require + to부정사 — 목적어 누락 의심',
      re: new RegExp('\\b(allow|allows|allowed|allowing|permit|permits|permitted|encourage|encourages|encouraged|force|forces|forced|tell|tells|told|order|orders|ordered|require|requires|required|persuade|persuades|persuaded|remind|reminds|reminded|warn|warns|warned|invite|invites|invited|advise|advises|advised)\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'allow·tell·require·force 등은 “동사 + 목적어 + to부정사” 구조예요. The teacher allowed us to leave. (allowed to leave X) 단, 수동태 “We were allowed to leave”는 정상.',
      accept: function (m, src) { return !bePassiveBefore(src, m.index); }
    },

    /* ===== 준동사 (to부정사 vs 동명사) ===== */
    {
      id: 'prep_to_gerund', category: '준동사', max: 3,
      title: '전치사 to 뒤 동사원형 의심 (look forward to / object to / devote to + V)',
      re: new RegExp('(?:\\b(look|looks|looked|looking)\\s+forward\\s+to\\s+(?:' + BASE_V + ')\\b|\\b(object|objects|objected|objecting)\\s+to\\s+(?:' + BASE_V + ')\\b|\\b(devote|devotes|devoted|devoting|dedicate|dedicates|dedicated|dedicating)\\b[^.!?\\n]{0,45}?\\bto\\s+([a-z]+)\\b)', 'gi'),
      advice: 'look forward to · object to · devote/dedicate A to는 여기서 to가 전치사라 뒤에 동명사(-ing)가 와요. I look forward to meeting you. / He devoted his life to helping the poor. (to meet, to help X)',
      accept: function (m) {
        if (!m[4]) return true;
        var v = String(m[4] || '').toLowerCase();
        /* devote/dedicate to + 동명사(-ing)는 정상, to + 명사(work, study 등)도 정상이므로 제외 */
        if (/ing$/.test(v)) return false;
        if (NOUNISH_V[v]) return false;
        return true;
      }
    },
    {
      id: 'be_used_to_base', category: '준동사', max: 2,
      title: 'be/get used to + 동사원형 의심 — “~에 익숙하다”는 -ing',
      re: new RegExp('\\b(I|we|you|he|she|they)\\s+(?:am|is|are|was|were|have\\s+been|had\\s+been|get|gets|got|\'m|\'s|\'re)\\s+used\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: '“~에 익숙하다”는 be used to + 동명사(-ing)예요. I am used to waking up early. (to wake X) 반대로 “~하는 데 쓰이다”는 be used to + 동사원형이에요. This tool is used to cut paper.',
      accept: function (m) {
        var p = String(m[1] || '').toLowerCase();
        var pre = m[0].toLowerCase();
        if (p === 'it' || p === 'this' || p === 'that') return false;
        return true;
      }
    },
    {
      id: 'used_to_ing', category: '준동사', max: 2,
      title: 'used to + -ing 의심 — 과거 습관은 used to + 동사원형',
      re: /\b(I|we|you|he|she|they)\s+used\s+to\s+([a-z]+ing)\b/gi,
      advice: '“예전에 ~하곤 했다”는 used to + 동사원형이에요. He used to smoke. (used to smoking X) “~에 익숙하다”는 be/get used to + -ing.',
      accept: function (m, src) { return !bePassiveBefore(src, m.index); }
    },
    {
      id: 'gerund_only_to', category: '준동사', max: 3,
      title: '동명사만 목적어로 쓰는 동사 + to부정사 의심 (enjoy to go …)',
      re: new RegExp('\\b(enjoy|enjoys|enjoyed|enjoying|avoid|avoids|avoided|avoiding|finish|finishes|finished|finishing|mind|minds|minded|deny|denies|denied|admit|admits|admitted|imagine|imagines|imagined|practice|practices|practiced|quit|quits|suggest|suggests|suggested|consider|considers|considered|tolerate|tolerates|tolerated|postpone|postpones|postponed|risk|risks|risked|miss|misses|missed|give\\s+up|gives\\s+up|gave\\s+up|put\\s+off|puts\\s+off|keep\\s+on|keeps\\s+on|kept\\s+on)\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'enjoy·avoid·finish·mind·deny·admit·imagine·practice·quit·suggest·consider·postpone 등은 목적어로 동명사(-ing)를 써요. enjoy reading (enjoy to read X) / Would you mind opening the window? 단, be considered to be ~ (수동태)는 정상.',
      accept: function (m, src) {
        if (/^consider/i.test(m[1]) && /to\s+be$/i.test(m[0]) && bePassiveBefore(src, m.index)) return false;
        return true;
      }
    },
    {
      id: 'to_only_ing', category: '준동사', max: 3,
      title: 'to부정사만 목적어로 쓰는 동사 + -ing 의심 (decide going …)',
      re: new RegExp('\\b(decide|decides|decided|deciding|want|wants|wanted|wanting|hope|hopes|hoped|hoping|plan|plans|planned|planning|promise|promises|promised|refuse|refuses|refused|agree|agrees|agreed|expect|expects|expected|expecting|afford|affords|afforded|pretend|pretends|pretended|manage|manages|managed|offer|offers|offered|choose|chooses|chose|hesitate|hesitates|hesitated|fail|fails|failed|wish|wishes|wished)\\s+(' + GERUND_ACT + ')\\b', 'gi'),
      advice: 'decide·want·hope·plan·promise·refuse·agree·expect·afford·pretend·manage 등은 목적어로 to부정사를 써요. decide to go (decide going X) / He managed to finish it.',
      accept: function (m, src) {
        if (/^(plan|plans)$/i.test(m[1])) {
          var pre = src.slice(Math.max(0, m.index - 20), m.index);
          if (/(?:^|[^A-Za-z])(the|a|an|this|that|these|those|my|his|her|our|their|such|new|next|final|original|one's)\s+$/i.test(pre)) return false;
        }
        return true;
      }
    },
    {
      id: 'worth_to_v', category: '준동사', max: 2,
      title: 'be worth + to부정사 의심 — worth -ing',
      re: new RegExp('\\bworth\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'worth 뒤에는 동명사(-ing)를 써요. This book is worth reading. (worth to read X) / be worthy of + 명사·동명사.'
    },
    {
      id: 'no_use_cannot_help_to', category: '준동사', max: 2,
      title: 'It is no use / cannot help + to부정사 의심 — -ing',
      re: new RegExp('(?:\\b(it\\s+is|it\'s|it\\s+was)\\s+no\\s+use\\s+to\\s+(?:' + BASE_V + ')\\b|\\bcan(?:not|\'t)\\s+help\\s+to\\s+(?:' + BASE_V + ')\\b)', 'gi'),
      advice: 'It is no use -ing(~해도 소용없다) / cannot help -ing(~하지 않을 수 없다) / cannot help but + 동사원형. It is no use crying. (to cry X) / I can\'t help laughing. (to laugh X)'
    },
    {
      id: 'prevent_from_to', category: '준동사', max: 2,
      title: 'prevent/keep/stop + O + from to부정사 의심 — from -ing',
      re: new RegExp('(?:\\b(prevent|prevents|prevented|preventing|stop|stops|stopped|stopping|keep|keeps|kept|keeping|discourage|discourages|discouraged|protect|protects|protected)\\s+[^.!?\\n]{1,40}?\\bfrom\\s+to\\s+(?:' + BASE_V + ')\\b|\\b(prevent|prevents|prevented|stop|stops|stopped|keep|keeps|kept)\\s+(me|you|him|her|us|them|the\\s+[a-z]+)\\s+to\\s+(?:' + BASE_V + ')\\b)', 'gi'),
      advice: 'prevent/keep/stop + 목적어 + from + 동명사(-ing) 구조예요. The rain prevented us from going out. (from to go X, prevented us to go X)'
    },
    {
      id: 'spend_time_to', category: '준동사', max: 2,
      title: 'spend/waste + 시간 + to부정사 의심 — (in) -ing',
      re: new RegExp('\\b(spend|spends|spent|spending|waste|wastes|wasted|wasting)\\s+(?:a\\s+lot\\s+of\\s+|much\\s+|some\\s+|all\\s+|the\\s+|my\\s+|his\\s+|her\\s+|our\\s+|their\\s+|two\\s+|three\\s+|several\\s+)?(time|hours?|days?|years?|minutes?|weeks?|months?)\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'spend/waste + 시간 + (in) 동명사(-ing)가 자연스러워요. I spent two hours finishing my homework. (to finish X) “~하러 시간을 썼다”는 뜻이 분명하면 to부정사도 쓰이지만, 내신 어법에서는 -ing를 묻는 경우가 많아요.'
    },
    {
      id: 'have_difficulty_to', category: '준동사', max: 2,
      title: 'have difficulty/trouble + to부정사 의심 — (in) -ing',
      re: new RegExp('\\b(have|has|had|having)\\s+(?:a\\s+)?(difficulty|difficulties|trouble|hard\\s+time)\\s+to\\s+(?:' + BASE_V + ')\\b', 'gi'),
      advice: 'have difficulty/trouble (in) + 동명사(-ing) 구조예요. I had difficulty solving the problem. (to solve X) / I had a hard time understanding it.'
    },

    /* ===== 전치사 ===== */
    {
      id: 'despite_of', category: '전치사', max: 2,
      title: 'despite of 의심 — despite / in spite of',
      re: /\bdespite\s+of\b/gi,
      advice: 'despite 뒤에는 of를 쓰지 않아요. despite + 명사 / in spite of + 명사. Despite the rain, we went out. (Despite of X)'
    },
    {
      id: 'because_of_clause', category: '전치사', max: 2,
      title: 'because of + 주어 + 동사 의심 — because + 절',
      re: /\bbecause\s+of\s+(I|you|he|she|we|they|it|the\s+[a-z]+|this|that|my\s+[a-z]+)\s+(is|are|was|were|has|have|had|will|would|can|could|do|does|did|goes|go|comes|come|rains|rained|fell|made|said|feels|looked|seemed|became|happened)\b/gi,
      advice: '뒤에 “주어 + 동사” 절이 오면 because를, 명사구가 오면 because of를 써요. We stayed home because it was raining. / because of the rain.',
      accept: function (m, src, end) {
        /* “because of it, we ~”처럼 콤마로 끊기면 정상 */
        if (/^\s*,/.test(src.slice(end, end + 4))) return false;
        return true;
      }
    },
    {
      id: 'during_number', category: '전치사', max: 2,
      title: 'during + 기간 숫자 의심 — for + 기간',
      re: /\bduring\s+(two|three|four|five|six|seven|eight|nine|ten|several|many|few|\d+)\s+(years?|months?|weeks?|days?|hours?|minutes?|decades?|centuries?)\b/gi,
      advice: '“~ 동안” 기간의 길이를 말할 때는 for를 써요. I lived there for three years. (during three years X) during은 “특정 기간 중에”에 써요. during the vacation'
    },
    {
      id: 'transitive_prep', category: '전치사', max: 3,
      title: '타동사 뒤 불필요한 전치사 의심 (discuss about / resemble with / reach at)',
      re: /\b(discuss|discussed|discusses|discussing)\s+about\b|\b(resemble|resembles|resembled|resembling)\s+with\b|\breach(ed|es|ing)?\s+(?:at|to)\s+(?:the\s+|a\s+|an\s+)?(station|school|home|house|city|office|hotel|library|hospital|airport|village|company|classroom|building|park)\b|\bapproach(ed|es|ing)?\s+(?:at|to)\s+(?:the\s+|a\s+|an\s+)?(station|school|home|house|city|office|hotel|library|hospital|airport|village|company|classroom|building|park|door|gate|entrance|room|car|stop)\b/gi,
      advice: 'discuss · resemble · reach · approach는 타동사라 뒤에 전치사가 필요 없어요. discuss the problem (about X) / resembles her mother (with X) / reached the station (at X) / approached the door (to X)'
    },
    {
      id: 'explain_io_missing_to', category: '전치사', max: 2,
      title: 'explain/suggest + 사람 + 사물 의심 — to me 구조',
      re: /\b(explain|explains|explained|explaining|describe|describes|described|describing|suggest|suggests|suggested|report|reports|reported|announce|announces|announced|mention|mentions|mentioned)\s+(me|him|her|us|them)\s+(the|a|an|this|that|these|those|my|your|his|her|our|their|some|what|how|why|where|when)\b/gi,
      advice: 'explain·describe·suggest·announce + 사물 + to + 사람 구조예요. He explained the rule to me. (explained me the rule X) / He suggested a good idea to us.'
    },

    /* ===== 관계사·접속사 ===== */
    {
      id: 'most_of_cs', category: '관계사·대명사', max: 3,
      title: '콤마 + most of them/it — 접속사 없는 이어붙이기 의심',
      re: /,\s+(most|some|many|all|both|half|none|several|few|each|one|two|three)\s+of\s+(them|it|us|you)\b/gi,
      advice: '콤마만으로 두 절을 이으면 안 돼요. and/but을 넣어 “and most of them are ~”로 하거나, 접속사 없이 이으려면 “most of which are ~”처럼 관계대명사를 써요.'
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
      id: 'thing_what', category: '관계사', max: 2,
      title: 'the thing/all/everything + what 의심 → that',
      re: /\b(the\s+thing|all|everything|anything|something|nothing|the\s+best|the\s+only|the\s+first|the\s+last)\s+what\s+(I|you|he|she|we|they|it)\b/gi,
      advice: '선행사가 있으면 관계대명사 that(또는 생략)을 쓰고, what은 선행사 없이 써요. all that I need / the thing that I want. (all what I need X, the thing what I want X)'
    },
    {
      id: 'prep_that_pron', category: '관계사', max: 3,
      title: '전치사 바로 뒤 that 관계사 의심 → which/whom',
      re: /\b(in|on|at|for|with|from|about|to|of|by)\s+that\s+(I|you|he|she|we|they)\s+[a-z]+\b/gi,
      advice: '전치사 바로 뒤에는 that을 쓰지 못하고 which(사물)·whom(사람)을 써요. the house in which I live. (단 in that ~은 “~라는 점에서”라는 접속사로는 가능)'
    },
    {
      id: 'comma_that', category: '관계사', max: 2,
      title: '콤마 + that 관계대명사 의심 — 계속적 용법은 which',
      re: /,\s*that\s+(is|was|are|were|has|have|had|can|could|will|would|makes|made|looks|seems|helps|gives|lies|stands|sits)\s+[a-z]+/gi,
      advice: '콤마 뒤 계속적 용법의 관계대명사는 that을 쓰지 못하고 which를 써요. I met a girl, who is very kind. (that is X) 단, “, that is,” (즉)는 정상.',
      accept: function (m, src, end) {
        if (/^,\s*that\s+is\s*,/i.test(m[0])) return false;
        /* “that is why”처럼 새 절을 시작하는 경우는 제외 */
        if (/^is\s+(why|because|how|what|when|where)\b/i.test(m[0].replace(/^.*?that\s+/i, ''))) return false;
        return true;
      }
    },
    {
      id: 'reason_is_because', category: '관계사', max: 2,
      title: 'The reason (why) ~ is because 의심 — is that',
      re: /\bthe\s+reason\s+(?:why\s+)?[^.!?\n]{0,40}?\bis\s+because\b/gi,
      advice: 'The reason (why) ~ is that ~이 내신 어법의 정답이에요. The reason why he was late is that he missed the bus. (is because X)'
    },
    {
      id: 'prep_if', category: '관계사', max: 2,
      title: '전치사 뒤 if 의심 — whether',
      re: /\b(about|of|on|in|for|without|regarding|concerning|depending\s+on|depends\s+on|depended\s+on|based\s+on)\s+if\s+(I|you|he|she|we|they|it|the\s+[a-z]+)\b/gi,
      advice: '전치사 뒤에는 if가 아니라 whether를 써요. It depends on whether he will come. (on if X) 단, “as if”는 예외.',
      accept: function (m, src) {
        var pre = src.slice(Math.max(0, m.index - 8), m.index + 3).toLowerCase();
        if (/\bas\s+if/.test(pre + m[0].toLowerCase())) return false;
        return true;
      }
    },

    /* ===== 비교·형용사·부사·대명사 ===== */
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
      id: 'compare_double_as', category: '비교', max: 3,
      title: '이중 비교급·최상급 / as + 비교급 + as 의심 (more better, as taller as)',
      re: new RegExp('(?:\\bmore\\s+(?:' + CMP + ')\\b|\\bmost\\s+(?:' + CMP + '|' + SUP + ')\\b|\\bas\\s+(?:' + CMP + '|more|less)\\s+as\\b)', 'gi'),
      advice: '비교급에는 more를, 최상급에는 most를 겹쳐 쓰지 않아요. much better (more better X) / the tallest (most tallest X). 또 as ~ as 사이에는 원급을 써요. as tall as (as taller as X) as more as X'
    },
    {
      id: 'prefer_superior_than', category: '비교', max: 2,
      title: 'prefer/superior + than 의심 — to',
      re: /\b(prefer|prefers|preferred|preferring)\b[^.!?\n]{0,35}?\bthan\b|\b(superior|inferior|senior|junior|prior|preferable)\s+than\b/gi,
      advice: 'prefer A to B / be superior to / senior to ~처럼 비교 대상 앞에는 to를 써요. I prefer coffee to tea. (than X) 단, “prefer to walk rather than take the bus”의 rather than은 정상.',
      accept: function (m) {
        if (/rather\s+than/i.test(m[0])) return false;
        if (/prefer/i.test(m[0]) && /\bwould\s+rather\b/i.test(m[0])) return false;
        return true;
      }
    },
    {
      id: 'very_much_misuse', category: '비교', max: 3,
      title: 'very + 비교급 / much + 원급 의심 (very better, much important)',
      re: new RegExp('(?:\\bvery\\s+(?:' + CMP + '|' + SUP + '|more|less)\\b|\\bmuch\\s+(?:' + MUCH_ADJ + ')\\b)', 'gi'),
      advice: '비교급은 much/even/far/a lot으로, 원급은 very로 꾸며요. much better (very better X) / very important (much important X). 단 “my very best”, “very much better”는 정상.',
      accept: function (m) {
        if (/^very\s+(best|worst)$/i.test(m[0])) return false;
        return true;
      }
    },
    {
      id: 'too_misuse', category: '비교', max: 3,
      title: 'too ~ that / too many·much 혼동 의심 (too tired that, too many money)',
      re: new RegExp('(?:\\btoo\\s+(?:' + TOO_ADJ + ')\\s+that\\b|\\btoo\\s+many\\s+(?:' + UNCOUNT + ')\\b|\\btoo\\s+much\\s+(?:' + COUNT_PL + ')\\b)', 'gi'),
      advice: 'too + 형용사는 “너무 ~해서 …할 수 없다”일 때 too ~ to V 또는 so ~ that절을 써요. too tired to walk / so tired that I can\'t walk (too tired that X). 셀 수 있는 복수명사는 too many, 셀 수 없는 명사는 too much. too much money (too many money X) / too many books'
    },
    {
      id: 'double_negative', category: '비교', max: 2,
      title: '부정어 + 부정어 이중부정 의심 (hardly not …)',
      re: /\b(hardly|scarcely|barely|rarely|seldom)\b[^.!?\n]{0,25}?\b(not|never|no|nothing|nobody|none|nowhere)\b/gi,
      advice: 'hardly·scarcely·barely·rarely·seldom은 그 자체로 부정이므로 not·never·no를 또 쓰지 않아요. I can hardly believe it. (hardly not believe X)',
      accept: function (m) {
        if (/[,;]|\b(and|but|or|because|so|if|when)\b/i.test(m[0])) return false;
        return true;
      }
    },
    {
      id: 'another_plural', category: '형용사·부사', max: 2,
      title: 'another + 복수명사 의심 — another + 단수 / other + 복수',
      re: new RegExp('\\banother\\s+(?:' + COUNT_PL + ')\\b', 'gi'),
      advice: 'another 뒤에는 셀 수 있는 단수명사가 와요. another book / other books. (another books X)'
    },
    {
      id: 'almost_of', category: '형용사·부사', max: 2,
      title: 'almost of 의심 — most of / almost + 형용사·부사',
      re: /\balmost\s+of\b/gi,
      advice: 'almost는 “거의”라는 부사로 of와 함께 쓰지 않아요. most of the students / almost all of the students. (almost of the students X)'
    },
    {
      id: 'not_only_inversion', category: '어순', max: 2,
      title: 'Not only 문두 도치 누락 의심',
      re: /\bnot\s+only\s+(he|she|they|we|I|it|the\s+[a-z]+|my\s+[a-z]+|his\s+[a-z]+|her\s+[a-z]+)\s+(is|are|was|were|can|could|will|would|has|have|had|does|do|did|likes|like|loves|love|knows|know|wants|want|needs|need|goes|go|comes|come|plays|play|studies|study|speaks|speak)\b/gi,
      advice: 'Not only가 문장 앞에 나오면 “Not only + 동사 + 주어”로 도치해요. Not only is he smart, but he is also kind. (Not only he is smart X)'
    },
    {
      id: 'lie_lay', category: '형용사·부사', max: 2,
      title: 'lie/lay 3단 변화 혼동 의심 (lied down, was laying on)',
      re: /(?:\b(lied)\s+(down|on\s+the\s+(?:bed|sofa|couch|floor|grass|ground))\b|\b(am|is|are|was|were|be|been|being)\s+laying\s+(?:on|in|down)\b)/gi,
      advice: '“눕다”는 lie - lay - lain / 진행형은 lying이에요. He lay down on the bed. / He was lying on the bed. (lied down X, was laying X) “~을 눕히다”는 lay - laid - laid.'
    },

    /* ===== 당위성 should · 문맥(suggest) ===== */
    {
      id: 'suggest_that_s', category: '당위성 should', max: 3,
      title: 'suggest·insist·recommend + that절: (should) + 동사원형',
      re: /\b(suggest|suggests|suggested|insist|insists|insisted|recommend|recommends|recommended|demand|demands|demanded|require|requires|required|propose|proposes|proposed)\s+(?:that\s+)?(?:I|you|he|she|we|they|it|the\s+\w+|my\s+\w+|his\s+\w+|her\s+\w+|\w+)\s+(is|are|goes|does|has|takes|makes|comes|gets|gives|needs|knows|starts|finishes|reads|writes|plays|studies|works|stays)\b/gi,
      advice: '제안·요구·충고 동사 뒤 that절은 “(should) + 동사원형”이에요. He suggested that she (should) go. (goes X) 단, evidence·study처럼 “암시하다” 뜻이면 보통 평서문(was/is)을 써요.',
      accept: function (m, src) {
        /* 주어가 무생물(evidence·study·this 등)이면 “암시하다(사실 전달)”라 직설법이 정상 */
        var subj = wordBefore(src, m.index).toLowerCase();
        if (INANIMATE_SUBJ[subj]) return false;
        return true;
      }
    },
    {
      id: 'suggest_inanimate_base', category: '당위성 should', max: 3,
      title: '무생물 주어 suggest/show/indicate + that절 동사원형 의심 (evidence suggested that ~ be)',
      re: /\b(evidence|study|studies|data|research|results?|findings?|survey|surveys|statistics|facts?|experiment|experiments|analysis|observations?|information)\b[^.!?\n]{0,40}?\b(suggests?|suggested|indicates?|indicated|shows?|showed|implies?|implied|reveals?|revealed|proves?|proved)\s+that\s+(?:the\s+|a\s+|an\s+|my\s+|his\s+|her\s+|our\s+|their\s+)?[A-Za-z]+(?:\s+[A-Za-z]+){0,2}?\s+(be|go|do|have|take|make|stay|come|get|give|keep|leave|find|see|say|know|use|need|want|start|stop|remain|become|accept|adopt|attend|buy|pay|read|write|work|study|help|join|play|run|try|turn|wait|watch|report|submit|follow|obey|live|move|return|reduce|increase|improve|decrease|lower|cause|prevent|work|matter|mean)\b/gi,
      advice: 'evidence·study·data처럼 무생물 주어의 suggest/indicate/show는 “~을 암시하다·보여 주다”라는 사실 전달이라 that절에 (should) 동사원형을 쓰지 않아요. The evidence suggested that the suspect was innocent. (be innocent X) 제안·요구 주체가 사람일 때만 “(should) + 동사원형”.'
    },
    {
      id: 'suggest_o_to', category: '당위성 should', max: 2,
      title: 'suggest/recommend + 목적어 + to부정사 불가',
      re: /\b(suggest|suggests|suggested|recommend|recommends|recommended)\s+(me|you|him|her|us|them|someone)\s+to\b/gi,
      advice: 'suggest는 “suggest + 목적어 + to부정사”를 쓰지 않아요. suggest V-ing / suggest that + 주어 + (should) + 동사원형.'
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
    if (findings.length > 30) findings = findings.slice(0, 30);
    return { findings: findings, count: findings.length, length: src.length };
  }

  var api = { PATTERNS: PATTERNS, checkConcept: checkConcept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TrapCheck = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
