import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import {
  Contract,
  ContractFactory,
  JsonRpcProvider,
  formatEther,
  toQuantity,
} from "ethers";
import {
  kairosChainId,
  kairosRpc,
  minPoolAmount,
  minRewardAmount,
} from "../../ignition/survey-settings.ts";

const artifactPath = new URL(
  "../../artifacts/contracts/SurveyFactory.sol/SurveyFactory.json",
  import.meta.url,
);
const explorer = "https://kairos.kaiascan.io";
const hashPattern = /^0x[0-9a-fA-F]{64}$/;

export async function verifyDeployment(
  provider,
  artifact,
  deploymentData,
  hash,
) {
  const receipt = await provider.getTransactionReceipt(hash);
  if (!receipt) return null;
  const address = receipt.contractAddress;
  if (receipt.status !== 1 || !address)
    throw new Error("성공한 컨트랙트 배포 거래가 아닙니다.");
  const tx = await provider.getTransaction(hash);
  if (
    !tx ||
    tx.chainId !== BigInt(kairosChainId) ||
    tx.to !== null ||
    tx.value !== 0n ||
    tx.data !== deploymentData
  ) {
    throw new Error(
      "배포 거래의 체인, 코드 또는 생성자 인수가 일치하지 않습니다.",
    );
  }

  const factory = new Contract(address, artifact.abi, provider);
  const atBlock = { blockTag: receipt.blockNumber };
  const [code, pool, reward] = await Promise.all([
    provider.getCode(address, receipt.blockNumber),
    factory.min_pool_amount(atBlock),
    factory.min_reward_amount(atBlock),
  ]);
  if (
    code !== artifact.deployedBytecode ||
    pool !== minPoolAmount ||
    reward !== minRewardAmount
  ) {
    throw new Error(
      "배포된 컨트랙트의 코드 또는 최소 보상 설정이 일치하지 않습니다.",
    );
  }
  return { address, blockNumber: receipt.blockNumber, transactionHash: hash };
}

async function main() {
  const artifact = JSON.parse(await readFile(artifactPath, "utf8"));
  const factory = new ContractFactory(artifact.abi, artifact.bytecode);
  const { data } = await factory.getDeployTransaction(
    minPoolAmount,
    minRewardAmount,
  );
  const provider = new JsonRpcProvider(kairosRpc, kairosChainId);
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(kairosChainId))
    throw new Error("Kairos RPC 체인 ID가 일치하지 않습니다.");
  const settings = {
    data,
    chainId: toQuantity(kairosChainId),
    rpc: kairosRpc,
    explorer,
    pool: formatEther(minPoolAmount),
    reward: formatEther(minRewardAmount),
  };
  const html = await readFile(new URL("index.html", import.meta.url));
  const script = await readFile(new URL("wallet.js", import.meta.url));
  let origin;
  const server = createServer(async (req, res) => {
    function reply(status, type, content) {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      });
      res.end(content);
    }
    if (req.headers.host !== new URL(origin).host)
      return reply(403, "text/plain", "Forbidden");
    if (req.method === "GET") {
      if (req.url === "/") return reply(200, "text/html; charset=utf-8", html);
      if (req.url === "/wallet.js")
        return reply(200, "text/javascript; charset=utf-8", script);
      if (req.url === "/deployment")
        return reply(200, "application/json", JSON.stringify(settings));
    }
    if (req.method === "POST" && req.url.startsWith("/verify/")) {
      const hash = req.url.slice("/verify/".length);
      if (req.headers.origin !== origin || !hashPattern.test(hash))
        return reply(400, "text/plain", "Invalid request");
      try {
        const result = await verifyDeployment(provider, artifact, data, hash);
        if (!result) return reply(202, "application/json", "{}");
        console.log(
          `Kairos 검증 완료\nSurveyFactory: ${result.address}\n거래: ${explorer}/tx/${hash}\n블록: ${result.blockNumber}`,
        );
        return reply(200, "application/json", JSON.stringify(result));
      } catch (error) {
        return reply(
          422,
          "application/json",
          JSON.stringify({ error: error.shortMessage ?? error.message }),
        );
      }
    }
    reply(404, "text/plain", "Not found");
  });
  server.listen(0, "127.0.0.1", () => {
    origin = `http://127.0.0.1:${server.address().port}`;
    console.log(
      `MetaMask가 있는 브라우저에서 ${origin} 을 여세요. Kairos 체인 ID ${network.chainId}. 종료는 Ctrl+C.`,
    );
  });
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.shortMessage ?? error.message);
    process.exitCode = 1;
  });
}
