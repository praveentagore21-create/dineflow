import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  MapPin,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CartEntry,
  FoodCategory,
  MenuItem,
  Order,
  OrderStatus,
  RecentOrderRef,
  Restaurant,
} from '../types';
import {ORDER_STATUS_FLOW} from '../types';
import {extractIndianPhoneDigits, formatINR, normalizeIndianPhone} from '../utils/india';
import {QRCodeModal} from './QRCodeModal';

interface RestaurantStorefrontProps {
  slug: string;
  onNavigatePath: (path: string) => void;
}

const RECENT_ORDERS_STORAGE = 'dineflow_customer_orders_v1';

const STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  Pending: 'Sent to the restaurant kitchen and awaiting acceptance.',
  Accepted: 'Confirmed by the restaurant and queued for cooking.',
  Preparing: 'Your dishes are being freshly prepared in the kitchen.',
  Ready: 'Packed hot and ready for rider dispatch.',
  'Out for Delivery': 'Our delivery courier is heading to your address.',
  Delivered: 'Delivered. Thank you for ordering!',
  Rejected: 'The restaurant could not fulfill this order right now.',
};

export const RestaurantStorefront: React.FC<RestaurantStorefrontProps> = ({
  slug,
  onNavigatePath,
}) => {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'menu' | 'track'>('menu');

  // Per-restaurant cart persisted cleanly in localStorage
  const cartKey = `dineflow_cart_${slug}`;
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMap, setCartMap] = useState<Record<string, CartEntry>>(() => {
    try {
      const saved = localStorage.getItem(cartKey);
      return saved ? (JSON.parse(saved) as Record<string, CartEntry>) : {};
    } catch {
      return {};
    }
  });

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Order tracking state
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [recentOrders, setRecentOrders] = useState<RecentOrderRef[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_ORDERS_STORAGE);
      return raw ? (JSON.parse(raw) as RecentOrderRef[]) : [];
    } catch {
      return [];
    }
  });

  const [qrOpen, setQrOpen] = useState(false);

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await fetch(`/api/public/restaurants/${encodeURIComponent(slug)}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to load restaurant website.');
        return;
      }
      setRestaurant(data.restaurant as Restaurant);
      setCategories((data.categories || []) as FoodCategory[]);
      setMenuItems((data.menuItems || []) as MenuItem[]);
    } catch {
      setError('Network error while loading this restaurant.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadStorefront();
    const es = new EventSource(`/api/public/restaurants/${encodeURIComponent(slug)}/stream`);
    es.addEventListener('storefront_updated', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as {
          restaurant: Restaurant;
          categories: FoodCategory[];
          menuItems: MenuItem[];
        };
        if (data.restaurant) setRestaurant(data.restaurant);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.menuItems)) setMenuItems(data.menuItems);
      } catch {
        // ignore
      }
    });
    return () => {
      es.close();
    };
  }, [slug, loadStorefront]);

  // Persist cart
  useEffect(() => {
    try {
      localStorage.setItem(cartKey, JSON.stringify(cartMap));
    } catch {
      // ignore
    }
  }, [cartKey, cartMap]);

  // Sync cart items with live menu updates
  useEffect(() => {
    if (menuItems.length === 0) return;
    setCartMap((prev) => {
      let changed = false;
      const next: Record<string, CartEntry> = {};
      for (const [id, entry] of Object.entries(prev)) {
        const fresh = menuItems.find((m) => m.id === id);
        if (!fresh || !fresh.available) {
          changed = true;
          continue;
        }
        if (fresh.price !== entry.item.price || fresh.name !== entry.item.name) {
          changed = true;
          next[id] = {item: fresh, quantity: entry.quantity};
        } else {
          next[id] = entry;
        }
      }
      return changed ? next : prev;
    });
  }, [menuItems]);

  // Real-time SSE stream for tracked customer order
  useEffect(() => {
    if (!trackedOrder?.id || !trackingToken) return;
    const url = `/api/public/orders/${encodeURIComponent(trackedOrder.id)}/stream?token=${encodeURIComponent(trackingToken)}`;
    const es = new EventSource(url);
    es.addEventListener('order_updated', (event) => {
      try {
        const updated = JSON.parse((event as MessageEvent).data) as Order;
        setTrackedOrder(updated);
      } catch {
        // ignore
      }
    });
    return () => {
      es.close();
    };
  }, [trackedOrder?.id, trackingToken]);

  const cartEntries = useMemo(() => Object.values(cartMap), [cartMap]);
  const cartCount = useMemo(
    () => cartEntries.reduce((sum, e) => sum + e.quantity, 0),
    [cartEntries],
  );
  const subtotal = useMemo(
    () =>
      Math.round(
        cartEntries.reduce((sum, e) => sum + e.item.price * e.quantity, 0) * 100,
      ) / 100,
    [cartEntries],
  );
  const deliveryFee =
    !restaurant || subtotal === 0 || subtotal >= restaurant.freeDeliveryThreshold
      ? 0
      : restaurant.deliveryFee;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const catOk = selectedCategoryId === 'all' || item.categoryId === selectedCategoryId;
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [menuItems, selectedCategoryId, searchQuery]);

  const handleAddToCart = (item: MenuItem) => {
    if (!item.available) return;
    setCartMap((prev) => {
      const existing = prev[item.id];
      const nextQty = Math.min(20, (existing?.quantity || 0) + 1);
      return {...prev, [item.id]: {item, quantity: nextQty}};
    });
  };

  const handleUpdateQty = (id: string, nextQty: number) => {
    setCartMap((prev) => {
      const existing = prev[id];
      if (!existing) return prev;
      if (nextQty <= 0) {
        const copy = {...prev};
        delete copy[id];
        return copy;
      }
      return {...prev, [id]: {...existing, quantity: Math.min(20, nextQty)}};
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    setCheckoutError(null);

    if (cartEntries.length === 0) {
      setCheckoutError('Please add at least one dish to your cart.');
      return;
    }

    const normalizedPhone = normalizeIndianPhone(customerPhone);
    if (!normalizedPhone) {
      setCheckoutError(
        'Please enter a valid 10-digit Indian mobile number with +91 (starting with 6–9).',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/restaurants/${encodeURIComponent(slug)}/orders`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: normalizedPhone,
          deliveryAddress: deliveryAddress.trim(),
          instructions: instructions.trim(),
          items: cartEntries.map((entry) => ({
            menuItemId: entry.item.id,
            quantity: entry.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not place order.');
        return;
      }

      const order = data.order as Order;
      const token = data.trackingToken as string;
      setCartMap({});
      setCartOpen(false);
      setInstructions('');
      setTrackedOrder(order);
      setTrackingToken(token);
      setJustConfirmed(true);
      setViewMode('track');

      const newRef: RecentOrderRef = {
        orderId: order.id,
        restaurantSlug: slug,
        restaurantName: restaurant.name,
        trackingToken: token,
        createdAt: order.createdAt,
        total: order.total,
      };
      setRecentOrders((prev) => {
        const updated = [newRef, ...prev.filter((r) => r.orderId !== order.id)].slice(0, 12);
        try {
          localStorage.setItem(RECENT_ORDERS_STORAGE, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch {
      setCheckoutError('Network error submitting order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const id = lookupOrderId.trim().toUpperCase();
    const token = lookupToken.trim();
    if (!id || !token) {
      setLookupError('Please enter both your Order ID and Tracking Key.');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/public/orders/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Order not found or invalid key.');
        return;
      }
      setTrackedOrder(data.order as Order);
      setTrackingToken(token);
      setJustConfirmed(false);
    } catch {
      setLookupError('Network error checking order.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSelectRecent = async (ref: RecentOrderRef) => {
    setLookupError(null);
    try {
      const res = await fetch(
        `/api/public/orders/${encodeURIComponent(ref.orderId)}?token=${encodeURIComponent(ref.trackingToken)}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setTrackedOrder(data.order as Order);
      setTrackingToken(ref.trackingToken);
      setJustConfirmed(false);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF9]">
        <div className="flex items-center gap-2.5 text-sm text-zinc-600">
          <Loader2 className="h-4 w-4 animate-spin text-amber-700" />
          <span>Loading restaurant website...</span>
        </div>
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAF9] px-4 text-center">
        <h1 className="font-display text-3xl font-semibold text-zinc-950">Restaurant Not Found</h1>
        <p className="mt-2 max-w-md text-sm text-zinc-600">
          The restaurant website <span className="font-mono">/r/{slug}</span> does not exist on DineFlow.
        </p>
        <button
          type="button"
          onClick={() => onNavigatePath('/')}
          className="mt-6 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Browse DineFlow Directory
        </button>
      </div>
    );
  }

  if (!restaurant.active) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAF9] px-4 text-center">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
          {restaurant.cuisine}
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-zinc-950">
          {restaurant.name}
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-600">
          This restaurant storefront is currently paused by the platform administrator and is not accepting online orders right now.
        </p>
        <button
          type="button"
          onClick={() => onNavigatePath('/')}
          className="mt-6 rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-50"
        >
          Back to DineFlow
        </button>
      </div>
    );
  }

  const restaurantRecentOrders = recentOrders.filter((r) => r.restaurantSlug === slug);
  const currentStepIndex = trackedOrder ? ORDER_STATUS_FLOW.indexOf(trackedOrder.status) : -1;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF9] text-zinc-900">
      {/* Strict 3-Zone Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-[#FAFAF9]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setViewMode('menu')}
            className="font-display text-xl font-semibold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            {restaurant.name}
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600">
            <button
              type="button"
              onClick={() => setViewMode('menu')}
              className={`whitespace-nowrap shrink-0 hover:text-zinc-950 ${
                viewMode === 'menu' ? 'text-zinc-950 underline decoration-amber-700 decoration-2 underline-offset-4' : ''
              }`}
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() => {
                setJustConfirmed(false);
                setViewMode('track');
              }}
              className={`whitespace-nowrap shrink-0 hover:text-zinc-950 ${
                viewMode === 'track' ? 'text-zinc-950 underline decoration-amber-700 decoration-2 underline-offset-4' : ''
              }`}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="whitespace-nowrap shrink-0 hover:text-zinc-950"
            >
              QR Code
            </button>
            <button
              type="button"
              onClick={() => onNavigatePath('/')}
              className="whitespace-nowrap shrink-0 text-zinc-400 hover:text-zinc-950"
            >
              DineFlow
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span>Cart</span>
            <span className="font-mono text-xs text-amber-300 tabular-nums">({cartCount})</span>
          </button>
        </div>
      </header>

      <main className="flex-1">
        {viewMode === 'menu' ? (
          <>
            {/* Restaurant Storefront Hero */}
            <section className="border-b border-zinc-200 bg-white">
              <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
                <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
                  <div className="flex flex-col justify-between lg:col-span-6">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-amber-800">
                        {restaurant.cuisine} · Online Ordering
                      </p>
                      <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-zinc-950 text-balance sm:text-5xl">
                        {restaurant.name}
                      </h1>
                      <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600">
                        {restaurant.tagline}
                      </p>

                      <div className="mt-7 flex flex-wrap items-center gap-3">
                        <a
                          href="#restaurant-menu"
                          className="rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
                        >
                          Browse Menu
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setJustConfirmed(false);
                            setViewMode('track');
                          }}
                          className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 hover:border-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Track Order
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-700 hover:border-zinc-900 whitespace-nowrap shrink-0"
                        >
                          <QrCode className="h-4 w-4 text-amber-700" />
                          <span>QR Link</span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-8 grid grid-cols-2 gap-4 border-t border-zinc-200 pt-5 text-xs text-zinc-600">
                      <div className="flex items-start gap-2">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>{restaurant.hours}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span className="tabular-nums">
                          Free delivery over {formatINR(restaurant.freeDeliveryThreshold)}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span className="tabular-nums">{restaurant.phone}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>{restaurant.address}</span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="h-64 w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 sm:h-80 lg:h-full lg:min-h-[340px]">
                      {restaurant.heroImageUrl ? (
                        <img
                          src={restaurant.heroImageUrl}
                          alt={restaurant.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-zinc-900 text-white p-8">
                          <UtensilsCrossed className="h-8 w-8 text-amber-400" />
                          <p className="mt-3 font-display text-2xl font-medium">{restaurant.name}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Menu Grid */}
            <section id="restaurant-menu" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
              <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-zinc-950">Menu</h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Add items to your bag and check out with Cash on Delivery.
                  </p>
                </div>
                <div className="relative w-full md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dishes..."
                    className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 focus:border-amber-700 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                  {error}
                </div>
              )}

              <div className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                    selectedCategoryId === 'all'
                      ? 'bg-zinc-900 text-white'
                      : 'border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                      selectedCategoryId === cat.id
                        ? 'bg-zinc-900 text-white'
                        : 'border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {filteredMenu.length === 0 ? (
                <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-10 text-center">
                  <p className="font-display text-lg font-medium text-zinc-950">No dishes available</p>
                  <p className="mt-1 text-sm text-zinc-600">
                    Try clearing your search or checking another category.
                  </p>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredMenu.map((item) => {
                    const qty = cartMap[item.id]?.quantity || 0;
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white"
                      >
                        {item.imageUrl ? (
                          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="aspect-[4/3] w-full bg-gradient-to-br from-zinc-900 via-stone-900 to-amber-950 p-6 flex flex-col justify-between text-white">
                            <div className="flex items-center justify-between text-xs text-amber-300">
                              <span>{item.categoryName}</span>
                              <UtensilsCrossed className="h-4 w-4" />
                            </div>
                            <p className="font-display text-xl font-medium text-white line-clamp-2">
                              {item.name}
                            </p>
                          </div>
                        )}

                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                              <span>
                                {item.categoryName}
                                {item.dietaryTag ? ` · ${item.dietaryTag}` : ''}
                              </span>
                              <span className="tabular-nums">{item.prepMinutes} min</span>
                            </div>
                            <h3 className="mt-2 text-base font-semibold text-zinc-950">{item.name}</h3>
                            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 line-clamp-2">
                              {item.description}
                            </p>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                            <span className="font-mono text-base font-semibold text-zinc-950 tabular-nums">
                              {formatINR(item.price)}
                            </span>

                            {!item.available ? (
                              <span className="text-xs font-medium text-zinc-500">Unavailable</span>
                            ) : qty > 0 ? (
                              <div className="inline-flex items-center rounded-lg border border-zinc-300 bg-zinc-50">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQty(item.id, qty - 1)}
                                  className="flex h-8 w-8 items-center justify-center text-zinc-700 hover:bg-zinc-200"
                                  aria-label={`Decrease ${item.name}`}
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[1.75rem] text-center font-mono text-xs font-semibold tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQty(item.id, qty + 1)}
                                  className="flex h-8 w-8 items-center justify-center text-zinc-700 hover:bg-zinc-200"
                                  aria-label={`Increase ${item.name}`}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddToCart(item)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 whitespace-nowrap shrink-0"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          /* ORDER TRACKING VIEW */
          <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <button
              type="button"
              onClick={() => setViewMode('menu')}
              className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to {restaurant.name} Menu</span>
            </button>

            {trackedOrder ? (
              <div className="mt-6 space-y-6">
                {justConfirmed && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                      <div>
                        <h1 className="font-display text-xl font-semibold">
                          Order Confirmed — {trackedOrder.id}
                        </h1>
                        <p className="mt-1 text-sm text-emerald-900">
                          Your Cash on Delivery order has been sent directly to {restaurant.name}. Status updates appear below in real time.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
                  <div className="flex flex-col gap-3 border-b border-zinc-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-zinc-500">
                        {restaurant.name} · Live Order Status
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-semibold text-zinc-950 tabular-nums">
                        Order {trackedOrder.id}
                      </h2>
                    </div>
                    <p className="text-lg font-semibold text-amber-700">{trackedOrder.status}</p>
                  </div>

                  <p className="mt-4 text-sm text-zinc-700">
                    {STATUS_DESCRIPTIONS[trackedOrder.status]}
                  </p>

                  {trackedOrder.status === 'Rejected' ? (
                    <div className="mt-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                      <XCircle className="h-5 w-5 shrink-0 text-red-700" />
                      <span>Order Rejected — Please call {restaurant.phone} for details.</span>
                    </div>
                  ) : (
                    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-6">
                      {ORDER_STATUS_FLOW.map((step, i) => {
                        const completed = i <= currentStepIndex;
                        const current = i === currentStepIndex;
                        return (
                          <div
                            key={step}
                            className={`rounded-lg border p-3 ${
                              current
                                ? 'border-amber-700 bg-amber-50'
                                : completed
                                  ? 'border-zinc-900 bg-zinc-900 text-white'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-400'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span>0{i + 1}</span>
                              {step === 'Out for Delivery' ? (
                                <Truck className="h-3.5 w-3.5" />
                              ) : step === 'Delivered' ? (
                                <PackageCheck className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <p
                              className={`mt-2 text-xs font-semibold ${
                                current ? 'text-amber-950' : completed ? 'text-white' : 'text-zinc-500'
                              }`}
                            >
                              {step}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-8 grid grid-cols-1 gap-6 border-t border-zinc-200 pt-6 md:grid-cols-12">
                    <div className="md:col-span-7">
                      <h3 className="text-sm font-semibold text-zinc-950">Order Items</h3>
                      <ul className="mt-3 divide-y divide-zinc-200 border-y border-zinc-200 text-sm">
                        {trackedOrder.items.map((item) => (
                          <li key={item.menuItemId} className="flex justify-between py-2.5">
                            <span>
                              <span className="font-mono text-xs font-semibold mr-2 tabular-nums">
                                {item.quantity}×
                              </span>
                              {item.name}
                            </span>
                            <span className="font-mono tabular-nums">
                              {formatINR(item.price * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex justify-between font-semibold text-zinc-950">
                        <span>Total ({trackedOrder.paymentMethod})</span>
                        <span className="font-mono tabular-nums">{formatINR(trackedOrder.total)}</span>
                      </div>
                    </div>

                    <div className="md:col-span-5 space-y-3">
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700 space-y-2">
                        <p className="font-semibold text-zinc-950">{trackedOrder.customerName}</p>
                        <p className="tabular-nums">{trackedOrder.customerPhone}</p>
                        <p>{trackedOrder.deliveryAddress}</p>
                      </div>
                      {trackingToken && (
                        <div className="rounded-lg border border-zinc-200 bg-white p-4">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                            <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                            <span>Private Tracking Key</span>
                          </div>
                          <p className="mt-1 font-mono text-xs text-zinc-600 break-all select-all">
                            {trackingToken}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
                <h1 className="font-display text-2xl font-semibold text-zinc-950">
                  Track Your {restaurant.name} Order
                </h1>
                {restaurantRecentOrders.length > 0 && (
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {restaurantRecentOrders.map((ref) => (
                      <button
                        key={ref.orderId}
                        type="button"
                        onClick={() => handleSelectRecent(ref)}
                        className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-left hover:border-amber-700 hover:bg-white"
                      >
                        <div>
                          <p className="font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                            {ref.orderId}
                          </p>
                          <p className="text-xs text-zinc-500 tabular-nums">
                            {new Date(ref.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-amber-800 tabular-nums">
                          {formatINR(ref.total)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleLookupOrder} className="mt-6 space-y-4 border-t border-zinc-200 pt-6">
                  {lookupError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
                      {lookupError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="track-id" className="block text-xs font-medium text-zinc-700">
                        Order ID
                      </label>
                      <input
                        id="track-id"
                        type="text"
                        value={lookupOrderId}
                        onChange={(e) => setLookupOrderId(e.target.value)}
                        placeholder="e.g. DF-1001"
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm focus:border-amber-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="track-key" className="block text-xs font-medium text-zinc-700">
                        Private Tracking Key
                      </label>
                      <input
                        id="track-key"
                        type="text"
                        value={lookupToken}
                        onChange={(e) => setLookupToken(e.target.value)}
                        placeholder="Paste tracking key"
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm focus:border-amber-700 focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {lookupLoading ? 'Checking...' : 'Check Status'}
                  </button>
                </form>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Slide-Over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/50" role="dialog" aria-modal="true">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                {restaurant.name} · Cart
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {cartEntries.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="font-display text-lg font-medium text-zinc-950">Your cart is empty</p>
                  <p className="mt-1 text-sm text-zinc-500">Add items from the menu to place an order.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <ul className="divide-y divide-zinc-200 border-y border-zinc-200">
                    {cartEntries.map(({item, quantity}) => (
                      <li key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-zinc-950">{item.name}</p>
                          <p className="text-xs text-zinc-500 tabular-nums">
                            {formatINR(item.price)} each
                          </p>
                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="inline-flex items-center rounded-md border border-zinc-300">
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(item.id, quantity - 1)}
                                className="flex h-7 w-7 items-center justify-center hover:bg-zinc-100"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-[1.5rem] text-center font-mono text-xs font-semibold tabular-nums">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(item.id, quantity + 1)}
                                className="flex h-7 w-7 items-center justify-center hover:bg-zinc-100"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.id, 0)}
                              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {formatINR(item.price * quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between text-zinc-600">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Delivery Fee</span>
                      <span className="font-mono tabular-nums">
                        {deliveryFee === 0 ? 'Free' : formatINR(deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-semibold text-zinc-950">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">{formatINR(total)}</span>
                    </div>
                  </div>

                  <form id="store-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4 border-t border-zinc-200 pt-5">
                    <h3 className="font-display text-lg font-semibold text-zinc-950">Checkout Details</h3>
                    {checkoutError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                        {checkoutError}
                      </div>
                    )}
                    <div>
                      <label htmlFor="co-name" className="block text-xs font-medium text-zinc-700">
                        Full Name *
                      </label>
                      <input
                        id="co-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="co-phone" className="block text-xs font-medium text-zinc-700">
                        Indian Mobile Number (+91) *
                      </label>
                      <div className="mt-1 flex items-center overflow-hidden rounded-lg border border-zinc-300 focus-within:border-amber-700">
                        <span className="border-r border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs font-semibold text-zinc-700">
                          +91
                        </span>
                        <input
                          id="co-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(extractIndianPhoneDigits(e.target.value))}
                          placeholder="9876543210"
                          className="w-full px-3 py-2 font-mono text-sm focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="co-addr" className="block text-xs font-medium text-zinc-700">
                        Delivery Address *
                      </label>
                      <textarea
                        id="co-addr"
                        rows={2}
                        required
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Flat/House No., Building, Street, Area, City, PIN Code"
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="co-notes" className="block text-xs font-medium text-zinc-700">
                        Order Instructions (Optional)
                      </label>
                      <input
                        id="co-notes"
                        type="text"
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-zinc-800">
                      <Banknote className="h-4 w-4 text-amber-800 shrink-0" />
                      <span>
                        <strong>Cash on Delivery:</strong> Pay {formatINR(total)} upon delivery.
                      </span>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {cartEntries.length > 0 && (
              <div className="border-t border-zinc-200 bg-zinc-50 px-6 py-4">
                <button
                  type="submit"
                  form="store-checkout-form"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-700 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span className="tabular-nums">Place Order · {formatINR(total)}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <QRCodeModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        restaurantName={restaurant.name}
        slug={restaurant.slug}
      />
    </div>
  );
};
