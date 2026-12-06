import { AlertCircle, Inbox } from "lucide-react";
import { errorMessage } from "../../services/api";

export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4 animate-pulse">
      <div className="h-24 rounded-lg bg-slate-200" />
      <div className="h-64 rounded-lg bg-slate-200" />
    </div>
  );
}
export function ErrorState({ error, retry }) {
  return (
    <div role="alert" className="panel flex items-center gap-4">
      <AlertCircle />
      <div>
        <p>{errorMessage(error)}</p>
        {retry && (
          <button className="button secondary mt-3" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
export function EmptyState({ title, description, children }) {
  return (
    <div className="panel py-14 text-center">
      <Inbox className="mx-auto mb-4 text-slate-400" size={32} />
      <h2>{title}</h2>
      <p className="muted mt-2 mb-5">{description}</p>
      {children}
    </div>
  );
}
