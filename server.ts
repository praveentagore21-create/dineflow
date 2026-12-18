import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';

dotenv.config();

type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Rejected';

interface RestaurantRecord {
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

interface OwnerAccountRecord {
  id: string;
  restaurantId: string;
  name: string;
  email: string;
  salt: string;
  hash: string;
  active: boolean;
  createdAt: string;
}

interface CategoryRecord {
  id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
}

interface MenuItemRecord {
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

interface OrderItemRecord {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  categoryName: string;
}

interface StoredOrder {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  instructions: string;
  paymentMethod: 'Cash on Delivery';
  items: OrderItemRecord[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

interface PlatformActivityRecord {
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

interface MasterCredential {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface DatabaseSchema {
  masterAdmin: MasterCredential | null;
  maxRestaurants: number | null;
  restaurants: RestaurantRecord[];
  owners: OwnerAccountRecord[];
  categories: CategoryRecord[];
  menuItems: MenuItemRecord[];
  orders: StoredOrder[];
  activityLogs: PlatformActivityRecord[];
  nextOrderNumber: number;
}

interface AuthSessionContext {
  role: 'master' | 'owner';
  email: string;
  ownerId?: string;
  restaurantId?: string;
}

interface AuthenticatedRequest extends Request {
  authContext?: AuthSessionContext;
}

const VALID_STATUSES: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
  'Rejected',
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'dineflow-db.json');
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

function createSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  const restaurants: RestaurantRecord[] = [
    {
      id: 'rest_saffron_hearth',
      slug: 'saffron-hearth',
      name: 'Saffron & Hearth',
      tagline: 'Wood-fired sourdough pizzas, tandoori melts, and heritage smash burgers.',
      cuisine: 'Pizza & Burgers',
      phone: '+91 9820143120',
      email: 'hello@saffronhearth.in',
      address: '14th Road, Bandra West, Mumbai 400050',
      hours: 'Daily 11:00 AM – 11:30 PM',
      heroImageUrl: '/src/assets/images/hero_artisan_pizza_1797518959180.jpg',
      deliveryFee: 40,
      freeDeliveryThreshold: 499,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rest_bombay_copper',
      slug: 'bombay-copper',
      name: 'Bombay Copper Kitchen',
      tagline: 'Slow-simmered copper degchi curries, charred garlic naan, and saffron biryani.',
      cuisine: 'Indian Kitchen',
      phone: '+91 9845019402',
      email: 'kitchen@bombaycopper.in',
      address: '100 Feet Road, Indiranagar, Bengaluru 560038',
      hours: 'Tue–Sun 11:30 AM – 11:00 PM',
      heroImageUrl: '/src/assets/images/dish_indian_curry_1797518958058.jpg',
      deliveryFee: 35,
      freeDeliveryThreshold: 499,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rest_jade_lantern',
      slug: 'jade-lantern',
      name: 'Jade Lantern Wok',
      tagline: 'High-flame Sichuan wok noodles, crispy chili chicken, and house iced teas.',
      cuisine: 'Chinese & Wok',
      phone: '+91 9811238821',
      email: 'orders@jadelantern.in',
      address: 'Middle Lane, Khan Market, New Delhi 110003',
      hours: 'Daily 11:30 AM – 11:30 PM',
      heroImageUrl: '/src/assets/images/dish_chinese_wok_1797518959757.jpg',
      deliveryFee: 30,
      freeDeliveryThreshold: 399,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const categories: CategoryRecord[] = [
    {id: 'cat_sh_pizza', restaurantId: 'rest_saffron_hearth', name: 'Wood-Fired Pizza', sortOrder: 1},
    {id: 'cat_sh_burgers', restaurantId: 'rest_saffron_hearth', name: 'Burgers', sortOrder: 2},
    {id: 'cat_sh_drinks', restaurantId: 'rest_saffron_hearth', name: 'Beverages', sortOrder: 3},
    {id: 'cat_sh_desserts', restaurantId: 'rest_saffron_hearth', name: 'Desserts', sortOrder: 4},
    {id: 'cat_bc_curries', restaurantId: 'rest_bombay_copper', name: 'Signature Curries', sortOrder: 1},
    {id: 'cat_bc_biryani', restaurantId: 'rest_bombay_copper', name: 'Biryani & Naan', sortOrder: 2},
    {id: 'cat_bc_drinks', restaurantId: 'rest_bombay_copper', name: 'Lassi & Chai', sortOrder: 3},
    {id: 'cat_bc_sweets', restaurantId: 'rest_bombay_copper', name: 'Desserts', sortOrder: 4},
    {id: 'cat_jl_wok', restaurantId: 'rest_jade_lantern', name: 'Wok & Noodles', sortOrder: 1},
    {id: 'cat_jl_small', restaurantId: 'rest_jade_lantern', name: 'Crispy Plates', sortOrder: 2},
    {id: 'cat_jl_drinks', restaurantId: 'rest_jade_lantern', name: 'Beverages', sortOrder: 3},
  ];

  const menuItems: MenuItemRecord[] = [
    {
      id: 'item_sh_margherita',
      restaurantId: 'rest_saffron_hearth',
      categoryId: 'cat_sh_pizza',
      categoryName: 'Wood-Fired Pizza',
      name: 'Wood-Fired Margherita',
      description: '48-hour sourdough crust, San Marzano tomatoes, fresh mozzarella, and sweet basil.',
      price: 349,
      imageUrl: '/src/assets/images/hero_artisan_pizza_1797518959180.jpg',
      available: true,
      prepMinutes: 15,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_sh_truffle_pie',
      restaurantId: 'rest_saffron_hearth',
      categoryId: 'cat_sh_pizza',
      categoryName: 'Wood-Fired Pizza',
      name: 'Charred Mushroom & Truffle',
      description: 'Roasted cremini mushrooms, cream cheese, caramelized onions, thyme, and truffle oil.',
      price: 429,
      imageUrl: '',
      available: true,
      prepMinutes: 17,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_sh_smash',
      restaurantId: 'rest_saffron_hearth',
      categoryId: 'cat_sh_burgers',
      categoryName: 'Burgers',
      name: 'Double Heritage Smash Burger',
      description: 'Two seared tenderloin patties, aged cheddar, caramelized onions, house sauce, and herb fries.',
      price: 379,
      imageUrl: '/src/assets/images/dish_smash_burger_1797518960680.jpg',
      available: true,
      prepMinutes: 14,
    },
    {
      id: 'item_sh_spritz',
      restaurantId: 'rest_saffron_hearth',
      categoryId: 'cat_sh_drinks',
      categoryName: 'Beverages',
      name: 'Blood Orange Rosemary Cooler',
      description: 'Fresh-pressed Nagpur orange, garden rosemary syrup, and sparkling mineral water.',
      price: 149,
      imageUrl: '/src/assets/images/dish_craft_beverage_1797518961965.jpg',
      available: true,
      prepMinutes: 4,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_sh_fondant',
      restaurantId: 'rest_saffron_hearth',
      categoryId: 'cat_sh_desserts',
      categoryName: 'Desserts',
      name: 'Molten Dark Chocolate Fondant',
      description: '70% dark chocolate cake with a warm molten center and vanilla bean gelato.',
      price: 249,
      imageUrl: '/src/assets/images/dish_artisan_dessert_1797518960864.jpg',
      available: true,
      prepMinutes: 12,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_bc_butter_chicken',
      restaurantId: 'rest_bombay_copper',
      categoryId: 'cat_bc_curries',
      categoryName: 'Signature Curries',
      name: 'Old Delhi Butter Chicken',
      description: 'Tandoor-charred chicken simmered in velvety tomato-kasuri methi makhani sauce with garlic naan.',
      price: 420,
      imageUrl: '/src/assets/images/dish_indian_curry_1797518958058.jpg',
      available: true,
      prepMinutes: 20,
    },
    {
      id: 'item_bc_paneer',
      restaurantId: 'rest_bombay_copper',
      categoryId: 'cat_bc_curries',
      categoryName: 'Signature Curries',
      name: 'Smoked Paneer Tikka Masala',
      description: 'Fresh malai paneer roasted over charcoal in spiced onion-tomato gravy.',
      price: 360,
      imageUrl: '',
      available: true,
      prepMinutes: 18,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_bc_biryani',
      restaurantId: 'rest_bombay_copper',
      categoryId: 'cat_bc_biryani',
      categoryName: 'Biryani & Naan',
      name: 'Saffron Mutton Dum Biryani',
      description: 'Slow-steamed aged basmati layered with spiced tender mutton, birista, and cucumber raita.',
      price: 490,
      imageUrl: '',
      available: true,
      prepMinutes: 25,
    },
    {
      id: 'item_bc_lassi',
      restaurantId: 'rest_bombay_copper',
      categoryId: 'cat_bc_drinks',
      categoryName: 'Lassi & Chai',
      name: 'Alphonso Saffron Mango Lassi',
      description: 'Chilled curd blended with Ratnagiri Alphonso mango, Kashmiri saffron, and pistachio.',
      price: 160,
      imageUrl: '/src/assets/images/dish_craft_beverage_1797518961965.jpg',
      available: true,
      prepMinutes: 5,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_bc_gulab',
      restaurantId: 'rest_bombay_copper',
      categoryId: 'cat_bc_sweets',
      categoryName: 'Desserts',
      name: 'Warm Pistachio Gulab Jamun',
      description: 'Golden khoya dumplings poached in rosewater-cardamom syrup with toasted green pistachios.',
      price: 190,
      imageUrl: '/src/assets/images/dish_artisan_dessert_1797518960864.jpg',
      available: true,
      prepMinutes: 8,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_jl_chili_wok',
      restaurantId: 'rest_jade_lantern',
      categoryId: 'cat_jl_wok',
      categoryName: 'Wok & Noodles',
      name: 'Crispy Chili Garlic Wok Bowl',
      description: 'Crisp wok-glazed chicken, hand-tossed hakka noodles, baby bok choy, sesame, and chili oil.',
      price: 340,
      imageUrl: '/src/assets/images/dish_chinese_wok_1797518959757.jpg',
      available: true,
      prepMinutes: 15,
      dietaryTag: 'Spicy',
    },
    {
      id: 'item_jl_dandan',
      restaurantId: 'rest_jade_lantern',
      categoryId: 'cat_jl_wok',
      categoryName: 'Wok & Noodles',
      name: 'Sichuan Sesame Dan Dan Noodles',
      description: 'Springy wheat noodles, roasted peanut-sesame sauce, pickled greens, and spring onions.',
      price: 290,
      imageUrl: '',
      available: true,
      prepMinutes: 14,
      dietaryTag: 'Veg',
    },
    {
      id: 'item_jl_kungpao',
      restaurantId: 'rest_jade_lantern',
      categoryId: 'cat_jl_small',
      categoryName: 'Crispy Plates',
      name: 'Wok-Seared Kung Pao Tofu',
      description: 'Crisp organic tofu, roasted peanuts, bell peppers, Sichuan peppercorns, and dark soy glaze.',
      price: 310,
      imageUrl: '',
      available: true,
      prepMinutes: 15,
      dietaryTag: 'Vegan',
    },
    {
      id: 'item_jl_cooler',
      restaurantId: 'rest_jade_lantern',
      categoryId: 'cat_jl_drinks',
      categoryName: 'Beverages',
      name: 'Sparkling Citrus Oolong Cooler',
      description: 'Cold-brewed Darjeeling oolong tea over ice with fresh citrus and garden mint.',
      price: 140,
      imageUrl: '/src/assets/images/dish_craft_beverage_1797518961965.jpg',
      available: true,
      prepMinutes: 4,
      dietaryTag: 'Veg',
    },
  ];

  return {
    masterAdmin: null,
    maxRestaurants: null,
    restaurants,
    owners: [],
    categories,
    menuItems,
    orders: [],
    activityLogs: [
      {
        id: `act_${crypto.randomBytes(4).toString('hex')}`,
        type: 'restaurant_created',
        restaurantId: 'rest_saffron_hearth',
        restaurantName: 'Saffron & Hearth',
        message: 'Seeded starter storefront Saffron & Hearth (/r/saffron-hearth).',
        createdAt: now,
      },
      {
        id: `act_${crypto.randomBytes(4).toString('hex')}`,
        type: 'restaurant_created',
        restaurantId: 'rest_bombay_copper',
        restaurantName: 'Bombay Copper Kitchen',
        message: 'Seeded starter storefront Bombay Copper Kitchen (/r/bombay-copper).',
        createdAt: now,
      },
      {
        id: `act_${crypto.randomBytes(4).toString('hex')}`,
        type: 'restaurant_created',
        restaurantId: 'rest_jade_lantern',
        restaurantName: 'Jade Lantern Wok',
        message: 'Seeded starter storefront Jade Lantern Wok (/r/jade-lantern).',
        createdAt: now,
      },
    ],
    nextOrderNumber: 1001,
  };
}

function ensureDatabase(): DatabaseSchema {
  fs.mkdirSync(DATA_DIR, {recursive: true});
  fs.mkdirSync(UPLOADS_DIR, {recursive: true});
  if (!fs.existsSync(DB_PATH)) {
    const initial = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
  const seed = createSeedDatabase();
  const data: DatabaseSchema = {
    masterAdmin: parsed.masterAdmin ?? null,
    maxRestaurants:
      parsed.maxRestaurants === null || (typeof parsed.maxRestaurants === 'number' && Number.isInteger(parsed.maxRestaurants) && parsed.maxRestaurants >= 1)
        ? parsed.maxRestaurants
        : null,
    restaurants: Array.isArray(parsed.restaurants) ? parsed.restaurants : seed.restaurants,
    owners: Array.isArray(parsed.owners) ? parsed.owners : [],
    categories: Array.isArray(parsed.categories) ? parsed.categories : seed.categories,
    menuItems: Array.isArray(parsed.menuItems) ? parsed.menuItems : seed.menuItems,
    orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : seed.activityLogs,
    nextOrderNumber: typeof parsed.nextOrderNumber === 'number' ? parsed.nextOrderNumber : 1001,
  };

  // Migrate untouched starter US seed records to Indian INR / +91 defaults while preserving user data & masterAdmin
  let migrated = parsed.maxRestaurants === undefined;
  const seedRestById = new Map(seed.restaurants.map((r) => [r.id, r]));
  const seedItemById = new Map(seed.menuItems.map((m) => [m.id, m]));
  for (const r of data.restaurants) {
    const sr = seedRestById.get(r.id);
    if (sr && (r.phone.startsWith('+1 ') || r.address.includes('San Francisco, CA'))) {
      r.phone = sr.phone;
      r.address = sr.address;
      r.email = sr.email;
      r.deliveryFee = sr.deliveryFee;
      r.freeDeliveryThreshold = sr.freeDeliveryThreshold;
      migrated = true;
    }
  }
  for (const m of data.menuItems) {
    const sm = seedItemById.get(m.id);
    if (sm && m.price < 30) {
      m.price = sm.price;
      m.description = sm.description;
      migrated = true;
    }
  }
  if (migrated) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
  }
  return data;
}

let db: DatabaseSchema = ensureDatabase();
let writeChain: Promise<void> = Promise.resolve();

function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(db, null, 2);
  writeChain = writeChain.then(async () => {
    fs.mkdirSync(DATA_DIR, {recursive: true});
    const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
    await fs.promises.rename(tmpPath, DB_PATH);
  });
  return writeChain;
}

function hashPasswordScrypt(password: string, existingSalt?: string) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return {salt, hash};
}

function verifyScryptPassword(input: string, salt: string, storedHexHash: string): boolean {
  const derived = crypto.scryptSync(input, salt, 64);
  const stored = Buffer.from(storedHexHash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function getEnvMasterPasscode(): string {
  return (process.env.MASTER_ADMIN_PASSCODE || '').trim();
}

function getEnvMasterEmail(): string {
  return (process.env.MASTER_ADMIN_EMAIL || 'admin@dineflow.local').trim().toLowerCase();
}

function signToken(claims: AuthSessionContext): {token: string; expiresAt: number} {
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      ...claims,
      exp: expiresAt,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {token: `${payload}.${sig}`, expiresAt};
}

function verifyToken(token: string): AuthSessionContext | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AuthSessionContext & {
      exp?: number;
    };
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    if (decoded.role !== 'master' && decoded.role !== 'owner') return null;
    return {
      role: decoded.role,
      email: decoded.email,
      ownerId: decoded.ownerId,
      restaurantId: decoded.restaurantId,
    };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function requireMasterAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const ctx = token ? verifyToken(token) : null;
  if (!ctx || ctx.role !== 'master') {
    res.status(401).json({error: 'Master administrator authentication required.'});
    return;
  }
  req.authContext = ctx;
  next();
}

function requireOwnerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const ctx = token ? verifyToken(token) : null;
  if (!ctx || ctx.role !== 'owner' || !ctx.ownerId || !ctx.restaurantId) {
    res.status(401).json({error: 'Restaurant owner authentication required.'});
    return;
  }
  const owner = db.owners.find((o) => o.id === ctx.ownerId);
  if (!owner || !owner.active || owner.restaurantId !== ctx.restaurantId) {
    res.status(401).json({error: 'This owner account is inactive or unauthorized.'});
    return;
  }
  req.authContext = ctx;
  next();
}

// Per-IP brute-force protection
const rateLimitMap = new Map<string, {count: number; resetAt: number}>();
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitMap.set(key, {count: 1, resetAt: now + 5 * 60 * 1000});
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

const RESERVED_SLUGS = new Set(['admin', 'owner', 'api', 'uploads', 'assets', 'icon']);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizeIndianPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let cleaned = trimmed.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
    cleaned = cleaned.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    return null;
  }
  return `+91 ${cleaned}`;
}

function formatINRServer(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.round(num * 100) % 100 !== 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function isSafeImageUrl(url: string): boolean {
  if (url === '') return true;
  if ((url.startsWith('/src/assets/images/') || url.startsWith('/uploads/')) && !url.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function stripOrderToken(order: StoredOrder) {
  const {trackingToken: _removed, ...safeOrder} = order;
  return safeOrder;
}

function stripOwnerSecrets(owner: OwnerAccountRecord) {
  const rest = db.restaurants.find((r) => r.id === owner.restaurantId);
  return {
    id: owner.id,
    restaurantId: owner.restaurantId,
    restaurantName: rest?.name || 'Unknown Restaurant',
    name: owner.name,
    email: owner.email,
    active: owner.active,
    createdAt: owner.createdAt,
  };
}

function computeRestaurantSalesSummary(restaurantId: string) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const restOrders = db.orders.filter((o) => o.restaurantId === restaurantId);

  let totalOrdersToday = 0;
  let activeOrdersCount = 0;
  let deliveredOrdersToday = 0;
  let rejectedOrdersToday = 0;
  let revenueToday = 0;
  let totalRevenueAllTime = 0;
  let totalOrdersAllTime = 0;
  const catMap = new Map<string, {quantity: number; revenue: number}>();

  for (const order of restOrders) {
    const isToday = order.createdAt.slice(0, 10) === todayStr;
    if (
      order.status === 'Pending' ||
      order.status === 'Accepted' ||
      order.status === 'Preparing' ||
      order.status === 'Ready' ||
      order.status === 'Out for Delivery'
    ) {
      activeOrdersCount += 1;
    }
    if (order.status !== 'Rejected') {
      totalRevenueAllTime += order.total;
      totalOrdersAllTime += 1;
      for (const item of order.items) {
        const current = catMap.get(item.categoryName) || {quantity: 0, revenue: 0};
        current.quantity += item.quantity;
        current.revenue += item.price * item.quantity;
        catMap.set(item.categoryName, current);
      }
    }
    if (isToday) {
      totalOrdersToday += 1;
      if (order.status === 'Delivered') deliveredOrdersToday += 1;
      if (order.status === 'Rejected') rejectedOrdersToday += 1;
      else revenueToday += order.total;
    }
  }

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, stats]) => ({
      category,
      quantity: stats.quantity,
      revenue: Math.round(stats.revenue * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    totalOrdersToday,
    activeOrdersCount,
    deliveredOrdersToday,
    rejectedOrdersToday,
    revenueToday: Math.round(revenueToday * 100) / 100,
    totalRevenueAllTime: Math.round(totalRevenueAllTime * 100) / 100,
    totalOrdersAllTime,
    categoryBreakdown,
  };
}

function getRestaurantPublicPayload(slug: string) {
  const restaurant = db.restaurants.find((r) => r.slug === slug);
  if (!restaurant) return null;
  if (!restaurant.active) {
    return {
      restaurant,
      categories: [],
      menuItems: [],
    };
  }
  const categories = db.categories
    .filter((c) => c.restaurantId === restaurant.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const menuItems = db.menuItems.filter((m) => m.restaurantId === restaurant.id);
  return {restaurant, categories, menuItems};
}

// SSE Channels (strictly tenant-isolated)
const masterStreams = new Set<Response>();
const ownerStreams = new Map<string, Set<Response>>(); // keyed by restaurantId
const publicRestaurantStreams = new Map<string, Set<Response>>(); // keyed by slug
const orderTrackerStreams = new Map<string, Set<Response>>(); // keyed by orderId

function sendSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function logActivity(
  type: PlatformActivityRecord['type'],
  message: string,
  restaurant?: RestaurantRecord,
) {
  const record: PlatformActivityRecord = {
    id: `act_${crypto.randomBytes(5).toString('hex')}`,
    type,
    restaurantId: restaurant?.id,
    restaurantName: restaurant?.name,
    message,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(record);
  if (db.activityLogs.length > 150) {
    db.activityLogs.length = 150;
  }
  for (const client of masterStreams) {
    try {
      sendSse(client, 'activity_logged', record);
    } catch {
      masterStreams.delete(client);
    }
  }
}

function broadcastMasterOverview() {
  const payload = buildMasterOverviewPayload();
  for (const client of masterStreams) {
    try {
      sendSse(client, 'overview_updated', payload);
    } catch {
      masterStreams.delete(client);
    }
  }
}

function broadcastOwnerEvent(restaurantId: string, event: string, data: unknown) {
  const listeners = ownerStreams.get(restaurantId);
  if (!listeners) return;
  for (const client of listeners) {
    try {
      sendSse(client, event, data);
    } catch {
      listeners.delete(client);
    }
  }
}

function broadcastPublicRestaurantUpdate(slug: string) {
  const listeners = publicRestaurantStreams.get(slug);
  if (!listeners) return;
  const payload = getRestaurantPublicPayload(slug);
  if (!payload) return;
  for (const client of listeners) {
    try {
      sendSse(client, 'storefront_updated', payload);
    } catch {
      listeners.delete(client);
    }
  }
}

function broadcastOrderTracker(order: StoredOrder) {
  const listeners = orderTrackerStreams.get(order.id);
  if (!listeners) return;
  const safe = stripOrderToken(order);
  for (const client of listeners) {
    try {
      sendSse(client, 'order_updated', safe);
    } catch {
      listeners.delete(client);
    }
  }
}

function buildMasterOverviewPayload() {
  const restaurantsWithStats = db.restaurants.map((r) => {
    const restOrders = db.orders.filter((o) => o.restaurantId === r.id);
    const revenue = restOrders
      .filter((o) => o.status !== 'Rejected')
      .reduce((sum, o) => sum + o.total, 0);
    const ownerCount = db.owners.filter((o) => o.restaurantId === r.id).length;
    const dishCount = db.menuItems.filter((m) => m.restaurantId === r.id).length;
    return {
      ...r,
      orderCount: restOrders.length,
      revenue: Math.round(revenue * 100) / 100,
      ownerCount,
      dishCount,
    };
  });

  return {
    restaurants: restaurantsWithStats,
    owners: db.owners.map(stripOwnerSecrets),
    activityLogs: db.activityLogs.slice(0, 60),
    settings: {
      maxRestaurants: db.maxRestaurants,
    },
    stats: {
      totalRestaurants: db.restaurants.length,
      activeRestaurants: db.restaurants.filter((r) => r.active).length,
      totalOwners: db.owners.length,
      totalOrders: db.orders.length,
      platformRevenue: Math.round(
        db.orders
          .filter((o) => o.status !== 'Rejected')
          .reduce((s, o) => s + o.total, 0) * 100,
      ) / 100,
    },
  };
}

// Keep SSE connections alive
setInterval(() => {
  for (const client of masterStreams) {
    try {
      client.write(': ping\n\n');
    } catch {
      masterStreams.delete(client);
    }
  }
  for (const set of ownerStreams.values()) {
    for (const client of set) {
      try {
        client.write(': ping\n\n');
      } catch {
        set.delete(client);
      }
    }
  }
  for (const set of publicRestaurantStreams.values()) {
    for (const client of set) {
      try {
        client.write(': ping\n\n');
      } catch {
        set.delete(client);
      }
    }
  }
  for (const set of orderTrackerStreams.values()) {
    for (const client of set) {
      try {
        client.write(': ping\n\n');
      } catch {
        set.delete(client);
      }
    }
  }
}, 25000);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '4mb'}));

  // Serve uploaded food photographs safely
  app.use('/uploads', express.static(UPLOADS_DIR, {maxAge: '7d'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  // =========================================================================
  // 1. PUBLIC PLATFORM & CUSTOMER RESTAURANT WEBSITE ROUTES
  // =========================================================================
  app.get('/api/public/restaurants', (_req, res) => {
    const list = db.restaurants
      .filter((r) => r.active)
      .map((r) => ({
        ...r,
        dishCount: db.menuItems.filter((m) => m.restaurantId === r.id && m.available).length,
      }));
    res.json({restaurants: list});
  });

  app.get('/api/public/restaurants/:slug', (req, res) => {
    const slug = slugify(req.params.slug);
    const payload = getRestaurantPublicPayload(slug);
    if (!payload) {
      res.status(404).json({error: 'Restaurant website not found.'});
      return;
    }
    res.json(payload);
  });

  app.get('/api/public/restaurants/:slug/stream', (req, res) => {
    const slug = slugify(req.params.slug);
    const payload = getRestaurantPublicPayload(slug);
    if (!payload) {
      res.status(404).json({error: 'Restaurant website not found.'});
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let listeners = publicRestaurantStreams.get(slug);
    if (!listeners) {
      listeners = new Set<Response>();
      publicRestaurantStreams.set(slug, listeners);
    }
    listeners.add(res);
    sendSse(res, 'storefront_updated', payload);

    req.on('close', () => {
      listeners?.delete(res);
      if (listeners && listeners.size === 0) {
        publicRestaurantStreams.delete(slug);
      }
    });
  });

  app.post('/api/public/restaurants/:slug/orders', async (req, res) => {
    const slug = slugify(req.params.slug);
    const restaurant = db.restaurants.find((r) => r.slug === slug);
    if (!restaurant) {
      res.status(404).json({error: 'Restaurant not found.'});
      return;
    }
    if (!restaurant.active) {
      res.status(403).json({error: 'This restaurant is currently inactive and not accepting orders.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid order payload.'});
      return;
    }

    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const deliveryAddress = typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2 || customerName.length > 80) {
      res.status(400).json({error: 'Please enter your full name (2 to 80 characters).'});
      return;
    }
    const normalizedPhone = normalizeIndianPhone(customerPhone);
    if (!normalizedPhone) {
      res.status(400).json({
        error: 'Please enter a valid 10-digit Indian mobile number with +91 (starting with 6–9).',
      });
      return;
    }
    if (deliveryAddress.length < 8 || deliveryAddress.length > 240) {
      res.status(400).json({error: 'Please enter your complete delivery address (8 to 240 characters).'});
      return;
    }
    if (instructions.length > 300) {
      res.status(400).json({error: 'Order instructions must be 300 characters or fewer.'});
      return;
    }
    if (rawItems.length === 0 || rawItems.length > 30) {
      res.status(400).json({error: 'Cart must contain between 1 and 30 items.'});
      return;
    }

    const mergedQuantities = new Map<string, number>();
    for (const rawEntry of rawItems) {
      if (!rawEntry || typeof rawEntry !== 'object') {
        res.status(400).json({error: 'Invalid cart item.'});
        return;
      }
      const entryObj = rawEntry as Record<string, unknown>;
      const menuItemId = typeof entryObj.menuItemId === 'string' ? entryObj.menuItemId.trim() : '';
      const qty = Number(entryObj.quantity);
      if (!menuItemId || !Number.isInteger(qty) || qty < 1 || qty > 20) {
        res.status(400).json({error: 'Each item must have a valid ID and quantity between 1 and 20.'});
        return;
      }
      const prev = mergedQuantities.get(menuItemId) || 0;
      if (prev + qty > 20) {
        res.status(400).json({error: 'Maximum 20 units per dish allowed.'});
        return;
      }
      mergedQuantities.set(menuItemId, prev + qty);
    }

    const validatedItems: OrderItemRecord[] = [];
    let subtotal = 0;

    for (const [menuItemId, quantity] of mergedQuantities.entries()) {
      const dish = db.menuItems.find(
        (m) => m.id === menuItemId && m.restaurantId === restaurant.id,
      );
      if (!dish) {
        res.status(400).json({error: 'Selected dish does not belong to this restaurant.'});
        return;
      }
      if (!dish.available) {
        res.status(400).json({error: `"${dish.name}" is currently unavailable.`});
        return;
      }
      subtotal += dish.price * quantity;
      validatedItems.push({
        menuItemId: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
        categoryName: dish.categoryName,
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const deliveryFee =
      subtotal >= restaurant.freeDeliveryThreshold ? 0 : restaurant.deliveryFee;
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;
    const now = new Date().toISOString();
    const orderId = `DF-${db.nextOrderNumber}`;
    db.nextOrderNumber += 1;
    const trackingToken = crypto.randomBytes(16).toString('hex');

    const newOrder: StoredOrder = {
      id: orderId,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      trackingToken,
      customerName,
      customerPhone: normalizedPhone,
      deliveryAddress,
      instructions,
      paymentMethod: 'Cash on Delivery',
      items: validatedItems,
      subtotal,
      deliveryFee,
      total,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };

    db.orders.unshift(newOrder);
    logActivity(
      'order_placed',
      `Order ${orderId} (${formatINRServer(total)}) placed at ${restaurant.name}.`,
      restaurant,
    );
    await persistDb();

    const safeOrder = stripOrderToken(newOrder);
    broadcastOwnerEvent(restaurant.id, 'order_created', {
      order: safeOrder,
      summary: computeRestaurantSalesSummary(restaurant.id),
    });
    broadcastMasterOverview();

    res.status(201).json({
      order: safeOrder,
      trackingToken,
    });
  });

  app.get('/api/public/orders/:orderId', (req, res) => {
    const orderId = req.params.orderId.trim().toUpperCase();
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({error: 'Order not found.'});
      return;
    }
    const a = Buffer.from(token);
    const b = Buffer.from(order.trackingToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({error: 'Valid private tracking key required to view this order.'});
      return;
    }
    res.json({order: stripOrderToken(order)});
  });

  app.get('/api/public/orders/:orderId/stream', (req, res) => {
    const orderId = req.params.orderId.trim().toUpperCase();
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({error: 'Order not found.'});
      return;
    }
    const a = Buffer.from(token);
    const b = Buffer.from(order.trackingToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({error: 'Invalid tracking token.'});
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let listeners = orderTrackerStreams.get(orderId);
    if (!listeners) {
      listeners = new Set<Response>();
      orderTrackerStreams.set(orderId, listeners);
    }
    listeners.add(res);
    sendSse(res, 'order_updated', stripOrderToken(order));

    req.on('close', () => {
      listeners?.delete(res);
      if (listeners && listeners.size === 0) {
        orderTrackerStreams.delete(orderId);
      }
    });
  });

  // =========================================================================
  // 2. MASTER ADMIN AUTH & PLATFORM CONTROL ROUTES
  // =========================================================================
  app.get('/api/master/auth/status', (_req, res) => {
    const hasEnv = getEnvMasterPasscode().length > 0;
    const hasClaimed = db.masterAdmin !== null;
    res.json({
      configured: hasEnv || hasClaimed,
      source: hasEnv ? 'env' : hasClaimed ? 'claimed' : 'unclaimed',
    });
  });

  app.post('/api/master/auth/claim', async (req, res) => {
    if (!checkRateLimit(`master-claim:${req.ip}`)) {
      res.status(429).json({error: 'Too many attempts. Please wait a few minutes.'});
      return;
    }
    if (getEnvMasterPasscode().length > 0 || db.masterAdmin !== null) {
      res.status(409).json({error: 'Master admin account has already been configured.'});
      return;
    }
    const body = req.body as Record<string, unknown> | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({error: 'Please provide a valid administrator email.'});
      return;
    }
    if (passcode.length < 6 || passcode.length > 72) {
      res.status(400).json({error: 'Passcode must be between 6 and 72 characters.'});
      return;
    }

    const {salt, hash} = hashPasswordScrypt(passcode);
    db.masterAdmin = {
      email,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    await persistDb();

    const session = signToken({role: 'master', email});
    res.status(201).json({...session, email});
  });

  app.post('/api/master/auth/login', (req, res) => {
    if (!checkRateLimit(`master-login:${req.ip}`)) {
      res.status(429).json({error: 'Too many login attempts. Please wait 5 minutes.'});
      return;
    }
    const envPasscode = getEnvMasterPasscode();
    if (envPasscode.length === 0 && !db.masterAdmin) {
      res.status(400).json({error: 'Master admin credentials are not configured yet.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';

    if (!email || !passcode) {
      res.status(400).json({error: 'Email and passcode are required.'});
      return;
    }

    let valid = false;
    if (envPasscode.length > 0) {
      const expectedEmail = getEnvMasterEmail();
      const a = crypto.createHash('sha256').update(passcode).digest();
      const b = crypto.createHash('sha256').update(envPasscode).digest();
      const emailOk = !process.env.MASTER_ADMIN_EMAIL || email === expectedEmail;
      valid = emailOk && crypto.timingSafeEqual(a, b);
    } else if (db.masterAdmin) {
      valid =
        email === db.masterAdmin.email &&
        verifyScryptPassword(passcode, db.masterAdmin.salt, db.masterAdmin.hash);
    }

    if (!valid) {
      res.status(401).json({error: 'Invalid master admin email or passcode.'});
      return;
    }

    const session = signToken({role: 'master', email});
    res.json({...session, email});
  });

  app.post('/api/master/auth/change-password', requireMasterAuth, async (req: AuthenticatedRequest, res) => {
    if (getEnvMasterPasscode().length > 0) {
      res.status(400).json({
        error: 'Master passcode is managed by the MASTER_ADMIN_PASSCODE environment secret.',
      });
      return;
    }
    if (!db.masterAdmin) {
      res.status(400).json({error: 'Master admin account is not claimed yet.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const currentPasscode = typeof body?.currentPasscode === 'string' ? body.currentPasscode.trim() : '';
    const newPasscode = typeof body?.newPasscode === 'string' ? body.newPasscode.trim() : '';
    const newEmail =
      typeof body?.email === 'string' && body.email.trim()
        ? body.email.trim().toLowerCase()
        : db.masterAdmin.email;

    if (!verifyScryptPassword(currentPasscode, db.masterAdmin.salt, db.masterAdmin.hash)) {
      res.status(401).json({error: 'Current passcode is incorrect.'});
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      res.status(400).json({error: 'Please enter a valid administrator email.'});
      return;
    }
    if (newPasscode.length < 6 || newPasscode.length > 72) {
      res.status(400).json({error: 'New passcode must be between 6 and 72 characters.'});
      return;
    }

    const {salt, hash} = hashPasswordScrypt(newPasscode);
    db.masterAdmin = {
      email: newEmail,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    logActivity('settings_updated', `Master Admin updated credentials for ${newEmail}.`);
    await persistDb();
    broadcastMasterOverview();

    const session = signToken({role: 'master', email: newEmail});
    res.json({...session, email: newEmail});
  });

  app.get('/api/master/overview', requireMasterAuth, (_req, res) => {
    res.json(buildMasterOverviewPayload());
  });

  app.get('/api/master/stream', requireMasterAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    masterStreams.add(res);
    sendSse(res, 'overview_updated', buildMasterOverviewPayload());

    req.on('close', () => {
      masterStreams.delete(res);
    });
  });

  app.patch('/api/master/settings', requireMasterAuth, async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid settings payload.'});
      return;
    }

    const rawMax = body.maxRestaurants;
    if (rawMax === null) {
      db.maxRestaurants = null;
      logActivity('settings_updated', 'Master Admin set restaurant capacity to Unlimited.');
    } else {
      const cap = Number(rawMax);
      if (!Number.isInteger(cap) || cap < 1 || cap > 10000) {
        res.status(400).json({
          error: 'Restaurant capacity must be Unlimited or a whole number between 1 and 10,000.',
        });
        return;
      }
      if (cap < db.restaurants.length) {
        res.status(400).json({
          error: `Capacity (${cap}) cannot be lower than current restaurant count (${db.restaurants.length}).`,
        });
        return;
      }
      db.maxRestaurants = cap;
      logActivity('settings_updated', `Master Admin set restaurant capacity limit to ${cap}.`);
    }

    await persistDb();
    broadcastMasterOverview();
    res.json({
      settings: {maxRestaurants: db.maxRestaurants},
      overview: buildMasterOverviewPayload(),
    });
  });

  app.post('/api/master/restaurants', requireMasterAuth, async (req, res) => {
    if (db.maxRestaurants !== null && db.restaurants.length >= db.maxRestaurants) {
      res.status(409).json({
        error: `Restaurant capacity limit (${db.maxRestaurants}) reached. Increase capacity in Master Admin settings to add more restaurants.`,
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid restaurant payload.'});
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : name;
    const slug = slugify(rawSlug);
    const tagline = typeof body.tagline === 'string' ? body.tagline.trim() : '';
    const cuisine = typeof body.cuisine === 'string' ? body.cuisine.trim() : '';
    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const hours = typeof body.hours === 'string' ? body.hours.trim() : 'Daily 11:00 AM – 11:00 PM';
    const heroImageUrl = typeof body.heroImageUrl === 'string' ? body.heroImageUrl.trim() : '';
    const deliveryFee = body.deliveryFee !== undefined ? Number(body.deliveryFee) : 40;
    const freeDeliveryThreshold =
      body.freeDeliveryThreshold !== undefined ? Number(body.freeDeliveryThreshold) : 499;
    const active = typeof body.active === 'boolean' ? body.active : true;

    // Optional initial owner account
    const ownerName = typeof body.ownerName === 'string' ? body.ownerName.trim() : '';
    const ownerEmail = typeof body.ownerEmail === 'string' ? body.ownerEmail.trim().toLowerCase() : '';
    const ownerPassword = typeof body.ownerPassword === 'string' ? body.ownerPassword.trim() : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({error: 'Restaurant name must be between 2 and 80 characters.'});
      return;
    }
    if (!slug || slug.length < 2 || RESERVED_SLUGS.has(slug)) {
      res.status(400).json({error: 'Please enter a valid unique website slug (letters and numbers).'});
      return;
    }
    if (db.restaurants.some((r) => r.slug === slug)) {
      res.status(409).json({error: `The website URL "/r/${slug}" is already taken.`});
      return;
    }
    if (tagline.length < 4 || tagline.length > 200) {
      res.status(400).json({error: 'Tagline must be between 4 and 200 characters.'});
      return;
    }
    if (!cuisine || cuisine.length > 60) {
      res.status(400).json({error: 'Cuisine type is required.'});
      return;
    }
    const phone = normalizeIndianPhone(rawPhone);
    if (!phone) {
      res.status(400).json({
        error: 'Please enter a valid 10-digit Indian phone number with +91 (starting with 6–9).',
      });
      return;
    }
    if (!address || address.length < 5) {
      res.status(400).json({error: 'Restaurant address is required.'});
      return;
    }
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0 || deliveryFee > 2000) {
      res.status(400).json({error: 'Delivery fee must be between ₹0 and ₹2,000.'});
      return;
    }
    if (!Number.isFinite(freeDeliveryThreshold) || freeDeliveryThreshold < 0 || freeDeliveryThreshold > 20000) {
      res.status(400).json({error: 'Free delivery threshold must be between ₹0 and ₹20,000.'});
      return;
    }
    if (!isSafeImageUrl(heroImageUrl)) {
      res.status(400).json({error: 'Hero image URL is invalid.'});
      return;
    }

    if (ownerEmail || ownerPassword || ownerName) {
      if (ownerName.length < 2) {
        res.status(400).json({error: 'Owner name must be at least 2 characters.'});
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
        res.status(400).json({error: 'Please enter a valid owner email address.'});
        return;
      }
      if (db.owners.some((o) => o.email === ownerEmail)) {
        res.status(409).json({error: 'An owner account with that email already exists.'});
        return;
      }
      if (ownerPassword.length < 6 || ownerPassword.length > 72) {
        res.status(400).json({error: 'Owner password must be between 6 and 72 characters.'});
        return;
      }
    }

    const now = new Date().toISOString();
    const restaurant: RestaurantRecord = {
      id: `rest_${crypto.randomBytes(5).toString('hex')}`,
      slug,
      name,
      tagline,
      cuisine,
      phone,
      email: email || `${slug}@dineflow.example`,
      address,
      hours,
      heroImageUrl,
      deliveryFee: Math.round(deliveryFee * 100) / 100,
      freeDeliveryThreshold: Math.round(freeDeliveryThreshold * 100) / 100,
      active,
      createdAt: now,
      updatedAt: now,
    };

    db.restaurants.unshift(restaurant);
    // Create a clean default starter category so the owner can add dishes immediately
    db.categories.push({
      id: `cat_${crypto.randomBytes(4).toString('hex')}`,
      restaurantId: restaurant.id,
      name: 'Signature Dishes',
      sortOrder: 1,
    });

    logActivity(
      'restaurant_created',
      `Created restaurant "${restaurant.name}" at /r/${restaurant.slug}.`,
      restaurant,
    );

    if (ownerEmail && ownerPassword && ownerName) {
      const {salt, hash} = hashPasswordScrypt(ownerPassword);
      db.owners.unshift({
        id: `own_${crypto.randomBytes(5).toString('hex')}`,
        restaurantId: restaurant.id,
        name: ownerName,
        email: ownerEmail,
        salt,
        hash,
        active: true,
        createdAt: now,
      });
      logActivity(
        'owner_created',
        `Created owner account ${ownerEmail} for ${restaurant.name}.`,
        restaurant,
      );
    }

    await persistDb();
    broadcastMasterOverview();

    res.status(201).json({restaurant, overview: buildMasterOverviewPayload()});
  });

  app.patch('/api/master/restaurants/:id', requireMasterAuth, async (req, res) => {
    const restaurant = db.restaurants.find((r) => r.id === req.params.id.trim());
    if (!restaurant) {
      res.status(404).json({error: 'Restaurant not found.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid update payload.'});
      return;
    }

    const prevSlug = restaurant.slug;
    const prevActive = restaurant.active;

    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 80) {
        res.status(400).json({error: 'Restaurant name must be 2 to 80 characters.'});
        return;
      }
      restaurant.name = name;
    }
    if (body.slug !== undefined) {
      const nextSlug = slugify(typeof body.slug === 'string' ? body.slug : '');
      if (nextSlug.length < 2 || RESERVED_SLUGS.has(nextSlug)) {
        res.status(400).json({error: 'Invalid website slug.'});
        return;
      }
      if (db.restaurants.some((r) => r.slug === nextSlug && r.id !== restaurant.id)) {
        res.status(409).json({error: `Website slug "${nextSlug}" is already in use.`});
        return;
      }
      restaurant.slug = nextSlug;
    }
    if (body.tagline !== undefined) {
      const tagline = typeof body.tagline === 'string' ? body.tagline.trim() : '';
      if (tagline.length < 4 || tagline.length > 200) {
        res.status(400).json({error: 'Tagline must be 4 to 200 characters.'});
        return;
      }
      restaurant.tagline = tagline;
    }
    if (body.cuisine !== undefined) {
      const cuisine = typeof body.cuisine === 'string' ? body.cuisine.trim() : '';
      if (!cuisine || cuisine.length > 60) {
        res.status(400).json({error: 'Invalid cuisine field.'});
        return;
      }
      restaurant.cuisine = cuisine;
    }
    if (body.phone !== undefined) {
      const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const normalized = normalizeIndianPhone(rawPhone);
      if (!normalized) {
        res.status(400).json({
          error: 'Please enter a valid 10-digit Indian phone number with +91 (starting with 6–9).',
        });
        return;
      }
      restaurant.phone = normalized;
    }
    if (body.email !== undefined) {
      restaurant.email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : restaurant.email;
    }
    if (body.address !== undefined) {
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      if (address.length < 5) {
        res.status(400).json({error: 'Address must be at least 5 characters.'});
        return;
      }
      restaurant.address = address;
    }
    if (body.hours !== undefined) {
      const hours = typeof body.hours === 'string' ? body.hours.trim() : '';
      if (hours) restaurant.hours = hours;
    }
    if (body.heroImageUrl !== undefined) {
      const url = typeof body.heroImageUrl === 'string' ? body.heroImageUrl.trim() : '';
      if (!isSafeImageUrl(url)) {
        res.status(400).json({error: 'Invalid hero image URL.'});
        return;
      }
      restaurant.heroImageUrl = url;
    }
    if (body.deliveryFee !== undefined) {
      const fee = Number(body.deliveryFee);
      if (!Number.isFinite(fee) || fee < 0 || fee > 2000) {
        res.status(400).json({error: 'Delivery fee must be between ₹0 and ₹2,000.'});
        return;
      }
      restaurant.deliveryFee = Math.round(fee * 100) / 100;
    }
    if (body.freeDeliveryThreshold !== undefined) {
      const thresh = Number(body.freeDeliveryThreshold);
      if (!Number.isFinite(thresh) || thresh < 0 || thresh > 20000) {
        res.status(400).json({error: 'Free delivery threshold must be between ₹0 and ₹20,000.'});
        return;
      }
      restaurant.freeDeliveryThreshold = Math.round(thresh * 100) / 100;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        res.status(400).json({error: 'Active must be boolean.'});
        return;
      }
      restaurant.active = body.active;
    }

    restaurant.updatedAt = new Date().toISOString();

    if (prevActive !== restaurant.active) {
      logActivity(
        'restaurant_status',
        `${restaurant.name} was ${restaurant.active ? 'activated' : 'deactivated'} by Master Admin.`,
        restaurant,
      );
    } else {
      logActivity(
        'restaurant_updated',
        `Updated restaurant details for ${restaurant.name}.`,
        restaurant,
      );
    }

    await persistDb();
    broadcastPublicRestaurantUpdate(prevSlug);
    if (restaurant.slug !== prevSlug) broadcastPublicRestaurantUpdate(restaurant.slug);
    broadcastOwnerEvent(restaurant.id, 'restaurant_updated', {restaurant});
    broadcastMasterOverview();

    res.json({restaurant, overview: buildMasterOverviewPayload()});
  });

  app.post('/api/master/owners', requireMasterAuth, async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    const restaurantId = typeof body?.restaurantId === 'string' ? body.restaurantId.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    if (!restaurant) {
      res.status(404).json({error: 'Selected restaurant does not exist.'});
      return;
    }
    if (name.length < 2 || name.length > 80) {
      res.status(400).json({error: 'Owner name must be 2 to 80 characters.'});
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({error: 'Please enter a valid email address.'});
      return;
    }
    if (db.owners.some((o) => o.email === email)) {
      res.status(409).json({error: 'An owner account with this email already exists.'});
      return;
    }
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({error: 'Password must be between 6 and 72 characters.'});
      return;
    }

    const {salt, hash} = hashPasswordScrypt(password);
    const owner: OwnerAccountRecord = {
      id: `own_${crypto.randomBytes(5).toString('hex')}`,
      restaurantId: restaurant.id,
      name,
      email,
      salt,
      hash,
      active: true,
      createdAt: new Date().toISOString(),
    };

    db.owners.unshift(owner);
    logActivity('owner_created', `Created owner account ${email} for ${restaurant.name}.`, restaurant);
    await persistDb();
    broadcastMasterOverview();

    res.status(201).json({owner: stripOwnerSecrets(owner), overview: buildMasterOverviewPayload()});
  });

  app.patch('/api/master/owners/:id', requireMasterAuth, async (req, res) => {
    const owner = db.owners.find((o) => o.id === req.params.id.trim());
    if (!owner) {
      res.status(404).json({error: 'Owner account not found.'});
      return;
    }
    const restaurant = db.restaurants.find((r) => r.id === owner.restaurantId);
    const body = req.body as Record<string, unknown> | null;

    if (body?.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2) {
        res.status(400).json({error: 'Owner name must be at least 2 characters.'});
        return;
      }
      owner.name = name;
    }
    if (body?.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        res.status(400).json({error: 'Active must be boolean.'});
        return;
      }
      owner.active = body.active;
    }
    if (body?.password !== undefined && typeof body.password === 'string' && body.password.trim()) {
      const pw = body.password.trim();
      if (pw.length < 6 || pw.length > 72) {
        res.status(400).json({error: 'New password must be 6 to 72 characters.'});
        return;
      }
      const {salt, hash} = hashPasswordScrypt(pw);
      owner.salt = salt;
      owner.hash = hash;
    }

    logActivity(
      'owner_updated',
      `Updated owner account ${owner.email} (${owner.active ? 'Active' : 'Disabled'}).`,
      restaurant,
    );
    await persistDb();
    broadcastMasterOverview();

    res.json({owner: stripOwnerSecrets(owner), overview: buildMasterOverviewPayload()});
  });

  // =========================================================================
  // 3. RESTAURANT OWNER AUTH & STRICTLY ISOLATED DASHBOARD ROUTES
  // =========================================================================
  app.post('/api/owner/auth/login', (req, res) => {
    if (!checkRateLimit(`owner-login:${req.ip}`)) {
      res.status(429).json({error: 'Too many login attempts. Please wait 5 minutes.'});
      return;
    }
    const body = req.body as Record<string, unknown> | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (!email || !password) {
      res.status(400).json({error: 'Email and password are required.'});
      return;
    }

    const owner = db.owners.find((o) => o.email === email);
    if (!owner || !verifyScryptPassword(password, owner.salt, owner.hash)) {
      res.status(401).json({error: 'Invalid owner email or password.'});
      return;
    }
    if (!owner.active) {
      res.status(403).json({error: 'This owner account has been deactivated by the platform administrator.'});
      return;
    }

    const session = signToken({
      role: 'owner',
      email: owner.email,
      ownerId: owner.id,
      restaurantId: owner.restaurantId,
    });
    res.json({
      ...session,
      owner: stripOwnerSecrets(owner),
    });
  });

  function buildOwnerWorkspace(restaurantId: string, ownerId: string) {
    const restaurant = db.restaurants.find((r) => r.id === restaurantId) || null;
    const owner = db.owners.find((o) => o.id === ownerId);
    const categories = db.categories
      .filter((c) => c.restaurantId === restaurantId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const menuItems = db.menuItems.filter((m) => m.restaurantId === restaurantId);
    const orders = db.orders
      .filter((o) => o.restaurantId === restaurantId)
      .map(stripOrderToken);
    const summary = computeRestaurantSalesSummary(restaurantId);
    return {
      restaurant,
      owner: owner ? stripOwnerSecrets(owner) : null,
      categories,
      menuItems,
      orders,
      summary,
    };
  }

  app.get('/api/owner/workspace', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const ownerId = req.authContext!.ownerId!;
    res.json(buildOwnerWorkspace(restaurantId, ownerId));
  });

  app.get('/api/owner/orders/stream', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const ownerId = req.authContext!.ownerId!;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let listeners = ownerStreams.get(restaurantId);
    if (!listeners) {
      listeners = new Set<Response>();
      ownerStreams.set(restaurantId, listeners);
    }
    listeners.add(res);
    sendSse(res, 'workspace_snapshot', buildOwnerWorkspace(restaurantId, ownerId));

    req.on('close', () => {
      listeners?.delete(res);
      if (listeners && listeners.size === 0) {
        ownerStreams.delete(restaurantId);
      }
    });
  });

  // Owner Photo Upload (magic-byte verified, confined to data/uploads)
  app.post('/api/owner/upload', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown> | null;
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({error: 'Please upload a valid PNG, JPEG, or WebP photograph.'});
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 2.5 * 1024 * 1024) {
      res.status(400).json({error: 'Photograph must be smaller than 2.5 MB.'});
      return;
    }

    // Verify magic bytes
    let ext = '';
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      ext = 'png';
    } else if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      ext = 'jpg';
    } else if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      ext = 'webp';
    } else {
      res.status(400).json({error: 'Uploaded file signature does not match a valid image.'});
      return;
    }

    const fileName = `dish-${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid upload path.'});
      return;
    }

    await fs.promises.mkdir(UPLOADS_DIR, {recursive: true});
    await fs.promises.writeFile(targetPath, buffer);

    res.status(201).json({imageUrl: `/uploads/${fileName}`});
  });

  // Owner Category CRUD
  app.post('/api/owner/categories', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const body = req.body as Record<string, unknown> | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';

    if (name.length < 2 || name.length > 48) {
      res.status(400).json({error: 'Category name must be between 2 and 48 characters.'});
      return;
    }
    if (
      db.categories.some(
        (c) => c.restaurantId === restaurantId && c.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      res.status(409).json({error: `Category "${name}" already exists.`});
      return;
    }

    const existingCount = db.categories.filter((c) => c.restaurantId === restaurantId).length;
    const category: CategoryRecord = {
      id: `cat_${crypto.randomBytes(5).toString('hex')}`,
      restaurantId,
      name,
      sortOrder: existingCount + 1,
    };

    db.categories.push(category);
    if (restaurant) {
      logActivity('menu_updated', `Added category "${name}" at ${restaurant.name}.`, restaurant);
    }
    await persistDb();

    if (restaurant) broadcastPublicRestaurantUpdate(restaurant.slug);
    const categories = db.categories
      .filter((c) => c.restaurantId === restaurantId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    res.status(201).json({category, categories});
  });

  app.delete('/api/owner/categories/:id', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const catId = req.params.id.trim();

    const index = db.categories.findIndex(
      (c) => c.id === catId && c.restaurantId === restaurantId,
    );
    if (index === -1) {
      res.status(404).json({error: 'Category not found.'});
      return;
    }

    const inUse = db.menuItems.some(
      (m) => m.restaurantId === restaurantId && m.categoryId === catId,
    );
    if (inUse) {
      res.status(409).json({error: 'Move or delete dishes in this category before removing it.'});
      return;
    }

    db.categories.splice(index, 1);
    await persistDb();
    if (restaurant) broadcastPublicRestaurantUpdate(restaurant.slug);

    const categories = db.categories
      .filter((c) => c.restaurantId === restaurantId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    res.json({categories});
  });

  // Owner Menu CRUD (strictly isolated to req.authContext.restaurantId)
  app.post('/api/owner/menu', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const body = req.body as Record<string, unknown> | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const description = typeof body?.description === 'string' ? body.description.trim() : '';
    const categoryId = typeof body?.categoryId === 'string' ? body.categoryId.trim() : '';
    const price = Number(body?.price);
    const prepMinutes = body?.prepMinutes !== undefined ? Number(body.prepMinutes) : 15;
    const dietaryTag = typeof body?.dietaryTag === 'string' ? body.dietaryTag.trim().slice(0, 32) : '';
    const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const available = typeof body?.available === 'boolean' ? body.available : true;

    const category = db.categories.find(
      (c) => c.id === categoryId && c.restaurantId === restaurantId,
    );
    if (!category) {
      res.status(400).json({error: 'Please choose a valid food category for your restaurant.'});
      return;
    }
    if (name.length < 2 || name.length > 80) {
      res.status(400).json({error: 'Dish name must be 2 to 80 characters.'});
      return;
    }
    if (description.length < 6 || description.length > 260) {
      res.status(400).json({error: 'Description must be 6 to 260 characters.'});
      return;
    }
    if (!Number.isFinite(price) || price < 1 || price > 50000) {
      res.status(400).json({error: 'Price must be between ₹1 and ₹50,000.'});
      return;
    }
    if (!Number.isFinite(prepMinutes) || prepMinutes < 1 || prepMinutes > 120) {
      res.status(400).json({error: 'Prep time must be between 1 and 120 minutes.'});
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({error: 'Image URL is invalid.'});
      return;
    }

    const item: MenuItemRecord = {
      id: `item_${crypto.randomBytes(5).toString('hex')}`,
      restaurantId,
      categoryId: category.id,
      categoryName: category.name,
      name,
      description,
      price: Math.round(price * 100) / 100,
      imageUrl,
      available,
      prepMinutes: Math.round(prepMinutes),
      dietaryTag: dietaryTag || undefined,
    };

    db.menuItems.push(item);
    if (restaurant) {
      logActivity('menu_updated', `Added dish "${item.name}" at ${restaurant.name}.`, restaurant);
    }
    await persistDb();
    if (restaurant) broadcastPublicRestaurantUpdate(restaurant.slug);
    broadcastMasterOverview();

    const menuItems = db.menuItems.filter((m) => m.restaurantId === restaurantId);
    res.status(201).json({item, menuItems});
  });

  app.patch('/api/owner/menu/:id', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const item = db.menuItems.find(
      (m) => m.id === req.params.id.trim() && m.restaurantId === restaurantId,
    );
    if (!item) {
      res.status(404).json({error: 'Menu dish not found in your restaurant.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (body?.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 80) {
        res.status(400).json({error: 'Dish name must be 2 to 80 characters.'});
        return;
      }
      item.name = name;
    }
    if (body?.description !== undefined) {
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (description.length < 6 || description.length > 260) {
        res.status(400).json({error: 'Description must be 6 to 260 characters.'});
        return;
      }
      item.description = description;
    }
    if (body?.categoryId !== undefined) {
      const catId = typeof body.categoryId === 'string' ? body.categoryId.trim() : '';
      const category = db.categories.find(
        (c) => c.id === catId && c.restaurantId === restaurantId,
      );
      if (!category) {
        res.status(400).json({error: 'Selected category does not belong to your restaurant.'});
        return;
      }
      item.categoryId = category.id;
      item.categoryName = category.name;
    }
    if (body?.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 1 || price > 50000) {
        res.status(400).json({error: 'Price must be between ₹1 and ₹50,000.'});
        return;
      }
      item.price = Math.round(price * 100) / 100;
    }
    if (body?.prepMinutes !== undefined) {
      const prep = Number(body.prepMinutes);
      if (!Number.isFinite(prep) || prep < 1 || prep > 120) {
        res.status(400).json({error: 'Prep time must be 1 to 120 minutes.'});
        return;
      }
      item.prepMinutes = Math.round(prep);
    }
    if (body?.available !== undefined) {
      if (typeof body.available !== 'boolean') {
        res.status(400).json({error: 'Available must be boolean.'});
        return;
      }
      item.available = body.available;
    }
    if (body?.dietaryTag !== undefined) {
      const tag = typeof body.dietaryTag === 'string' ? body.dietaryTag.trim().slice(0, 32) : '';
      item.dietaryTag = tag || undefined;
    }
    if (body?.imageUrl !== undefined) {
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
      if (!isSafeImageUrl(imageUrl)) {
        res.status(400).json({error: 'Invalid image URL.'});
        return;
      }
      item.imageUrl = imageUrl;
    }

    if (restaurant) {
      logActivity('menu_updated', `Updated dish "${item.name}" at ${restaurant.name}.`, restaurant);
    }
    await persistDb();
    if (restaurant) broadcastPublicRestaurantUpdate(restaurant.slug);

    const menuItems = db.menuItems.filter((m) => m.restaurantId === restaurantId);
    res.json({item, menuItems});
  });

  app.delete('/api/owner/menu/:id', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const index = db.menuItems.findIndex(
      (m) => m.id === req.params.id.trim() && m.restaurantId === restaurantId,
    );
    if (index === -1) {
      res.status(404).json({error: 'Menu dish not found in your restaurant.'});
      return;
    }

    const [removed] = db.menuItems.splice(index, 1);
    if (restaurant) {
      logActivity('menu_updated', `Deleted dish "${removed.name}" at ${restaurant.name}.`, restaurant);
    }
    await persistDb();
    if (restaurant) broadcastPublicRestaurantUpdate(restaurant.slug);
    broadcastMasterOverview();

    const menuItems = db.menuItems.filter((m) => m.restaurantId === restaurantId);
    res.json({removedId: removed.id, menuItems});
  });

  // Owner Order Status Management (strictly isolated to req.authContext.restaurantId)
  app.patch('/api/owner/orders/:orderId/status', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const restaurantId = req.authContext!.restaurantId!;
    const restaurant = db.restaurants.find((r) => r.id === restaurantId);
    const orderId = req.params.orderId.trim().toUpperCase();
    const order = db.orders.find(
      (o) => o.id === orderId && o.restaurantId === restaurantId,
    );
    if (!order) {
      res.status(404).json({error: 'Order not found in your restaurant.'});
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const status = typeof body?.status === 'string' ? body.status.trim() : '';
    if (!VALID_STATUSES.includes(status as OrderStatus)) {
      res.status(400).json({error: 'Invalid order status.'});
      return;
    }

    order.status = status as OrderStatus;
    order.updatedAt = new Date().toISOString();

    if (restaurant) {
      logActivity(
        'order_status',
        `Order ${order.id} marked "${order.status}" at ${restaurant.name}.`,
        restaurant,
      );
    }
    await persistDb();

    const safeOrder = stripOrderToken(order);
    const summary = computeRestaurantSalesSummary(restaurantId);
    broadcastOwnerEvent(restaurantId, 'order_updated', {order: safeOrder, summary});
    broadcastOrderTracker(order);
    broadcastMasterOverview();

    res.json({order: safeOrder, summary});
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'API route not found.'});
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`DineFlow SaaS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DineFlow server:', err);
  process.exit(1);
});
