# DESTAT Contracts

Solidity 기반 Survey 및 SurveyFactory 컨트랙트입니다.

## 설치 및 테스트

Node.js 22.23 이상에서 실행합니다.

```powershell
npm ci
npm test
npm run typecheck
```

## 로컬 배포

첫 번째 터미널에서 로컬 체인을 시작합니다.

```powershell
npm run node
```

두 번째 터미널에서 같은 저장소로 이동해 팩토리를 배포합니다.

```powershell
npx hardhat ignition deploy ignition/modules/SurveyFactory.ts --network localhost
```

로컬 네트워크의 RPC는 `http://127.0.0.1:8545`, 체인 ID는 `31337`입니다. 웹 앱을 테스트하는 동안 첫 번째 터미널을 열어 둡니다.

## Kairos 테스트넷 배포

가스비를 낼 테스트 KAIA가 있는 배포용 지갑을 준비합니다. 다음 명령을 실행하고 Hardhat의 입력 프롬프트에 지갑의 개인 키를 입력합니다.

```powershell
npx hardhat keystore set KAIROS_PRIVATE_KEY
npx hardhat ignition deploy ignition/modules/SurveyFactory.ts --network kairos
```

Kairos의 체인 ID는 `1001`이며 배포 명령은 `hardhat.config.ts`에 지정한 공개 RPC를 사용합니다. 배포가 끝나면 `ignition/deployments/chain-1001/deployed_addresses.json`에서 `SurveyFactoryModule#SurveyFactory`의 주소를 확인해 웹 앱의 팩토리 주소로 사용합니다.

모듈 기본값은 최소 보상 풀 0.01 KAIA, 응답 한 건당 최소 보상 0.001 KAIA입니다. 다른 금액으로 새 팩토리를 배포할 때는 Ignition의 `--parameters` 옵션으로 `SurveyFactoryModule`의 `minPoolAmount`와 `minRewardAmount`를 wei 단위로 지정할 수 있습니다.
