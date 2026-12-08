import { rewrite } from '@vercel/functions';

const RESERVED = new Set(['www','app','admin','api','mail','support','status']);
const ROOT = (process.env.PLATFORM_ROOT_DOMAIN || 'mzansidropshippers.co.za').toLowerCase();

export default function proxy(request) {
  const url = new URL(request.url);
  const host = (request.headers.get('host') || url.hostname).split(':')[0].toLowerCase().replace(/\\.$/, '');
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/assets/')) return;
  if (host === ROOT || host === 'www.' + ROOT || host.endsWith('.vercel.app') || host === 'localhost' || host === '127.0.0.1') return;
  const subdomain = host.endsWith('.' + ROOT) ? host.slice(0, -(ROOT.length + 1)) : '';
  if (subdomain && RESERVED.has(subdomain)) return;
  // All other hostnames share this storefront shell. The API checks the host
  // against an active Firestore store-domain mapping before returning any data.
  return rewrite(new URL('/store.html', request.url));
}

export const config = { runtime: 'nodejs' };
