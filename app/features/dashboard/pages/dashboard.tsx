import { Link } from "react-router";
import { listSurveys } from "~/lib/chain";
import { supabase } from "~/postgres/supaclient";
import { loadSurveyMetadata } from "~/postgres/survey.server";
import TrendCard from "../components/trend-card";
import { TrendChart } from "../components/trend-chart";
import type { Route } from "./+types/dashboard";

const dayMs = 86_400_000;
const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);

async function getVisitorCounts(oldest: string, previousWeekEnd: string) {
  const db = supabase();
  if (!db) throw new Error("Supabase is not configured.");
  const visit = await db.rpc("increment_daily_visitor");
  if (visit.error) throw visit.error;
  const result = await db.from("daily_visitor").select("day, count").gte("day", oldest);
  if (result.error) throw result.error;
  let current = 0;
  let previous = 0;
  for (const { day, count } of result.data) {
    if (day <= previousWeekEnd) previous += Number(count);
    else current += Number(count);
  }
  return { current, previous };
}

export async function loader() {
  const now = Date.now();
  const days = Array.from({ length: 14 }, (_, i) => dayKey(now - (13 - i) * dayMs));
  const [visits, surveys, metadata] = await Promise.allSettled([
    getVisitorCounts(days[0], days[6]), listSurveys(), loadSurveyMetadata(),
  ]);
  const chain = surveys.status === "fulfilled" ? surveys.value : null;
  const dates = metadata.status === "fulfilled" ? metadata.value : null;
  const live = chain?.filter(survey => !survey.closed).length ?? null;
  const archived = chain === null || live === null ? null : chain.length - live;
  const statuses = new Map(chain?.map(survey => [survey.address.toLowerCase(), survey.closed]));
  const points = days.map(date => ({ date, live: 0, archived: 0 }));
  let indexed = 0;
  for (const survey of dates ?? []) {
    const closed = statuses.get(survey.address.toLowerCase());
    if (closed === undefined) continue;
    indexed++;
    const point = points.find(day => day.date === dayKey(Date.parse(survey.createdAt)));
    if (point) point[closed ? "archived" : "live"]++;
  }
  return {
    visits: visits.status === "fulfilled" ? visits.value : null,
    live, archived,
    points: chain !== null && dates !== null ? points : null,
    incomplete: chain !== null && dates !== null && indexed < chain.length,
  };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { visits, live, archived, points, incomplete } = loaderData;
  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold">Dashboard</h1>
        <Link className="text-sm font-medium underline" to="/survey/all">Browse all surveys</Link>
      </header>
      <div className="grid gap-4 sm:grid-cols-3">
        <TrendCard title="Dashboard visits" value={visits?.current ?? null} detail={visits ? `Last 7 days · ${visits.previous} in the previous 7` : "Visitor totals are unavailable."} />
        <TrendCard title="Live surveys" value={live} detail={live === null ? "Network data unavailable." : "Accepting responses"} />
        <TrendCard title="Archived surveys" value={archived} detail={archived === null ? "Network data unavailable." : "Response target reached"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendChart title="Live surveys by creation date" description="Currently open surveys created in the last 14 days (UTC)." points={points?.map(p => ({ date: p.date, count: p.live })) ?? null} />
        <TrendChart title="Archived surveys by creation date" description="Completed surveys created in the last 14 days (UTC)." points={points?.map(p => ({ date: p.date, count: p.archived })) ?? null} />
      </div>
      {incomplete && <p className="text-sm text-muted-foreground">Some on-chain surveys are awaiting metadata sync and have no creation date in these charts.</p>}
    </main>
  );
}
