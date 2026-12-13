import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { PricingSection } from '@/components/landing/pricing-section';
import { metadataFor } from '@/lib/seo';
import { pricingJsonLd } from '@/lib/structured-data';

export const metadata: Metadata = metadataFor('/pricing');

export default function SupportPage() {
  return (
    <div className="site-wrap pt-12 pb-24 sm:pt-16">
      <JsonLd data={pricingJsonLd()} />
      <PricingSection title="h1" />
    </div>
  );
}
