import { getPageSeoMeta } from './src/i18n/pageMeta';

interface AssetsFetcher {
  fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsFetcher;
}

const LONG_CACHE_PREFIXES = ['/assets/', '/wasm/', '/pdfjs/', '/src/assets/'];
const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|css|wasm|png|jpg|jpeg|webp|svg|ico|json|webmanifest|bcmap|pfb|txt|xml)$/i;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
};

function isLongCachePath(pathname: string): boolean {
  return LONG_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function injectRouteMeta(html: string, pathname: string): string {
  const meta = getPageSeoMeta(pathname);
  const safeTitle = escapeHtmlText(meta.title);
  const safeTitleAttr = escapeHtmlAttr(meta.title);
  const safeDescAttr = escapeHtmlAttr(meta.description);
  const safeCanonical = escapeHtmlAttr(meta.canonicalUrl);

  let out = html
    .replace(/<html[^>]*>/i, () => `<html lang="${meta.lang}" dir="${meta.dir}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      () => `<meta name="description" content="${safeDescAttr}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      () => `<meta property="og:title" content="${safeTitleAttr}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      () => `<meta property="og:description" content="${safeDescAttr}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
      () => `<meta name="twitter:title" content="${safeTitleAttr}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      () => `<meta name="twitter:description" content="${safeDescAttr}" />`
    );

  if (meta.isNotFound) {
    out = out
      .replace(/<link\s+rel="canonical"[\s\S]*?\/>/i, '')
      .replace(/<head>/i, () => '<head>\n    <meta name="robots" content="noindex, nofollow" />');
  } else {
    out = out.replace(
      /<link\s+rel="canonical"[\s\S]*?\/>/i,
      () => `<link rel="canonical" href="${safeCanonical}" />`
    );
  }
  return out;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);

    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }

    const contentType = headers.get('content-type') || '';
    const isHtml = contentType.includes('text/html');
    let status = assetResponse.status;

    if (isHtml && STATIC_ASSET_EXT_RE.test(url.pathname)) {
      headers.set('Cache-Control', 'no-store');
      return new Response('Asset Not Found', { status: 404, statusText: 'Not Found', headers });
    }

    if (url.pathname.endsWith('.mjs') || url.pathname.endsWith('.js')) {
      headers.set('Content-Type', 'application/javascript; charset=utf-8');
    } else if (url.pathname.endsWith('.wasm')) {
      headers.set('Content-Type', 'application/wasm');
    }

    if (isHtml) {
      const meta = getPageSeoMeta(url.pathname);
      if (meta.isNotFound) {
        status = 404;
        headers.set('Cache-Control', 'no-store');
        headers.set('X-Robots-Tag', 'noindex, nofollow');
      } else {
        headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      }
      const rawHtml = await assetResponse.text();
      const updatedHtml = injectRouteMeta(rawHtml, url.pathname);
      headers.delete('content-length');
      return new Response(updatedHtml, {
        status,
        statusText: status === 404 ? 'Not Found' : assetResponse.statusText,
        headers,
      });
    }

    if (status === 200 && isLongCachePath(url.pathname)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (url.pathname === '/sw.js') {
      headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    } else if (
      status === 200 &&
      (url.pathname === '/sitemap.xml' ||
        url.pathname === '/robots.txt' ||
        url.pathname === '/ads.txt' ||
        url.pathname === '/manifest.webmanifest' ||
        url.pathname === '/favicon.ico')
    ) {
      headers.set('Cache-Control', 'public, max-age=86400');
    }

    return new Response(assetResponse.body, {
      status,
      statusText: status === 404 ? 'Not Found' : assetResponse.statusText,
      headers,
    });
  },
};
