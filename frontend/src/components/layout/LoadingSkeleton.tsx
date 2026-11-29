export function LoadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className="w-full max-w-xl rounded-card border border-border bg-surface p-5 shadow-card">
      <span className="sr-only">{label}</span>
      <div className="mb-4 h-4 w-1/3 animate-pulse rounded-control bg-surface-muted" />
      <div className="space-y-2">
        <div className="h-3 w-full animate-pulse rounded-control bg-surface-muted" />
        <div className="h-3 w-5/6 animate-pulse rounded-control bg-surface-muted" />
        <div className="h-3 w-2/3 animate-pulse rounded-control bg-surface-muted" />
      </div>
    </div>
  );
}
