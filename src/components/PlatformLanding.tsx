import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  ExternalLink,
  Layers,
  QrCode,
  ShieldCheck,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import type {Restaurant} from '../types';
import {QRCodeModal} from './QRCodeModal';

interface PublicRestaurantListItem extends Restaurant {
  dishCount?: number;
}

interface PlatformLandingProps {
  onNavigatePath: (path: string) => void;
}

export const PlatformLanding: React.FC<PlatformLandingProps> = ({onNavigatePath}) => {
  const [restaurants, setRestaurants] = useState<PublicRestaurantListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<Restaurant | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('/api/public/restaurants')
      .then((res) => res.json().then((data) => ({ok: res.ok, data})))
      .then(({ok, data}) => {
        if (cancelled) return;
        if (!ok) {
          setError(data.error || 'Unable to load restaurants.');
        } else {
          setRestaurants(data.restaurants || []);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Network error loading restaurant directory.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-zinc-900">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-[#FAFAF9]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigatePath('/')}
            className="font-display text-xl font-semibold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            DineFlow
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600" aria-label="Platform navigation">
            <a
              href="#directory"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
            >
              Restaurants
            </a>
            <a
              href="#architecture"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
            >
              Platform
            </a>
            <button
              type="button"
              onClick={() => onNavigatePath('/owner')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
            >
              Owner Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigatePath('/admin')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
            >
              Master Admin
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePath('/admin')}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0"
            >
              Master Control Panel
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-zinc-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col justify-between lg:col-span-6">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-amber-800">
                    Multi-Restaurant Web Ordering SaaS
                  </p>
                  <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-zinc-950 text-balance sm:text-5xl">
                    Launch independent restaurant websites from one control panel.
                  </h1>
                  <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600">
                    DineFlow gives every restaurant its own branded public ordering website, scannable QR code, and private real-time owner kitchen dashboard—governed centrally by your Master Admin Panel.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigatePath('/admin')}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-amber-800 whitespace-nowrap shrink-0"
                    >
                      <span>Open Master Admin</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigatePath('/owner')}
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:border-zinc-900 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                    >
                      Restaurant Owner Login
                    </button>
                  </div>
                </div>

                <div className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-zinc-200 pt-5 text-xs text-zinc-500">
                  <span>Browser-based web platform</span>
                  <span aria-hidden="true">·</span>
                  <span>Unique /r/slug URLs &amp; QR codes</span>
                  <span aria-hidden="true">·</span>
                  <span>Tenant-isolated owner dashboards</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-72 w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 sm:h-96 lg:h-full lg:min-h-[360px]">
                  <img
                    src="/src/assets/images/hero_artisan_pizza_1797518959180.jpg"
                    alt="DineFlow restaurant storefront showcase"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6">
                    <p className="text-xs font-medium text-amber-300">Live Multi-Tenant Architecture</p>
                    <p className="mt-1 font-display text-lg font-medium text-white">
                      Every client receives a dedicated website, QR menu, and live order queue.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3-System Overview Strip */}
            <div id="architecture" className="mt-12 grid grid-cols-1 gap-6 border-t border-zinc-200 pt-8 md:grid-cols-3">
              <div className="rounded-xl border border-zinc-200 bg-[#FAFAF9] p-5">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                <h2 className="mt-3 text-sm font-semibold text-zinc-950">01. Master Admin Panel</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Add restaurants, issue owner accounts, activate or pause storefronts, generate QR codes, and monitor platform-wide activity.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-[#FAFAF9] p-5">
                <Store className="h-5 w-5 text-amber-700" />
                <h2 className="mt-3 text-sm font-semibold text-zinc-950">02. Restaurant Owner Dashboard</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Owners sign in privately to manage categories, upload food photos, set prices, accept/reject live orders, and review sales reports.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-[#FAFAF9] p-5">
                <QrCode className="h-5 w-5 text-amber-700" />
                <h2 className="mt-3 text-sm font-semibold text-zinc-950">03. Public Website &amp; QR Ordering</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Scanning any restaurant&apos;s unique QR code opens its custom website for cart ordering, Cash on Delivery checkout, and order tracking.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Restaurant Directory */}
        <section id="directory" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="flex flex-col gap-3 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-950">
                Active Restaurant Websites
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Open any live restaurant storefront below or inspect its scannable QR code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePath('/admin')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:underline underline-offset-4 self-start"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Add a new restaurant in Master Admin</span>
            </button>
          </div>

          {error && (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              {error}
            </div>
          )}

          {loading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {Array.from({length: 3}).map((_, i) => (
                <div key={i} className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
              ))}
            </div>
          ) : restaurants.length === 0 ? (
            <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-10 text-center">
              <p className="font-display text-lg font-medium text-zinc-950">No active restaurants yet</p>
              <p className="mt-1 text-sm text-zinc-600">
                Sign in to the Master Admin Panel to add and activate your first restaurant website.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {restaurants.map((rest) => (
                <article
                  key={rest.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-100">
                    {rest.heroImageUrl ? (
                      <img
                        src={rest.heroImageUrl}
                        alt={rest.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-zinc-900 text-white p-6">
                        <UtensilsCrossed className="h-6 w-6 text-amber-400" />
                        <span className="mt-2 font-display text-lg font-medium">{rest.name}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <span>{rest.cuisine}</span>
                        <span className="font-mono tabular-nums">/r/{rest.slug}</span>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-semibold text-zinc-950">
                        {rest.name}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 line-clamp-2">
                        {rest.tagline}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center gap-2 border-t border-zinc-100 pt-4">
                      <button
                        type="button"
                        onClick={() => onNavigatePath(`/r/${rest.slug}`)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-amber-700 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Visit Website</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrTarget(rest)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-900 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                        aria-label={`View QR code for ${rest.name}`}
                      >
                        <QrCode className="h-3.5 w-3.5 text-amber-700" />
                        <span>QR Code</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} DineFlow Multi-Restaurant Ordering Platform.</p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigatePath('/owner')} className="hover:text-zinc-900">
              Owner Portal
            </button>
            <button type="button" onClick={() => onNavigatePath('/admin')} className="hover:text-zinc-900">
              Master Admin
            </button>
          </div>
        </div>
      </footer>

      <QRCodeModal
        isOpen={!!qrTarget}
        onClose={() => setQrTarget(null)}
        restaurantName={qrTarget?.name || ''}
        slug={qrTarget?.slug || ''}
        onOpenWebsite={(slug) => onNavigatePath(`/r/${slug}`)}
      />
    </div>
  );
};
