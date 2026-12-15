import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/site-header';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <SiteHeader />
      <main className="site-wrap flex w-full flex-1 flex-col items-start justify-center gap-3 py-24">
        <h1 className="text-3xl font-semibold tracking-[-0.025em]">Well, this isn’t a page</h1>
        <p className="max-w-md text-base text-fg-2">
          The link is old, the page moved, or someone typed the address by hand. Bold. The home page and the docs are right there.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/" className="site-btn site-btn-primary site-btn-sm">
            Go to the home page
          </Link>
          <Link href="/docs" className="site-btn site-btn-secondary site-btn-sm">
            Open the docs
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
