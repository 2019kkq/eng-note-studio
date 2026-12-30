# ✨ 영어 AI 노트 스튜디오

영어 개념을 넣으면 **① 1차 개념 검토 → ② 지적 확인·반영 → ③ 노트 작성 → ④ 2차 전체 검토 → ⑤ A4 완성**까지 7단계로 만들어 주는 검수형 노트 스튜디오입니다.
같은 노트 JSON을 **디자인 8종(① 굿노트 모눈종이 / ② 깔끔 교과서 요약 / ③ 시험 직전 치트시트 / ④ 딥그린 인포그래픽 / ⑤ 세이지 어법 끝 정리 / ⑥ CORE POINT 2단 / ⑦ 플로우차트 손필기 / ⑧ 코넬 복습 노트)**으로 재생성 없이 바로 바꿔 보고, A4로 인쇄하거나 PDF·HTML·JSON으로 내보낼 수 있어요.

- **📋 복붙 AI 전용 (0원)** — 정밀 프롬프트를 복사해 무료 **ChatGPT**(긴 노트 작성) · **Claude**(날카로운 1·2차 검토)에 붙여넣고, 받은 JSON을 붙여넣으면 즉시 완성. **입력 글 실시간 분석**이 이 글에 어울리는 AI 조합과 이유를 알려 주고, 단계별 추천 버튼에 자동으로 **추천** 배지가 붙어요.
- **원클릭 효율** — `[📋 복사 + ChatGPT 열기]` / `[📋 복사 + Claude 열기]` 한 번 → 붙여넣기(Ctrl+V) → `[📋 클립보드에서 바로 붙여넣기]`로 자동 적용. AI 답이 끊기면 **끊김 진단 + “이어서 써 줘” 프롬프트** 버튼.
- **보너스 · 샘플 체험** — 오늘 만든 **영어 어법 Part 1~4**(실제 교정 6건: 오류 3 · 주의 2 · 보완 1)로 입력 없이도 1→7단계 전 과정을 바로 체험
- ℹ️ 예전 **자동 AI(Gemini)** UI·실행 코드는 완전히 제거했어요. `api/note.js` · `vercel.json` · `.env.example` 파일은 나중에 원할 때 되살릴 수 있도록 그대로 보존하지만, 프론트에서는 **한 번도 호출하지 않아요**(`fetch('/api/note')` 0회).

---

## 1. 파일 구성

```
eng-note-studio/
├── index.html            # 7단계 스튜디오 화면 (모바일 390px · 데스크톱 1280px 반응형)
├── styles.css            # 스튜디오 UI CSS
├── render.js             # 노트 JSON → A4 HTML 렌더러 8종 + 인쇄용 NOTE_CSS
├── note_ops.js           # 긴 개념 자동 분할 · 파트별 NoteDoc 병합 · 2차 검토 패치 안전 치환 (순수 JS)
├── trap_check.js         # 단골 어법 함정 사전 체크 (브라우저 규칙 69종 · AI 호출 없음)
├── ai_reco.js            # 입력 글 실시간 분석 → 추천 AI(recommendAI) · 끊김 진단 · “이어 쓰기” 프롬프트 (순수 JS · 0원)
├── pdf_import.js         # STEP 1 .pdf 직접 불러오기 — pdf.js 브라우저 안 로컬 텍스트 추출 · 쪽 범위 · 진행률 · cMap 한국어 (서버 전송 없음)
├── samples.js            # 샘플 체험 데이터 (영어 어법 Part 1~4 · 1차 검토 · 노트 · 2차 검토)
├── app.js                # 7단계 흐름 · 복붙 AI 전용 · 프롬프트 조립 · JSON 복구/파싱 · 보관함(localStorage)
├── api/note.js           # (비활성 보존) 예전 자동 AI 서버 함수 — 프론트에서 호출하지 않음
├── vercel.json           # 함수 maxDuration 60초 · /api no-store
├── .env.example          # 환경변수 예시 (GEMINI_API_KEY · GEMINI_MODEL)
├── manifest.webmanifest  # 홈 화면 앱(PWA) 이름·아이콘
├── favicon.svg · favicon-32.png · icon-192.png · icon-512.png · apple-touch-icon.png
└── README.md
```

---

## 1.5 2차 업그레이드 (2차 검토 패치 · 긴 개념 자동 분할 · 0원 사전 체크)

- **2차 검토(`review2`) 패치 전용** — AI가 노트 JSON 전체를 다시 출력하지 않고 `autoFixes: [{ where, section?, path?, before, after, reason }]` 최소 변경 패치만 돌려줘요. 서버 `ctx3`에는 원문 `conceptText`(상한 12,000자, 초과 시 명시 문구)가 함께 들어가 “원문에서 빠진 내용” 검사가 실제로 동작하고, 앱(`note_ops.js` `applyReviewPatches`)이 현재 노트에 정확 치환해요. 못 찾은 패치는 `⚠ 직접 확인 필요`로 투명하게 표시하고, `↩ 패치 적용 되돌리기`로 원래 노트를 복원할 수 있어요. 구형 응답(수정된 `note` 전체 포함)도 호환됩니다.
- **긴 개념 자동 분할·병합** — 원문이 **2,500자**를 넘으면 문단·소제목·문장 경계로 자동 분할(파트당 최대 2,400자). 복붙 AI는 파트 선택 바로 파트별 프롬프트를 복사·적용하고 모두 모이면 하나의 `NoteDoc`으로 자동 병합(PART 번호 재정렬·중복 블록/OX/치트시트 정리). 원문이 상한을 넘으면 프롬프트에 `잘렸어요` 표시를 붙여 조용히 자르지 않아요.
- **AI 비용 0원 사전 체크** — 1단계에서 입력 즉시 `trap_check.js`가 가정법 `If I was` · 감정분사 혼동 · `with + O + 분사` · `Neither A nor B` 수일치 · `most of them` 콤마 · be/감각동사+부사 · 사역동사/5형식 수동태 · 당위성 `(should)` · 관계대명사 · 현수분사 등 **69개 패턴**을 의심 포인트로 보여 줘요. 체크한 항목은 1차 검토 프롬프트(참고 포인트)로 넘어갑니다. 오탐 가능성을 함께 안내합니다.
- **마무리** — 표지 `핵심 수정` 칸은 한 줄 최대 4칸(`Math.min(n,4)`)으로 줄바꿈, 7단계에 `‘배경 그래픽’` 켜기 안내, 보관함 모달에 **JSON 백업 내보내기 / JSON 불러오기(중복 id 합치기)** 추가.

---

## 2. (보존) 자동 AI 서버 부품 — 지금은 쓰지 않아요

복붙 AI 전용 개편으로 화면의 `⚡ 자동 AI` 버튼·모드 스위치·사진 업로드·실행 카드·API 안내를 모두 제거했고, 앱은 `/api/note`를 **한 번도 호출하지 않아요**. 아래 파일은 나중에 다시 켜고 싶을 때를 위해 손대지 않고 남겨 두었습니다.

| 파일 | 내용 |
|---|---|
| `api/note.js` | Vercel Serverless Function — 무료 Gemini 호출 · JSON 검증 · 시간차 병렬 경주(Staggered Hedge Race) |
| `vercel.json` | 함수 `maxDuration: 60`초 · `/api` no-store |
| `.env.example` | `GEMINI_API_KEY` · `GEMINI_MODEL` 예시 |

> 다시 켜려면 app.js에 모드 전환 UI와 `apiCall`을 되살리고 `GEMINI_API_KEY`를 Vercel 환경변수에 넣으면 돼요. 지금 상태로 배포해도 정적 파일만으로 100% 동작합니다.

---

## 3. 7단계 흐름

| 단계 | 화면 | 하는 일 |
|---|---|---|
| 1 | 개념 입력 | 텍스트 붙여넣기 / `.txt` 업로드 + 단원명 (학년 선택 없이 **고등 전 범위 통합 기준** 자동 적용). 🛡 0원 사전 체크 · 🎯 이 글에 어울리는 AI 조합 실시간 분석 + **🎨 추천 디자인 1줄**(`⑤ 세이지 어법 끝 정리` 등, 클릭 시 2단계로) · 사진은 ChatGPT/Claude에서 먼저 텍스트로 바꾸는 팁 |
| 2 | 디자인 선택 | 실제 완성 모습을 축소한 미리보기 카드 8종 (아래 표) · 그리드 상단 **`🎨 이 개념에 어울리는 디자인 추천`** 미니 카드(1위 이름·이유 1줄·2위 참고 · `[이 디자인 선택]` · `[🔍 크게 보기]`) + 해당 카드에 **`이 글 추천`** 배지 · 카드마다 **`🔍 크게 보기`** 버튼 → 실제 A4 시트를 풀사이즈로 크게 보고 스크롤하는 확대 미리보기 모달(`← 이전`/`다음 →` 순환 · 키보드 ←/→ · `이 디자인으로 선택` · `✕`/배경/`Esc` 닫기) |
| 3 | AI 1차 개념 검토 | 오류 · 모호한 표기 · 빠진 예외 · 오탈자 검사 → 지적 목록 |
| 4 | 지적 확인·반영 | 항목별 심각도(오류/주의/보완 제안) 배지 + **수정 근거** + **`수정 제안 반영하기` / `무시하고 유지`** 토글 + 모두 반영/무시 |
| 5 | AI 노트 작성 | 확정된(반영+유지 결정이 담긴) 개념으로 선택 디자인 구조의 **NoteDoc JSON** 생성 |
| 6 | AI 2차 전체 검토 | 누락 항목 · 앞뒤 용어 일관성 · 예외 누락 · 학년 수준 적합성 · 표기 오류 검사 → **`통과` / `수정 권장 N건`** 배지 + **자동 수정 내역(before → after)**, 고친 노트는 자동 반영 |
| 7 | 완성! | 실제 **A4 세로(210×297mm)** 미리보기 · 디자인 8종 **실시간 전환(재생성 없음)** · **인쇄 / PDF 저장** · JSON/HTML 내보내기 · **내 노트 보관함(localStorage)** (완성 시 자동 저장) |

### 디자인 8종

| # | ID | 이름 | 스타일 |
|---|---|---|---|
| ① | `goodnote` | 굿노트 모눈종이 | **5mm 모눈종이** + 파스텔 마스킹 테이프·형광펜 띠 + 손글씨(YeonSung) 제목 + 테두리 없는 열린 레이아웃 |
| ② | `textbook` | 깔끔 교과서 요약 | 순백 종이 + 딥네이비(`#11243e`) **스파인 바** + 큰 파트 번호 `01`·`02` + 카드 박스 대신 얇은 가로 구분선과 2열 정돈 타이포 (EBS·수능특강식 참고서) |
| ③ | `cheat` | 시험 직전 치트시트 | 블랙 + 네온옐로/코랄 상단 핵심 스트립 · 2쪽 초압축 2열 포켓 요약지 (공식·예외·OX 10초 스캔, 스스로 확인 문답·보조 서술은 숨김) |
| ④ | `infographic` | 딥그린 인포그래픽 | 딥그린(`#124c38`) 마스트헤드 + 오커 골드(`#c98a1e`) 포인트 + 대형 섹션 넘버링 + 부드러운 틴트 스트립 에디토리얼 매거진 |
| ⑤ | `sage_grammar` | 세이지 어법 끝 정리 | 차분한 딥세이지(`#3d6b59`) 헤더 + 미세 모눈 + 테라코타(`#c95747`) 오답 강조 + 넉넉한 행간의 열린 2단 워크북 |
| ⑥ | `core_point` | CORE POINT 2단 | 아치형 챕터 헤더 + 가운데 얇은 2단 구분선 + 검정·파랑·노랑 형광·빨강 **4색 펜** 판서 위계 |
| ⑦ | `flowchart` | 플로우차트 손필기 | 크림 캔버스 + 화살표로 이어지는 선명한 노드 + 컴팩트 라벨 필 + 빨간 밑줄 결론의 논리 도식 워크북 |
| ⑧ | `cornell` | 코넬 복습 노트 | **종이 코넬 줄노트** — 오른쪽 필기 칸 24px 가로 줄(`repeating-linear-gradient`) 위 잉크 필기 + 왼쪽 키워드 큐(번호 반복 없는 키워드·질문) + 붉은 겹세로선(`3px double #d86565`) + 복습 체크 3칸(`당일`·`1주 뒤`·`1달 뒤`) + 줄노트 `SUMMARY · 핵심 요약` · 모바일 640px 이하에서는 큐가 블록 위 라벨로 쌓임 |

### 학년 기준 — 고등 전 범위 통합 (`고1~3 전체`)

학년을 따로 나누지 않아요. 1단계에서 학년을 고르는 버튼 없이 항상 **`고1~3 전체` (고등 전 과정 통합)** 기준이 1차 검토·노트 작성·2차 검토 프롬프트(복붙 AI)에 모두 들어갑니다.

| 기준 | AI에 전달되는 내용 |
|---|---|
| `고1~3 전체` | 고등 전 과정 통합 버전. 고1 기초부터 고2 빈출 변형, 고3 수능급 심화·예외까지 빠짐없이 한 노트에 계층적으로 정리(기초 → 빈출 → 심화 표시 권장). |

### 📋 복붙 AI(0원) 최고 효율 사용법

- **🎯 입력 글 실시간 분석 — `ai_reco.js` `recommendAI(step, conceptText, traps)`**
  글자 수 · 문단/문장 수 · 0원 사전 체크 함정 수 · 킬러 문법 키워드(가정법, 분사구문, suggest/insist/recommend, 도치, 강조, 관계대명사, what/that, 수동태, 자동사, 시제, 비교, with + O, 수일치)를 순수 JS로 분석해 단계마다 추천 AI와 이유 1줄을 돌려줘요.
  - **1차·2차 검토(`review1`/`review2`) → 기본 Claude** — 함정·킬러 문법이 잡히면 “감지된 함정 4곳 · 가정법/사역동사 포함 → 미묘한 문법 오류·누락 검토는 Claude가 날카로워요.”처럼 이유가 구체적으로 바뀝니다.
  - **원샷(`oneshot`) → 입력 글 6신호 다중 점수화 동적 추천** — ① 분량(≥2500 ChatGPT +4 · ≥1800 +3 · ≥1000 +1 · <800 Claude +1) ② 사전 체크 함정(≥5 Claude +4 · ≥3 +3 · ≥1 +2 · 0 ChatGPT +1) ③ 킬러 문법 키워드(≥4 Claude +3 · ≥2 +2 · 1 +1) ④ 구조/정리 밀도(예문 줄·번호 목록·대조 표현 합계 ≥10 ChatGPT +2 · ≥6 +1) ⑤ 선택 디자인 복잡도(`ctx.design`: 인포그래픽·플로차트·코넬·치트시트 ChatGPT +1) ⑥ 영어 예문 비중(≥35% Claude +2 · ≥22% +1). 동점이면 함정 ≥1일 때 Claude, 0이면 ChatGPT.
    이유 줄은 실제 승리 요인 상위 3개와 점수 요약(`Claude 10 : ChatGPT 2`)을 보여 줘요 — 예: “함정 6곳 · 킬러 문법 5종 · 영어 예문 65% → 오류·문맥 검출이 강한 Claude 우세 (Claude 10 : ChatGPT 2)” · “장문 2,709자 · 대조/목록 32개 · 코넬 구조 → 안 끊기고 정리 안정적인 ChatGPT 우세 (ChatGPT 8 : Claude 3)”. ChatGPT 우세인데 함정이 2곳 이상이면 “함정 N곳이 감지됐으니 꼼꼼한 단계별 검토(Claude)도 추천해요.” 팁이 붙어요.
  - **노트 작성(`generate`) → 기본 ChatGPT** — 글이 길거나(1,800자 이상, 파트 3개 이상) 표·OX 구조가 많으면 “안 끊기고 긴 구조 출력이 안정적인 ChatGPT가 유리해요.” 짧은 글이라도 함정이 아주 많으면(5곳 이상) Claude로, 1차 검토를 건너뛰었으면 “1차 검토는 Claude로 먼저 거친 뒤” 한 줄 팁이 붙어요.
  - **1단계 `🎯 이 글에 어울리는 AI 조합`** 미니 카드 · **3·5·6단계 버튼 바로 위 `🎯 분석` 배지** · 추천 버튼에 자동 **추천** 배지가 입력 변화에 따라 실시간으로 바뀝니다.
- **🎨 개념별 디자인 8종 자동 추천 + 공부 목적 선택 칩 + TOP 3 — `ai_reco.js` `recommendDesign(conceptText, traps, ctx)`**
  입력 글의 실제 특징(글자 수 · 파트 수 · 사전 체크 함정 · 절차/비교/공식/복습 표현)을 순수 JS로 점수화해 8종 중 **TOP 3(1·2·3위) + 순위별 이유 1줄**을 돌려줘요.
  - **⑦ 플로우차트 손필기** — 절차·판별 순서 표현(→·단계·먼저·판별·분사구문·동사 찾기·확인·규칙)이 많을 때 (`확인`·`규칙`은 보조 신호로만 가산)
  - **⑤ 세이지 어법 끝 정리** — 사전 체크 함정 ≥ 3곳 또는 오류·예외·어법 중심(suggest·가정법·수동태·수일치·자동사·오답·함정)
  - **⑥ CORE POINT 2단** — 비교·대조(vs·차이·구분·반면·비교·능동/수동·대조)가 강할 때
  - **② 깔끔 교과서 요약** — 장문(≥ 1,800자) 또는 4파트 이상 종합 정리
  - **④ 딥그린 인포그래픽** — 중~장문(≥ 1,100자) + 파트 3개 이상 + 구조 목록 많음
  - **③ 시험 직전 치트시트** — 초단문(≤ 420자) 공식·암기 위주 (함정 ≤ 2)
  - **⑧ 코넬 복습 노트** — 복습·질문·암기형(`예)`, `핵심`, `요약`, `기억`, `중요`, `주의`) + 적정 길이(420~1,400자)
  - **① 굿노트 모눈종이** — 기본/그 외(짧은 필기·빈 입력 포함). 빈 입력이면 “개념을 입력하면 글 특징에 맞춰 추천해 드려요” 안내
  - 동점이면 `플로우차트 → 세이지 어법 → CORE POINT → 교과서 → 인포그래픽 → 치트시트 → 코넬 → 굿노트` 순. `auto` 모드에서는 이 규칙과 기존 점수가 100% 그대로예요.
  - **📚 공부 목적 선택 칩 6종(STEP 2 추천 카드 상단)** — `자동(글 분석)`(기본) · `처음 이해`(교과서 +18 · 플로우차트 +10 · 인포그래픽 +6) · `오답 정리`(세이지 어법 +18 · CORE POINT +10) · `시험 직전 암기`(치트시트 +18 · CORE POINT +10) · `복습용`(코넬 +18 · 굿노트 +10) · `태블릿 필기`(굿노트 +18 · 플로우차트 +10). 글 분석 점수 + 목적 보너스로 TOP 3를 실시간 재계산하고, 가중된 줄에는 `+18 시험 직전 암기` 태그와 `시험 직전 암기 목적 +18 · …` 이유 1줄이 붙어요. 선택한 목적은 `state.designPurpose`에 저장돼 새로고침 후에도 유지돼요(`localStorage` `engNoteStudio.prefs.v1`).
  - **STEP 2 TOP 3 카드** — 줄마다 `1위/2위/3위` · 번호 · 이름 · 목적 태그 · `점수 N` · 이유 1줄 + `[선택]`(이미 선택된 디자인이면 `✓ 선택됨`) + `[🔍 크게 보기]`(기존 모달). 아래 8종 그리드 카드에도 `추천 1위`·`2위`·`3위` 배지와 테두리가 동기화돼요.
  - **STEP 1 1줄** — `자동(글 분석)`이면 `🎨 추천 디자인: ⑤ 세이지 어법 끝 정리`, 목적을 고르면 `🎨 시험 직전 암기 기준 · 1위 ③ 시험 직전 치트시트` + `2단계에서 TOP 3 보기 →` 링크.
- **🛡️ 완성 자동 검수 (Final Quality Guard) — `note_guard.js` `NoteGuard.guard(note)`**
  노트가 적용/완성되는 순간(`applyOneShot`·`applyNote`·`commitReview2`·보관함 복원) 브라우저 안에서 AI 비용 없이 자동 정리·검수해요.
  - **자동 정리(무손실)**: AI가 흘린 괄호형 임시 메모(`(끝의 불필요한 z 삭제)`·`(오탈자 수정)`·`(수정함)`·`(원문 수정)`·`(삭제함)`·`(AI 수정)` — `(예: …)`·`(생략 가능)`·`(in that 제외)` 같은 정상 문법 괄호는 보존) · 짝 안 맞는 `++`·`**`·`~~`·`==`·`` ` `` 기호 · 구두점 앞 공백(`did I realize .` → `did I realize.`) · 연속 공백 · 빈 항목(OX·체크리스트·글머리·예문·문답·빈 블록·빈 섹션) 제거 · OX 정답 표기 정규화(`o`/`○` → `O`, `x`/`×` → `X`). 정리한 항목은 위치·전/후와 함께 모두 기록해 STEP 7 검수 카드에서 확인할 수 있어요.
  - **STEP 7 상단 컴팩트 카드**: 경고 0이면 `✅ 완성 자동 검수 통과 (기호·메모·예외 누락 없음)` 한 줄 배지(+ `🧹 자동 정리 N건`·`💡 인쇄 팁`), 1건 이상이면 접고 펼치는 `🛡️ 완성 자동 검수 — 확인 N건` 카드에 항목별 위치·내용 + `[한 줄 보완 추가]`·`[직접 고치기]` 버튼.
  - **검수 항목**: ① `in that` 예외 병기 누락(전치사 뒤 that 불가 설명만 있을 때) ② suggest·insist·recommend 당위성 규칙의 암시·시사(직설법) 예외 누락 ③ OX 무결성(빈 정답·이상한 값·빈 해설·중복 문항) ④ 사전 체크 잔존 함정(정답 예문·교정 문장만 — 오답 OX·`X` 표시 예시는 제외) ⑤ 자리표시자(`TODO`·`TBD`·`내용 입력`) ⑥ 빈 표 셀 ⑦ 닫히지 않은 괄호·따옴표 ⑧ 인쇄 팁(핵심 수정 홀수 개 — 오류 아님).
  - `[한 줄 보완 추가]`는 `final.checklist`에 안전한 보완 줄을 추가하고 재검수, `[직접 고치기]`는 해당 문장을 7단계 인라인 편집으로 바로 열고 고치는 즉시 카드가 재계산돼요. 시험지 모드에서는 카드에서도 OX 정답 값·해설·정답 표기 전/후를 가려요.
- **① 원클릭 `[📋 복사 + ChatGPT 열기]` · `[📋 복사 + Claude 열기]`** — 클릭 핸들러 안에서 동기적으로 클립보드 복사 + 새 탭(`chatgpt.com` / `claude.ai/new`, `noopener,noreferrer`) 열기 → “✅ 복사됨! ChatGPT에 붙여넣기(Ctrl+V)만 하세요”. 기존 `📋 프롬프트 복사` 버튼도 그대로 있어요.
- **📋 AI 답변 코드박스 복사 버튼** — 모든 프롬프트(한 번에 생성·1차 검토·노트 작성·2차 검토·이어 쓰기)가 **“복사 버튼이 생기도록 반드시 ```` ```json ```` 으로 시작해 ```` ``` ```` 로 끝나는 코드블록 하나 안에만 유효한 JSON 객체 하나를 출력하고, 코드블록 밖에는 어떤 설명 문장도 쓰지 마세요”**라고 지시해요. 그래서 ChatGPT · Claude 답변이 코드박스로 나오고, **코드박스 오른쪽 위 `복사(Copy)` 버튼 한 번만 눌러 오면 돼요.**
- **② `[📋 클립보드에서 바로 붙여넣기]`** — Step 3(원샷·1차 검토)·5(노트)·6(2차 검토) 답변 칸 바로 위. `navigator.clipboard.readText()`로 붙여넣고 유효한 JSON이면 자동으로 적용까지 실행해요. 권한 거절 시 “길게 누르거나 Ctrl+V” 안내 토스트.
- **③ 프롬프트 길이·예상 분량** — 복사 버튼 옆에 `약 4,687자 · 무료 횟수 1회` 표시. 3단계 탭은 `🚀 한 번에 생성 (무료 1회)` / `🪜 단계별로 하기 (꼼꼼 · 무료 3회)`.
- **④ 끊김 자동 복구 + “이어 쓰기”** — 코드펜스·앞뒤 잡담·제어문자·trailing comma·**스마트따옴표**(문자열 밖은 구문 따옴표로, 문자열 안은 `\"`로 이스케이프)를 자동 복구. 그래도 실패하면 중괄호 깊이로 **끊김을 진단**하고 “✂️ AI 답변이 중간에 끊긴 것 같아요 — 중괄호가 닫히지 않았어요” 안내와 **`[📋 “이어서 써 줘” 프롬프트 복사]`** 버튼(마지막 120자 포함)을 띄워요.
- **🚀 한 번에 생성 / 🪜 단계별로 하기** — 원샷은 3~6단계를 `{ "review1": …, "note": …, "review2": … }` JSON 하나로, 단계별은 1차 검토 → 노트 작성 → 2차 검토를 하나씩.
- **🔍 복사 전 확인 카드 · 🔎 프롬프트 검사(`Alt+I`)** — 단원명 · 학년 수준(`고1~3 전체`) · 디자인 · 원문 분량 · 글자 수 · `✅ 준비 완료` / `⚠️ 확인 필요` 상태와 7가지 점검 결과(JSON 출력 형식 규칙 항목이 ```` ```json ```` 코드블록 지시 포함 여부까지 확인)를 보여 줘요. 단원명이 비었거나 30자 미만이면 인라인 확인 배너(`그대로 복사` / `1단계로 가기`)가 뜨고 `프롬프트 전문 펼쳐 보기`로 전문을 확인할 수 있어요.

### NoteDoc JSON 한눈에

노트 1개 = **NoteDoc** JSON 하나이고, 8가지 디자인은 모두 이 하나의 JSON을 렌더링합니다(그래서 재생성 없이 디자인 전환이 즉시 돼요).

```jsonc
{
  "meta": { "title": "영어 어법", "subtitle": "필기노트", "unit": "Part 1–4 · …", "grade": "고1~3 전체", "source": "…", "tagline": "…" },
  "corrections": [ { "label": "and는 등위접속사", "sub": "절과 절을 이을 때만 동사 +1" } ],
  "sections": [
    { "badge": "PART 1", "title": "동사 형태 & 접속사", "titleEn": "VERB FORMS & CONJUNCTIONS", "accent": "sky",
      "blocks": [ /* 10종: formula · bullets · cards · table · flow · transform · example · tree · check · callout */ ] }
  ],
  "final": { "cheatRows": [ … ], "ox": [ { "statement": "…", "answer": "X", "explain": "…" } ], "checklist": [ … ] }
}
```

텍스트 강조는 세 가지뿐: `**노랑**(핵심 어구)` · `!!빨강!!(함정)` · `++민트++(정답 포인트)`.

---

## 4. 로컬에서 미리 보기

```bash
# 1) 아무 정적 서버로 열어 보기 (샘플 체험 · 복붙 AI 모드 · 8종 디자인 · 인쇄 모두 동작)
cd eng-note-studio
python3 -m http.server 8787
# → http://localhost:8787

# 2) 정적 배포
#   GitHub Pages · Vercel 어디에 올려도 정적 파일만으로 똑같이 동작해요 (서버 함수 필요 없음)
```

> 복붙 AI 전용이라 `/api/note` 서버 없이 정적 호스팅만으로 100% 동작합니다.

---

## 5. (보존) 예전 API 레퍼런스 — `POST /api/note`

> 아래는 보존된 `api/note.js`의 명세예요. **현재 프론트는 이 API를 호출하지 않습니다.**

요청 공통: `Content-Type: application/json`

| step | 본문 | 성공 응답 `data` |
|---|---|---|
| `review1` | `{ unit, grade, conceptText, images?: [{mimeType, data}] }` | `{ summary, issues: [{ id, severity, title, location, problem, evidence, suggestion, corrected }] }` |
| `generate` | `{ unit, grade, design, conceptText, accepted: [...], ignored: [...] }` | NoteDoc (`{ meta, corrections, sections, final }`) |
| `review2` | `{ unit, grade, design, note }` | `{ verdict:"pass"\|"revise", score, summary, checks[5], issues[], autoFixes[], note? }` |

- `grade`는 학년을 나누지 않고 항상 `고1~3 전체`로 정규화해요(예전 `고1`·`고2`·`고3` 값이나 저장값이 들어와도 오류 없이 통합 기준으로 매핑).
- `review2`는 `note`와 함께 `conceptText`(원문 · 상한 12,000자)를 보내면 패치 전용 응답 `data: { verdict, score, summary, checks[], issues[], autoFixes[{ where, section, path, before, after, reason }], missingFromConcept[], legacyNote }`로 정규화돼요. `note` 전체가 함께 온 구형 응답은 `legacyNote:true`로 표시하고 앱이 그대로 호환 처리합니다.
- `review1`은 `hints[]`(0원 사전 체크 참고 포인트, 최대 10줄)를 받아 프롬프트에 참고 섹션으로 넣습니다.
- 성공: `200 { ok:true, step, model, modelDefault, fallbackUsed, hedged, winnerTrigger, hedgeDelayMs, elapsedMs, thinking:{requested,level}, attempts[], meta, data, usage }` · `attempts[]` 각 항목은 `{ model, outcome, status?, ms, thinking?, reason?, startedAt, trigger }` (`trigger`: `primary`·`fallback`·`hedge`, `outcome`: `OK`·`OK_JSON_RETRY`·`ABORTED`·실패 코드·`SKIPPED_NO_TIME`)
- 키 없음: `200 { ok:false, code:"NO_API_KEY", message, setup[3], modelDefault:"gemini-helium", models[3] }`
- 잘못된 요청: `400 { ok:false, code:"BAD_REQUEST"\|"BAD_STEP" }`
- AI 응답이 JSON이 아니면: 같은 모델에 **한 번 교정 요청** → 그래도 안 맞으면 다음 예비 모델로 넘어감. 모두 실패하면 `502 { ok:false, code:"BAD_JSON"\|"TRUNCATED"\|"BAD_SCHEMA", detail }`
- 사용량 한도: `429 { ok:false, code:"RATE_LIMIT" }` · 모두 붐빔/초과: `503 { ok:false, code:"OVERLOADED"\|"TIMEOUT", message, attempts[] }` · 잘못된 키: `502 BAD_KEY`
- 모든 응답 JSON에는 배포 버전 표시 `apiVersion`(`hedge-race-1`)이 붙어요. `GET /api/note` 가 405 JSON으로 돌려주는 `apiVersion`으로 Vercel에 새 함수가 올라갔는지 API 한도 없이 확인할 수 있어요.

**시간차 병렬 경주(Staggered Hedge Race)**: 기본 순서 `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.8-flash`. (`GEMINI_MODEL`을 따로 넣으면 그 모델을 먼저, 그다음 위 예비 모델을 중복 없이 이어서 출발)
- **t=0초**: 1순위(`gemini-helium`) 단독 출발. 빠르면 여기서 끝나서 무료 한도 1회만 사용.
- **즉시 예비 전환**: 1순위가 retryable 오류(HTTP 429·5xx, `high demand`·`overloaded`·`timeout`·`not found/unsupported`)로 실패하면 **기다리지 않고 즉시** 다음 모델 출발.
- **시차 병렬 출발(hedge)**: 앞 모델이 아직 응답 중이면 `HEDGE_DELAY_MS`(review1·review2 `10000ms` / generate `12000ms`)가 지난 시점에 앞 모델을 **끊지 않고** 다음 모델을 병렬 출발. 다시 그 간격(≈2×지연: review2면 20초)이 지나면 3순위 `gemini-3.8-flash`까지 병렬 출발해서, 앞 두 모델이 느릴 때도 세 번째 모델이 건너뛰어지지 않아요. (순차 25s+25s=50s 뒤 `SKIPPED_NO_TIME`으로 3순위가 못 돌던 문제를 고친 구조)
- **승자 조건**: HTTP 200을 먼저 준 모델이 아니라 `extractJson` + `validateStep`까지 통과한 **첫 번째 유효 응답**. 깨진 JSON·스키마 불일치는 같은 모델에 한 번 교정 요청 후, 그래도 안 되면 승자로 치지 않고 다음 모델(또는 이미 돌고 있는 다른 모델)의 유효 응답을 채택. 승자가 정해지면 나머지 진행 중인 시도는 `AbortController.abort()`로 즉시 취소(`outcome:"ABORTED"`).
- **예산**: 시도별 타임아웃은 `review1·review2` 25초 / `generate` 28초, 전체 예산은 57초(Vercel `maxDuration: 60`초 안, 마감 0.5초 여유). 기본값이면 3순위 출발 20초 + 타임아웃 25초 = 45초로 예산 안에 들어와요. 무료 한도 배려를 위해 시차 간격은 환경변수 `GEMINI_HEDGE_DELAY_MS`(ms)로 조절할 수 있어요.
- 응답의 `hedged`(시차 병렬 출발이 실제로 쓰였는지)·`winnerTrigger`(`primary`/`fallback`/`hedge`)·`attempts[]`로 어느 모델이 어떻게 구출했는지 알 수 있어요.

**thinking(추론) 설정**: 정확도가 중요하므로 추론을 끄지 않고(`minimal`·끄기 안 씀) `generationConfig.thinkingConfig.thinkingLevel`을 `LOW`(추론을 켠 채로 속도를 확보하는 단계)로 보내요. 기본값 HIGH는 작은 개념도 20초 넘게 걸렸고 `MEDIUM`은 814자 1차 검토에서 25초 시도 타임아웃을 넘겨서(LIVE 실측) `LOW`로 정했어요. 환경변수 `GEMINI_THINKING_LEVEL`(MEDIUM/HIGH/XHIGH)로 더 깊은 추론을 켤 수 있고, 모델이 thinking 설정을 400으로 거부하면 같은 모델을 설정만 빼고 한 번 더 시도해요.

`api/note.js`는 이미지가 4장을 넘거나 3.6MB(base64)를 넘으면 조용히 빼고, 텍스트는 18,000자로 잘라서 Gemini에 보내요. 함수 최대 실행 시간은 `vercel.json`의 `maxDuration: 60`초예요.

---

## 6. 인쇄 · PDF 팁

- 7단계 **🖨 인쇄 / PDF 저장** → 인쇄 창에서 대상 **‘PDF로 저장’** → A4 세로 PDF가 돼요. (`@page { size: A4 portrait; margin: 0 }` + `print-color-adjust: exact`라서 모눈종이·형광펜 배경까지 그대로 찍혀요.)
- **⬇ HTML 내보내기**로 받은 파일은 CSS·폰트 링크가 들어 있는 자기완결 파일이라, 브라우저로 열어 `Ctrl/Cmd + P`로 같은 A4 PDF를 만들 수 있어요.
- **⬇ JSON 내보내기**는 노트 + 1차 검토 + 반영/유지 결정 + 2차 검토가 들어 있어 다른 기기로 옮기거나 다시 붙여넣을 수 있어요.
- **🗂 보관함 → ⬇ JSON 백업 내보내기 / ⬆ JSON 불러오기(합치기)** — PC와 아이폰의 보관함을 파일 하나로 옮겨요. 불러오면 기존 보관함을 덮어쓰지 않고 같은 `id`는 건너뛰어 합치며, 깨진 파일은 토스트만 띄우고 보관함을 그대로 둬요.
- 아이폰 사파리: 공유 → **인쇄** → 두 손가락으로 벌려 미리보기 → **‘PDF로 저장’**.

---

## 7. 테스트(검수) 요약

`work/_engnote_studio_verify/` · `work/_engnote_7themes_verify/` 에 Playwright 검수 스크립트와 스크린샷이 있어요.

- 모바일 390px · 데스크톱 1280px에서 샘플 7단계 전체 흐름, 디자인 8종(기존 3종 + 신규 4종 + 코넬) 실시간 전환, 복붙 JSON 코드펜스 파싱·오류 안내, 자동 AI 키 미설정 안내를 확인
- 신규 4종(`infographic` · `sage_grammar` · `core_point` · `flowchart`)과 경량화한 `cheat`의 A4 인쇄 PDF, 내보낸 HTML, 가로 넘침 0건 확인
- 8번째 `cornell`(코넬 복습 노트): STEP 2 카드 8장(PC 4×2 · 모바일 2열) · 상단 복습 체크(`당일`/`1주 뒤`/`1달 뒤`) · 좌측 큐/우측 필기 2단 · 하단 `SUMMARY · 핵심 요약` 구조, A4 인쇄 PDF 쪽 깨짐 0건, 기존 7종 렌더 HTML 100% 동일 유지 확인
- `api/note.js` 핸들러를 브라우저/QuickJS 샌드박스에서 직접 실행해 `NO_API_KEY`·`BAD_STEP`·`BAD_KEY`·`BAD_JSON`·정상 경로(모킹된 fetch) 검증
- 8종 디자인 시판 교재급 대개편(2026-12-29, `work/_engnote_redesign_verify/`): 8종 모두 박스 중첩을 걷어낸 아트 디렉션으로 재작성(STEP 2 카드 설명·미리보기 갱신), 검수 97/97 PASS — 데스크톱 1280px·모바일 390px 8종 즉시 전환(`state.note` 불변) · 콘솔 에러 0 · 가로 넘침 0 · `'무료'`/`'0원'` 0 · `cornell` 인쇄 PDF 3쪽(빈 쪽 0) · `cheat` 2쪽 유지 · `goodnote`·`textbook` 각 5쪽 · 단위 테스트 4종(16/16·37/37·5/5·16/16) 통과
- STEP 2 디자인 크게 보기 모달(2026-12-29, `work/_engnote_preview_verify/`): 카드 8장 각각 `🔍 크게 보기` 버튼(카드 선택과 충돌 없음) · `#designPreviewModal`이 실제 풀사이즈 시트(`renderNoteInner`, 레이아웃 794px)를 PC 794px / 모바일 390px에서는 358px로 자동 축소해 선명하게 표시 · 헤더 ①~⑧ 번호·이름·특징 + `← 이전`/`다음 →` 순환(키보드 `ArrowLeft`/`ArrowRight`) + `이 디자인으로 선택` + `✕`/배경/`Escape` 닫기 + 배경 스크롤 잠금, 검수 126/126 PASS — PC 1280×900 · 모바일 390×844, 콘솔 에러 0 · 가로 넘침 0 · `'무료'`/`'0원'` 0
- 콘솔 에러 0건 · 가로 넘침 0건
- v2 단위 테스트(Node 18): `api/note.js` review2 패치 스키마·`ctx3` conceptText·12,000자 절단 안내·큰 노트 안전 압축·hints·모델 체인/thinking LOW/JSON 복구·**시간차 병렬 경주 Case A~G**(빠른 1순위 단독 종료·시차 hedge 구출·3순위 3.8-flash 필수 실행·즉시 예비 전환·깨진 JSON/스키마 거부 후 2순위 채택·전 모델 thinking LOW·전멸 시 JSON 503+attempts), `note_ops.js` 분할(2,500자 이하 무분할·6,000자 이상 문단 경계·초장문)·병합(PART 재정렬·중복 제거·OX 10개)·패치 적용(정상/복수/미발견/경로 지정/공백 유연/중복 방지), `trap_check.js` 26개 패턴 적중·정상 문장 27개 오탐 0 — 37/37 PASS (기존 16/16 PASS)
- v2 Playwright(1280px · 390px): 기존 회귀 84/84, 신규 기능 152/152(0원 사전 체크·긴 개념 자동 분할/진행/실패 파트 재시도/병합·review2 패치/되돌리기/구형 호환·복붙 AI 파트 UI), 추가 개선 58/58(표지 4칸 줄바꿈·배경 그래픽 안내·보관함 JSON 백업/합치기/오류 보호) — ALL PASS


### 복붙 AI 전용 개편 + 입력 글 실시간 분석 검수 (2026-12-29)
- 스크립트·스크린샷: `work/_engnote_copyonly_verify/` (`unit_copyonly.js`, `e2e_copyonly.py`, `shots/`)
- **Node 단위**: `ai_reco.js` `recommendAI`/`recommendCombo`/`aiTargetUrl`/`buildContinuePrompt`/`diagnoseJson`/`looksTruncated` + 정적 검사(자동 AI UI 0건·`fetch` 0건·보존 파일 3종) **16/16 PASS** · 기존 `api/note.js` 16/16 PASS · `note_ops.js`/`trap_check.js` 37/37 PASS
- **Playwright(1280px · 390px) 356/356 PASS**
  - 자동 AI 요소 16종 0건 · 본문 문구 `자동 AI`/`Gemini`/`Vercel`/`/api/note` 0건 · 예전 `localStorage.mode='auto'` → `'copy'` 강제 전환 · 전 과정 `fetch('/api/note')` 0회 · 콘솔 에러 0 · 가로 넘침 0
  - Step 1: 681자 킬러 함정 글(함정 4곳) → `검토: Claude 추천 · 노트 작성: ChatGPT 추천` + 이유 / 긴 글(3,382자 · 2파트)로 바꾸면 즉시 `글이 3,382자 · 2파트 분할… ChatGPT` 이유 + `긴 글` 배지로 실시간 변경
  - Step 3·5·6: 추천 배지·추천 버튼 강조(`추천` pill)·반대 버튼 기본형 유지·`약 N자 · 무료 횟수 1회`·`[복사 + ChatGPT 열기]`/`[복사 + Claude 열기]`가 각각 chatgpt.com / claude.ai/new 새 탭을 열고 클립보드 내용이 프롬프트 전문과 일치·토스트 `복사됨! … 붙여넣기(Ctrl+V)만 하세요`
  - `[클립보드에서 바로 붙여넣기]`: 유효 JSON이면 자동 적용(1차 검토 2건·노트 적용), 스마트따옴표(“ ”) + 코드펜스 + 앞뒤 잡담 + trailing comma + 제어문자 응답 복구
  - 끊긴 JSON → `✂️ AI 답변이 중간에 끊긴 것 같아요 — 중괄호가 닫히지 않았어요` 진단 + `[“이어서 써 줘” 프롬프트 복사]`(마지막 120자·안내 문구 검증)
  - 회귀: 0원 사전 체크 4곳·`🔎 프롬프트 검사` 통과 5/5·긴 개념 4파트 분할→파트별 1차 검토→파트별 노트 병합(PART 1~4)·review2 패치 적용 1/1 & ↩ 되돌리기·7종 테마 즉시 전환·표지 핵심 수정 4칸(`repeat(4,minmax(0,1fr))`)·7단계 ‘배경 그래픽’ 안내·보관함 JSON 백업/합치기(신규 1·중복 1·잘못 1)·❓ 사용법 모달·샘플 7단계 흐름

### 코드블록 복사 버튼 지시 반영 검수 (2026-12-29)
- 스크립트: `work/_engnote_copyonly_verify/verify_codeblock.py` **43/43 PASS** · `unit_copyonly.js` 16/16 PASS · `unit_node.js` 37/37 PASS · `test_note_unit.js` 16/16 PASS · `e2e_copyonly.py` 356/356 PASS
- 5종 프롬프트(한 번에 생성·`review1`·`generate`·`review2`·이어 쓰기) 모두 ```` ```json ```` 코드블록 하나 안에만 출력하라는 지시와 “코드블록 밖에는 어떤 설명 문장도 쓰지 마세요”를 포함 · 구버전 “코드펜스 없이”·“마크다운 코드펜스(```)나” 0건
- `🔎 프롬프트 검사`: 4종 모두 누락·주의 0건(통과 5~7 / 적용 5~7) · 형식 항목 상세에 “```json 코드블록 지시 확인” 표시 · 코드블록 지시가 빠진 프롬프트는 “복사 버튼용 ```json 코드블록 출력 지시가 빠져 있어요” 주의로 걸러냄
- `tryParseJson`: 단일 ```` ```json ```` 코드블록 응답 + 앞뒤에 잡담이 붙은 코드블록 응답 모두 정상 파싱 (4/4) · `api/note.js` `extractJson` 코드펜스·앞뒤 설명 테스트도 37/37에 포함 통과

### 0원 사전 체크 69개 업그레이드 · '무료' 표현 정리 · 프롬프트 검사 10항목 (2026-12-29)
- 스크립트·스크린샷: `work/_engnote_traps_verify/` (`unit_traps.js`, `verify_traps.py`, `shots/`)
- **trap_check.js 26개 → 69개 패턴** — 수능 어법 29번·고등 내신 최빈출 함정만 엄선: 수일치(each/every·both A and B·there are + 단수) · 수동태/자동사(be consisted of·was occurred·was disappeared·married with·entered into) · 시제·가정법(시간·조건 부사절 will·had better to·It is time + 현재·wish + 현재·as if was·have/had + 과거형) · 준동사(look forward to / object to / devote to + 동사원형·be used to + 원형·used to -ing·동명사 전용/to부정사 전용 동사·worth to·no use/cannot help to·allow/tell + to 목적어 누락·prevent from to·spend 시간 to·have difficulty to) · 전치사(despite of·because of + 절·during + 기간·discuss about·resemble with·reach at·approach to·explain me the) · 관계사(comma that·the thing what·reason is because·prep if) · 비교(이중 비교급·as taller as·prefer/superior than·very better·much important·too tired that·too many money·another books·almost of·double negative·Not only 도치·lie/lay) · 5형식(make/keep/find + O + -ly·be made/kept/found + -ly)
- **사용자 622자 테스트 글 숨은 함정 6/6 적중**: 기존 3곳(If I was · wish I was · If it will) → `made him to rewrite`(사역동사 to) · `was made cleanly`(5형식 수동태 부사) · `evidence suggested that the suspect be`(무생물 주어 suggest + 동사원형)까지 모두 포착
- **오탐 방지**: 정상 문장 157개 + 추가 134문장(총 291문장) 오탐 0건 · `suggest_that_s`는 evidence·study·this 등 무생물 주어(암시 뜻)의 직설법을 오탐하지 않게 보완 · `if_would`는 간접의문문(I don't know if he will ~)을 제외
- **'무료'·'0원' 표현 정리** — 화면 노출 텍스트(`index.html`·`app.js`·`ai_reco.js`·`trap_check.js`)에서 `무료` 0건, `0원` 0건 (예: `무료 1회` → `1회`, `의심 4곳 · AI 0원` → `의심 4곳 · 로컬 규칙`, `AI 부르기 전 0원 사전 체크` → `AI 부르기 전 사전 체크`)
- **`🔎 프롬프트 검사` 7 → 10항목**: ⑧ 사전 체크 함정 반영(`체크 4/4개 반영`, 빠지면 주의) · ⑨ 답변 끊김 위험 미리 점검(원샷·긴 프롬프트 → `긴 글은 AI 답변이 중간에 끊길 수 있어요 → 단계별 추천`) · ⑩ 문맥(뜻) 정밀 검토 지시 확인. `buildReview1Prompt`·`buildReview2Prompt`·`buildOneShotPrompt`에 “겉모양뿐 아니라 문맥·의미(예: suggest의 제안 vs 암시, 능동 vs 수동)까지 따져 검사하라” 한 줄 추가, 한 번에 생성 프롬프트에도 사전 체크 참고 포인트 반영
- **검수 결과**: `unit_traps.js` 5/5 PASS(69개 패턴 positive 전부 적중 · 정상 문장 157개 오탐 0 · 622자 6/6 · 814자 4/4) · `unit_node.js` 37/37 · `unit_copyonly.js` 16/16 · `test_note_unit.js` 16/16 · `verify_codeblock.py` 70/70 · `e2e_copyonly.py` 368/368 · `verify_traps.py` 52/52 (1280px·390px)

### 개념별 디자인 8종 자동 추천 검수 (2026-12-29)
- 스크립트·스크린샷: `work/_engnote_design_reco_verify/` (`verify_design_reco.py`, `shots/step2_reco_1280.png`, `shots/step2_reco_390.png`)
- **Node 단위**: `work/_engnote_copyonly_verify/unit_copyonly.js` **33/33 PASS** (`recommendDesign` 8종 각 1케이스 + 빈 입력 1케이스 = 9케이스 추가, 기존 24케이스 유지) · `unit_node.js` 37/37 · `unit_traps.js` 5/5 · `test_note_unit.js` 16/16
- **Playwright(1280×900 · 390×844) 140/140 PASS**
  - STEP 1 `#aiCombo` 추천 디자인 1줄(`🎨 추천 디자인: ⑤ 세이지 어법 끝 정리`) → `[2단계에서 보기 →]` 클릭으로 STEP 2 진입
  - STEP 2 `🎨 이 개념에 어울리는 디자인 추천` 미니 카드(이름·이유 1줄·2위 참고·`[이 디자인 선택]`·`[🔍 크게 보기]`) + 추천 카드에만 `이 글 추천` 배지
  - 8종 글을 차례로 입력하며 STEP 1 1줄 · STEP 2 미니 카드 · `이 글 추천` 배지가 실시간으로 이동(PC 8종 + 모바일 2종)
  - `[이 디자인 선택]` 클릭 → `state.design` 변경 · 카드 `on` · 토스트 / `[🔍 크게 보기]` 클릭 → 기존 `#designPreviewModal`(제목·번호·`5 / 8`·시트 렌더·Esc 닫기) 정상 동작
  - 기존 기능 보존: 디자인 카드 8장 · 카드별 `🔍 크게 보기` 8개 · 모달 `← 이전`/`다음 →` 순환 · 사전 체크 패턴 69개 · 프롬프트 검사 10항목 · `한 번에 생성` 원샷 AI 추천(`🎯 분석`) 유지
  - 콘솔 에러 0 · 가로 넘침 0 · `무료`/`0원` 노출 0

### `한 번에 생성`(oneshot) 추천 AI 6신호 점수화 검수 (2026-12-29)
- 스크립트·스크린샷: `work/_engnote_oneshot_reco_verify/` (`verify_oneshot.py`, `shots/`) · 단위 테스트 `work/_engnote_copyonly_verify/unit_copyonly.js` **24/24 PASS** · `verify_oneshot.py` **140/140 PASS** (1280×900 · 390×844)
- **단위 시나리오(6신호 점수화)**: ① 짧은 킬러 글 610자·함정 6곳·킬러 문법 5종·영어 65% → `Claude 10 : ChatGPT 2` ② 초장문 3,055자·함정 0곳 → `ChatGPT 7 : Claude 4` ③ 중간 1,207자·함정 0곳·대조/목록 48개 → `ChatGPT 4 : Claude 0` ④ 중간 1,197자·함정 3곳·킬러 문법 3종·영어 89% → `Claude 7 : ChatGPT 3` ⑤ 장문 2,028자·함정 5곳 → `ChatGPT 5 : Claude 4` + 단계별 검토 팁 ⑥ 짧은 단순 글 300자·함정 0곳 → `ChatGPT 1 : Claude 1` 동점 → ChatGPT ⑦ 디자인 복잡도: 같은 글도 굿노트(3:3 동점 → Claude) ↔ 코넬·인포그래픽·치트시트·플로차트(3:4 → ChatGPT) ⑧ 경계: 1,799자 `Claude 3 : ChatGPT 2` / 1,800자 `ChatGPT 4 : Claude 3`
- **Playwright**: Step 3 `한 번에 생성` 탭에서 위 시나리오 모두 `추천` pill + 강조 버튼 실시간 전환 · 디자인 변경(굿노트 → 코넬) 시 `ctx.design` 가점으로 Claude → ChatGPT 역전 · 글 교체 시 실시간 재계산 · Step 1 조합 카드·`review1` 추천 기존 동작 유지 · 콘솔 에러 0 · `무료`/`0원` 노출 0 · 가로 넘침 0

### 📄 PDF 직접 불러오기 + 긴 글 자동 분할 미리보기·단계별 시작 검수 (2026-12-29)
- 스크립트·스크린샷: `work/_engnote_pdf_verify/` (`verify_pdf.py`, `shots/pdf_modal_1280.png`, `shots/pdf_loaded_1280.png`, `shots/step1_pdf_btn_390.png`)
- **STEP 1 `.pdf 파일 불러오기`** — `pdf_import.js`(pdf.js 3.11.174 · jsDelivr→unpkg 이중 CDN · `cMapUrl` + `cMapPacked:true` 한국어 CMap)로 100% 브라우저 안에서만 읽어요(서버 전송 없음). 실패/오프라인 시 안내 + `[다시 시도]`.
- **쪽 범위 모달 `#pdfImportModal`** — 총 쪽수·파일명·용량 표시, `시작 쪽 ~ 끝 쪽` 입력(20쪽 초과 시 기본 `1~5쪽` + `1~5쪽`/`전체` 빠른 선택), 쪽마다 `N / M쪽 읽는 중...` 진행률, 기존 글이 있으면 `뒤에 이어 붙이기`(기본)/`새로 덮어쓰기`, 단원명 자동 채움.
- **안전 처리** — 스캔본(30자 미만): “이미지로 된 스캔본 PDF라 글자를 직접 읽지 못했어요…” · 암호 PDF: “비밀번호가 걸린 PDF는 열 수 없어요.” · 잘못된 쪽 범위 안내.
- **긴 글 자동 분할 연결** — 2,500자 초과 시 STEP 1 배너 `총 N자 → M파트 · 약 M개 파트로 자동 분할 가능 (단계별로 진행 권장)` + `[나뉜 파트 미리 보기 ▾]`(번호·글자 수·첫 줄 제목) + `[1파트부터 단계별로 시작 →]`(STEP 2 분할 모드 배너 → STEP 3 단계별 파트 1).
- **조용한 잘림 방지** — 원문은 저장·분할에서 자르지 않고 내용 손실 0. `한 번에 생성`은 18,000자까지 원문 전체를 넣고, 초과 시 자르지 않고 차단 경고 + `[🪜 단계별로 하기로 전환 →]`(자동 분할)로 유도.
- **검수 결과**: `verify_pdf.py` **151/151 PASS** (PC 1280×900 · 모바일 390×844) — 실제 4쪽 한글+영어 PDF `1~2쪽` 4,407자/전체 `1~4쪽` 8,880자(6파트) 추출·3~4쪽 제외·이어 붙이기/덮어쓰기·진행률 로그·스캔본·비밀번호·25쪽(기본 1~5쪽)·32,198자 원샷 차단·9,007자 5파트 STEP 3/5 병합·콘솔 0·가로 넘침 0·`무료`/`0원` 0건. 기존 단위 테스트 91/91(33·37·5·16) 유지.

### 🎯 공부 목적 선택 칩 + 디자인 TOP 3 추천 검수 (2026-12-30)
- 스크립트·스크린샷: `work/_engnote_reco_top3_verify/` (`verify_top3.py`, `unit_top3.js`, `shots/01_pc_step2_top3_1280.png`, `shots/02_pc_purpose_switched_1280.png`, `shots/03_mobile_390.png`)
- **Node 단위**: `unit_top3.js` **9/9 PASS** (목적 6종 정의 · top3 3개/중복 없음/정렬 순서 · auto 하위 호환 · 목적 6종 순위 모두 다름 · 목적 이유 1줄 · 빈 입력 · 정적 검사) + 기존 `unit_copyonly.js` 33/33 · `unit_node.js` 37/37 · `unit_traps.js` 5/5 · `test_note_unit.js` 16/16 · `unit_u123.js` 17/17 = **117/117 PASS**
- **Playwright(1280×900 · 390×844) 130/130 PASS** — 목적 칩 6종 클릭 시 TOP 3 순위·이유 실시간 변경(6가지 순위 모두 다름) · `[선택]`/`[✓ 선택됨]` · `[🔍 크게 보기]` 모달 · 그리드 배지(`추천 1위`/`2위`/`3위`)·카드 선택 상태 동기화 · STEP 1 목적 1줄 · 새로고침 후 목적 유지(cram→tablet) · 8종 픽스처 · 긴 글 6파트 일치 · 인라인 수정 · 시험지 모드 회귀
- 회귀: `work/_engnote_u123_verify/verify_u123.py` **199/199 PASS** · 콘솔 에러 0 · 가로 넘침 0 · `무료`/`0원` 0 · `/api/note` 호출 0 · 비밀키 스캔 0

### 🛡️ 완성 자동 검수(Final Quality Guard) 검수 (2026-12-30)
- 스크립트·스크린샷: `work/_engnote_reco_top3_verify/` (`unit_guard.js`, `verify_guard.py`, `shots/04_final_guard_1280.png`, `shots/04b_guard_pass_1280.png`, `shots/05_mobile_guard_390.png`)
- **Node 단위**: `unit_guard.js` **16/16 PASS** (임시 메모 제거 + 정상 괄호 14종 보존 · 짝 안 맞는 기호 제거/짝 맞는 강조 보존 · 구두점 앞 공백 · OX 정규화 · SAMPLE.note 오탐 0 · 예외 2종 감지/보완 · 8종 경고 문제 노트 · 잔존 함정 제외 규칙 · 빈 항목 제거 · 인쇄 팁 · 정적 검사)
- **Playwright(1280×900 · 390×844) 56/56 PASS** — 예외 2건 노트 → `[한 줄 보완 추가]` 2번 → `✅ 완성 자동 검수 통과` 전환 · 문제 노트(임시 메모 + `++` + `in that` 누락 + 잘못된 OX + 자리표시자 + 빈 표 칸 + 미닫힌 괄호 + 잔존 함정) 자동 정리 19건 + 경고 8종 표시 · 직접 고치기 즉시 재계산(8→7→8) · 시험지 모드 가림 · 보관함 복원 직전 자동 검수 · 샘플 완주 통과 배지
- 회귀: `verify_top3.py` 130/130 · `verify_u123.py` 199/199 · 단위 7종 133/133
