import { BrandLogo } from '@/components/brand/brand';

/** The signed-out screens: the logo and a centred card on the colour wash. */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-wash p-4">
      {/* The logo's lettering is white, so it sits on a panel that is dark in both
          looks; in night mode a thin line sets it off from the dark page. Read out
          as "Rapid Tech CRM". */}
      <h1 className="flex flex-col items-center gap-2 rounded-card bg-brand-panel px-10 pt-6 pb-4 dark:ring-1 dark:ring-line">
        <BrandLogo className="h-16 md:h-20" />{' '}
        <span className="text-sm font-medium tracking-[0.4em] text-brand-panel-ink">CRM</span>
      </h1>
      {children}
    </main>
  );
}
