# 공책 주식

가상의 1,000만 원으로 주식을 사고팔고, 왜 그랬는지 적어 두는 모의투자 공책입니다.

https://stocks.shamp.kr

## 어떻게 쓰나요

1. 표지에 이름을 쓰고 공책을 폅니다.
2. 시세표에서 종목을 골라 이유와 함께 사고팝니다.
3. **하루 넘기기**를 누르면 책장이 넘어가고 다음 날 시세가 나옵니다.
4. 매매 일지에서 그때 적은 이유와 결과를 함께 읽습니다.

회사와 시세는 모두 지어낸 것입니다. 시세는 공책마다 다르게 만들어지며, 수수료와 세금은 계산하지 않습니다. 기록은 서버로 보내지 않고 브라우저(localStorage)에만 저장합니다.

| 화면       | 경로          |
| ---------- | ------------- |
| 표지       | `/`           |
| 시세표     | `/market`     |
| 종목, 주문 | `/stocks/:id` |
| 내 주식    | `/portfolio`  |
| 매매 일지  | `/journal`    |

## 디자인 규칙

- **종이:** 모든 화면의 바탕은 `public/textured-paper.jpg`의 종이 질감입니다.
- **글씨:** 공책에 인쇄된 글자는 IBM Plex Sans KR, 쓴 사람이 적은 글자와 숫자는 Gaegu입니다.
- **색:** 빨간펜은 오름과 사기, 파란펜은 내림과 팔기, 형광펜은 지금 고른 것입니다.

## 개발

Node.js 22.22.0 이상과 [pnpm](https://pnpm.io/)이 필요합니다.

```bash
pnpm install
pnpm dev
```

| 명령어           | 설명                                    |
| ---------------- | --------------------------------------- |
| `pnpm dev`       | 개발 서버 실행                          |
| `pnpm test`      | 거래와 시세 계산 테스트                 |
| `pnpm typecheck` | 타입 검사                               |
| `pnpm lint`      | 코드 검사 (`pnpm lint:fix`로 자동 수정) |
| `pnpm format`    | 코드 정리                               |
| `pnpm build`     | 프로덕션 빌드 (`build/client`에 생성)   |
| `pnpm preview`   | 빌드 결과 미리보기                      |

React 19, React Router 8(SPA), Vite 8, TypeScript 7을 씁니다.

```text
app/
├── components/   화면 조각 (그래프, 주문 쪽지)
├── game/         시세와 거래 계산, 저장
├── routes/       페이지 (파일 이름이 곧 경로)
└── styles/       전체 스타일
public/badge/     Shamp Project 공용 뱃지
```

## Shamp Project 뱃지

Shamp Project 제품들이 함께 쓰는 뱃지입니다. 누르면 같은 해에 만든 프로젝트 목록이 열립니다. 프레임워크와 상관없이 두 줄이면 붙습니다.

```html
<script type="module" src="https://stocks.shamp.kr/badge/shamp-badge.js"></script>
<shamp-badge project="프로젝트-id"></shamp-badge>
```

새 프로젝트는 `public/badge/projects.json`에 한 번만 추가하면 모든 제품의 목록에 나타납니다. `compact` 속성을 주면 좁은 화면에서 연도만 보이고, 색과 모서리는 `--shamp-badge-ink`, `--shamp-badge-surface`, `--shamp-badge-line`, `--shamp-badge-radius`로 바꿉니다.

## 배포

`main`에 푸시하면 Vercel이 자동으로 배포합니다. 설정은 `vercel.json`에 있습니다.
