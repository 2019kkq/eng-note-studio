# ✨ 영어 AI 노트 스튜디오

영어 개념을 넣으면 **① 1차 개념 검토 → ② 지적 확인·반영 → ③ 노트 작성 → ④ 2차 전체 검토 → ⑤ A4 완성**까지 7단계로 만들어 주는 검수형 노트 스튜디오입니다.
같은 노트 JSON을 **디자인 7종(① 굿노트 모눈종이 / ② 깔끔 교과서 요약 / ③ 시험 직전 치트시트 / ④ 딥그린 인포그래픽 / ⑤ 세이지 어법 끝 정리 / ⑥ CORE POINT 2단 / ⑦ 플로우차트 손필기)**으로 재생성 없이 바로 바꿔 보고, A4로 인쇄하거나 PDF·HTML·JSON으로 내보낼 수 있어요.

- **모드 A · 자동 AI** — Vercel Serverless(`api/note.js`) + 무료 **Gemini API**가 3·5·6단계를 사이트 안에서 직접 실행
- **모드 B · 복붙 AI (0원)** — 정밀 프롬프트를 복사해 ChatGPT · Gemini · Claude 등 원하는 최상급 AI에 붙여넣고, 받은 JSON을 붙여넣으면 즉시 완성
- **보너스 · 샘플 체험** — 오늘 만든 **영어 어법 Part 1~4**(실제 교정 6건: 오류 3 · 주의 2 · 보완 1)로 API 키 없이도 1→7단계 전 과정을 바로 체험

---

## 1. 파일 구성

```
eng-note-studio/
├── index.html            # 7단계 스튜디오 화면 (모바일 390px · 데스크톱 1280px 반응형)
├── styles.css            # 스튜디오 UI CSS
├── render.js             # 노트 JSON → A4 HTML 렌더러 7종 + 인쇄용 NOTE_CSS
├── note_ops.js           # 긴 개념 자동 분할 · 파트별 NoteDoc 병합 · 2차 검토 패치 안전 치환 (순수 JS)
├── trap_check.js         # 0원 단골 어법 함정 사전 체크 (브라우저 규칙 26종 · AI 호출 없음)
├── samples.js            # 샘플 체험 데이터 (영어 어법 Part 1~4 · 1차 검토 · 노트 · 2차 검토)
├── app.js                # 7단계 흐름 · 두 모드 · 프롬프트 조립 · JSON 파싱 · 보관함(localStorage)
├── api/note.js           # Vercel Serverless Function (Gemini 호출 · JSON 검증 · 키 미설정 안내)
├── vercel.json           # 함수 maxDuration 60초 · /api no-store
├── .env.example          # 환경변수 예시 (GEMINI_API_KEY · GEMINI_MODEL)
├── manifest.webmanifest  # 홈 화면 앱(PWA) 이름·아이콘
├── favicon.svg · favicon-32.png · icon-192.png · icon-512.png · apple-touch-icon.png
└── README.md
```

---

## 1.5 2차 업그레이드 (2차 검토 패치 · 긴 개념 자동 분할 · 0원 사전 체크)

- **2차 검토(`review2`) 패치 전용** — AI가 노트 JSON 전체를 다시 출력하지 않고 `autoFixes: [{ where, section?, path?, before, after, reason }]` 최소 변경 패치만 돌려줘요. 서버 `ctx3`에는 원문 `conceptText`(상한 12,000자, 초과 시 명시 문구)가 함께 들어가 “원문에서 빠진 내용” 검사가 실제로 동작하고, 앱(`note_ops.js` `applyReviewPatches`)이 현재 노트에 정확 치환해요. 못 찾은 패치는 `⚠ 직접 확인 필요`로 투명하게 표시하고, `↩ 패치 적용 되돌리기`로 원래 노트를 복원할 수 있어요. 구형 응답(수정된 `note` 전체 포함)도 호환됩니다.
- **긴 개념 자동 분할·병합** — 원문이 **2,500자**를 넘으면 문단·소제목·문장 경계로 자동 분할(파트당 최대 2,400자). 자동 AI는 파트별로 1차 검토 → 노트 작성 후 하나의 `NoteDoc`으로 병합(PART 번호 재정렬·중복 블록/OX/치트시트 정리)하고 진행 표(`1/4 파트 만드는 중…`) · 실패한 파트만 재시도 버튼을 보여 줘요. 복붙 AI는 파트 선택 바로 파트별 프롬프트를 복사·적용하고 모두 모이면 자동 병합. 원문이 상한을 넘으면 프롬프트에 `잘렸어요` 표시를 붙여 조용히 자르지 않아요.
- **AI 비용 0원 사전 체크** — 1단계에서 입력 즉시 `trap_check.js`가 가정법 `If I was` · 감정분사 혼동 · `with + O + 분사` · `Neither A nor B` 수일치 · `most of them` 콤마 · be/감각동사+부사 · 사역동사/5형식 수동태 · 당위성 `(should)` · 관계대명사 · 현수분사 등 26개 패턴을 의심 포인트로 보여 줘요. 체크한 항목은 1차 검토 프롬프트(자동 AI `hints` / 복붙 AI 참고 포인트)로 넘어갑니다. 오탐 가능성을 함께 안내합니다.
- **마무리** — 표지 `핵심 수정` 칸은 한 줄 최대 4칸(`Math.min(n,4)`)으로 줄바꿈, 7단계에 `‘배경 그래픽’` 켜기 안내, 보관함 모달에 **JSON 백업 내보내기 / JSON 불러오기(중복 id 합치기)** 추가.

---

## 2. 3분 설정 가이드 (자동 AI 모드 켜기)

> API 키를 아직 안 넣어도 **샘플 체험**과 **복붙 AI 모드(0원)**는 그대로 됩니다.

### ① 무료 Gemini API 키 만들기 (1분 · 카드 등록 없음)

1. <https://aistudio.google.com/apikey> 에 접속해 Google 계정으로 로그인
2. **API 키 만들기 (Get API key)** → 새 프로젝트로 키를 만들어요
3. `AIza…` 로 시작하는 키를 복사

> 2026-12 기준 Google AI Studio **무료 티어**에서 쓸 수 있는 최신 고성능 모델은 **`gemini-helium`** (2026-12-18 출시 · 이미지 입력 지원 · 무료)입니다. 이 앱의 **기본 모델**이에요. `gemini-helium`이 `high demand` 등으로 응답하지 못하면 `gemini-4-hydrogen` → `gemini-3.8-flash` 순서로 자동으로 넘어가요. (`GEMINI_MODEL`로 다른 모델을 먼저 쓰게 할 수 있어요. 유료 최상급은 `gemini-4-carbon`, `gemini-4-neon`이고, `gemini-2.5-flash`·`gemini-2.5-pro`는 2026-10-20 종료돼 쓰지 않아요.)

### ② Vercel에 올리고 환경변수 넣기 (2분)

1. Vercel 대시보드 → **Add New… → Project** → 이 폴더(`eng-note-studio`)를 Git 저장소로 올리거나 폴더째 끌어다 놓아요
2. **Settings → Environment Variables** 에서

   | Name | Value |
   |---|---|
   | `GEMINI_API_KEY` | 위에서 복사한 무료 키 |
   | `GEMINI_MODEL` | (선택) 비워 두면 `gemini-helium` · `gemini-4-carbon` 등으로 교체 가능 |

3. **Deployments → 최신 배포 → ⋯ → Redeploy** 를 한 번 누르면 끝!
4. 사이트 상단에서 **⚡ 자동 AI** 를 고르고 3단계의 **[1차 검토 시작]** 을 누르면 실제 Gemini가 실행돼요.

**안전성**: API 키는 Vercel 서버 환경변수(`process.env.GEMINI_API_KEY`)에서만 읽고, 브라우저 코드·응답 어디에도 키를 넣지 않습니다. 이미지·개념은 이 자동 AI 모드에서만 브라우저 → `/api/note` → Gemini로 전송되고, 복붙 AI 모드에서는 아무것도 서버로 보내지 않아요.

### 키를 안 넣었을 때

- 자동 AI 단계를 누르면 → HTTP 200 + `{ ok:false, code:"NO_API_KEY" }` 로 응답하고, 화면에는 **3줄 설정 가이드 + [복붙 AI 모드로 전환] + [샘플 결과로 보기]** 카드가 떠요.
- 로컬 파일/정적 서버처럼 `/api/note`가 아예 없는 곳이면 → `NO_ENDPOINT`로 인식해 “Vercel에 올리면 켜져요” 안내와 같은 버튼을 보여 줍니다.

---

## 3. 7단계 흐름

| 단계 | 화면 | 하는 일 |
|---|---|---|
| 1 | 개념 입력 | 텍스트 붙여넣기 / `.txt` 업로드 / (자동 AI) 사진 `image/*` 최대 4장(자동 압축) + 단원명 (학년 선택 없이 **고등 전 범위 통합 기준** 자동 적용) |
| 2 | 디자인 선택 | 실제 완성 모습을 축소한 미리보기 카드 7종 (아래 표) |
| 3 | AI 1차 개념 검토 | 오류 · 모호한 표기 · 빠진 예외 · 오탈자 검사 → 지적 목록 |
| 4 | 지적 확인·반영 | 항목별 심각도(오류/주의/보완 제안) 배지 + **수정 근거** + **`수정 제안 반영하기` / `무시하고 유지`** 토글 + 모두 반영/무시 |
| 5 | AI 노트 작성 | 확정된(반영+유지 결정이 담긴) 개념으로 선택 디자인 구조의 **NoteDoc JSON** 생성 |
| 6 | AI 2차 전체 검토 | 누락 항목 · 앞뒤 용어 일관성 · 예외 누락 · 학년 수준 적합성 · 표기 오류 검사 → **`통과` / `수정 권장 N건`** 배지 + **자동 수정 내역(before → after)**, 고친 노트는 자동 반영 |
| 7 | 완성! | 실제 **A4 세로(210×297mm)** 미리보기 · 디자인 7종 **실시간 전환(재생성 없음)** · **인쇄 / PDF 저장** · JSON/HTML 내보내기 · **내 노트 보관함(localStorage)** (완성 시 자동 저장) |

### 디자인 7종

| # | ID | 이름 | 스타일 |
|---|---|---|---|
| ① | `goodnote` | 굿노트 모눈종이 | 모눈종이 배경 + 파스텔 형광펜 + 손글씨(YeonSung) |
| ② | `textbook` | 깔끔 교과서 요약 | 흰 바탕 + 네이비/블루 헤더 + 2열 비교표 |
| ③ | `cheat` | 시험 직전 치트시트 | 10초 스캔용 압축 치트시트 — 공식·표·변형 규칙 + OX·체크리스트 (스스로 확인 문답·보조 서술은 숨기고 여백을 늘려 1~2쪽) |
| ④ | `infographic` | 딥그린 인포그래픽 | 딥그린 헤더 밴드 + 번호 뱃지 + 흰 카드(컬러 상단 띠) + 노란 TIP + `한눈에 보기` 요약 스트립 |
| ⑤ | `sage_grammar` | 세이지 어법 끝 정리 | 세이지 그린 배너 + 연한 모눈 + 2단 분할 + 손글씨 제목 + 코랄/모브 포인트 |
| ⑥ | `core_point` | CORE POINT 2단 | 흰 바탕 + 아치형 챕터 헤더 + CORE POINT 박스 + 2단 구분선 + 검정/파랑/노랑/빨강 4색 펜 |
| ⑦ | `flowchart` | 플로우차트 손필기 | 파스텔 컬러 노드 + 검정 테두리 + 화살표 연결 + 파란 주석 라벨 + 빨간 밑줄 결론 |

### 학년 기준 — 고등 전 범위 통합 (`고1~3 전체`)

학년을 따로 나누지 않아요. 1단계에서 학년을 고르는 버튼 없이 항상 **`고1~3 전체` (고등 전 과정 통합)** 기준이 1차 검토·노트 작성·2차 검토 프롬프트(자동 AI·복붙 AI 모두)에 들어갑니다.

| 기준 | AI에 전달되는 내용 |
|---|---|
| `고1~3 전체` | 고등 전 과정 통합 버전. 고1 기초부터 고2 빈출 변형, 고3 수능급 심화·예외까지 빠짐없이 한 노트에 계층적으로 정리(기초 → 빈출 → 심화 표시 권장). |

### 두 모드 사용법

- **⚡ 자동 AI**: 3단계 `[1차 검토 시작]` → 5단계 `[노트 작성 시작]` → 6단계 `[전체 검토 시작]`.
  각 단계는 `/api/note`로 **분리 호출**돼요: `{ step:"review1" }`, `{ step:"generate" }`, `{ step:"review2" }`.
- **📋 복붙 AI (0원)**:
  - **🚀 한 번에 생성 (추천)** — 3~6단계를 한 번에 해 `{ "review1": …, "note": …, "review2": … }` JSON 하나로 받아요
  - **🪜 단계별로 하기** — 1차 검토 → 노트 작성 → 2차 검토 프롬프트를 하나씩 복사·붙여넣기
  - **🔍 복사 전 확인 카드** — 복사 버튼 바로 위에서 단원명 · 학년 수준(`고1~3 전체`) · 선택 디자인 · 원문 분량·첫 줄 미리보기 · 반영/유지 결정(5단계) · 프롬프트 글자 수를 한눈에 확인하고, `✅ 준비 완료` / `⚠️ 확인 필요` 상태를 봐요. 단원명이 비었거나 개념이 30자 미만이면 복사 시 페이지 안 인라인 확인 배너(`그대로 복사` / `1단계로 가기`)가 뜨고, `프롬프트 전문 펼쳐 보기`로 실제 복사되는 전문을 그대로 볼 수 있어요.
  - **🔎 프롬프트 검사** — 복사 버튼 옆 버튼(또는 `Alt+I`)으로 실제 프롬프트 문자열을 7가지(단원명 포함 · 학년 수준 기준 포함 · 선택 디자인 지시 포함 · 개념 원문 포함 · JSON 출력 형식 규칙 · 결정 사항 반영 · 길이·절단 점검)로 즉시 점검해 `✅ 통과` / `⚠️ 주의` / `❌ 누락`과 `통과 N/M` 배지로 보여 줘요.
  - 붙여넣은 응답은 ```` ```json ```` 코드펜스·앞뒤 설명 문장·약한 구문 오류(끝 쉼표, 제어문자)를 자동으로 정리해 파싱하고, 실패하면 **오류 위치 스니펫**과 팁을 보여 줘요.

### NoteDoc JSON 한눈에

노트 1개 = **NoteDoc** JSON 하나이고, 7가지 디자인은 모두 이 하나의 JSON을 렌더링합니다(그래서 재생성 없이 디자인 전환이 즉시 돼요).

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
# 1) 아무 정적 서버로 열어 보기 (샘플 체험 · 복붙 AI 모드 · 7종 디자인 · 인쇄 모두 동작)
cd eng-note-studio
python3 -m http.server 8787
# → http://localhost:8787

# 2) (선택) Vercel CLI로 진짜 API까지 붙여 보기
npm i -g vercel
cp .env.example .env      # GEMINI_API_KEY=... 채우기
vercel dev                # → http://localhost:3000
```

> 정적 서버에서는 `/api/note`가 없어서 자동 AI 모드가 “서버 없음” 안내로 대체돼요. 배포 없이 자동 AI를 시험하려면 `vercel dev`를 쓰세요.

---

## 5. API 레퍼런스 (`POST /api/note`)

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

- 모바일 390px · 데스크톱 1280px에서 샘플 7단계 전체 흐름, 디자인 7종(기존 3종 + 신규 4종) 실시간 전환, 복붙 JSON 코드펜스 파싱·오류 안내, 자동 AI 키 미설정 안내를 확인
- 신규 4종(`infographic` · `sage_grammar` · `core_point` · `flowchart`)과 경량화한 `cheat`의 A4 인쇄 PDF, 내보낸 HTML, 가로 넘침 0건 확인
- `api/note.js` 핸들러를 브라우저/QuickJS 샌드박스에서 직접 실행해 `NO_API_KEY`·`BAD_STEP`·`BAD_KEY`·`BAD_JSON`·정상 경로(모킹된 fetch) 검증
- 콘솔 에러 0건 · 가로 넘침 0건
- v2 단위 테스트(Node 18): `api/note.js` review2 패치 스키마·`ctx3` conceptText·12,000자 절단 안내·큰 노트 안전 압축·hints·모델 체인/thinking LOW/JSON 복구·**시간차 병렬 경주 Case A~G**(빠른 1순위 단독 종료·시차 hedge 구출·3순위 3.8-flash 필수 실행·즉시 예비 전환·깨진 JSON/스키마 거부 후 2순위 채택·전 모델 thinking LOW·전멸 시 JSON 503+attempts), `note_ops.js` 분할(2,500자 이하 무분할·6,000자 이상 문단 경계·초장문)·병합(PART 재정렬·중복 제거·OX 10개)·패치 적용(정상/복수/미발견/경로 지정/공백 유연/중복 방지), `trap_check.js` 26개 패턴 적중·정상 문장 27개 오탐 0 — 37/37 PASS (기존 16/16 PASS)
- v2 Playwright(1280px · 390px): 기존 회귀 84/84, 신규 기능 152/152(0원 사전 체크·긴 개념 자동 분할/진행/실패 파트 재시도/병합·review2 패치/되돌리기/구형 호환·복붙 AI 파트 UI), 추가 개선 58/58(표지 4칸 줄바꿈·배경 그래픽 안내·보관함 JSON 백업/합치기/오류 보호) — ALL PASS
