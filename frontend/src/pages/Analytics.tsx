import { useState } from "react";
import { useLoad, type Analytics as Data } from "../api";
import { Empty, Loading, Stat, Trend } from "../ui";

export default function Analytics() {
  const [days, setDays] = useState(14);
  const { data, error } = useLoad<Data>(`/admin/analytics?days=${days}`);
  return (
    <>
      <select className="input max-w-48" aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
        {[7, 14, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
      </select>
      <p className="text-xs text-slate-500">The period applies to the chart and frequent questions. Totals cover all time.</p>
      {!data ? <Loading data={data} error={error} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat title="Total conversations" value={data.total_conversations} />
            <Stat title="Total messages" value={data.total_messages} />
            <Stat title="Average messages" value={data.avg_messages} hint="Per conversation" />
            <Stat title="Resolved by AI" value={data.ai_resolved} />
            <Stat title="Escalated conversations" value={data.escalated} />
            <Stat title="Unanswered questions" value={data.unanswered_questions} />
            <Stat title="Satisfaction" value={data.satisfaction ?? "—"} hint={data.satisfaction === null ? "No ratings yet" : "Average out of 5"} />
            <Stat title="Reported answers" value={data.reported_answers} />
            <Stat title="Input tokens" value={data.input_tokens.toLocaleString()} />
            <Stat title="Output tokens" value={data.output_tokens.toLocaleString()} />
          </div>
          <Trend points={data.trend} />
          <div className="card">
            <h2 className="font-semibold">Frequently asked</h2>
            {data.frequent_questions.length === 0 ? <Empty>No customer questions in this period.</Empty> : (
              <ul className="mt-2 divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {data.frequent_questions.map((q) => (
                  <li key={q.question} className="flex justify-between gap-4 py-2">
                    <span className="min-w-0 break-words">{q.question}</span>
                    <span className="font-medium">{q.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  );
}
