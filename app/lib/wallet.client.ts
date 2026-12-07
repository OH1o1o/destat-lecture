import { connect, getAccount, getWalletClient, switchChain } from "@wagmi/core";
import { chain, config } from "./chain";

export async function connectedWallet() {
  if (!getAccount(config).isConnected) {
    const connector = config.connectors[0];
    if (!connector || !(await connector.getProvider())) {
      throw new Error("Open this page in a browser with MetaMask or another Ethereum wallet.");
    }
    await connect(config, { connector });
  }
  if (getAccount(config).chainId !== chain.id) {
    await switchChain(config, {
      chainId: chain.id,
      addEthereumChainParameter: {
        chainName: chain.name, nativeCurrency: chain.nativeCurrency,
        rpcUrls: [import.meta.env.VITE_RPC_URL || chain.rpcUrls.default.http[0]],
      },
    });
  }
  return getWalletClient(config, { chainId: chain.id });
}
