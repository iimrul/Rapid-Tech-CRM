import Image from 'next/image';
import { cn } from '@/lib/cn';
import logo from './rapid-tech-logo.png';
import mark from './rapid-tech-mark.png';

// The owner's Rapid Tech artwork. The full logo has white lettering, so it
// is only ever drawn on a dark background; the mark (navy and blue) reads on
// the light colour wash.

/** The chevron-and-arrow mark, beside the app's name. Decoration: the name beside it says it. */
export function BrandMark({ className }: { className?: string }) {
  // The mark's navy half would vanish on a dark page, so in night mode it sits
  // on a small light tile. The artwork itself is not changed.
  return (
    <Image
      src={mark}
      alt=""
      loading="eager"
      className={cn('h-6 w-auto dark:rounded-md dark:bg-[#ececee] dark:p-0.5', className)}
    />
  );
}

/** The full Rapid Tech logo, for a dark background only. */
export function BrandLogo({ className }: { className?: string }) {
  return <Image src={logo} alt="Rapid Tech" preload className={cn('h-20 w-auto', className)} />;
}
