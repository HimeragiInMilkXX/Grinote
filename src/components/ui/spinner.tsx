import { cn } from "@/lib/utils"

/** Gray ring with a teal arc (Figma `Icon / LoadingSpinner`) in the current text colour; add `text-primary` for the teal arc on a dark surface. */
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      role="status"
      aria-label="読み込み中"
      viewBox="0 0 132 132"
      fill="none"
      strokeWidth={9}
      className={cn("size-4 animate-spin", className)}
      {...props}
    >
      <circle cx="66" cy="66" r="49.5" stroke="currentColor" strokeOpacity={0.22} />
      <path d="M66 16.5A49.5 49.5 0 0 1 115.5 66" stroke="currentColor" strokeLinecap="round" />
    </svg>
  )
}

export { Spinner }
