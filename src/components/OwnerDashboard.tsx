import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Check,
  ChefHat,
  Edit3,
  ExternalLink,
  FolderPlus,
  IndianRupee,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import type {
  FoodCategory,
  MenuItem,
  Order,
  OrderStatus,
  OwnerAccount,
  Restaurant,
  SalesSummary,
} from '../types';
import {ALL_ORDER_STATUSES, ORDER_STATUS_FLOW} from '../types';
import {formatINR} from '../utils/india';
import {QRCodeModal} from './QRCodeModal';

interface OwnerDashboardProps {
  onNavigatePath: (path: string) => void;
}

type OwnerTab = 'orders' | 'menu' | 'reports';
type OrderFilter = 'active' | 'previous' | 'all';

const STATUS_BADGE: Record<OrderStatus, string> = {
  Pending: 'border-amber-200 bg-amber-50 text-amber-800',
  Accepted: 'border-sky-200 bg-sky-50 text-sky-800',
  Preparing: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  Ready: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  'Out for Delivery': 'border-violet-200 bg-violet-50 text-violet-800',
  Delivered: 'border-zinc-200 bg-zinc-100 text-zinc-700',
  Rejected: 'border-red-200 bg-red-50 text-red-800',
};

const STUDIO_PHOTOS = [
  {label: 'No Photo (Culinary Card)', value: ''},
  {label: 'Wood-Fired Pizza', value: '/src/assets/images/hero_artisan_pizza_1797518959180.jpg'},
  {label: 'Gourmet Smash Burger', value: '/src/assets/images/dish_smash_burger_1797518960680.jpg'},
  {label: 'Indian Curry & Naan', value: '/src/assets/images/dish_indian_curry_1797518958058.jpg'},
  {label: 'Chinese Wok Bowl', value: '/src/assets/images/dish_chinese_wok_1797518959757.jpg'},
  {label: 'Craft Beverages', value: '/src/assets/images/dish_craft_beverage_1797518961965.jpg'},
  {label: 'Artisan Dessert', value: '/src/assets/images/dish_artisan_dessert_1797518960864.jpg'},
];

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({onNavigatePath}) => {
  const [token, setToken] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [owner, setOwner] = useState<OwnerAccount | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<SalesSummary>({
    totalOrdersToday: 0,
    activeOrdersCount: 0,
    deliveredOrdersToday: 0,
    rejectedOrdersToday: 0,
    revenueToday: 0,
    totalRevenueAllTime: 0,
    totalOrdersAllTime: 0,
    categoryBreakdown: [],
  });

  const [streamConnected, setStreamConnected] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<OwnerTab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('active');
  const [orderSearch, setOrderSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Category creation
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  // Dish modal
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishCategoryId, setDishCategoryId] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishPrep, setDishPrep] = useState('15');
  const [dishDietary, setDishDietary] = useState('');
  const [dishDescription, setDishDescription] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishAvailable, setDishAvailable] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [dishError, setDishError] = useState<string | null>(null);
  const [confirmDeleteDishId, setConfirmDeleteDishId] = useState<string | null>(null);

  const [qrOpen, setQrOpen] = useState(false);

  // Real-time SSE stream for this owner's restaurant ONLY
  useEffect(() => {
    if (!token) {
      setStreamConnected(false);
      return;
    }

    const abortController = new AbortController();
    setWorkspaceLoading(true);

    const connect = async () => {
      try {
        const res = await fetch('/api/owner/orders/stream', {
          headers: {Authorization: `Bearer ${token}`},
          signal: abortController.signal,
        });

        if (res.status === 401) {
          setToken(null);
          setAuthError('Owner session expired. Please sign in again.');
          setWorkspaceLoading(false);
          return;
        }
        if (!res.ok || !res.body) {
          setWorkspaceLoading(false);
          return;
        }

        setStreamConnected(true);
        setWorkspaceLoading(false);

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
              if (eventName === 'workspace_snapshot') {
                setRestaurant(payload.restaurant);
                setOwner(payload.owner);
                setCategories(payload.categories || []);
                setMenuItems(payload.menuItems || []);
                setOrders(payload.orders || []);
                if (payload.summary) setSummary(payload.summary);
              } else if (eventName === 'order_created') {
                const created = payload.order as Order;
                setOrders((prev) => [created, ...prev.filter((o) => o.id !== created.id)]);
                if (payload.summary) setSummary(payload.summary);
                setToast(`New order ${created.id} from ${created.customerName} (${formatINR(created.total)})`);
                setTimeout(() => setToast(null), 6000);
              } else if (eventName === 'order_updated') {
                const updated = payload.order as Order;
                setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                if (payload.summary) setSummary(payload.summary);
              } else if (eventName === 'restaurant_updated') {
                if (payload.restaurant) setRestaurant(payload.restaurant);
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setStreamConnected(false);
          setWorkspaceLoading(false);
        }
      }
    };

    connect();
    return () => {
      abortController.abort();
      setStreamConnected(false);
    };
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/owner/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: emailInput.trim().toLowerCase(),
          password: passwordInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid owner credentials.');
        return;
      }
      setPasswordInput('');
      setToken(data.token as string);
    } catch {
      setAuthError('Network error signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    if (!token) return;
    setActionError(null);
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({status: nextStatus}),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Failed to update order status.');
        return;
      }
      const updated = data.order as Order;
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (data.summary) setSummary(data.summary);
    } catch {
      setActionError('Network error updating order.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newCategoryName.trim()) return;
    setActionError(null);
    setAddingCategory(true);
    try {
      const res = await fetch('/api/owner/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({name: newCategoryName.trim()}),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not create category.');
        return;
      }
      setCategories(data.categories || []);
      setNewCategoryName('');
    } catch {
      setActionError('Network error creating category.');
    } finally {
      setAddingCategory(false);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!token) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/owner/categories/${encodeURIComponent(catId)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not remove category.');
        return;
      }
      setCategories(data.categories || []);
    } catch {
      setActionError('Network error removing category.');
    }
  };

  const openAddDish = () => {
    setEditingDish(null);
    setDishName('');
    setDishCategoryId(categories[0]?.id || '');
    setDishPrice('');
    setDishPrep('15');
    setDishDietary('');
    setDishDescription('');
    setDishImageUrl('');
    setDishAvailable(true);
    setDishError(null);
    setDishModalOpen(true);
  };

  const openEditDish = (item: MenuItem) => {
    setEditingDish(item);
    setDishName(item.name);
    setDishCategoryId(item.categoryId);
    setDishPrice(String(item.price));
    setDishPrep(String(item.prepMinutes));
    setDishDietary(item.dietaryTag || '');
    setDishDescription(item.description);
    setDishImageUrl(item.imageUrl || '');
    setDishAvailable(item.available);
    setDishError(null);
    setDishModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setDishError(null);
    if (file.size > 2.4 * 1024 * 1024) {
      setDishError('Please choose an image smaller than 2.4 MB.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/owner/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({filename: file.name, dataUrl}),
      });
      const data = await res.json();
      if (!res.ok) {
        setDishError(data.error || 'Could not upload photograph.');
        return;
      }
      setDishImageUrl(data.imageUrl as string);
    } catch {
      setDishError('Failed to upload photograph.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setDishError(null);
    setSavingDish(true);
    try {
      const payload = {
        name: dishName.trim(),
        categoryId: dishCategoryId,
        price: Number(dishPrice),
        prepMinutes: Number(dishPrep),
        dietaryTag: dishDietary.trim(),
        description: dishDescription.trim(),
        imageUrl: dishImageUrl.trim(),
        available: dishAvailable,
      };

      const url = editingDish
        ? `/api/owner/menu/${encodeURIComponent(editingDish.id)}`
        : '/api/owner/menu';
      const method = editingDish ? 'PATCH' : 'POST';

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
        setDishError(data.error || 'Could not save dish.');
        return;
      }
      setMenuItems(data.menuItems || []);
      setDishModalOpen(false);
    } catch {
      setDishError('Network error saving dish.');
    } finally {
      setSavingDish(false);
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    if (!token) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/owner/menu/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({available: !item.available}),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not update availability.');
        return;
      }
      setMenuItems(data.menuItems || []);
    } catch {
      setActionError('Network error updating availability.');
    }
  };

  const handleDeleteDish = async (dishId: string) => {
    if (!token) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/owner/menu/${encodeURIComponent(dishId)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Could not delete dish.');
        return;
      }
      setConfirmDeleteDishId(null);
      setMenuItems(data.menuItems || []);
    } catch {
      setActionError('Network error deleting dish.');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      const active = order.status !== 'Delivered' && order.status !== 'Rejected';
      if (orderFilter === 'active' && !active) return false;
      if (orderFilter === 'previous' && active) return false;
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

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
              <Lock className="h-4 w-4" />
              <span>Restaurant Owner Portal</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold text-zinc-950">
              Owner Sign In
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600">
              Sign in with the restaurant owner email and password created for your store in the Master Admin Panel.
            </p>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              {authError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  {authError}
                </div>
              )}

              <div>
                <label htmlFor="owner-email" className="block text-xs font-medium text-zinc-700">
                  Owner Email
                </label>
                <input
                  id="owner-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="owner@restaurant.com"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="owner-password" className="block text-xs font-medium text-zinc-700">
                  Password
                </label>
                <input
                  id="owner-password"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>Sign In to Restaurant Dashboard</span>
              </button>
            </form>

            <div className="mt-6 border-t border-zinc-200 pt-4 text-xs text-zinc-500">
              Need an owner account? Ask the platform administrator to create one in{' '}
              <button
                type="button"
                onClick={() => onNavigatePath('/admin')}
                className="font-medium text-amber-800 hover:underline"
              >
                Master Admin Panel
              </button>
              .
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-zinc-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span>DineFlow Owner</span>
              <span aria-hidden="true">·</span>
              <span className={streamConnected ? 'font-medium text-emerald-700' : 'text-amber-700'}>
                {streamConnected ? 'Live Orders Connected' : 'Connecting...'}
              </span>
            </div>
            <h1 className="truncate font-display text-xl font-semibold text-zinc-950">
              {restaurant?.name || 'Restaurant Dashboard'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {restaurant && (
              <>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900"
                >
                  <QrCode className="h-3.5 w-3.5 text-amber-700" />
                  <span>QR Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePath(`/r/${restaurant.slug}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>View Website</span>
                </button>
              </>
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
        {toast && (
          <div className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-700" />
              <span>{toast}</span>
            </div>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {actionError && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
            {actionError}
          </div>
        )}

        {owner && restaurant && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              Signed in as <strong className="text-zinc-900">{owner.name}</strong> ({owner.email})
            </span>
            <span className="font-mono">Public URL: /r/{restaurant.slug}</span>
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Today&apos;s Revenue</span>
              <IndianRupee className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {formatINR(summary.revenueToday)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Active Orders</span>
              <ChefHat className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {summary.activeOrdersCount}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>Orders Today</span>
              <Package className="h-4 w-4 text-zinc-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
              {summary.totalOrdersToday}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>All-Time Revenue</span>
              <BarChart3 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {formatINR(summary.totalRevenueAllTime)}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
              activeTab === 'orders' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Incoming &amp; Previous Orders ({orders.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
              activeTab === 'menu' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Utensils className="h-4 w-4" />
            <span>Menu &amp; Categories ({menuItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
              activeTab === 'reports' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Sales Reports</span>
          </button>
        </div>

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 self-start">
                {(
                  [
                    {id: 'active', label: 'Active Queue'},
                    {id: 'previous', label: 'Previous Orders'},
                    {id: 'all', label: 'All'},
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOrderFilter(t.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      orderFilter === t.id ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order ID, name, phone..."
                  className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>
            </div>

            {workspaceLoading ? (
              <div className="h-40 animate-pulse rounded-xl border border-zinc-200 bg-white" />
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
                <p className="font-display text-lg font-medium text-zinc-950">No orders in this list</p>
                <p className="mt-1 text-sm text-zinc-600">
                  Orders placed on /r/{restaurant?.slug} appear here in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <article key={order.id} className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
                    <div className="flex flex-col gap-4 border-b border-zinc-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-lg font-semibold tabular-nums">{order.id}</span>
                        <span className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[order.status]}`}>
                          {order.status}
                        </span>
                        <span className="text-xs text-zinc-500 tabular-nums">
                          {new Date(order.createdAt).toLocaleString()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleOrderStatus(order.id, 'Accepted')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Accept</span>
                            </button>
                            <button
                              type="button"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleOrderStatus(order.id, 'Rejected')}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        <select
                          value={order.status}
                          disabled={updatingOrderId === order.id}
                          onChange={(e) => handleOrderStatus(order.id, e.target.value as OrderStatus)}
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium"
                        >
                          {ALL_ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>

                        {(() => {
                          const idx = ORDER_STATUS_FLOW.indexOf(order.status);
                          if (idx > 0 && idx < ORDER_STATUS_FLOW.length - 1) {
                            const nextStatus = ORDER_STATUS_FLOW[idx + 1];
                            return (
                              <button
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() => handleOrderStatus(order.id, nextStatus)}
                                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                              >
                                Mark {nextStatus}
                              </button>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="lg:col-span-5 space-y-2 text-sm">
                        <p className="font-semibold text-zinc-950">{order.customerName}</p>
                        <div className="flex items-center gap-2 text-zinc-600">
                          <Phone className="h-3.5 w-3.5 text-zinc-400" />
                          <span className="tabular-nums">{order.customerPhone}</span>
                        </div>
                        <div className="flex items-start gap-2 text-zinc-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <span>{order.deliveryAddress}</span>
                        </div>
                        {order.instructions && (
                          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                            <strong>Note:</strong> {order.instructions}
                          </p>
                        )}
                      </div>

                      <div className="lg:col-span-7">
                        <ul className="divide-y divide-zinc-100 border-y border-zinc-200 text-sm">
                          {order.items.map((item) => (
                            <li key={item.menuItemId} className="flex justify-between py-2">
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
                        <div className="mt-3 flex justify-between text-sm">
                          <span className="text-zinc-600">{order.paymentMethod}</span>
                          <span className="font-mono text-base font-semibold tabular-nums">
                            Total {formatINR(order.total)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MENU & CATEGORIES */}
        {activeTab === 'menu' && (
          <div className="mt-6 space-y-8">
            {/* Categories Manager */}
            <div className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-zinc-950">Food Categories</h2>
                  <p className="text-xs text-zinc-600">
                    Create custom menu categories for your restaurant website.
                  </p>
                </div>

                <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Appetizers, Combos"
                    maxLength={48}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm focus:border-amber-700 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingCategory || !newCategoryName.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    <span>Add Category</span>
                  </button>
                </form>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800"
                  >
                    <span>{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="text-zinc-400 hover:text-red-700"
                      aria-label={`Delete category ${cat.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Dishes Table */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-zinc-950">Menu Dishes</h2>
                  <p className="text-xs text-zinc-600">
                    Upload food photographs, edit prices, or toggle dish availability live.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={categories.length === 0}
                  onClick={openAddDish}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Food Dish</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                    <tr>
                      <th className="px-4 py-3">Dish</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3 text-right">Price</th>
                      <th className="px-4 py-3">Availability</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {menuItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-zinc-500">
                          No dishes added yet. Click &ldquo;Add Food Dish&rdquo; to create your first menu item.
                        </td>
                      </tr>
                    ) : (
                      menuItems.map((item) => (
                        <tr key={item.id} className="hover:bg-zinc-50/70">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-11 w-14 rounded-md object-cover border border-zinc-200 shrink-0"
                                />
                              ) : (
                                <div className="flex h-11 w-14 items-center justify-center rounded-md border border-zinc-200 bg-zinc-100 text-[10px] text-zinc-500 shrink-0">
                                  No Photo
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-medium text-zinc-950">{item.name}</p>
                                <p className="max-w-sm truncate text-xs text-zinc-500">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-zinc-700 whitespace-nowrap">
                            {item.categoryName}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatINR(item.price)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleAvailability(item)}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                                item.available
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-zinc-300 bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              {item.available ? 'Available' : 'Unavailable'}
                            </button>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditDish(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                              {confirmDeleteDishId === item.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDish(item.id)}
                                    className="rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteDishId(null)}
                                    className="rounded-md border border-zinc-200 px-2 py-1 text-xs"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDishId(item.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SALES REPORTS */}
        {activeTab === 'reports' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6">
              <h2 className="font-display text-xl font-semibold text-zinc-950">
                Revenue by Category
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Cumulative sales performance across accepted and delivered orders.
              </p>

              {summary.categoryBreakdown.length === 0 ? (
                <p className="mt-6 text-sm text-zinc-500">
                  Sales breakdown will appear once orders are placed for your restaurant.
                </p>
              ) : (
                <table className="mt-5 w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                    <tr>
                      <th className="py-2.5">Category</th>
                      <th className="py-2.5 text-right">Units Sold</th>
                      <th className="py-2.5 text-right">Gross Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {summary.categoryBreakdown.map((row) => (
                      <tr key={row.category}>
                        <td className="py-3 font-medium text-zinc-900">{row.category}</td>
                        <td className="py-3 text-right font-mono tabular-nums">{row.quantity}</td>
                        <td className="py-3 text-right font-mono font-semibold tabular-nums">
                          {formatINR(row.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-zinc-950">Order Summary</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-zinc-100 pb-2.5">
                  <span className="text-zinc-600">Total Non-Rejected Orders</span>
                  <span className="font-mono font-semibold tabular-nums">{summary.totalOrdersAllTime}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-100 pb-2.5">
                  <span className="text-zinc-600">Delivered Today</span>
                  <span className="font-mono font-semibold tabular-nums">{summary.deliveredOrdersToday}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-100 pb-2.5">
                  <span className="text-zinc-600">Rejected Today</span>
                  <span className="font-mono font-semibold tabular-nums">{summary.rejectedOrdersToday}</span>
                </div>
                <div className="flex justify-between pt-1 text-base font-semibold">
                  <span>All-Time Revenue</span>
                  <span className="font-mono text-emerald-700 tabular-nums">
                    {formatINR(summary.totalRevenueAllTime)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Add / Edit Dish Modal with Real Food Photo Upload */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h3 className="font-display text-xl font-semibold text-zinc-950">
                {editingDish ? `Edit ${editingDish.name}` : 'Add New Food Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDish} className="mt-5 space-y-4">
              {dishError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {dishError}
                </div>
              )}

              <div>
                <label htmlFor="od-name" className="block text-xs font-medium text-zinc-700">
                  Dish Name *
                </label>
                <input
                  id="od-name"
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="od-cat" className="block text-xs font-medium text-zinc-700">
                    Category *
                  </label>
                  <select
                    id="od-cat"
                    required
                    value={dishCategoryId}
                    onChange={(e) => setDishCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="od-price" className="block text-xs font-medium text-zinc-700">
                    Price (₹) *
                  </label>
                  <input
                    id="od-price"
                    type="number"
                    step="1"
                    min="1"
                    max="50000"
                    required
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="od-prep" className="block text-xs font-medium text-zinc-700">
                    Prep (min)
                  </label>
                  <input
                    id="od-prep"
                    type="number"
                    min="1"
                    max="120"
                    required
                    value={dishPrep}
                    onChange={(e) => setDishPrep(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="od-desc" className="block text-xs font-medium text-zinc-700">
                  Description *
                </label>
                <textarea
                  id="od-desc"
                  rows={3}
                  required
                  value={dishDescription}
                  onChange={(e) => setDishDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="od-tag" className="block text-xs font-medium text-zinc-700">
                  Dietary Tag (Optional)
                </label>
                <input
                  id="od-tag"
                  type="text"
                  value={dishDietary}
                  onChange={(e) => setDishDietary(e.target.value)}
                  placeholder="e.g. Vegetarian, Spicy, Vegan"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {/* Photo Upload + Presets */}
              <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                <p className="text-xs font-semibold text-zinc-900">Food Photograph</p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:border-zinc-900">
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-amber-700" />
                    )}
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo (PNG/JPG)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>

                  <select
                    value={STUDIO_PHOTOS.some((p) => p.value === dishImageUrl) ? dishImageUrl : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') setDishImageUrl(e.target.value);
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                  >
                    {STUDIO_PHOTOS.map((p) => (
                      <option key={p.label} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                    {!STUDIO_PHOTOS.some((p) => p.value === dishImageUrl) && (
                      <option value="__custom__">Uploaded / Custom Photo</option>
                    )}
                  </select>
                </div>

                {dishImageUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={dishImageUrl}
                      alt="Dish preview"
                      className="h-16 w-24 rounded-md border border-zinc-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDishImageUrl('')}
                      className="text-xs text-red-700 hover:underline"
                    >
                      Remove Photo
                    </button>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishAvailable}
                  onChange={(e) => setDishAvailable(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-amber-700"
                />
                <span>Dish is available for customer ordering</span>
              </label>

              <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setDishModalOpen(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDish}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-5 py-2 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {savingDish && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingDish ? 'Save Dish' : 'Add Dish'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {restaurant && (
        <QRCodeModal
          isOpen={qrOpen}
          onClose={() => setQrOpen(false)}
          restaurantName={restaurant.name}
          slug={restaurant.slug}
          onOpenWebsite={(slug) => onNavigatePath(`/r/${slug}`)}
        />
      )}
    </div>
  );
};
