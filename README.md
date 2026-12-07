# DESTAT 블록체인 설문조사

지갑으로 설문을 만들고 응답자에게 테스트 KAIA를 지급하는 수업 프로젝트입니다. 이 브랜치의 루트에는 React Router UI가 있고, `contract/`에는 Solidity 컨트랙트와 Hardhat 배포 모듈이 있습니다.

## 배포 정보

| 항목 | 주소 |
| --- | --- |
| GitHub 소스코드 | [OH1o1o/destat-lecture · final-project](https://github.com/OH1o1o/destat-lecture/tree/final-project) |
| Vercel UI | [project-bz4rd.vercel.app](https://project-bz4rd.vercel.app) |
| SurveyFactory · Kaia Kairos (체인 ID 1001) | `0xd511FDcAAACA8Ce3573A57a188b79Fc5D690a521` · [배포 거래](https://kairos.kaiascan.io/tx/0x2ac1071429d63dd5c12721b7b11db57ead73bdc31fd4fec8d4a164a9bda84efe) |

## 설문 사용

1. **Survey → Create survey**에서 질문, 선택지, 목표 응답 수를 입력합니다. 지갑에서 보상 풀을 포함한 생성 거래를 승인합니다. 최소 보상은 배포된 팩토리에서 읽습니다.
2. **All surveys**에서 방금 만든 설문을 열고 문항별로 선택한 뒤 응답 거래를 승인합니다.
3. 결과 페이지에서 선택지별 응답 수와 비율을 확인합니다. 목표 응답 수에 도달한 설문은 **Finished surveys**에서도 열 수 있습니다.

질문, 응답, 보상은 컨트랙트에서 읽습니다. Supabase에는 생성 거래가 확인된 설문의 메타데이터, 선택한 표지 이미지, 날짜별 대시보드 방문 수가 저장됩니다.

## 개발 환경

Node.js 22.23 이상에서 아래 명령을 실행합니다.

```sh
npm ci
npm run typecheck
npm run build
```

[컨트랙트 배포 안내](contract/README.md)에 따라 SurveyFactory를 배포합니다. `.env.example`을 `.env.local`로 복사하고 사용할 네트워크와 팩토리 주소를 입력합니다. 공개 배포에서는 Kaia Kairos(체인 ID 1001)를 사용합니다. 로컬 Hardhat은 체인 ID 31337과 RPC `http://127.0.0.1:8545`를 사용합니다.

## Supabase 및 Vercel

1. Supabase 프로젝트에 `DATABASE_URL`을 설정한 터미널에서 `npm run db:migrate`를 한 번 실행합니다. 또는 Supabase SQL Editor에서 [초기 스키마](drizzle/0000_create_survey.sql)를 실행합니다. 이 마이그레이션은 설문 테이블, 표지 버킷, 방문 집계 함수와 접근 정책을 생성합니다.
2. Vercel에서 이 브랜치의 루트를 가져옵니다. 빌드 시점에 `VITE_CHAIN_ID`, `VITE_SURVEY_FACTORY_ADDRESS`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`를 설정합니다. `VITE_RPC_URL`을 생략하면 해당 네트워크의 기본 RPC를 사용합니다.
3. Supabase Edge Function 설정에 `SURVEY_FACTORY_ADDRESS`를 같은 팩토리 주소로 설정합니다. 저장 함수는 거래 영수증과 첨부 파일의 서명을 검증하며, 데이터 쓰기 권한은 Supabase 안에서만 사용합니다. 아래 명령으로 함수를 배포한 뒤 Vercel의 Production 브랜치를 `final-project`로 지정해 UI를 배포합니다.

```sh
npx supabase functions deploy save-survey-metadata --project-ref <본인-프로젝트-ID> --no-verify-jwt
```

로컬 웹 앱은 `npm run dev`로 실행합니다. 사용자가 지갑 서명을 취소하거나 메타데이터 저장이 실패하면 화면에 현재 상태와 재시도 방법이 표시됩니다.
