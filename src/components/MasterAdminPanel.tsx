import React, {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Power,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  MasterPlatformSettings,
  OwnerAccount,
  PlatformActivity,
  Restaurant,
} from '../types';
import {extractIndianPhoneDigits, formatINR, normalizeIndianPhone} from '../utils/india';
import {QRCodeModal} from './QRCodeModal';

interface MasterRestaurantRow extends Restaurant {
  orderCount: number;
  revenue: number;
  ownerCount: number;
  dishCount: number;
}

interface MasterOverviewPayload {
  restaurants: MasterRestaurantRow[];
  owners: OwnerAccount[];
  activityLogs: PlatformActivity[];
  settings?: MasterPlatformSettings;
  stats: {
    totalRestaurants: number;
    activeRestaurants: number;
    totalOwners: number;
    totalOrders: number;
    platformRevenue: number;
  };
}

interface MasterAdminPanelProps {
  onNavigatePath: (path: string) => void;
}

type AdminTab = 'restaurants' | 'owners' | 'activity';

const HERO_PRESETS = [
  {label: 'Wood-Fired Pizza Table', value: '/src/assets/images/hero_artisan_pizza_1797518959180.jpg'},
  {label: 'Gourmet Burger Kitchen', value: '/src/assets/images/dish_smash_burger_1797518960680.jpg'},
  {label: 'Indian Curry Copper Table', value: '/src/assets/images/dish_indian_curry_1797518958058.jpg'},
  {label: 'Chinese Wok Counter', value: '/src/assets/images/dish_chinese_wok_1797518959757.jpg'},
  {label: 'Craft Beverage Bar', value: '/src/assets/images/dish_craft_beverage_1797518961965.jpg'},
  {label: 'Patisserie Dessert', value: '/src/assets/images/dish_artisan_dessert_1797518960864.jpg'},
];

export const MasterAdminPanel: React.FC<MasterAdminPanelProps> = ({onNavigatePath}) => {
  const [token, setToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [authSource, setAuthSource] = useState<'env' | 'claimed' | 'unclaimed'>('env');

  // Auth form
  const [emailInput, setEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Overview state
  const [overview, setOverview] = useState<MasterOverviewPayload>({
    restaurants: [],
    owners: [],
    activityLogs: [],
    settings: {maxRestaurants: null},
    stats: {
      totalRestaurants: 0,
      activeRestaurants: 0,
      totalOwners: 0,
      totalOrders: 0,
      platformRevenue: 0,
    },
  });
  const [streamConnected, setStreamConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('restaurants');
  const [actionError, setActionError] = useState<string | null>(null);

  // Capacity Settings Modal
  const [capModalOpen, setCapModalOpen] = useState(false);
  const [capUnlimited, setCapUnlimited] = useState(true);
  const [capLimitInput, setCapLimitInput] = useState('25');
  const [capSaving, setCapSaving] = useState(false);
  const [capError, setCapError] = useState<string | null>(null);

  // Master Password Update Modal
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwEmail, setPwEmail] = useState('');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  // Restaurant Add/Edit Modal
  const [restModalOpen, setRestModalOpen] = useState(false);
  const [editingRest, setEditingRest] = useState<MasterRestaurantRow | null>(null);
  const [restName, setRestName] = useState('');
  const [restSlug, setRestSlug] = useState('');
  const [restCuisine, setRestCuisine] = useState('');
  const [restTagline, setRestTagline] = useState('');
  const [restPhone, setRestPhone] = useState('');
  const [restEmail, setRestEmail] = useState('');
  const [restAddress, setRestAddress] = useState('');
  const [restHours, setRestHours] = useState('Daily 11:00 AM – 11:30 PM');
  const [restDeliveryFee, setRestDeliveryFee] = useState('40');
  const [restFreeThresh, setRestFreeThresh] = useState('499');
  const [restHeroImage, setRestHeroImage] = useState(HERO_PRESETS[0].value);
  const [restActive, setRestActive] = useState(true);
  // Optional owner during restaurant creation
  const [initOwnerName, setInitOwnerName] = useState('');
  const [initOwnerEmail, setInitOwnerEmail] = useState('');
  const [initOwnerPassword, setInitOwnerPassword] = useState('');
  const [restSaving, setRestSaving] = useState(false);
  const [restError, setRestError] = useState<string | null>(null);

  // Owner Create/Reset Modal
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<OwnerAccount | null>(null);
  const [ownerRestaurantId, setOwnerRestaurantId] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerSaving, setOwnerSaving] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);

  // QR Code modal
  const [qrRestaurant, setQrRestaurant] = useState<Restaurant | null>(null);

  const checkAuthStatus = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const res = await fetch('/api/master/auth/status');
      const data = await res.json();
      setAuthConfigured(Boolean(data.configured));
      setAuthSource(data.source || 'env');
    } catch {
      setAuthError('Unable to check Master Admin status.');
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // Live SSE stream for Master Admin
  useEffect(() => {
    if (!token) {
      setStreamConnected(false);
      return;
    }

    const abortController = new AbortController();

    const connect = async () => {
      try {
        const res = await fetch('/api/master/stream', {
          headers: {Authorization: `Bearer ${token}`},
          signal: abortController.signal,
        });

        if (res.status === 401) {
          setToken(null);
          setAuthError('Master Admin session expired. Please sign in again.');
          return;
        }
        if (!res.ok || !res.body) return;

        setStreamConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, {stream: true});
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(':')) continue;
            let eventName = 'message';
            let dataLine = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;
            try {
              const payload = JSON.parse(dataLine);
              if (eventName === 'overview_updated') {
                setOverview(payload as MasterOverviewPayload);
              } else if (eventName === 'activity_logged') {
                const act = payload as PlatformActivity;
                setOverview((prev) => ({
                  ...prev,
                  activityLogs: [act, ...prev.activityLogs.filter((a) => a.id !== act.id)].slice(0, 60),
                }));
              }
            } catch {
              // ignore
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setStreamConnected(false);
        }
      }
    };

    connect();
    return () => {
      abortController.abort();
      setStreamConnected(false);
    };
  }, [token]);

  const handleClaimMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcodeInput.trim().length < 6) {
      setAuthError('Passcode must be at least 6 characters.');
      return;
    }
    if (passcodeInput.trim() !== confirmPasscodeInput.trim()) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/master/auth/claim', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: emailInput.trim().toLowerCase(),
          passcode: passcodeInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not claim master admin credentials.');
        await checkAuthStatus();
        return;
      }
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      setAuthConfigured(true);
      setAdminEmail(data.email || emailInput);
      setToken(data.token as string);
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/master/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: emailInput.trim().toLowerCase(),
          passcode: passcodeInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setPasscodeInput('');
      setAdminEmail(data.email || emailInput);
      setToken(data.token as string);
    } catch {
      setAuthError('Network error signing in.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const maxRestaurants = overview.settings?.maxRestaurants ?? null;
  const capacityReached =
    maxRestaurants !== null && overview.restaurants.length >= maxRestaurants;

  const openCapacityModal = () => {
    setCapUnlimited(maxRestaurants === null);
    setCapLimitInput(String(maxRestaurants ?? Math.max(overview.restaurants.length, 10)));
    setCapError(null);
    setCapModalOpen(true);
  };

  const handleSaveCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCapError(null);
    const nextCap = capUnlimited ? null : Number(capLimitInput);
    if (!capUnlimited && (!Number.isInteger(nextCap) || (nextCap ?? 0) < 1)) {
      setCapError('Please enter a valid whole number (1 or higher).');
      return;
    }
    setCapSaving(true);
    try {
      const res = await fetch('/api/master/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({maxRestaurants: nextCap}),
      });
      const data = await res.json();
      if (!res.ok) {
        setCapError(data.error || 'Could not update capacity.');
        return;
      }
      if (data.overview) setOverview(data.overview);
      setCapModalOpen(false);
    } catch {
      setCapError('Network error updating restaurant capacity.');
    } finally {
      setCapSaving(false);
    }
  };

  const openNewRestaurant = () => {
    setEditingRest(null);
    setRestName('');
    setRestSlug('');
    setRestCuisine('');
    setRestTagline('');
    setRestPhone('');
    setRestEmail('');
    setRestAddress('');
    setRestHours('Daily 11:00 AM – 11:30 PM');
    setRestDeliveryFee('40');
    setRestFreeThresh('499');
    setRestHeroImage(HERO_PRESETS[0].value);
    setRestActive(true);
    setInitOwnerName('');
    setInitOwnerEmail('');
    setInitOwnerPassword('');
    setRestError(null);
    setRestModalOpen(true);
  };

  const openEditRestaurant = (rest: MasterRestaurantRow) => {
    setEditingRest(rest);
    setRestName(rest.name);
    setRestSlug(rest.slug);
    setRestCuisine(rest.cuisine);
    setRestTagline(rest.tagline);
    setRestPhone(extractIndianPhoneDigits(rest.phone));
    setRestEmail(rest.email);
    setRestAddress(rest.address);
    setRestHours(rest.hours);
    setRestDeliveryFee(String(rest.deliveryFee));
    setRestFreeThresh(String(rest.freeDeliveryThreshold));
    setRestHeroImage(rest.heroImageUrl || '');
    setRestActive(rest.active);
    setRestError(null);
    setRestModalOpen(true);
  };

  const handleSaveRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setRestError(null);

    const normalizedPhone = normalizeIndianPhone(restPhone);
    if (!normalizedPhone) {
      setRestError('Please enter a valid 10-digit Indian phone number with +91 (starting with 6–9).');
      return;
    }

    setRestSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: restName.trim(),
        slug: restSlug.trim() || restName.trim(),
        cuisine: restCuisine.trim(),
        tagline: restTagline.trim(),
        phone: normalizedPhone,
        email: restEmail.trim(),
        address: restAddress.trim(),
        hours: restHours.trim(),
        deliveryFee: Number(restDeliveryFee),
        freeDeliveryThreshold: Number(restFreeThresh),
        heroImageUrl: restHeroImage.trim(),
        active: restActive,
      };
      if (!editingRest && initOwnerEmail.trim()) {
        payload.ownerName = initOwnerName.trim();
        payload.ownerEmail = initOwnerEmail.trim();
        payload.ownerPassword = initOwnerPassword.trim();
      }

      const url = editingRest
        ? `/api/master/restaurants/${encodeURIComponent(editingRest.id)}`
        : '/api/master/restaurants';
      const method = editingRest ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setRestError(data.error || 'Could not save restaurant.');
        return;
      }
      if (data.overview) setOverview(data.overview);
      setRestModalOpen(false);
    } catch {
      setRestError('Network error saving restaurant.');
    } finally {
      setRestSaving(false);
    }
  };

  const handleToggleRestaurantActive = async (rest: MasterRestaurantRow) => {
    if (!token) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/master/restaurants/${encodeURIComponent(rest.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({active: !rest.active}),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not change restaurant status.');
        return;
      }
      if (data.overview) setOverview(data.overview);
    } catch {
      setActionError('Network error updating restaurant status.');
    }
  };

  const openCreateOwner = (defaultRestaurantId?: string) => {
    setEditingOwner(null);
    setOwnerRestaurantId(defaultRestaurantId || overview.restaurants[0]?.id || '');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPassword('');
    setOwnerError(null);
    setOwnerModalOpen(true);
  };

  const openResetOwner = (owner: OwnerAccount) => {
    setEditingOwner(owner);
    setOwnerRestaurantId(owner.restaurantId);
    setOwnerName(owner.name);
    setOwnerEmail(owner.email);
    setOwnerPassword('');
    setOwnerError(null);
    setOwnerModalOpen(true);
  };

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setOwnerError(null);
    setOwnerSaving(true);
    try {
      if (editingOwner) {
        const res = await fetch(`/api/master/owners/${encodeURIComponent(editingOwner.id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: ownerName.trim(),
            password: ownerPassword.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setOwnerError(data.error || 'Could not update owner account.');
          return;
        }
        if (data.overview) setOverview(data.overview);
      } else {
        const res = await fetch('/api/master/owners', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            restaurantId: ownerRestaurantId,
            name: ownerName.trim(),
            email: ownerEmail.trim().toLowerCase(),
            password: ownerPassword.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setOwnerError(data.error || 'Could not create owner account.');
          return;
        }
        if (data.overview) setOverview(data.overview);
      }
      setOwnerModalOpen(false);
    } catch {
      setOwnerError('Network error saving owner account.');
    } finally {
      setOwnerSaving(false);
    }
  };

  const handleToggleOwnerActive = async (owner: OwnerAccount) => {
    if (!token) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/master/owners/${encodeURIComponent(owner.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({active: !owner.active}),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not update owner status.');
        return;
      }
      if (data.overview) setOverview(data.overview);
    } catch {
      setActionError('Network error updating owner account.');
    }
  };

  // Auth Gate
  if (!token) {
    return (
      <div className="min-h-screen bg-[#FAFAF9] px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-md">
          <button
            type="button"
            onClick={() => onNavigatePath('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to DineFlow</span>
          </button>

          <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800">
              <ShieldCheck className="h-4 w-4" />
              <span>DineFlow Master Control</span>
            </div>

            {authStatusLoading ? (
              <div className="mt-6 flex items-center gap-2 text-sm text-zinc-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Checking master admin status...</span>
              </div>
            ) : !authConfigured ? (
              <>
                <h1 className="mt-2 font-display text-2xl font-semibold text-zinc-950">
                  Claim Master Admin Account
                </h1>
                <p className="mt-1.5 text-sm text-zinc-600">
                  Set your platform administrator email and passcode to unlock restaurant provisioning and owner account controls.
                </p>

                <form onSubmit={handleClaimMaster} className="mt-6 space-y-4">
                  {authError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                      {authError}
                    </div>
                  )}

                  <div>
                    <label htmlFor="ma-claim-email" className="block text-xs font-medium text-zinc-700">
                      Platform Admin Email
                    </label>
                    <input
                      id="ma-claim-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="founder@dineflow.com"
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="ma-claim-pass" className="block text-xs font-medium text-zinc-700">
                      Master Passcode (min. 6 characters)
                    </label>
                    <input
                      id="ma-claim-pass"
                      type="password"
                      required
                      minLength={6}
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="ma-claim-confirm" className="block text-xs font-medium text-zinc-700">
                      Confirm Passcode
                    </label>
                    <input
                      id="ma-claim-confirm"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPasscodeInput}
                      onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    {authSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                    <span>Create Master Admin &amp; Enter</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <h1 className="mt-2 font-display text-2xl font-semibold text-zinc-950">
                  Master Admin Sign In
                </h1>
                <p className="mt-1.5 text-sm text-zinc-600">
                  Sign in to add restaurants, issue owner accounts, activate storefronts, and inspect platform activity.
                </p>

                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  {authError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                      {authError}
                    </div>
                  )}

                  <div>
                    <label htmlFor="ma-login-email" className="block text-xs font-medium text-zinc-700">
                      Admin Email
                    </label>
                    <input
                      id="ma-login-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="ma-login-pass" className="block text-xs font-medium text-zinc-700">
                      Master Passcode
                    </label>
                    <input
                      id="ma-login-pass"
                      type="password"
                      required
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    {authSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                    <span>Unlock Control Panel</span>
                  </button>

                  <p className="text-[11px] text-zinc-500">
                    Credential source: {authSource === 'env' ? 'Environment variable (MASTER_ADMIN_PASSCODE)' : 'Claimed Master Admin credential'}.
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-zinc-900">
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span>DineFlow Master Control</span>
              <span aria-hidden="true">·</span>
              <span className={streamConnected ? 'font-medium text-emerald-700' : 'text-amber-700'}>
                {streamConnected ? 'Live Platform Feed' : 'Connecting...'}
              </span>
            </div>
            <h1 className="font-display text-xl font-semibold text-zinc-950">
              SaaS Platform Administration
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePath('/')}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900"
            >
              Public Directory
            </button>
            <button
              type="button"
              onClick={() => onNavigatePath('/owner')}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900"
            >
              Owner Portal
            </button>
            {authSource !== 'env' && (
              <button
                type="button"
                onClick={() => {
                  setPwEmail(adminEmail);
                  setPwCurrent('');
                  setPwNext('');
                  setPwConfirm('');
                  setPwError(null);
                  setPwModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                <span>Password</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setToken(null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {actionError && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
            {actionError}
          </div>
        )}

        <p className="mb-5 text-xs text-zinc-500">
          Signed in as Master Administrator: <strong className="text-zinc-900">{adminEmail}</strong>
        </p>

        {/* Platform KPIs */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">Restaurants</p>
              <button
                type="button"
                onClick={openCapacityModal}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:underline"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>Capacity</span>
              </button>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {overview.stats.activeRestaurants} / {overview.stats.totalRestaurants}
            </p>
            <p className="mt-1 text-xs text-zinc-500 tabular-nums">
              {maxRestaurants === null
                ? 'Active · Unlimited capacity'
                : `Active · Limit ${overview.stats.totalRestaurants}/${maxRestaurants}`}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <p className="text-xs text-zinc-500">Owner Accounts</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {overview.stats.totalOwners}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Managed logins</p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <p className="text-xs text-zinc-500">Platform Orders</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {overview.stats.totalOrders}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Across all tenants</p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <p className="text-xs text-zinc-500">Gross Volume</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {formatINR(overview.stats.platformRevenue)}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Non-rejected orders</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('restaurants')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === 'restaurants' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              <Building2 className="h-4 w-4" />
              <span>Restaurants ({overview.restaurants.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('owners')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === 'owners' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Owner Accounts ({overview.owners.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === 'activity' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              <Activity className="h-4 w-4" />
              <span>Platform Activity</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCapacityModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-900"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-600" />
              <span>Capacity: {maxRestaurants === null ? 'Unlimited' : maxRestaurants}</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateOwner()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-900"
            >
              <UserPlus className="h-3.5 w-3.5 text-amber-700" />
              <span>Add Owner Account</span>
            </button>
            <button
              type="button"
              onClick={openNewRestaurant}
              disabled={capacityReached}
              title={
                capacityReached
                  ? `Capacity limit (${maxRestaurants}) reached. Increase capacity to add more restaurants.`
                  : 'Add a new restaurant website'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Add Restaurant</span>
            </button>
          </div>
        </div>

        {/* TAB 1: RESTAURANTS */}
        {activeTab === 'restaurants' && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Restaurant &amp; Website URL</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Dishes</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {overview.restaurants.map((rest) => (
                  <tr key={rest.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-zinc-950">{rest.name}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {rest.cuisine} · <span className="font-mono text-amber-800">/r/{rest.slug}</span>
                      </p>
                      {rest.ownerCount === 0 && (
                        <button
                          type="button"
                          onClick={() => openCreateOwner(rest.id)}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>Assign Owner Login</span>
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleRestaurantActive(rest)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                          rest.active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-zinc-300 bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        <span>{rest.active ? 'Active' : 'Inactive'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-4 text-right font-mono tabular-nums">{rest.dishCount}</td>
                    <td className="px-4 py-4 text-right font-mono tabular-nums">{rest.orderCount}</td>
                    <td className="px-4 py-4 text-right font-mono font-semibold tabular-nums">
                      {formatINR(rest.revenue)}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrRestaurant(rest)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
                        >
                          <QrCode className="h-3.5 w-3.5 text-amber-700" />
                          <span>QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigatePath(`/r/${rest.slug}`)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Site</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditRestaurant(rest)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: OWNER ACCOUNTS */}
        {activeTab === 'owners' && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Assigned Restaurant</th>
                  <th className="px-4 py-3">Account Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {overview.owners.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-zinc-500">
                      No owner accounts created yet. Click &ldquo;Add Owner Account&rdquo; above to issue login credentials for a restaurant.
                    </td>
                  </tr>
                ) : (
                  overview.owners.map((owner) => (
                    <tr key={owner.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-zinc-950">{owner.name}</p>
                        <p className="text-xs text-zinc-500">{owner.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-zinc-800">{owner.restaurantName}</td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleOwnerActive(owner)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            owner.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-red-200 bg-red-50 text-red-800'
                          }`}
                        >
                          {owner.active ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openResetOwner(owner)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Edit / Reset Password</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: PLATFORM ACTIVITY */}
        {activeTab === 'activity' && (
          <div className="mt-6 rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-200">
            {overview.activityLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">No platform activity recorded yet.</div>
            ) : (
              overview.activityLogs.map((log) => (
                <div key={log.id} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <p className="text-sm text-zinc-900">{log.message}</p>
                      {log.restaurantName && (
                        <p className="text-xs text-zinc-500">{log.restaurantName}</p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* ADD / EDIT RESTAURANT MODAL */}
      {restModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                {editingRest ? `Edit ${editingRest.name}` : 'Add New Restaurant Website'}
              </h2>
              <button
                type="button"
                onClick={() => setRestModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRestaurant} className="mt-5 space-y-4">
              {restError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {restError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="r-name" className="block text-xs font-medium text-zinc-700">
                    Restaurant Name *
                  </label>
                  <input
                    id="r-name"
                    type="text"
                    required
                    value={restName}
                    onChange={(e) => setRestName(e.target.value)}
                    placeholder="e.g. Spice Route Bistro"
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="r-slug" className="block text-xs font-medium text-zinc-700">
                    Website URL Slug *
                  </label>
                  <input
                    id="r-slug"
                    type="text"
                    value={restSlug}
                    onChange={(e) => setRestSlug(e.target.value)}
                    placeholder="e.g. spice-route"
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="r-cuisine" className="block text-xs font-medium text-zinc-700">
                    Cuisine Type *
                  </label>
                  <input
                    id="r-cuisine"
                    type="text"
                    required
                    value={restCuisine}
                    onChange={(e) => setRestCuisine(e.target.value)}
                    placeholder="e.g. North Indian, Tandoor, South Indian"
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="r-phone" className="block text-xs font-medium text-zinc-700">
                    Indian Phone Number (+91) *
                  </label>
                  <div className="mt-1 flex items-center overflow-hidden rounded-lg border border-zinc-300 focus-within:border-amber-700">
                    <span className="border-r border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs font-semibold text-zinc-700">
                      +91
                    </span>
                    <input
                      id="r-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={restPhone}
                      onChange={(e) => setRestPhone(extractIndianPhoneDigits(e.target.value))}
                      placeholder="9876543210"
                      className="w-full px-3 py-2 font-mono text-sm focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="r-tagline" className="block text-xs font-medium text-zinc-700">
                  Tagline *
                </label>
                <input
                  id="r-tagline"
                  type="text"
                  required
                  value={restTagline}
                  onChange={(e) => setRestTagline(e.target.value)}
                  placeholder="Short description shown on the restaurant homepage"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="r-addr" className="block text-xs font-medium text-zinc-700">
                    Street Address *
                  </label>
                  <input
                    id="r-addr"
                    type="text"
                    required
                    value={restAddress}
                    onChange={(e) => setRestAddress(e.target.value)}
                    placeholder="e.g. 12th Main, Indiranagar, Bengaluru"
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="r-hours" className="block text-xs font-medium text-zinc-700">
                    Opening Hours
                  </label>
                  <input
                    id="r-hours"
                    type="text"
                    value={restHours}
                    onChange={(e) => setRestHours(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="r-fee" className="block text-xs font-medium text-zinc-700">
                    Delivery Fee (₹)
                  </label>
                  <input
                    id="r-fee"
                    type="number"
                    step="1"
                    min="0"
                    max="2000"
                    value={restDeliveryFee}
                    onChange={(e) => setRestDeliveryFee(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="r-free" className="block text-xs font-medium text-zinc-700">
                    Free Delivery Over (₹)
                  </label>
                  <input
                    id="r-free"
                    type="number"
                    step="1"
                    min="0"
                    max="20000"
                    value={restFreeThresh}
                    onChange={(e) => setRestFreeThresh(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="r-hero" className="block text-xs font-medium text-zinc-700">
                    Cover Photo Preset
                  </label>
                  <select
                    id="r-hero"
                    value={HERO_PRESETS.some((p) => p.value === restHeroImage) ? restHeroImage : ''}
                    onChange={(e) => setRestHeroImage(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    {HERO_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!editingRest && (
                <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                  <p className="text-xs font-semibold text-zinc-900">
                    Create Initial Owner Login (Optional)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={initOwnerName}
                      onChange={(e) => setInitOwnerName(e.target.value)}
                      placeholder="Owner Name"
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="email"
                      value={initOwnerEmail}
                      onChange={(e) => setInitOwnerEmail(e.target.value)}
                      placeholder="owner@email.com"
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      value={initOwnerPassword}
                      onChange={(e) => setInitOwnerPassword(e.target.value)}
                      placeholder="Password (6+ chars)"
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restActive}
                  onChange={(e) => setRestActive(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-amber-700"
                />
                <span>Restaurant website is active and accepting customer orders</span>
              </label>

              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setRestModalOpen(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={restSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-5 py-2 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {restSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingRest ? 'Save Restaurant' : 'Create Restaurant'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / RESET OWNER ACCOUNT MODAL */}
      {ownerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                {editingOwner ? 'Update Owner Account' : 'Create Owner Account'}
              </h2>
              <button
                type="button"
                onClick={() => setOwnerModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOwner} className="mt-5 space-y-4">
              {ownerError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {ownerError}
                </div>
              )}

              {!editingOwner && (
                <div>
                  <label htmlFor="ow-rest" className="block text-xs font-medium text-zinc-700">
                    Assign to Restaurant *
                  </label>
                  <select
                    id="ow-rest"
                    required
                    value={ownerRestaurantId}
                    onChange={(e) => setOwnerRestaurantId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    {overview.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} (/r/{r.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="ow-name" className="block text-xs font-medium text-zinc-700">
                  Owner Name *
                </label>
                <input
                  id="ow-name"
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {!editingOwner && (
                <div>
                  <label htmlFor="ow-email" className="block text-xs font-medium text-zinc-700">
                    Login Email *
                  </label>
                  <input
                    id="ow-email"
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label htmlFor="ow-pass" className="block text-xs font-medium text-zinc-700">
                  {editingOwner ? 'New Password (leave blank to keep current)' : 'Password (min. 6 chars) *'}
                </label>
                <input
                  id="ow-pass"
                  type="password"
                  required={!editingOwner}
                  minLength={editingOwner ? undefined : 6}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setOwnerModalOpen(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={ownerSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {ownerSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingOwner ? 'Save Changes' : 'Create Owner'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTAURANT CAPACITY SETTINGS MODAL */}
      {capModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                Restaurant Capacity Settings
              </h2>
              <button
                type="button"
                onClick={() => setCapModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCapacity} className="mt-5 space-y-4">
              {capError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {capError}
                </div>
              )}

              <p className="text-xs text-zinc-600">
                Currently hosting <strong className="text-zinc-950">{overview.restaurants.length}</strong> restaurant websites. Configure whether the platform allows unlimited restaurants or enforces a maximum capacity.
              </p>

              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 rounded-lg border border-zinc-200 p-3 text-sm cursor-pointer hover:bg-zinc-50">
                  <input
                    type="radio"
                    name="cap-mode"
                    checked={capUnlimited}
                    onChange={() => setCapUnlimited(true)}
                    className="h-4 w-4 text-amber-700"
                  />
                  <div>
                    <p className="font-medium text-zinc-950">Unlimited Capacity</p>
                    <p className="text-xs text-zinc-500">Add as many restaurant websites as needed</p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-lg border border-zinc-200 p-3 text-sm cursor-pointer hover:bg-zinc-50">
                  <input
                    type="radio"
                    name="cap-mode"
                    checked={!capUnlimited}
                    onChange={() => setCapUnlimited(false)}
                    className="mt-0.5 h-4 w-4 text-amber-700"
                  />
                  <div className="flex-1">
                    <p className="font-medium text-zinc-950">Set Maximum Restaurant Limit</p>
                    <p className="text-xs text-zinc-500">Cap total restaurant accounts on the platform</p>
                    {!capUnlimited && (
                      <input
                        type="number"
                        min={Math.max(1, overview.restaurants.length)}
                        max={10000}
                        step="1"
                        required
                        value={capLimitInput}
                        onChange={(e) => setCapLimitInput(e.target.value)}
                        className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-1.5 font-mono text-sm"
                      />
                    )}
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCapModalOpen(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={capSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {capSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Capacity</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CHANGE MASTER PASSWORD MODAL */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                Update Master Credentials
              </h2>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!token) return;
                setPwError(null);
                if (pwNext.trim().length < 6) {
                  setPwError('New passcode must be at least 6 characters.');
                  return;
                }
                if (pwNext.trim() !== pwConfirm.trim()) {
                  setPwError('New passcodes do not match.');
                  return;
                }
                setPwSaving(true);
                try {
                  const res = await fetch('/api/master/auth/change-password', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      email: pwEmail.trim().toLowerCase(),
                      currentPasscode: pwCurrent.trim(),
                      newPasscode: pwNext.trim(),
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    setPwError(data.error || 'Could not update credentials.');
                    return;
                  }
                  setAdminEmail(data.email || pwEmail.trim().toLowerCase());
                  setToken(data.token as string);
                  setPwModalOpen(false);
                } catch {
                  setPwError('Network error updating credentials.');
                } finally {
                  setPwSaving(false);
                }
              }}
              className="mt-5 space-y-4"
            >
              {pwError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {pwError}
                </div>
              )}

              <div>
                <label htmlFor="pw-email" className="block text-xs font-medium text-zinc-700">
                  Master Admin Email *
                </label>
                <input
                  id="pw-email"
                  type="email"
                  required
                  value={pwEmail}
                  onChange={(e) => setPwEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pw-curr" className="block text-xs font-medium text-zinc-700">
                  Current Passcode *
                </label>
                <input
                  id="pw-curr"
                  type="password"
                  required
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pw-next" className="block text-xs font-medium text-zinc-700">
                  New Passcode (min. 6 characters) *
                </label>
                <input
                  id="pw-next"
                  type="password"
                  required
                  minLength={6}
                  value={pwNext}
                  onChange={(e) => setPwNext(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pw-conf" className="block text-xs font-medium text-zinc-700">
                  Confirm New Passcode *
                </label>
                <input
                  id="pw-conf"
                  type="password"
                  required
                  minLength={6}
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {pwSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save New Passcode</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QRCodeModal
        isOpen={!!qrRestaurant}
        onClose={() => setQrRestaurant(null)}
        restaurantName={qrRestaurant?.name || ''}
        slug={qrRestaurant?.slug || ''}
        onOpenWebsite={(slug) => onNavigatePath(`/r/${slug}`)}
      />
    </div>
  );
};
