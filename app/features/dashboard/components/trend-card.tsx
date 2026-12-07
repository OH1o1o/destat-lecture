import { Card, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";

export default function TrendCard({ title, value, detail }: {
  title: string;
  value: number | null;
  detail: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">
          {value === null ? "—" : value.toLocaleString("en-US")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </CardHeader>
    </Card>
  );
}
