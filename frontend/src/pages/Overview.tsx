import { useLoad, type Analytics } from "../api";
import { Loading, Stat, Trend } from "../ui";

export default function Overview() {
  const { data, error } = useLoad<Analytics>("/admin/analytics?days=14");
  if (!data) return <Loading data={data} error={error} />;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat title="Conversations" value={data.total_conversations} />
        <Stat title="Messages" value={data.total_messages} />
        <Stat title="Resolved by AI" value={data.ai_resolved} hint="Marked resolved with no human help" />
        <Stat title="Waiting for staff" value={data.pending_escalations} hint="Pending escalations" />
      </div>
      {data.pending_escalations > 0 && (
        <a className="btn btn-primary" href="#/support">Review pending requests</a>
      )}
      <Trend points={data.trend} />
    </>
  );
}
