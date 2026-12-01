import Link from 'next/link';
import { PageHeader } from '@scs/ui-kit';

export default function MerchantImportUnavailablePage() {
  return (
    <main style={{ padding: 32, maxWidth: 760 }}>
      <PageHeader title="Merchant imports are not available yet" />
      <p>
        The merchant-scoped import API is not implemented in this release. The previous
        CSV/XLSX workflow called endpoints that the API does not expose, so uploads and
        import-history actions are disabled rather than presenting a broken workflow.
      </p>
      <p>
        The platform-admin catalog import centre is a separate feature and is restricted
        to authorized platform administrators.
      </p>
      <Link href="/merchant/catalog">Open merchant catalogue</Link>
    </main>
  );
}
