// The add-on's page. The following commits add the term list, the wizard, liquidity and settings.
import type { AddonContext } from '@wealthfolio/addon-sdk';
import { Page, PageContent, PageHeader } from '@wealthfolio/ui';

export function DepositsPage(_props: { ctx: AddonContext }) {
  return (
    <Page>
      <PageHeader heading="Term deposits" />
      <PageContent>
        <p className="text-muted-foreground text-sm">Fixed-term deposits on your cash accounts will be listed here.</p>
      </PageContent>
    </Page>
  );
}
