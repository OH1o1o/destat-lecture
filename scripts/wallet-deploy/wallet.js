const byId = (id) => document.getElementById(id);
const action = byId("action");
const status = byId("status");
const settings = await (await fetch("/deployment")).json();
byId("pool").textContent = settings.pool + " KAIA";
byId("reward").textContent = settings.reward + " KAIA";
const wallet =
  globalThis.ethereum?.providers?.find((p) => p.isMetaMask) ??
  globalThis.ethereum;
let account;
let hash = /^#0x[0-9a-fA-F]{64}$/.test(location.hash)
  ? location.hash.slice(1)
  : null;
const request = (method, params = []) => wallet.request({ method, params });

function resetEstimate() {
  account = undefined;
  byId("account").textContent = "연결 전";
  byId("fee").textContent = "연결 후 계산";
  action.textContent = "지갑 연결 및 가스비 확인";
}

async function prepare() {
  if ((await request("eth_chainId")) !== settings.chainId) {
    try {
      await request("wallet_switchEthereumChain", [
        { chainId: settings.chainId },
      ]);
    } catch (error) {
      if (error.code !== 4902) throw error;
      await request("wallet_addEthereumChain", [
        {
          chainId: settings.chainId,
          chainName: "Kaia Kairos Testnet",
          rpcUrls: [settings.rpc],
          blockExplorerUrls: [settings.explorer],
          nativeCurrency: { name: "KAIA", symbol: "KAIA", decimals: 18 },
        },
      ]);
    }
  }
  if ((await request("eth_chainId")) !== settings.chainId)
    throw new Error("MetaMask에서 Kairos를 선택하고 다시 연결해 주세요.");
  const [from] = await request("eth_requestAccounts");
  const [gas, price] = await Promise.all([
    request("eth_estimateGas", [{ from, data: settings.data, value: "0x0" }]),
    request("eth_gasPrice"),
  ]);
  const wei = (BigInt(gas) * BigInt(price)).toString().padStart(19, "0");
  byId("fee").textContent =
    wei.slice(0, -18) +
    "." +
    (wei.slice(-18).replace(/0+$/, "") || "0") +
    " KAIA";
  byId("account").textContent = from;
  account = from;
  status.textContent = "배포할 계정과 예상 가스비를 확인하세요.";
  action.textContent = "MetaMask에서 배포 승인";
}

async function verify() {
  action.textContent = "배포 거래 다시 확인";
  const link = byId("tx");
  link.href = settings.explorer + "/tx/" + hash;
  link.hidden = false;
  status.textContent =
    "공식 Kairos RPC에서 거래와 배포 결과를 확인하는 중입니다.";
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch("/verify/" + hash, { method: "POST" });
    if (response.status === 202) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      continue;
    }
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "거래를 확인할 수 없습니다.");
    byId("address").textContent = result.address;
    byId("result").hidden = false;
    status.textContent =
      "블록 " +
      result.blockNumber +
      "에서 배포 코드와 최소 보상 설정을 확인했습니다.";
    action.hidden = true;
    return;
  }
  status.textContent = "거래가 아직 처리 중입니다. 잠시 후 다시 확인하세요.";
}

async function onAction() {
  action.disabled = true;
  try {
    if (hash) return await verify();
    if (!account) return await prepare();
    const [from] = await request("eth_accounts");
    if (
      from?.toLowerCase() !== account.toLowerCase() ||
      (await request("eth_chainId")) !== settings.chainId
    ) {
      resetEstimate();
      throw new Error(
        "네트워크 또는 계정이 변경되었습니다. 다시 연결해 주세요.",
      );
    }
    status.textContent = "MetaMask에 표시된 배포 거래를 확인하세요.";
    hash = await request("eth_sendTransaction", [
      { from, chainId: settings.chainId, data: settings.data, value: "0x0" },
    ]);
    history.replaceState(null, "", "#" + hash);
    await verify();
  } catch (error) {
    status.textContent =
      error.code === 4001 ? "지갑 요청을 취소했습니다." : error.message;
  } finally {
    action.disabled = false;
  }
}

action.addEventListener("click", onAction);
if (hash) {
  await onAction();
} else if (wallet) {
  action.disabled = false;
} else {
  status.textContent =
    "MetaMask 확장 프로그램이 활성화된 브라우저에서 이 로컬 주소를 열어 주세요.";
}
