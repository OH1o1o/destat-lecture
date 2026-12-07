import { Link } from "react-router";
import { formatEther } from "viem";
import { buttonVariants } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "~/components/ui/card";
import { chain, type SurveySummary } from "~/lib/chain";

export default function SurveyCard({ survey, cover }: { survey: SurveySummary; cover?: string | null }) {
  const path = "/survey/" + survey.address;
  return (
    <Card className="w-full min-w-0">
      {cover && <img className="aspect-[2/1] w-full object-cover" src={cover} alt="" loading="lazy" />}
      <CardHeader>
        <CardTitle className="break-words"><Link to={path}>{survey.title}</Link></CardTitle>
        <CardDescription className="line-clamp-3">{survey.description}</CardDescription>
      </CardHeader>
      <CardContent className="mt-auto space-y-1 text-sm">
        <div>{survey.responseCount} / {survey.targetNumber.toString()} responses</div>
        <div>{formatEther(survey.rewardAmount)} {chain.nativeCurrency.symbol} per response</div>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {!survey.closed && <Link className={buttonVariants()} to={path}>Respond</Link>}
        <Link className={buttonVariants({ variant: "outline" })} to={path + "/results"}>View results</Link>
      </CardFooter>
    </Card>
  );
}
