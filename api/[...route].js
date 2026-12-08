import { send } from './_lib/http.js';
import accountBootstrap from './_handlers/account/bootstrap.js';
import accountMe from './_handlers/account/me.js';
import adminProducts from './_handlers/admin/products.js';
import adminSuppliers from './_handlers/admin/suppliers.js';
import catalogProducts from './_handlers/catalog/products.js';
import checkoutCreate from './_handlers/checkout/create.js';
import distributorOverview from './_handlers/distributor/overview.js';
import domainConnect from './_handlers/domains/connect.js';
import domainRemove from './_handlers/domains/remove.js';
import domainVerify from './_handlers/domains/verify.js';
import fulfilmentMine from './_handlers/fulfilment/mine.js';
import fulfilmentUpdate from './_handlers/fulfilment/update.js';
import health from './_handlers/health.js';
import mediaSignUpload from './_handlers/media/sign-upload.js';
import payfastNotify from './_handlers/payfast/notify.js';
import storeCreate from './_handlers/stores/create.js';
import storeMine from './_handlers/stores/mine.js';
import storeProducts from './_handlers/stores/products.js';
import storePublish from './_handlers/stores/publish.js';
import storeResolve from './_handlers/stores/resolve.js';

const routes = new Map([
  ['health', health],
  ['account/bootstrap', accountBootstrap],
  ['account/me', accountMe],
  ['admin/products', adminProducts],
  ['admin/suppliers', adminSuppliers],
  ['catalog/products', catalogProducts],
  ['checkout/create', checkoutCreate],
  ['distributor/overview', distributorOverview],
  ['domains/connect', domainConnect],
  ['domains/remove', domainRemove],
  ['domains/verify', domainVerify],
  ['fulfilment/mine', fulfilmentMine],
  ['fulfilment/update', fulfilmentUpdate],
  ['media/sign-upload', mediaSignUpload],
  ['payfast/notify', payfastNotify],
  ['stores/create', storeCreate],
  ['stores/mine', storeMine],
  ['stores/products', storeProducts],
  ['stores/publish', storePublish],
  ['stores/resolve', storeResolve]
]);

export default async function handler(req, res) {
  const requestUrl = new URL(req.url, 'https://' + (req.headers.host || 'localhost'));
  const route = decodeURIComponent(
    requestUrl.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '')
  );
  req.query = {
    ...(req.query || {}),
    ...Object.fromEntries(requestUrl.searchParams.entries())
  };

  const routeHandler = routes.get(route);
  if (!routeHandler) {
    return send(res, 404, { error: 'API route not found.' });
  }

  res.setHeader('Cache-Control', 'no-store');
  return routeHandler(req, res);
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '2mb'
    }
  }
};
