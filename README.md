# 공책 주식

공책 위에서 주식 거래를 연습하는 모의투자 웹앱입니다. 실제 돈을 쓰지 않고 매매를 연습하는 것을 목표로 하며, 화면은 종이 질감의 공책을 콘셉트로 합니다.

> 개발 초기 단계입니다. 아직 시세 조회와 매매 기능은 없습니다.

## 진행 상황

| 화면       | 경로         | 상태    |
| ---------- | ------------ | ------- |
| 홈         | `/`          | 완료    |
| 인기 주식  | `/popular`   | 준비 중 |
| 포트폴리오 | `/portfolio` | 준비 중 |
| 랭킹       | `/ranking`   | 준비 중 |

## 기술 스택

- React 19, TypeScript 7
- React Router 8 (프레임워크 모드, SPA)
- Vite 8
- MUI 9, Emotion
- Lightweight Charts 5
- oxlint(코드 검사), oxfmt(코드 정리)

## 시작하기

Node.js 22.22.0 이상과 [pnpm](https://pnpm.io/)이 필요합니다.

```bash
pnpm install
pnpm dev
```

개발 서버는 기본으로 http://localhost:5173 에서 열립니다.

## 명령어

| 명령어              | 설명                                  |
| ------------------- | ------------------------------------- |
| `pnpm dev`          | 개발 서버 실행                        |
| `pnpm build`        | 프로덕션 빌드 (`build/client`에 생성) |
| `pnpm preview`      | 빌드 결과 미리보기                    |
| `pnpm typecheck`    | 라우트 타입 생성 후 타입 검사         |
| `pnpm lint`         | 코드 검사 (oxlint)                    |
| `pnpm lint:fix`     | 자동으로 고칠 수 있는 문제 수정       |
| `pnpm format`       | 코드 정리 (oxfmt)                     |
| `pnpm format:check` | 코드 정리 여부만 확인                 |

## 폴더 구조

```text
app/
├── assets/       아이콘
├── components/   공통 컴포넌트 (레이아웃, 차트, 공책 UI)
├── constants/    경로, 폰트 상수
├── routes/       페이지 (파일 이름이 곧 경로)
├── theme/        MUI 테마
├── utils/        스타일 유틸리티
├── layout.tsx    모든 페이지에 적용되는 레이아웃
├── root.tsx      HTML 문서 틀과 오류 화면
└── routes.ts     라우트 설정
public/           배경 이미지, 파비콘
```

## 배포

서버 없이 동작하는 SPA이므로 `build/client`를 정적 호스팅에 올리면 됩니다. `/popular` 같은 주소로 바로 접속할 수 있도록, 없는 경로는 `index.html`로 응답하게 설정해야 합니다.
