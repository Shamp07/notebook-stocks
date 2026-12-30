# 공책 주식

진짜 주식 그래프를 보고, 가상의 돈으로 사고판 가격과 이유를 직접 적는 모의투자 공책입니다.

https://stocks.shamp.kr

## 어떻게 쓰나요

1. 표지에 이름을 쓰고 공책을 폅니다.
2. 종목에서 그래프를 봅니다. 목록에 없는 종목은 코드로 추가합니다.
3. 그래프에서 본 가격을 매매 쪽지에 적습니다. 시각은 언제나 적는 순간으로, 서버가 초까지 남깁니다. 나중에 산 가격을 확인할 수 있게 하려는 것입니다.
4. 가격과 금액은 적은 뒤 5분까지만 고치거나 지울 수 있습니다. 이유는 언제든 고칩니다.
5. 팔면 손익이 적히고, 돌아보기에서 산 이유, 요일, 시간별 성적을 봅니다.

처음에 1,000만 원을 가지고 시작합니다. 얼마어치인지 원으로 적으면 몇 주인지 계산합니다. 미국 주식은 소수점으로 사고, 사고판 날의 환율로 원으로 바꿉니다. 수수료와 세금은 계산하지 않습니다.

| 화면         | 경로          |
| ------------ | ------------- |
| 표지         | `/`           |
| 종목         | `/market`     |
| 그래프, 쪽지 | `/stocks/:id` |
| 내 주식      | `/portfolio`  |
| 매매 일지    | `/journal`    |
| 돌아보기     | `/review`     |
| 설정         | `/settings`   |
| 연습장       | `/practice`   |

`:id`는 `KRX-005930`, `NASDAQ-AAPL`처럼 시장과 종목 코드를 이은 것입니다.

### 공책 코드

회원가입 대신 공책마다 `K7M2QX-ABCD-EFGH-JKMN-PQRS` 같은 코드를 줍니다.

- **번호(앞 6자리):** 순위에 이름과 함께 보입니다. 서버가 이미 있는 번호에는 적지 않으므로 겹치지 않습니다.
- **열쇠(뒤 16자리):** 주인만 압니다. 서버에는 해시만 저장하므로 잃어버리면 찾을 수 없습니다.

코드는 브라우저에 저장되어 평소에는 볼 일이 없습니다. 다른 기기에서는 설정에 코드를 넣어 같은 공책을 엽니다.

### 순위

판 거래로 번 돈이 처음 1,000만 원의 몇 %인지로 다섯 명을 보여 줍니다. 가격은 사용자가 적은 것이라 실제 시세와 맞는지는 확인하지 않습니다. 서버에 저장하기 전에 브라우저에만 적은 기록이 있는 공책은 처음으로 되돌릴 때까지 순위에서 빠집니다.

### 저장

Vercel 함수(`api/`)가 DynamoDB 표 하나에 저장합니다. 표는 파티션 키 `pk`(문자열)만 있으면 되고 정렬 키와 인덱스는 쓰지 않습니다. 브라우저에는 마지막으로 받은 공책과 코드만 남깁니다.

| 환경 변수             | 설명                                         |
| --------------------- | -------------------------------------------- |
| `DYNAMODB_TABLE_NAME` | 표 이름                                      |
| `AWS_REGION`          | 표가 있는 지역                               |
| `AWS_ROLE_ARN`        | Vercel OIDC로 맡는 역할. 비밀 키를 쓰지 않음 |
| `DYNAMODB_ENDPOINT`   | DynamoDB Local로 시험할 때만                 |

`DYNAMODB_TABLE_NAME`이 없으면 `pnpm dev`는 메모리에 저장하고, 끄면 사라집니다.

### 시세 데이터

그래프는 [TradingView 위젯](https://www.tradingview.com/widget-docs/)을 끼워 넣은 것입니다. 이 앱은 시세를 읽거나 저장하지 않습니다. 위젯이 한국거래소 종목을 지원하지 않아, 국내 종목은 네이버 증권과 TradingView를 새 창으로 엽니다.

시세를 읽지 않으므로 보유 주식의 현재 수익률은 사용자가 적은 가격으로만 계산합니다.

### 환율

[Frankfurter](https://frankfurter.dev/)에서 브라우저가 직접 받아 옵니다. 중앙은행 등이 발표한 값이라 하루에 한 번 바뀌며, 실시간 환율은 아닙니다. 불러오지 못하면 전에 받아 둔 환율을 쓰고, 그것도 없으면 직접 적게 합니다.

### 연습장

지어낸 회사와 시세로 하루씩 넘기며 연습하는 예전 버전입니다. 공책과 다른 저장 키(`notebook-stocks`)를 쓰므로 서로 영향을 주지 않습니다.

## 디자인 규칙

- **종이:** 모든 화면의 바탕은 `public/textured-paper.jpg`의 종이 질감입니다.
- **글씨:** 공책에 인쇄된 글자는 IBM Plex Sans KR, 쓴 사람이 적은 글자와 숫자는 Gaegu입니다.
- **색:** 빨간펜은 오름과 사기, 파란펜은 내림과 팔기, 형광펜은 지금 고른 것입니다. TradingView 그래프만은 색을 바꿀 수 없어 초록이 오름, 빨강이 내림입니다.

## 개발

Node.js 22.22.0 이상과 [pnpm](https://pnpm.io/)이 필요합니다.

```bash
pnpm install
pnpm dev
```

| 명령어           | 설명                                    |
| ---------------- | --------------------------------------- |
| `pnpm dev`       | 개발 서버 실행                          |
| `pnpm test`      | 기록, 연습장, 서버 테스트               |
| `pnpm typecheck` | 타입 검사                               |
| `pnpm lint`      | 코드 검사 (`pnpm lint:fix`로 자동 수정) |
| `pnpm format`    | 코드 정리                               |
| `pnpm build`     | 프로덕션 빌드 (`build/client`에 생성)   |
| `pnpm preview`   | 빌드 결과 미리보기                      |

React 19, React Router 8(SPA), Vite 8, TypeScript 7을 씁니다.

```text
api/              Vercel 함수 (`/api/notebook`, `/api/ranking`)
server/           함수가 하는 일과 DynamoDB
app/
├── components/   함께 쓰는 화면 조각
├── lib/          숫자 표기, 시각, 저장
├── notebook/     매매 기록과 통계, 그래프, 매매 쪽지
├── practice/     연습장 (지어낸 시세)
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
