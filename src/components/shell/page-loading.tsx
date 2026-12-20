/**
 * Shown in a page's place while it loads. Every page that reads who is signed
 * in has a loading.tsx beside it that shows this.
 */
export function PageLoading() {
  return (
    <div role="status" className="flex flex-1 items-center justify-center p-10 text-sm text-ink-soft">
      Loading…
    </div>
  );
}
