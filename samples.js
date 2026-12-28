/* ============================================================
   샘플 체험 데이터 — 오늘 만든 「영어 어법 Part 1~4」 필기노트 +
   실제 교정 6건(오류 3 · 주의 2 · 보완 제안 1)을 그대로 담았습니다.
   - SAMPLE.conceptText : 학생이 정리한 원문(교정 전, 실수 포함)
   - SAMPLE.review1     : 1차 개념 검토 결과 (지적 목록)
   - SAMPLE.note        : 교정 반영 후 완성된 노트 JSON (디자인 3종 공용)
   - SAMPLE.review2     : 2차 전체 검토 결과 (통과 + 자동 수정 2건)
   ============================================================ */
(function () {
  'use strict';

  var conceptText = [
    '[영어 어법 Part 1~4 개념 정리 · 동암고 1학년]',
    '',
    '[Part 1] 동사 형태 & 접속사',
    '* 동사 찾기: 접속사 개수 + 1 = 문장의 본동사 개수. 관계사(that, who, which…)와 의문사도 접속사로 센다.',
    '* 접속사 4종',
    '  - 명사절 접속사: that, 5W1H 의문사, what, if / whether (if는 목적어 자리에서만)',
    '  - 형용사절 접속사: 관계대명사 that, who, whom, whose, which / 관계부사 where, when, why, how',
    '  - 부사절 접속사: 양보 although, though, even if, even though / 조건 if, unless / 이유 because, as, since / 시간 when, while, before, after, until',
    '  - 부사절 접속사: and, but, or, so, yet',
    '* 본동사가 이미 있는 자리는 준동사 자리: V-ing + 목적어 O(능동), p.p. + 목적어 X(수동). 뒤에 목적어가 있으면 V-ing, 없으면 p.p.',
    '* 자동사 appear, happen, occur, rise, fall, exist, remain은 목적어가 없어서 p.p. 불가 → 무조건 V-ing.',
    '* 4·5형식 수동 p.p.는 뒤에 명사·형용사가 남을 수 있음 (given a chance, called a genius)',
    '* 본동사가 없는 자리는 진짜 동사 자리 → ① 수일치 ② 능동 vs 수동 ③ 시제',
    '* 보기 유형: 동사 · -R-ing · p.p. · to + R(동사원형)',
    '* that 생략: I think (that) he eats. / the book (that) I bought / 추가로 the man (who is) standing there (주격 관대 + be동사 생략)',
    '* 함정: although/though ↔ despite/in spite of, because ↔ because of, while ↔ during — 전치사 뒤에는 명사만!',
    '',
    '[Part 2] 형용사 vs 부사',
    '* 명사를 수식하면 형용사 (a very tall boy), 동사를 수식하면 부사 (He runs very fast.)',
    '* 원급·비교급: make the work [as easy as possible] → 괄호를 빼면 make the work easy → 5형식 O.C 자리 → 형용사 easy',
    '* 보어 자리(be동사 뒤) → 형용사 / 수식어 자리 → 부사',
    '* 2형식 감각동사 look, sound, smell, taste, feel (+ 명사가 오면 like + 명사), 상태·변화·추측 동사 seem, appear, become, remain, stay, keep, turn, grow, get',
    '* 5형식 S + V + O + O.C: consider, keep, find, make, believe, leave',
    "* He makes me happy.의 수동태는 me be made happy.",
    '',
    '[Part 3] that vs what',
    '* that: 명사절 O, 형용사절 O / what: 명사절 O, 형용사절 X (what은 선행사를 이미 포함)',
    '* 명사 뒤 빈칸은 기본 that — the book that I bought(관계대명사, 뒤 불완전), the fact that he won(동격, 뒤 완전). 동격 that은 fact, news, idea, belief, chance 같은 추상명사 뒤.',
    '* 명사 자리(S·O·C): That he won is true.(뒤 완전 → that) / What he said was true.(뒤 불완전 → what)',
    '* 판별 순서: 빈칸 앞이 명사면 → 명사 뒤(형용사절): 뒤 불완전이면 that 관계대명사, 뒤 완전이면 that 동격 / 명사 자리면: 뒤 완전이면 that, 뒤 불완전이면 what',
    '* 예외: ① 콤마 뒤 that 불가 → , which (He passed, which was lucky.)',
    '  ② 전치사 뒤 that 불가(in that 제외), what은 가능 (interested in what he said)',
    '  ③ 4형식 간접목적어 뒤 what 가능 (She gave me what I wanted.)',
    '',
    '[Part 4] 관계대명사 vs 관계부사 · 수량형 관계사',
    '* 관계대명사(who, whom, which, that, whose + 명사): 뒤 절 불완전 — 주어·목적어 자리가 비어 있음',
    '* 관계부사(where, when, why, how): 뒤 절 완전 — 주어 + 동사가 이미 다 있음',
    '* 관계부사 = 전치사 + 관계대명사 (the house where he lives = the house in which he lives)',
    '* the way how he solved it처럼 the way와 how를 나란히 쓰는 표현도 맞다.',
    '* 수량형 (most / many / some / none of ~)',
    '  - 접속사가 없으면 관계대명사 which(사물) / whom(사람): I bought three books, most of which were boring.',
    '  - 접속사가 있으면(and, but 등) most of which를 쓴다: I bought three books, and most of which were boring.',
    '* 2형식 be동사는 보어가 아니라 주어의 수·형태만 보고 판단!'
  ].join('\n');

  var review1 = {
    summary: '전체 흐름은 좋아요. 다만 접속사 분류와 5형식 수동태에서 실제 오류 3건, 예외 누락 2건, 표현 보완 1건을 찾았어요. 특히 and를 부사절 접속사로 적은 부분은 시험 함정과 바로 이어지니 꼭 고쳐요.',
    issues: [
      {
        id: 'r1-1',
        severity: 'error',
        title: 'and를 부사절 접속사로 분류했어요',
        location: 'Part 1 · 접속사 4종 — 부사절 접속사 줄',
        problem: "and, but, or, so, yet을 '부사절 접속사'로 적었는데, 이들은 절과 절을 대등하게 잇는 등위접속사예요. 부사절 접속사로 분류하면 접속사 개수를 셀 때 함정에 빠져요.",
        evidence: 'and는 등위접속사 — 절과 절을 이을 때만 동사 +1 (apples and bananas처럼 명사와 명사를 이으면 동사는 늘지 않음).',
        suggestion: "‘등위접속사’ 칸으로 옮기고 ‘절과 절을 이을 때만 동사 +1 · 명사+명사는 X’라는 설명을 붙이세요.",
        corrected: '등위접속사: and, but, or, so, yet — 절과 절을 이을 때만 동사 +1 (apples and bananas → 동사 +1 X)'
      },
      {
        id: 'r1-2',
        severity: 'error',
        title: '5형식 수동태를 “me be made happy”로 적었어요',
        location: 'Part 2 · 5형식 — He makes me happy.',
        problem: '목적어 me가 주어로 올라가면 주격 I가 되고, be동사는 주어에 맞춰 am이 돼요. 또 목적격보어 happy는 형용사 그대로 유지해요.',
        evidence: '5형식 수동태: O → 주어(I) + be동사(am/is/are) + p.p.(made) + O.C(형용사 유지) — happily X.',
        suggestion: '‘I am made happy.’로 고치고 ‘happily X — 형용사 그대로!’ 메모를 붙이세요.',
        corrected: 'He makes me happy. → I am made happy. (happily X)'
      },
      {
        id: 'r1-3',
        severity: 'error',
        title: '접속사 and 뒤에 most of which를 썼어요',
        location: 'Part 4 · 수량형 관계사 — 접속사가 있으면',
        problem: '“…, and most of which were boring”에서 and가 이미 두 절을 이어 주고 있어요. 접속사가 있는 자리에 관계대명사 which를 또 쓰면 연결어가 겹쳐요. 이 자리에는 대명사 them이 와야 해요.',
        evidence: '접속사(and, but 등)가 있으면 관계대명사 X → 대명사 it / them (most of them). most of which는 접속사 없이 두 절을 이을 때만.',
        suggestion: '접속사가 있으면 “and most of them”, 없으면 “most of which”로 구분해 적으세요.',
        corrected: '…, and most of them were boring (접속사 O) / …, most of which were boring (접속사 X)'
      },
      {
        id: 'r1-4',
        severity: 'caution',
        title: '“-R-ing” 표기를 “V-ing”로 고쳐 쓰세요',
        location: 'Part 1 · 보기 유형',
        problem: '준동사 자리 보기 유형을 -R-ing라고 적었는데, 동사원형에 -ing를 붙인 동명사·현재분사의 표준 표기는 V-ing예요. to부정사는 to + R(동사원형)로 구분해 써요.',
        evidence: 'V-ing = 동사원형 + -ing (동명사·현재분사) / to + R = to부정사. 둘을 섞어 -R-ing로 쓰지 않음.',
        suggestion: '‘-R-ing’을 모두 ‘V-ing’로 바꿔 쓰세요.',
        corrected: '보기 유형: 동사 · V-ing · p.p. · to + R(동사원형)'
      },
      {
        id: 'r1-5',
        severity: 'caution',
        title: '보어 자리를 “be동사 뒤”만 형용사라고 적었어요',
        location: 'Part 2 · 보어 자리 / 2형식',
        problem: 'be동사 뒤만 형용사라고 적었는데, look · seem · become 같은 감각·상태변화 2형식 동사의 보어와 5형식 목적격보어(O.C) 자리도 모두 형용사가 와요. 이 예외를 빼먹으면 easily · happily 같은 부사를 고르기 쉬워요.',
        evidence: '보어 자리(2형식 be · 감각·상태변화 동사 / 5형식 O.C) → 형용사. as~as · 비교급 than은 괄호를 치고 빼 본 뒤 남은 자리로 판단.',
        suggestion: '감각·상태변화 2형식 동사(look, sound, smell, taste, feel, seem, become, remain…)와 5형식 O.C를 함께 적으세요.',
        corrected: '보어 자리 → 형용사 (2형식 be · 감각·상태변화 동사 / 5형식 O.C)'
      },
      {
        id: 'r1-6',
        severity: 'suggestion',
        title: '“the way how he solved it”는 둘 중 하나만 쓰세요',
        location: 'Part 4 · 관계부사 = 전치사 + 관계대명사',
        problem: 'the way와 how를 나란히 쓰는 표현은 표준이 아니에요. the way 또는 how 중 하나만 써요.',
        evidence: '관계부사 how는 the way와 함께 쓰지 않음 — the way he solved it O · how he solved it O.',
        suggestion: '예시를 “the way he solved it / how he solved it”로 바꿔 적으세요.',
        corrected: 'the way how X → the way he solved it O · how he solved it O'
      }
    ]
  };

  var note = {
    version: 1,
    meta: {
      title: '영어 어법',
      subtitle: '필기노트',
      unit: 'Part 1–4 · 동사 형태 & 접속사 → 관계대명사 vs 관계부사',
      subject: '영어 어법',
      grade: '고1~3 전체',
      source: '동암고 1학년 · 2026학년도 · 영어 어법 Part 1~4',
      tagline: '손필기 교정 · 기출 함정 · 시험 직전 10초 치트시트'
    },
    corrections: [
      { label: 'and는 등위접속사', sub: '절과 절을 이을 때만 동사 +1' },
      { label: 'V-ing', sub: '-R-ing 표기 교정' },
      { label: '2V·5V 보어', sub: '형용사' },
      { label: 'I am made happy', sub: 'happily X' },
      { label: 'and/but + it/them', sub: '접속사 있으면' }
    ],
    sections: [
      {
        badge: 'PART 1',
        title: '동사 형태 & 접속사',
        titleEn: 'VERB FORMS & CONJUNCTIONS',
        accent: 'sky',
        blocks: [
          {
            type: 'formula',
            tag: '1-1',
            title: '동사 찾기 — 접속사 개수 공식',
            formula: '접속사 개수 **+ 1** = 문장의 본동사 개수',
            formulaNote: '관계사(that, who, which…)와 의문사도 접속사로 센다 · 예) 접속사 2개 + 1 = 본동사 3개'
          },
          {
            type: 'bullets',
            items: [
              { text: '문장의 본동사 개수는 **접속사 개수 + 1** — 접속사마다 절이 하나씩 늘어난다', sub: '관계사(that, who, which…)와 의문사도 접속사로 센다' },
              { text: '보기 유형 : **동사 · V-ing · p.p. · to + R(동사원형)** — 손필기의 -R-ing 표기는 **V-ing**로 고쳐 쓴다', badge: '수정' }
            ]
          },
          {
            type: 'cards',
            cols: 2,
            title: '접속사 4종 — 이름과 예시',
            cards: [
              { tone: 'sky', title: '명사절 접속사', lines: ['that · 5W1H 의문사 · what · if / whether'], small: ['5W1H = who, what, where, when, why, how'], warn: '※ if는 목적어 자리에서만!' },
              { tone: 'sky', title: '형용사절 접속사', lines: ['관계대명사  that · who · whom · whose · which', '관계부사  where · when · why · how'], small: ['※ whose + 명사'] },
              { tone: 'mint', title: '부사절 접속사', lines: ['++양보++ although, though, even if, even though', '++조건++ if, unless', '++이유++ because, as, since', '++시간++ when, while, before, after, until'] },
              { tone: 'rose', title: '등위접속사', badge: '수정', head: 'and, but, or, so, yet', lines: ['!!→ 부사절 접속사 아님!!', '**절과 절을 이을 때만 동사 +1**', 'apples and bananas → 동사 +1 X'] }
            ]
          },
          {
            type: 'bullets',
            tone: 'rose',
            badge: '수정',
            title: '수정 포인트 — and는 등위접속사',
            items: [
              { text: 'and는 부사절 접속사가 아니라 **등위접속사** — 절과 절을 이을 때만 동사 +1', sub: 'apples and bananas처럼 명사와 명사를 이으면 **동사 +1 아님** — 동사는 늘지 않는다' }
            ]
          },
          {
            type: 'cards',
            cols: 2,
            arrow: true,
            tag: '1-2',
            title: '본동사 O — 준동사 자리 : V-ing / p.p. / to V',
            cards: [
              { tone: 'mint', head: 'V-ing + 목적어 O · 능동' },
              { tone: 'plain', head: 'p.p. + 목적어 X · 수동' }
            ],
            foot: '뒤에 목적어가 있나?  O → V-ing  /  X → p.p.   단, 자동사는 무조건 V-ing'
          },
          {
            type: 'bullets',
            items: [
              { text: '본동사가 이미 있는 자리는 **준동사 자리** — V-ing + 목적어 O / p.p. + 목적어 X' },
              { text: '예외 ① 자동사 : appear, happen, occur, rise, fall, exist, remain → 목적어가 없어 수동(p.p.) 불가 → **무조건 V-ing**', badge: '예외' },
              { text: '예외 ② 4·5형식 수동 p.p. : given a chance, called a genius — 뒤에 명사·형용사가 남을 수 있음', badge: '예외' }
            ]
          },
          {
            type: 'flow',
            tag: '1-3',
            title: '본동사 X — 진짜 동사 자리',
            lead: '본동사 자리에는 준동사(V-ing · p.p. · to V)가 답이 될 수 없다 → **진짜 동사를 고른다**',
            steps: ['① 수일치', '② 능동 vs 수동', '③ 시제']
          },
          {
            type: 'cards',
            cols: 3,
            title: 'that 생략 2가지 + 1',
            cards: [
              { tone: 'plain', head: 'V + (that) + N + V', sub: '명사절 목적어 that 생략', ex: 'I think (that) he eats.' },
              { tone: 'plain', head: 'N + (that) + N + V', sub: '목적격 관계대명사 생략 · 뒤 불완전', ex: 'the book (that) I bought' },
              { tone: 'mint', head: 'N + V-ing / p.p. / 형용사', badge: '추가', sub: '주격 관대 + be동사 생략', ex: 'the man (who is) standing there' }
            ],
            foot: 'N + (that) + N + V 는 목적격 관계대명사 생략 — 뒤 문장이 **불완전**한지 꼭 확인'
          },
          {
            type: 'table',
            tag: '함정',
            title: '함정 팁 — 접속사 vs 전치사',
            headers: ['접속사  (+ 절)', '전치사  (+ 명사)'],
            rows: [
              ['although / though', 'despite / in spite of'],
              ['because', 'because of'],
              ['while', 'during']
            ],
            foot: '↔ 전치사 뒤에는 명사만! — 같은 뜻이라도 접속사 뒤에는 절, 전치사 뒤에는 명사만 온다'
          },
          {
            type: 'check',
            items: [
              { q: '접속사 2개면 본동사는 몇 개?', a: '**3개** (접속사 + 1)' },
              { q: 'if는 어느 자리에서 명사절 접속사?', a: '**목적어** 자리에서만' }
            ]
          }
        ]
      },
      {
        badge: 'PART 2',
        title: '형용사 vs 부사',
        titleEn: 'ADJECTIVE vs ADVERB',
        accent: 'mint',
        blocks: [
          {
            type: 'example',
            tag: '기본',
            title: '기본 — 수식 대상으로 먼저 구분',
            items: [
              { tone: 'sky', en: 'a very tall boy', sub: 'very(부사) → tall(형용사) → boy(명사) — very가 tall을, tall이 boy를 수식', tag: '명사 수식 = 형용사' },
              { tone: 'mint', en: 'He runs very fast.', sub: 'fast(부사) → runs(동사) · very(부사) → fast(부사) — 동사를 수식하면 부사!', tag: '동사·형용사·부사 수식 = 부사' }
            ]
          },
          {
            type: 'transform',
            tone: 'rose',
            tag: '함정',
            title: '원급·비교급 — 괄호 치고 빼 본 뒤 판단!',
            from: 'make the work [as easy as possible]',
            fromBadge: '괄호 치기',
            to: 'make the work easy = S + V + O + O.C',
            toBadge: '보어 자리 → 형용사 easy O',
            foot: 'as ~ as / 비교급 than 이하는 괄호를 치고 빼 본다 → 남는 자리가 보어면 형용사'
          },
          {
            type: 'cards',
            cols: 2,
            cards: [
              { tone: 'mint', head: '보어 자리 → 형용사 (a)', sub: '2형식 be · 감각·상태변화 동사 / 5형식 O.C' },
              { tone: 'sky', head: '수식어 자리 → 부사 (adv)', sub: '1·3·4·5형식 일반 수식 (동사·형용사·부사·문장)' }
            ]
          },
          {
            type: 'bullets',
            tag: '2형식',
            title: '2형식 — 감각·상태변화 동사 + 형용사',
            items: [
              { text: '감각동사 : look, sound, smell, taste, feel (+ 명사가 오면 **like + 명사**)' },
              { text: '상태·변화·추측 동사 : seem, appear, become, remain, stay, keep, turn, grow, get' },
              { text: 'be동사뿐 아니라 **감각·상태변화 2형식 동사**와 **5형식 O.C(목적격보어)** 자리도 형용사', badge: '수정' }
            ]
          },
          {
            type: 'bullets',
            tag: '5형식',
            title: '5형식 — 목적격보어 자리도 형용사',
            items: [
              { text: 'S + V + O + O.C(형용사) : consider, keep, find, make, believe, leave' },
              { text: '5형식 수동태가 되어도 **형용사 유지** — happily X', badge: '수정' }
            ]
          },
          {
            type: 'transform',
            tone: 'mint',
            from: 'He makes me happy.',
            fromNote: 'me → 주어 I (주격으로 변경)',
            to: 'I am made happy.',
            toBadge: '형용사 유지!',
            toNote: 'happily X — 형용사 그대로!'
          },
          {
            type: 'check',
            items: [
              { q: 'as easy as possible에서 as~as를 빼면?', a: 'make the work easy → 5형식 O.C 자리 → **형용사**' },
              { q: 'He makes me happy.의 수동태?', a: '**I am made happy.** (happily X)' }
            ]
          }
        ]
      },
      {
        badge: 'PART 3',
        title: 'that vs what',
        titleEn: 'NOUN CLAUSE vs RELATIVE',
        accent: 'rose',
        blocks: [
          {
            type: 'table',
            tag: '명사절 · 형용사절',
            title: '한눈에 — that vs what',
            headers: ['', '명사절', '형용사절'],
            rows: [
              ['that', 'O', 'O'],
              ['what', 'O', 'X']
            ],
            foot: 'that : 명사절 O · 형용사절 O   /   what : 명사절 O · 형용사절 X — **what은 선행사를 이미 포함**'
          },
          {
            type: 'bullets',
            tag: '① 명사 뒤 자리',
            title: '명사 뒤 자리 — 기본은 that',
            items: [
              { text: 'what은 선행사를 이미 포함 → 명사 뒤 형용사절에는 쓸 수 없다 **what X**' },
              { text: '관계대명사 that + 불완전 — the book that I bought' },
              { text: '동격 that + 완전 — the fact that he won', sub: '동격 that은 fact, news, idea, belief, chance 같은 추상명사 뒤에 온다' }
            ]
          },
          {
            type: 'bullets',
            tag: '② 명사 자리 (S · O · C)',
            title: '명사 자리 — that + 완전 / what + 불완전',
            items: [
              { text: 'That he won is true. — that절 안이 **완전** → that' },
              { text: 'What he said was true. — said의 목적어가 빠져 **불완전** → what' }
            ]
          },
          {
            type: 'tree',
            tag: '판별 순서',
            title: '판별 순서 — 한눈에',
            question: '빈칸 앞이 명사인가?',
            branches: [
              {
                label: 'YES', head: '명사 뒤 (형용사절) → 기본 that',
                items: [
                  { cond: '뒤 절 불완전', result: 'that (관계대명사)', ex: 'the book that I bought' },
                  { cond: '뒤 절 완전', result: 'that (동격)', ex: 'the fact that he won' }
                ]
              },
              {
                label: 'NO', head: '명사 자리 (S · O · C)',
                items: [
                  { cond: '뒤 절 완전', result: 'that (명사절)', ex: 'That he won is true.' },
                  { cond: '뒤 절 불완전', result: 'what (명사절)', ex: 'What he said was true.' }
                ]
              }
            ]
          },
          {
            type: 'cards',
            cols: 3,
            tag: '예외',
            title: '꼭 챙길 예외 3가지',
            cards: [
              { tone: 'rose', title: '① 콤마(,) 뒤 that 불가', lines: ['→ 계속적 용법 : **, which O**'], ex: 'He passed, which was lucky.' },
              { tone: 'amber', title: '② 전치사 뒤 that 불가', lines: ['→ in that 제외 · **what은 가능 O**'], ex: 'interested in what he said.' },
              { tone: 'mint', title: '③ 4형식 간접목적어 뒤 what 가능', lines: ['→ what은 명사 자리(S·O·C) 어디든 O'], ex: 'She gave me [what I wanted].' }
            ]
          },
          {
            type: 'check',
            items: [
              { q: '명사 뒤 빈칸, 뒤 절이 완전하면?', a: 'that **동격**' },
              { q: 'interested in ___ he said', a: '**what** (전치사 뒤 what은 가능)' }
            ]
          }
        ]
      },
      {
        badge: 'PART 4',
        title: '관계대명사 vs 관계부사 · 수량형 관계사',
        titleEn: 'RELATIVE PRON. vs ADV.',
        accent: 'lavender',
        blocks: [
          {
            type: 'cards',
            cols: 2,
            arrow: true,
            tag: '①',
            title: '관계대명사 vs 관계부사 — 뒤 절 모양으로 구분',
            cards: [
              { tone: 'sky', head: 'N + 관계대명사', lines: ['who, which, that, whose'], sub: '뒤 절에 주어·목적어 자리가 비어 있음 → **뒤 절 불완전**' },
              { tone: 'lavender', head: 'N + 관계부사', lines: ['where, when, why, how'], sub: '뒤 절이 주어 + 동사로 이미 다 갖춰져 있음 → **뒤 절 완전**' }
            ]
          },
          {
            type: 'table',
            tag: '정리',
            title: '관계사 한눈에 — 선행사와 역할',
            headers: ['관계대명사 — 선행사가 있어야 한다', '관계부사 — 뒤 절이 완전해야 한다'],
            rows: [
              ['who — 사람 · 주격', 'where — 장소'],
              ['whom — 사람 · 목적격', 'when — 시간'],
              ['which — 사물', 'why — 이유'],
              ['that — 사람 · 사물', 'how — 방법'],
              ['whose + 명사 — 소유격', '= 전치사 + 관계대명사']
            ]
          },
          {
            type: 'bullets',
            tag: '추가',
            title: '관계부사 = 전치사 + 관계대명사 · the way how X',
            items: [
              { text: 'in / at / on / for which + 완전 — the house in which he lives = the house where he lives' },
              { text: '**the way how 나란히 쓰기 X** — the way 또는 how 둘 중 하나만 (the way he solved it O · how he solved it O)', badge: '수정' }
            ]
          },
          {
            type: 'cards',
            cols: 2,
            arrow: true,
            tag: '②',
            title: '수량형 관계사 — most / many / some / none of ~',
            cards: [
              { tone: 'sky', head: '접속사 없음', sub: '절 사이에 연결어 X → 관계대명사 **which(사물) / whom(사람)**', ex: 'I bought three books, most of which were boring.' },
              { tone: 'rose', head: '접속사 있음', badge: '수정', sub: 'and, but 등위접속사 또는 부사절 접속사 → 대명사 **it / them / him / her** (관계대명사 X)', ex: 'I bought three books, and most of them were boring.' }
            ],
            foot: '이미 접속사가 있어 관계대명사 불필요 — 접속사 O → it / them'
          },
          {
            type: 'callout',
            tone: 'amber',
            label: '2형식 be동사 팁',
            text: '앞은 주어(S), 뒤는 보어 → be동사는 보어가 아니라 **주어의 수·형태만 보고** 판단!'
          },
          {
            type: 'check',
            items: [
              { q: '접속사 and가 있으면 most of ___?', a: '**them** — 등위접속사도 접속사!' },
              { q: '접속사 없이 , most of ___', a: '**which / whom**' }
            ]
          }
        ]
      }
    ],
    final: {
      badge: 'FINAL',
      title: '시험 직전 10초 점검',
      titleEn: 'FINAL CHECK · 10 SECONDS',
      cheatRows: [
        { key: 'and', value: '**등위접속사** — 절과 절을 이을 때만 동사 +1 (apples and bananas X)' },
        { key: '동사 vs 준동사', value: '절 개수 = 본동사 개수 (**접속사 + 1**)' },
        { key: 'V-ing vs p.p.', value: '목적어 유무 + **자동사면 무조건 V-ing**' },
        { key: '형용사 vs 부사', value: 'as~as 빼고 **보어 자리**(2형식 감각·상태변화 / 5형식 O.C)면 형용사' },
        { key: 'that vs what', value: '명사 자리: 완전 = that / 불완전 = what (명사 뒤는 기본 that)' },
        { key: '관대 vs 관부', value: '불완전 = 관대 / 완전 = 관부 · 전치사 + 관대' },
        { key: 'most of which / it', value: '접속사 X = which·whom / 접속사 O(and, but 포함) = it·them' }
      ],
      ox: [
        { statement: 'and는 부사절 접속사라 접속사 개수에 넣는다.', answer: 'X', explain: '등위접속사 — 절과 절을 이을 때만 동사 +1' },
        { statement: 'apples and bananas에서 동사는 2개다.', answer: 'X', explain: '동사 +1 아님 (명사와 명사)' },
        { statement: 'appear, happen, occur 같은 자동사는 목적어가 없어 p.p.가 될 수 없다.', answer: 'O', explain: '수동 불가 → 무조건 V-ing' },
        { statement: 'as easy as possible에서 as~as를 빼면 O.C 자리라 부사 easily가 맞다.', answer: 'X', explain: '보어 자리 → 형용사 easy' },
        { statement: '감각·상태변화 2형식 동사(look, seem, become…) 뒤에는 형용사가 온다.', answer: 'O', explain: '2형식 보어 자리 → 형용사' },
        { statement: 'He makes me happy.의 수동태는 I am made happily.', answer: 'X', explain: 'I am made happy (형용사 유지)' },
        { statement: '콤마 뒤에는 that 대신 , which를 쓴다.', answer: 'O', explain: '계속적 용법' },
        { statement: '전치사 뒤에는 that을 쓸 수 없다. (in that 제외)', answer: 'O', explain: 'what은 전치사 뒤 가능' },
        { statement: 'the way how he solved it는 맞는 표현이다.', answer: 'X', explain: 'the way he solved it / how he solved it' },
        { statement: '“I bought three books, and most of them…”에서 등위접속사 and가 있으므로 them이 맞다.', answer: 'O', explain: '접속사 있으면 it / them' }
      ],
      checklist: [
        'and는 등위접속사 — 절과 절을 이을 때만 동사 +1',
        '-R-ing 표기 → V-ing 로 고쳐 쓰기',
        '원급·비교급은 괄호 빼고 보어 자리면 형용사',
        '5형식 수동태 I am made happy (happily X)',
        '접속사 있으면 and/but + it/them · 없으면 most of which'
      ],
      checklistNote: '굿노트에서 직접 체크하며 복습 · 시험 전 한 번 더'
    }
  };

  var review2 = {
    verdict: 'pass',
    score: 96,
    summary: '선택한 디자인 구조에 맞게 개념이 빠짐없이 들어갔고, 1차 검토 반영 사항이 모두 노트에 반영됐어요. 표기·예시 2건을 자동 수정한 뒤 최종 통과예요.',
    checks: [
      { area: '누락 항목', status: 'ok', detail: 'Part 1~4 핵심 개념, 스스로 확인 문답 5곳, 시험 직전 점검이 모두 들어 있어요.' },
      { area: '앞뒤 용어 일관성', status: 'ok', detail: '‘등위접속사’, ‘V-ing’, ‘목적격보어(O.C)’ 용어가 모든 파트에서 같은 이름으로 쓰였어요.' },
      { area: '예외 누락', status: 'ok', detail: '자동사 V-ing, 4·5형식 수동 p.p., 콤마·전치사 뒤 that 불가, the way how 금지까지 들어 있어요.' },
      { area: '학년 수준 적합성', status: 'ok', detail: '고등 전 범위 통합 기준에 맞춰 기초부터 수능급 예외까지 계층적으로 담고, 어려운 예외는 ‘예외’ 배지로 따로 표시했어요.' },
      { area: '표기 오류', status: 'warn', detail: '예시 문장 마침표 누락 1건과 조사 어색함 1건을 자동 수정했어요.' }
    ],
    issues: [
      { id: 'r2-1', severity: 'caution', title: '예시 문장 마침표 누락', detail: '‘interested in what he said’에 마침표가 없었어요.', fixed: true, fixNote: '마침표를 붙여 정리했어요.' },
      { id: 'r2-2', severity: 'suggestion', title: '카드 아래 설명의 조사 어색함', detail: '‘뒤 문장 불완전한지 꼭 확인’이 어색했어요.', fixed: true, fixNote: '‘뒤 문장이 불완전한지 꼭 확인’으로 다듬었어요.' }
    ],
    autoFixes: [
      { where: 'Part 3 · 예외 3가지 — ② 전치사 뒤', before: 'interested in what he said', after: 'interested in what he said.', reason: '예시 문장 마침표 누락 보완' },
      { where: 'Part 1 · that 생략 카드 하단', before: '…뒤 문장 불완전한지 꼭 확인', after: '…뒤 문장이 불완전한지 꼭 확인', reason: '조사·문장 성분 보완' }
    ]
  };

  window.SAMPLE = {
    unit: 'Part 1~4 · 동사 형태 & 접속사 ~ 수량형 관계사',
    grade: '고1~3 전체',
    design: 'goodnote',
    conceptText: conceptText,
    review1: review1,
    note: note,
    review2: review2
  };
})();
