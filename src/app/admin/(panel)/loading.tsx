export default function AdminLoading() {
  return <div className="animate-pulse space-y-5" aria-label="Loading admin panel">
    <div className="h-8 w-56 rounded-lg bg-slate-800" />
    <div className="h-4 w-80 max-w-full rounded bg-slate-800" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-slate-800 bg-slate-900" />)}</div>
    <div className="h-72 rounded-2xl border border-slate-800 bg-slate-900" />
  </div>;
}
