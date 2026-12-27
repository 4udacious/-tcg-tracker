/**
 * While a page's server work runs (the app's layout reads your profile, tokens and notices first): lets the root
 * layout's first bytes, with the app's load screen (components/LaunchSplash.tsx), go out at once. Marked
 * data-launch-pending, so that screen stays up until the page replaces this. Moving between parts of the app
 * that don't share a layout (the app and the game, say), it's a Poké Ball turning in the middle.
 */
export default function Loading() {
  return (
    <div data-launch-pending role="status" aria-label="Loading" className="min-h-screen grid place-items-center">
      <svg viewBox="0 0 40 40" className="h-7 w-7 motion-safe:animate-spin" aria-hidden>
        <circle cx="20" cy="20" r="17" fill="#fff" stroke="#111827" strokeWidth="3" />
        <path d="M3 20a17 17 0 0 1 34 0z" fill="#ef4444" stroke="#111827" strokeWidth="3" />
        <line x1="3" y1="20" x2="37" y2="20" stroke="#111827" strokeWidth="3" />
        <circle cx="20" cy="20" r="5" fill="#fff" stroke="#111827" strokeWidth="3" />
      </svg>
    </div>
  )
}
