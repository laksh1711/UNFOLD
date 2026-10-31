import { formatStatus } from "../utils/format";

export function TaskCard({ title, status }: { title: string; status: string }) {
  return (
    <article>
      <h3>{title}</h3>
      <p>{formatStatus(status)}</p>
    </article>
  );
}
