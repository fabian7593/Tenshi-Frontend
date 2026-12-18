import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { ReportFigure } from "@/features/reports";
import { usageFigure } from "../figure";

/** One chart of the use in its card, drawn like the ones of the reports. */
export function UsageChart(props: Parameters<typeof usageFigure>[0] & { testId: string }) {
  const { testId, ...figure } = props;
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{figure.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ReportFigure result={usageFigure(figure)} title={figure.title} />
      </CardContent>
    </Card>
  );
}
