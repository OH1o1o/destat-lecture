import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useAccount } from "wagmi";
import { Button } from "~/components/ui/button";
import { errorMessage, listSurveys } from "~/lib/chain";
import { readSurveyMetadata } from "~/postgres/survey-metadata";
import SurveyCard from "./survey-card";

type Scope = "all" | "closed" | "created" | "answered";
const titles: Record<Scope, string> = {
  all: "All surveys", closed: "Finished surveys", created: "My surveys", answered: "My responses",
};

export default function SurveyList({ scope = "all" }: { scope?: Scope }) {
  const account = useAccount().address?.toLowerCase();
  const surveys = useQuery({ queryKey: ["surveys"], queryFn: listSurveys, retry: false, refetchInterval: 30_000 });
  const addresses = surveys.data?.map(item => item.address) ?? [];
  const metadata = useQuery({
    queryKey: ["survey-metadata", addresses], queryFn: () => readSurveyMetadata(addresses),
    enabled: addresses.length > 0, retry: false,
  });
  const records = new Map(metadata.data?.map(item => [item.address.toLowerCase(), item]));
  const visible = surveys.data?.filter(survey => {
    if (scope === "closed") return survey.closed;
    if (scope === "created") return records.get(survey.address.toLowerCase())?.creator.toLowerCase() === account;
    if (scope === "answered") return survey.respondents.some(address => address.toLowerCase() === account);
    return true;
  }) ?? [];
  const needsAccount = (scope === "created" || scope === "answered") && !account;
  const loading = surveys.isPending || (scope === "created" && addresses.length > 0 && metadata.isPending);
  return (
    <section className="mx-auto w-full max-w-6xl space-y-5">
      <h1 className="text-2xl font-bold">{titles[scope]}</h1>
      {needsAccount ? <p>Connect your wallet to see {titles[scope].toLowerCase()}.</p>
        : surveys.isError ? <p role="alert">{errorMessage(surveys.error)} <Button onClick={() => surveys.refetch()}>Retry</Button></p>
        : loading ? <p role="status">Loading surveys…</p>
        : <>
          {metadata.isError && <p role="status">Survey metadata could not be loaded. <Button variant="link" onClick={() => metadata.refetch()}>Retry</Button></p>}
          {visible.length > 0 ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(survey => <SurveyCard key={survey.address} survey={survey} cover={records.get(survey.address.toLowerCase())?.coverUrl} />)}
          </div> : !(scope === "created" && metadata.isError) && <p>No surveys to show. {scope === "all" && <Link className="underline" to="/survey/create">Create a survey</Link>}</p>}
        </>}
    </section>
  );
}
