import Link from 'next/link';
import { PageHeader } from '@scs/ui-kit';

export default function MerchantImportUnavailablePage() {
  return (
    <main style={{ padding: 32, maxWidth: 760 }}>
      <PageHeader title="Merchant imports are not available yet" />
      <p>
        The merchant-scoped import API is not implemented in this release. This page previously
        called import endpoints that are not exposed by the API, so the upload workflow has been
        disabled rather than allowing a failed or misleading submission.
      </p>
      <p>
        You can continue managing products in the merchant catalogue. The separate platform
        catalog import centre is restricted to authorized platform administrators.
      </p>
      <Link href="/merchant/catalog">Open merchant catalogue</Link>
    </main>
  );
}
