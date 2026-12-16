import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { LANGUAGES, SITE_ORIGIN, TOOL_BY_SLUG } from './data/tools';
import { UI_STRINGS } from './i18n/core';
import { getPageSeoMeta } from './i18n/pageMeta';
import { LangCode, LegalSlug } from './types';
import { loadAds } from './utils/ads';
import { parsePathname, SUPPORTED_LANGS } from './utils/routing';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { NotFoundPage } from './components/NotFoundPage';

const ToolPage = lazy(() => import('./components/ToolPage').then((m) => ({ default: m.ToolPage })));
const LegalPage = lazy(() => import('./components/LegalPage').then((m) => ({ default: m.LegalPage })));

function setMetaTag(attr: 'name' | 'property', key: string, value: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const route = parsePathname(pathname);
  const ui = UI_STRINGS[route.lang] || UI_STRINGS.en;

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      try {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, []);

  const handleChangeLang = useCallback(
    (nextLang: LangCode) => {
      if (route.kind === 'tool' && route.slug) {
        navigate(`/${nextLang}/${route.slug}`);
      } else if (route.kind === 'legal' && route.slug) {
        navigate(`/${nextLang}/${route.slug}`);
      } else if (route.kind === 'not-found') {
        const parts = pathname.split('/').filter(Boolean);
        const rest = SUPPORTED_LANGS.has(parts[0]) ? parts.slice(1) : parts;
        const suffix = rest.length > 0 ? rest.join('/') : 'not-found';
        navigate(`/${nextLang}/${suffix}`);
      } else {
        navigate(nextLang === 'en' ? '/' : `/${nextLang}/`);
      }
    },
    [navigate, pathname, route.kind, route.slug]
  );

  const toggleDark = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
        try {
          localStorage.setItem('myalltools-theme', 'dark');
        } catch {
          // ignore restricted storage
        }
      } else {
        document.documentElement.classList.remove('dark');
        try {
          localStorage.setItem('myalltools-theme', 'light');
        } catch {
          // ignore restricted storage
        }
      }
      return next;
    });
  }, []);

  // Update HTML lang, dir, title, meta tags, canonical, hreflang, and WebApplication JSON-LD
  useEffect(() => {
    try {
      const meta = getPageSeoMeta(pathname);
      document.documentElement.lang = meta.lang;
      document.documentElement.dir = meta.dir;

      const webAppSchemaId = 'myalltools-webapp-schema';

      if (meta.isNotFound) {
        document.title = meta.title;
        setMetaTag('name', 'robots', 'noindex, nofollow');
        setMetaTag('name', 'description', meta.description);
        setMetaTag('property', 'og:title', meta.title);
        setMetaTag('property', 'og:description', meta.description);
        setMetaTag('name', 'twitter:title', meta.title);
        setMetaTag('name', 'twitter:description', meta.description);
        document.querySelector('link[rel="canonical"]')?.remove();
        document.querySelectorAll('link[data-hreflang-managed="true"]').forEach((n) => n.remove());
        document.getElementById(webAppSchemaId)?.remove();
        return;
      }

      setMetaTag('name', 'robots', 'index, follow');
      document.title = meta.title;
      setMetaTag('name', 'description', meta.description);
      setMetaTag('property', 'og:title', meta.title);
      setMetaTag('property', 'og:description', meta.description);
      setMetaTag('name', 'twitter:title', meta.title);
      setMetaTag('name', 'twitter:description', meta.description);
      setMetaTag('property', 'og:url', meta.canonicalUrl);

      let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!canonicalEl) {
        canonicalEl = document.createElement('link');
        canonicalEl.rel = 'canonical';
        document.head.appendChild(canonicalEl);
      }
      canonicalEl.href = meta.canonicalUrl;

      // Update hreflang links for all 9 languages + x-default
      document.querySelectorAll('link[data-hreflang-managed="true"]').forEach((n) => n.remove());
      LANGUAGES.forEach((l) => {
        const link = document.createElement('link');
        link.rel = 'alternate';
        link.hreflang = l.code;
        link.href = `${SITE_ORIGIN}/${l.code}${meta.suffix}`;
        link.setAttribute('data-hreflang-managed', 'true');
        document.head.appendChild(link);
      });
      const xDefault = document.createElement('link');
      xDefault.rel = 'alternate';
      xDefault.hreflang = 'x-default';
      xDefault.href = `${SITE_ORIGIN}/en${meta.suffix}`;
      xDefault.setAttribute('data-hreflang-managed', 'true');
      document.head.appendChild(xDefault);

      // WebApplication schema
      let schemaScript = document.getElementById(webAppSchemaId) as HTMLScriptElement | null;
      if (!schemaScript) {
        schemaScript = document.createElement('script');
        schemaScript.id = webAppSchemaId;
        schemaScript.type = 'application/ld+json';
        document.head.appendChild(schemaScript);
      }
      schemaScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'MyAllTools',
        url: meta.canonicalUrl,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        description: meta.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      });

      loadAds();
    } catch {
      // Never fail page rendering on SEO/ad head sync
    }
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#EFF3F8] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] transition-colors">
      <Navbar
        lang={route.lang}
        ui={ui}
        dark={dark}
        onToggleDark={toggleDark}
        onNavigate={navigate}
        onChangeLang={handleChangeLang}
      />

      <div className="flex-1">
        {route.kind === 'tool' && route.slug && TOOL_BY_SLUG[route.slug] ? (
          <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">{ui.processingLabel}</div>}>
            <ToolPage
              tool={TOOL_BY_SLUG[route.slug]}
              lang={route.lang}
              ui={ui}
              onNavigate={navigate}
            />
          </Suspense>
        ) : route.kind === 'legal' && route.slug ? (
          <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">{ui.processingLabel}</div>}>
            <LegalPage
              lang={route.lang}
              slug={route.slug as LegalSlug}
              ui={ui}
              onNavigate={navigate}
            />
          </Suspense>
        ) : route.kind === 'not-found' ? (
          <NotFoundPage lang={route.lang} ui={ui} onNavigate={navigate} />
        ) : (
          <HomePage lang={route.lang} ui={ui} onNavigate={navigate} />
        )}
      </div>

      <Footer lang={route.lang} ui={ui} onNavigate={navigate} />
    </div>
  );
}
