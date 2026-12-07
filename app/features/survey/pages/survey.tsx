import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { decodeFunctionData, formatEther, isAddressEqual, isHash, type Hash } from "viem";
import { useAccount } from "wagmi";
import { Button, buttonVariants } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { chain, confirmTransaction, errorMessage, getSurvey, publicClient, RevertedTransaction, surveyAbi, type SurveyDetail } from "~/lib/chain";
import { connectedWallet } from "~/lib/wallet.client";
import { readSurveyMetadata } from "~/postgres/survey-metadata";

function Results({ survey }: { survey: SurveyDetail }) {
  return <div className="space-y-6">
    <h2 className="text-lg font-semibold">Results · {survey.responseCount} responses</h2>
    {survey.questions.map((question, i) => {
      const counts = question.options.map(() => 0);
      for (const response of survey.answers) {
        const choice = response.answers[i];
        if (choice !== undefined && choice < counts.length) counts[choice]++;
      }
      return <section key={i} className="space-y-2">
        <h3 className="font-semibold">{i + 1}. {question.question}</h3>
        {question.options.map((option, j) => {
          const percent = survey.responseCount ? Math.round(100 * counts[j] / survey.responseCount) : 0;
          return <div key={j} className="space-y-1">
            <div className="flex justify-between gap-2"><span>{option}</span><span className="shrink-0">{counts[j]} ({percent}%)</span></div>
            <progress className="block h-2 w-full accent-primary" max={100} value={percent} aria-label={option} />
          </div>;
        })}
      </section>;
    })}
  </div>;
}

function SurveyView({ address, results }: { address: string; results: boolean }) {
  const survey = useQuery({
    queryKey: ["survey", address], queryFn: () => getSurvey(address), retry: false, refetchInterval: 30_000,
  });
  const metadata = useQuery({
    queryKey: ["survey-metadata", [address]], queryFn: () => readSurveyMetadata([address]),
    retry: false, enabled: !!survey.data,
  });
  const { address: account } = useAccount();
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [params, setParams] = useSearchParams();
  const savedHash = params.get("tx") || "";
  const pending = isHash(savedHash) ? savedHash : undefined;
  const navigate = useNavigate();
  const queries = useQueryClient();
  const busy = useRef(false);
  const record = survey.data;
  const path = "/survey/" + address;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current || !record) return;
    busy.current = true;
    setError("");
    try {
      let hash: Hash;
      if (pending) hash = pending;
      else {
        const form = new FormData(e.currentTarget);
        const answers = record.questions.map((q, i) => {
          const value = form.get("q-" + i);
          const n = Number(value);
          if (value === null || !Number.isInteger(n) || n < 0 || n >= q.options.length) throw new Error("Choose an answer for every question.");
          return n;
        });
        setStage("Confirm your response in your wallet…");
        const wallet = await connectedWallet();
        if (record.answers.some(a => isAddressEqual(a.respondent, wallet.account.address))) throw new Error("This wallet has already responded.");
        const { request } = await publicClient.simulateContract({
          address: record.address, abi: surveyAbi, functionName: "submitAnswer", account: wallet.account,
          args: [{ respondent: wallet.account.address, answers }],
        });
        hash = await wallet.writeContract(request);
        setParams({ tx: hash }, { replace: true });
      }
      setStage("Waiting for transaction confirmation…");
      const receipt = await confirmTransaction(hash);
      if (!receipt.to || !isAddressEqual(receipt.to, record.address)) throw new Error("This transaction did not submit an answer to this survey.");
      const tx = await publicClient.getTransaction({ hash: receipt.transactionHash });
      if (decodeFunctionData({ abi: surveyAbi, data: tx.input }).functionName !== "submitAnswer") throw new Error("This transaction did not submit an answer.");
      await Promise.all([
        queries.invalidateQueries({ queryKey: ["survey", address] }),
        queries.invalidateQueries({ queryKey: ["surveys"] }),
      ]);
      navigate(path + "/results", { replace: true });
    } catch (cause) {
      if (cause instanceof RevertedTransaction) setParams({}, { replace: true });
      setError(errorMessage(cause));
    } finally { busy.current = false; setStage(""); }
  }

  if (!record) return survey.isError ? <p role="alert">{errorMessage(survey.error)} <Button onClick={() => survey.refetch()}>Retry</Button></p>
    : <p role="status">Loading survey…</p>;
  const answered = !!account && record.answers.some(response => isAddressEqual(response.respondent, account));
  const cover = metadata.data?.[0]?.coverUrl;
  return <div className="grid gap-4 md:grid-cols-3">
    <Card className="md:col-span-2">
      {cover && <img src={cover} className="max-h-64 w-full object-cover" alt="" />}
      <CardHeader><CardTitle className="break-words text-2xl font-bold">{record.title}</CardTitle>
        <CardDescription>{record.description}</CardDescription></CardHeader>
      <CardContent>
        {results ? <Results survey={record} />
          : <form onSubmit={submit} className="space-y-5">
            {record.closed && <p>This survey has reached its response target.</p>}
            {answered && <p>Your wallet has already responded.</p>}
            {!record.closed && !answered && !pending && <fieldset disabled={!!stage} className="space-y-5">
              {record.questions.map((q, i) => <fieldset key={i} className="space-y-1">
                <legend className="mb-2 font-semibold">{i + 1}. {q.question}</legend>
                {q.options.map((option, j) => <label key={j} className="flex cursor-pointer items-center gap-2 rounded-md border p-2">
                  <input className="accent-primary" type="radio" name={"q-" + i} value={j} required />{option}
                </label>)}
              </fieldset>)}
            </fieldset>}
            {pending && <p className="break-all text-xs">Transaction {pending}</p>}
            {stage && <p role="status">{stage}</p>}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {(pending || (!record.closed && !answered)) && <Button type="submit" disabled={!!stage}>{pending ? "Check confirmation" : "Submit response"}</Button>}
          </form>}
      </CardContent>
    </Card>
    <Card className="self-start"><CardHeader><CardTitle>Survey details</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p>{record.responseCount} / {record.targetNumber.toString()} responses</p>
        <p>{formatEther(record.rewardAmount)} {chain.nativeCurrency.symbol} per response</p>
        <p className="break-all text-xs text-muted-foreground">{chain.name} · {record.address}</p>
        <div className="flex flex-wrap gap-2">
          {results ? !record.closed && !answered && <Link to={path} className={buttonVariants()}>Respond</Link>
          : <Link to={path + "/results"} className={buttonVariants({ variant: "outline" })}>View results</Link>}
          <Link to="/survey/all" className={buttonVariants({ variant: "ghost" })}>All surveys</Link>
        </div>
      </CardContent>
    </Card>
  </div>;
}

export function SurveyPage({ results = false }: { results?: boolean }) {
  const { surveyId = "" } = useParams();
  return <SurveyView key={surveyId} address={surveyId} results={results} />;
}
export default function Survey() { return <SurveyPage />; }
