export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Rejected';

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
];

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  ...ORDER_STATUS_FLOW,
  'Rejected',
];

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  cuisine: string;
  phone: string;
  email: string;
  address: string;
  hours: string;
  heroImageUrl: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerAccount {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  name: string;
  email: string;
  active: boolean;
  createdAt: string;
}

export interface FoodCategory {
  id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  available: boolean;
  prepMinutes: number;
  dietaryTag?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  categoryName: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  instructions: string;
  paymentMethod: 'Cash on Delivery';
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SalesSummary {
  totalOrdersToday: number;
  activeOrdersCount: number;
  deliveredOrdersToday: number;
  rejectedOrdersToday: number;
  revenueToday: number;
  totalRevenueAllTime: number;
  totalOrdersAllTime: number;
  categoryBreakdown: Array<{category: string; quantity: number; revenue: number}>;
}

export interface MasterPlatformSettings {
  maxRestaurants: number | null;
}

export interface PlatformActivity {
  id: string;
  type:
    | 'restaurant_created'
    | 'restaurant_updated'
    | 'restaurant_status'
    | 'owner_created'
    | 'owner_updated'
    | 'order_placed'
    | 'order_status'
    | 'menu_updated'
    | 'settings_updated';
  restaurantId?: string;
  restaurantName?: string;
  message: string;
  createdAt: string;
}

export interface RecentOrderRef {
  orderId: string;
  restaurantSlug: string;
  restaurantName: string;
  trackingToken: string;
  createdAt: string;
  total: number;
}

export interface CartEntry {
  item: MenuItem;
  quantity: number;
}
