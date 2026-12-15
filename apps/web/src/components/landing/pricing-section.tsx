export function PricingSection({ title: Heading = 'h2' }: { title?: 'h1' | 'h2'; showBreakdownLink?: boolean }) {
  return (
    <section id="pricing" className="grid gap-6 border-t border-line pt-10 md:grid-cols-2">
      <Heading className="text-3xl font-semibold tracking-tight text-fg">They’re feature flags… for free… forever*</Heading>
      <div className="max-w-prose space-y-4 leading-relaxed text-fg-2">
        <p>Create as many projects, environments and flags as you need. Invite your whole team. Evaluations, approvals and audit history are included. No plans, no seats, no “talk to sales”.</p>
        <p className="text-sm text-fg-3">*As long as we’re supported by startup grants, which should cover at least two years for everyone.</p>
        <p>Want forever to last a bit longer? Leave an optional one-time tip in USD.</p>
        <a href="https://buy.stripe.com/dRm7sN3IK3NOfJUgTPgIo01" className="inline-block font-medium text-fg underline underline-offset-4" target="_blank" rel="noopener noreferrer">Support x1991 ↗</a>
      </div>
    </section>
  );
}
