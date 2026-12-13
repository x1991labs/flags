export function PricingSection({ title: Heading = 'h2' }: { title?: 'h1' | 'h2'; showBreakdownLink?: boolean }) {
  return (
    <section id="pricing" className="grid gap-6 border-t border-line pt-10 md:grid-cols-2">
      <Heading className="text-3xl font-semibold tracking-tight text-fg">Free for everyone</Heading>
      <div className="max-w-prose space-y-4 leading-relaxed text-fg-2">
        <p>Create as many projects, environments and flags as you need. Invite your whole team. Evaluations, approvals and audit history are included.</p>
        <p>Optional tips help pay for hosting. Choose any one-time amount in USD.</p>
        <a href="https://buy.stripe.com/dRm7sN3IK3NOfJUgTPgIo01" className="inline-block font-medium text-fg underline underline-offset-4" target="_blank" rel="noopener noreferrer">Support x1991 ↗</a>
      </div>
    </section>
  );
}
