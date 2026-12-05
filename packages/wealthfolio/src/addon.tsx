import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AddonContext, AddonEnableFunction } from '@wealthfolio/addon-sdk';
import { DepositsPage } from './pages/DepositsPage.tsx';

// The host owns the React root and mounts the route component itself, without the add-on context: keep it here.
let addonCtx: AddonContext | undefined;

const Route = () => (
  <QueryClientProvider client={addonCtx!.api.query.getClient() as QueryClient}>
    <DepositsPage ctx={addonCtx!} />
  </QueryClientProvider>
);

const enable: AddonEnableFunction = (ctx) => {
  addonCtx = ctx;
  // The id must match contributes.routes[].id in manifest.json; the path is /addons/<manifest id>.
  ctx.router.add({ id: 'term-deposits', path: '/addons/term-deposits', component: Route });
  ctx.onDisable(() => {
    addonCtx = undefined;
  });
};

export default enable;
