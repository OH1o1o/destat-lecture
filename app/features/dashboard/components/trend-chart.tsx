import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "~/components/ui/chart";

export function TrendChart({ title, description, points }: {
  title: string;
  description: string;
  points: { date: string; count: number }[] | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {points ? (
          <ChartContainer config={{ count: { label: "Surveys", color: "var(--chart-1)" } }}>
            <AreaChart accessibilityLayer data={points} margin={{ left: 0, right: 12 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" tickFormatter={(date: string) => date.slice(5)} minTickGap={22} />
              <YAxis allowDecimals={false} width={28} />
              <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
              <Area dataKey="count" type="linear" fill="var(--color-count)" fillOpacity={0.25} stroke="var(--color-count)" />
            </AreaChart>
          </ChartContainer>
        ) : <p className="py-6 text-sm text-muted-foreground">Survey history is unavailable.</p>}
      </CardContent>
    </Card>
  );
}
