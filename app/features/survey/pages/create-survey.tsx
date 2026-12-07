import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router";
import { formatEther, isAddressEqual, isHash, parseEther, type Address, type Hash } from "viem";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { chain, createdSurvey, errorMessage, factoryAbi, factoryAddress, factoryMinimums, publicClient, RevertedTransaction } from "~/lib/chain";
import { connectedWallet } from "~/lib/wallet.client";
import { coverMimeTypes, maxCoverBytes, persistSurveyMetadata } from "~/postgres/survey-metadata";

export default function CreateSurvey() {
  const [counts, setCounts] = useState([2]);
  const [target, setTarget] = useState("1");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [deployed, setDeployed] = useState<Address>();
  const busy = useRef(false);
  const [params, setParams] = useSearchParams();
  const pending = params.get("tx") || "";
  const pendingHash = isHash(pending) ? pending : undefined;
  const navigate = useNavigate();
  const queries = useQueryClient();
  const limits = useQuery({ queryKey: ["factory-minimums"], queryFn: factoryMinimums, retry: false });
  const requiredReward = /^\d+$/.test(target) && limits.data ? BigInt(target) * limits.data.reward : 0n;
  const minPool = limits.data && requiredReward < limits.data.pool ? limits.data.pool : requiredReward;
  const symbol = chain.nativeCurrency.symbol;

  useEffect(() => {
    if (!image) { setPreview(""); return; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  async function complete(hash: Hash) {
    setStage("Waiting for transaction confirmation…");
    const { address, creator, transactionHash } = await createdSurvey(hash);
    if (hash !== transactionHash) setParams({ tx: transactionHash }, { replace: true });
    setDeployed(address);
    await queries.invalidateQueries({ queryKey: ["surveys"] });
    setStage("Saving survey metadata…");
    await persistSurveyMetadata({
      surveyAddress: address, txHash: transactionHash, image,
      signMessage: async message => {
        const wallet = await connectedWallet();
        if (!isAddressEqual(wallet.account.address, creator)) throw new Error("Connect the wallet that created this survey to attach its cover.");
        return wallet.signMessage({ account: wallet.account, message });
      },
    });
    await queries.invalidateQueries({ queryKey: ["survey-metadata"] });
    navigate("/survey/" + address, { replace: true });
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setError("");
    try {
      if (pendingHash) { await complete(pendingHash); return; }
      const form = new FormData(e.currentTarget);
      const valueOf = (name: string) => String(form.get(name) ?? "").trim();
      const title = valueOf("title");
      const description = valueOf("description");
      const questions = counts.map((count, i) => ({
        question: valueOf("q-" + i),
        options: Array.from({ length: count }, (_, j) => valueOf("o-" + i + "-" + j)),
      }));
      if (!title || questions.some(q => !q.question || q.options.some(o => !o))) throw new Error("Enter a title, question text and all options.");
      const targetNumber = BigInt(target);
      if (targetNumber < 1n) throw new Error("The target must be at least one response.");
      const { pool, reward } = await factoryMinimums();
      const required = pool > reward * targetNumber ? pool : reward * targetNumber;
      const rawPool = valueOf("pool");
      if (rawPool && !/^\d+(\.\d{1,18})?$/.test(rawPool)) throw new Error("Enter a nonnegative pool amount with up to 18 decimal places.");
      const value = rawPool ? parseEther(rawPool) : required;
      if (value < required) throw new Error("Minimum reward pool: " + formatEther(required) + " " + symbol + ".");
      if (image && (!coverMimeTypes.includes(image.type) || !image.size || image.size > maxCoverBytes)) {
        throw new Error("Choose a PNG, JPEG or WebP image of up to 2 MiB.");
      }
      setStage("Confirm survey deployment in your wallet…");
      const wallet = await connectedWallet();
      const { request } = await publicClient.simulateContract({
        address: factoryAddress(), abi: factoryAbi, functionName: "createSurvey", account: wallet.account,
        args: [{ title, description, targetNumber, questions }], value,
      });
      const hash = await wallet.writeContract(request);
      setParams({ tx: hash }, { replace: true });
      await complete(hash);
    } catch (cause) {
      if (cause instanceof RevertedTransaction) setParams({}, { replace: true });
      setError(errorMessage(cause));
    } finally { busy.current = false; setStage(""); }
  }

  return <Card className="mx-auto w-full max-w-2xl">
    <CardHeader><CardTitle className="text-2xl">Create survey</CardTitle>
      <CardDescription>Publish questions and fund response rewards on {chain.name}.</CardDescription></CardHeader>
    <CardContent>
      <form onSubmit={submit} className="space-y-5">
        <fieldset disabled={!!stage || !!pendingHash} className="space-y-4">
          <label className="block font-medium">Title<Input name="title" required /></label>
          <label className="block font-medium">Description<Input name="description" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block font-medium">Target responses<Input type="number" name="target" min="1" required value={target} onChange={e => setTarget(e.target.value)} /></label>
            <label className="block font-medium">Reward pool ({symbol})<Input name="pool" inputMode="decimal" placeholder={limits.data ? formatEther(minPool) : undefined} /></label>
          </div>
          {limits.data && <p className="text-xs text-muted-foreground">Leave the pool blank to use the minimum of {formatEther(minPool)} {symbol}.</p>}
          {limits.isError && <p role="alert">{errorMessage(limits.error)} <Button type="button" variant="link" onClick={() => limits.refetch()}>Retry</Button></p>}
          {counts.map((count, i) => <fieldset className="space-y-2 rounded-xl border p-3" key={i}>
            <legend className="px-1 font-semibold">Question {i + 1}</legend>
            <Input name={"q-" + i} aria-label={"Question " + (i + 1)} placeholder="Question" required />
            {Array.from({ length: count }, (_, j) => <Input key={j} name={"o-" + i + "-" + j} aria-label={"Question " + (i + 1) + ", option " + (j + 1)} placeholder={"Option " + (j + 1)} required />)}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={count >= 256} onClick={() => setCounts(counts.map((n, k) => k === i ? n + 1 : n))}>Add option</Button>
              <Button type="button" variant="ghost" disabled={count <= 2} onClick={() => setCounts(counts.map((n, k) => k === i ? n - 1 : n))}>Remove last option</Button>
            </div>
          </fieldset>)}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setCounts([...counts, 2])}>Add question</Button>
            <Button type="button" variant="ghost" disabled={counts.length <= 1} onClick={() => setCounts(counts.slice(0, -1))}>Remove last question</Button>
          </div>
        </fieldset>
        <label className="block font-medium">Cover image (optional)<Input type="file" disabled={!!stage} accept="image/png,image/jpeg,image/webp" onChange={e => setImage(e.target.files?.[0] ?? null)} /></label>
        {preview && <img src={preview} className="max-h-40 rounded-lg object-contain" alt="Selected survey cover" />}
        {pendingHash && <p className="break-all text-xs">Transaction {pendingHash}</p>}
        {deployed && <p>Survey deployed. <Link className="underline" to={"/survey/" + deployed}>Open survey</Link></p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {stage && <p role="status">{stage}</p>}
        <Button type="submit" disabled={!!stage} className="w-full">{pendingHash ? "Resume confirmation and save" : "Create survey"}</Button>
      </form>
    </CardContent>
  </Card>;
}
