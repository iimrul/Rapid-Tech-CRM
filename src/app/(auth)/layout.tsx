/** The signed-out screens: a centred card on the colour wash. */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-wash p-4">
      <h1 className="text-3xl font-medium">Rapid Tech CRM</h1>
      {children}
    </main>
  );
}
