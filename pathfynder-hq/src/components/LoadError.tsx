/** Inline failure notice with a retry button (replaces a silent "—"). */
export default function LoadError({ onRetry, className = '' }: { onRetry: () => void; className?: string }) {
  return (
    <div className={`text-xs text-txt-muted text-center py-3 ${className}`}>
      Couldn't load · <button type="button" onClick={onRetry} className="text-accent hover:underline font-semibold">Retry</button>
    </div>
  )
}
