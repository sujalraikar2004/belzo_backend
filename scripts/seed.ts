/**
 * BiteGo Comprehensive Database Seeder
 * Populates realistic Indian restaurant, menu, user, coupon, and order data.
 */
import bcrypt from 'bcryptjs';
import {
  AdminRole,
  AssignmentStatus,
  DeliveryPartnerStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RestaurantStatus,
  SupportTicketStatus,
  TicketPriority,
  UserRole,
  VerificationStatus,
} from '../src/types/index.js';
import { db } from '../src/repositories/dataStore.js';

export async function seedDatabase(): Promise<void> {
  if (db.users.size > 0 && db.restaurants.size > 0) {
    console.log('[Seeder] Database already populated.');
    return;
  }

  console.log('[Seeder] Starting data population for BiteGo Ecosystem...');

  const defaultPasswordHash = await bcrypt.hash('BiteGo@123', 10);
  const now = new Date().toISOString();

  // 1. Seed Categories
  const categoriesData = [
    { id: 'cat_biryani', name: 'Biryani & Kebabs', slug: 'biryani-kebabs', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80', sortOrder: 1 },
    { id: 'cat_north_indian', name: 'North Indian & Curries', slug: 'north-indian', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=500&auto=format&fit=crop&q=80', sortOrder: 2 },
    { id: 'cat_south_indian', name: 'South Indian & Tiffin', slug: 'south-indian', image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500&auto=format&fit=crop&q=80', sortOrder: 3 },
    { id: 'cat_burgers', name: 'Burgers & Fries', slug: 'burgers-fries', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80', sortOrder: 4 },
    { id: 'cat_pizzas', name: 'Gourmet Pizzas', slug: 'pizzas', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=500&auto=format&fit=crop&q=80', sortOrder: 5 },
    { id: 'cat_healthy', name: 'Salads & Healthy Bowls', slug: 'healthy-bowls', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=500&auto=format&fit=crop&q=80', sortOrder: 6 },
  ];

  for (const cat of categoriesData) {
    db.categories.set(cat.id, {
      _id: cat.id,
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: `Delicious ${cat.name} freshly prepared`,
      image: cat.image,
      status: 'ACTIVE',
      sortOrder: cat.sortOrder,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 2. Seed Users
  // Admins
  const superAdmin = {
    _id: 'usr_admin_super',
    id: 'usr_admin_super',
    name: 'Aarav Sharma (Super Admin)',
    email: 'admin@bitego.com',
    phone: '+919876543210',
    passwordHash: defaultPasswordHash,
    role: UserRole.ADMIN,
    adminRole: AdminRole.SUPER_ADMIN,
    isEmailVerified: true,
    isPhoneVerified: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  db.users.set(superAdmin.id, superAdmin);

  const opsAdmin = {
    _id: 'usr_admin_ops',
    id: 'usr_admin_ops',
    name: 'Priya Verma (Ops Admin)',
    email: 'ops@bitego.com',
    phone: '+919876543211',
    passwordHash: defaultPasswordHash,
    role: UserRole.ADMIN,
    adminRole: AdminRole.OPERATIONS_ADMIN,
    isEmailVerified: true,
    isPhoneVerified: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  db.users.set(opsAdmin.id, opsAdmin);

  // Restaurant Owners
  const owners = [
    { id: 'usr_owner_spice', name: 'Vikram Malhotra', email: 'spicegarden@bitego.com', phone: '+919876543220', restId: 'rest_spice_garden' },
    { id: 'usr_owner_tandoori', name: 'Harpreet Singh', email: 'tandoori@bitego.com', phone: '+919876543221', restId: 'rest_tandoori_house' },
    { id: 'usr_owner_burger', name: 'Rohan Mehra', email: 'burgerlab@bitego.com', phone: '+919876543222', restId: 'rest_burger_lab' },
    { id: 'usr_owner_dosa', name: 'Subramanian Iyer', email: 'dosajunction@bitego.com', phone: '+919876543223', restId: 'rest_dosa_junction' },
    { id: 'usr_owner_bowl', name: 'Ananya Rao', email: 'greenbowl@bitego.com', phone: '+919876543224', restId: 'rest_green_bowl' },
    { id: 'usr_owner_pizza', name: 'Marco Fernandez', email: 'pizzastreet@bitego.com', phone: '+919876543225', restId: 'rest_pizza_street' },
  ];

  for (const o of owners) {
    db.users.set(o.id, {
      _id: o.id,
      id: o.id,
      name: o.name,
      email: o.email,
      phone: o.phone,
      passwordHash: defaultPasswordHash,
      role: UserRole.RESTAURANT_OWNER,
      isEmailVerified: true,
      isPhoneVerified: true,
      isActive: true,
      restaurantId: o.restId,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Delivery Partners
  const deliveryBoys = [
    { id: 'usr_dp_rajesh', partnerId: 'dp_rajesh', name: 'Rajesh Kumar', email: 'rajesh.dp@bitego.com', phone: '+919876543230', coords: [77.5946, 12.9716] as [number, number] }, // Bengaluru Koramangala
    { id: 'usr_dp_amit', partnerId: 'dp_amit', name: 'Amit Patil', email: 'amit.dp@bitego.com', phone: '+919876543231', coords: [77.6096, 12.9784] as [number, number] }, // Bengaluru Indiranagar
    { id: 'usr_dp_suresh', partnerId: 'dp_suresh', name: 'Suresh Gowda', email: 'suresh.dp@bitego.com', phone: '+919876543232', coords: [77.6256, 12.9352] as [number, number] }, // HSR Layout
  ];

  for (const d of deliveryBoys) {
    db.users.set(d.id, {
      _id: d.id,
      id: d.id,
      name: d.name,
      email: d.email,
      phone: d.phone,
      passwordHash: defaultPasswordHash,
      role: UserRole.DELIVERY_PARTNER,
      deliveryPartnerId: d.partnerId,
      isEmailVerified: true,
      isPhoneVerified: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    db.deliveryPartners.set(d.partnerId, {
      _id: d.partnerId,
      id: d.partnerId,
      userId: d.id,
      name: d.name,
      phone: d.phone,
      email: d.email,
      vehicle: {
        type: 'BIKE',
        model: 'Hero Splendor Plus',
        registrationNumber: 'KA-01-EQ-9874',
      },
      verificationStatus: VerificationStatus.VERIFIED,
      onboardingCompleted: true,
      onlineStatus: DeliveryPartnerStatus.ONLINE,
      currentLocation: {
        type: 'Point',
        coordinates: d.coords,
        heading: 90,
        speed: 25,
        updatedAt: now,
      },
      rating: 4.8,
      completedDeliveries: 142,
      acceptanceRate: 96,
      cancellationRate: 1,
      totalEarnings: 8450,
      currentBalance: 1250,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Customers
  const customer1 = {
    _id: 'usr_cust_om',
    id: 'usr_cust_om',
    name: 'Om Salunke',
    email: 'customer@bitego.com',
    phone: '+919876543240',
    passwordHash: defaultPasswordHash,
    role: UserRole.CUSTOMER,
    isEmailVerified: true,
    isPhoneVerified: true,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  db.users.set(customer1.id, customer1);

  // 3. Seed Restaurants
  const restaurantsData = [
    {
      id: 'rest_spice_garden',
      name: 'Spice Garden',
      slug: 'spice-garden-bengaluru',
      description: 'Authentic Hyderabadi Dum Biryanis, rich gravies and smoky charcoal kebabs.',
      ownerId: 'usr_owner_spice',
      phone: '+918025551234',
      email: 'spicegarden@bitego.com',
      logo: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1552611052-33e04de081de?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['Biryani', 'Mughlai', 'North Indian'],
      categoryIds: ['cat_biryani', 'cat_north_indian'],
      address: { street: '80 Feet Road, 4th Block, Koramangala', city: 'Bengaluru', state: 'Karnataka', postalCode: '560034' },
      location: { type: 'Point' as const, coordinates: [77.6208, 12.9344] as [number, number] },
      rating: 4.7,
      reviewCount: 384,
    },
    {
      id: 'rest_tandoori_house',
      name: 'Tandoori House',
      slug: 'tandoori-house-mumbai',
      description: 'Iconic Amritsari kulchas, butter chicken, and sizzler platters.',
      ownerId: 'usr_owner_tandoori',
      phone: '+912226554321',
      email: 'tandoori@bitego.com',
      logo: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['North Indian', 'Tandoori', 'Punjabi'],
      categoryIds: ['cat_north_indian'],
      address: { street: 'Linking Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050' },
      location: { type: 'Point' as const, coordinates: [72.8347, 19.0607] as [number, number] },
      rating: 4.5,
      reviewCount: 215,
    },
    {
      id: 'rest_burger_lab',
      name: 'The Burger Lab',
      slug: 'the-burger-lab-bengaluru',
      description: 'Gourmet smashed patties, loaded brioche buns, and hand-cut truffle fries.',
      ownerId: 'usr_owner_burger',
      phone: '+918041238999',
      email: 'burgerlab@bitego.com',
      logo: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['Burgers', 'American', 'Fast Food'],
      categoryIds: ['cat_burgers'],
      address: { street: '100 Feet Rd, Indiranagar', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038' },
      location: { type: 'Point' as const, coordinates: [77.6406, 12.9719] as [number, number] },
      rating: 4.6,
      reviewCount: 512,
    },
    {
      id: 'rest_dosa_junction',
      name: 'Dosa Junction',
      slug: 'dosa-junction-bengaluru',
      description: 'Crispy ghee podi dosas, filter coffee, and steamed idlis with 3 chutneys.',
      ownerId: 'usr_owner_dosa',
      phone: '+918026781299',
      email: 'dosajunction@bitego.com',
      logo: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['South Indian', 'Breakfast', 'Pure Veg'],
      categoryIds: ['cat_south_indian'],
      address: { street: '9th Main, Jayanagar 4th Block', city: 'Bengaluru', state: 'Karnataka', postalCode: '560011' },
      location: { type: 'Point' as const, coordinates: [77.5833, 12.9299] as [number, number] },
      rating: 4.8,
      reviewCount: 670,
    },
    {
      id: 'rest_green_bowl',
      name: 'Green Bowl',
      slug: 'green-bowl-pune',
      description: 'Superfood quinoa bowls, detox smoothies, fresh keto salads, and cold pressed juices.',
      ownerId: 'usr_owner_bowl',
      phone: '+912067894567',
      email: 'greenbowl@bitego.com',
      logo: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['Healthy', 'Salads', 'Keto'],
      categoryIds: ['cat_healthy'],
      address: { street: 'Koregaon Park, Lane 7', city: 'Pune', state: 'Maharashtra', postalCode: '411001' },
      location: { type: 'Point' as const, coordinates: [73.8967, 18.5362] as [number, number] },
      rating: 4.4,
      reviewCount: 140,
    },
    {
      id: 'rest_pizza_street',
      name: 'Pizza Street',
      slug: 'pizza-street-bengaluru',
      description: 'Wood-fired sourdough Neapolitan pizzas crafted with San Marzano tomatoes.',
      ownerId: 'usr_owner_pizza',
      phone: '+918045678901',
      email: 'pizzastreet@bitego.com',
      logo: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=200&auto=format&fit=crop&q=80',
      coverImage: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=1000&auto=format&fit=crop&q=80',
      cuisine: ['Italian', 'Pizza', 'Pasta'],
      categoryIds: ['cat_pizzas'],
      address: { street: '12th Main, HAL 2nd Stage, Indiranagar', city: 'Bengaluru', state: 'Karnataka', postalCode: '560008' },
      location: { type: 'Point' as const, coordinates: [77.639, 12.9698] as [number, number] },
      rating: 4.7,
      reviewCount: 420,
    },
  ];

  for (const r of restaurantsData) {
    db.restaurants.set(r.id, {
      _id: r.id,
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      ownerId: r.ownerId,
      phone: r.phone,
      email: r.email,
      logo: r.logo,
      coverImage: r.coverImage,
      cuisine: r.cuisine,
      categoryIds: r.categoryIds,
      address: r.address,
      location: r.location,
      operatingHours: { open: '10:00', close: '23:30', daysOpen: [0, 1, 2, 3, 4, 5, 6] },
      isAvailable: true,
      status: RestaurantStatus.ACTIVE,
      verificationStatus: VerificationStatus.VERIFIED,
      rating: r.rating,
      reviewCount: r.reviewCount,
      commissionPercent: 15,
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 4. Seed Menu Items
  const menuItemsData = [
    // Spice Garden items
    {
      id: 'menu_biryani_chicken',
      restaurantId: 'rest_spice_garden',
      categoryId: 'cat_biryani',
      name: 'Hyderabadi Chicken Dum Biryani',
      description: 'Slow-cooked aromatic basmati rice layered with marinated tender chicken and fragrant saffron spices.',
      price: 320,
      discountPrice: 289,
      isVegetarian: false,
      images: ['https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 25,
      modifiers: [
        {
          name: 'Portion Size',
          options: [
            { name: 'Regular (Serves 1)', price: 0 },
            { name: 'Jumbo (Serves 2)', price: 180 },
          ],
        },
        {
          name: 'Accompaniment',
          options: [
            { name: 'Extra Salan', price: 20 },
            { name: 'Cucumber Raita', price: 30 },
          ],
        },
      ],
    },
    {
      id: 'menu_biryani_paneer',
      restaurantId: 'rest_spice_garden',
      categoryId: 'cat_biryani',
      name: 'Paneer Tikka Biryani',
      description: 'Tandoor-charred cottage cheese cubes cooked in dum rice with mint and brown onions.',
      price: 260,
      isVegetarian: true,
      images: ['https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 20,
    },
    {
      id: 'menu_kebab_galouti',
      restaurantId: 'rest_spice_garden',
      categoryId: 'cat_biryani',
      name: 'Awadhi Mutton Galouti Kebab',
      description: 'Melt-in-mouth minced lamb patties infused with 32 royal spices and served with ulte tawa ka paratha.',
      price: 380,
      isVegetarian: false,
      images: ['https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 20,
    },
    // The Burger Lab items
    {
      id: 'menu_burger_truffle',
      restaurantId: 'rest_burger_lab',
      categoryId: 'cat_burgers',
      name: 'Truffle Mushroom Smash Burger',
      description: 'Double tender beef/chicken smashed patty, truffle aioli, Swiss cheese, and sauteed portobello mushrooms.',
      price: 349,
      discountPrice: 319,
      isVegetarian: false,
      images: ['https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 15,
      modifiers: [
        {
          name: 'Patty Type',
          options: [
            { name: 'Crispy Fried Chicken', price: 0 },
            { name: 'Buff Smashed Patty', price: 40 },
          ],
        },
        {
          name: 'Cheese',
          options: [
            { name: 'Extra Cheddar', price: 35 },
            { name: 'Jalapeno Popper', price: 50 },
          ],
        },
      ],
    },
    {
      id: 'menu_burger_crispy_veg',
      restaurantId: 'rest_burger_lab',
      categoryId: 'cat_burgers',
      name: 'Fiery Jalapeno Crunch Burger',
      description: 'Crispy spiced vegetable patty topped with chipotle sauce, pickled jalapenos, and melted cheese.',
      price: 219,
      isVegetarian: true,
      images: ['https://images.unsplash.com/photo-1550547660-d9450f859349?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 15,
    },
    // Dosa Junction items
    {
      id: 'menu_dosa_ghee_roast',
      restaurantId: 'rest_dosa_junction',
      categoryId: 'cat_south_indian',
      name: 'Mysore Ghee Masala Dosa',
      description: 'Golden crisp crepe roasted with pure desi ghee, smeared with spicy garlic red chutney and stuffed with spiced potato masala.',
      price: 130,
      discountPrice: 110,
      isVegetarian: true,
      images: ['https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 10,
    },
    {
      id: 'menu_dosa_idli_vada',
      restaurantId: 'rest_dosa_junction',
      categoryId: 'cat_south_indian',
      name: 'Steamed Idli & Crispy Medu Vada Combo',
      description: '2 fluffy button idlis and 1 crunchy medu vada served with hot piping sambar and fresh coconut chutney.',
      price: 90,
      isVegetarian: true,
      images: ['https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 8,
    },
    // Pizza Street items
    {
      id: 'menu_pizza_burrata',
      restaurantId: 'rest_pizza_street',
      categoryId: 'cat_pizzas',
      name: 'Burrata & Basil Margherita Pizza',
      description: 'Hand-stretched sourdough crust, San Marzano tomato sauce, fresh creamy burrata, and garden basil.',
      price: 499,
      discountPrice: 449,
      isVegetarian: true,
      images: ['https://images.unsplash.com/photo-1513104890138-7c749659a591?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 20,
    },
    {
      id: 'menu_pizza_pepperoni',
      restaurantId: 'rest_pizza_street',
      categoryId: 'cat_pizzas',
      name: 'Smoked Pepperoni & Hot Honey Pizza',
      description: 'Crispy cup-and-char pork/chicken pepperoni slices with house hot honey drizzle and mozzarella.',
      price: 549,
      isVegetarian: false,
      images: ['https://images.unsplash.com/photo-1628840042765-356cda07504e?w=500&auto=format&fit=crop&q=80'],
      preparationTimeMinutes: 20,
    },
  ];

  for (const item of menuItemsData) {
    db.menuItems.set(item.id, {
      _id: item.id,
      id: item.id,
      restaurantId: item.restaurantId,
      categoryId: item.categoryId,
      name: item.name,
      slug: item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: item.description,
      images: item.images,
      price: item.price,
      discountPrice: item.discountPrice,
      taxPercent: 5,
      preparationTimeMinutes: item.preparationTimeMinutes,
      isVegetarian: item.isVegetarian,
      spiceLevel: 'MEDIUM',
      isAvailable: true,
      isActive: true,
      rating: 4.8,
      orderCount: 85,
      modifiers: item.modifiers,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 5. Seed Coupons
  const couponsData = [
    {
      id: 'cpn_belzo50',
      code: 'BELZO50',
      type: 'PERCENTAGE' as const,
      value: 50,
      maxDiscount: 100,
      minimumOrder: 199,
      usageLimit: 5000,
      usedCount: 210,
      perUserLimit: 2,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
    {
      id: 'cpn_belzowelcome',
      code: 'BELZOWELCOME',
      type: 'FLAT' as const,
      value: 100,
      minimumOrder: 299,
      usageLimit: 2000,
      usedCount: 145,
      perUserLimit: 1,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
    {
      id: 'cpn_belzofeast',
      code: 'BELZOFEAST',
      type: 'PERCENTAGE' as const,
      value: 20,
      maxDiscount: 150,
      minimumOrder: 499,
      usageLimit: 10000,
      usedCount: 512,
      perUserLimit: 5,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
    {
      id: 'cpn_bitego50',
      code: 'BITEGO50',
      type: 'PERCENTAGE' as const,
      value: 50,
      maxDiscount: 100,
      minimumOrder: 199,
      usageLimit: 5000,
      usedCount: 210,
      perUserLimit: 2,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
    {
      id: 'cpn_welcome100',
      code: 'WELCOME100',
      type: 'FLAT' as const,
      value: 100,
      minimumOrder: 299,
      usageLimit: 2000,
      usedCount: 145,
      perUserLimit: 1,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
    {
      id: 'cpn_feast20',
      code: 'FEAST20',
      type: 'PERCENTAGE' as const,
      value: 20,
      maxDiscount: 150,
      minimumOrder: 499,
      usageLimit: 10000,
      usedCount: 512,
      perUserLimit: 5,
      startDate: '2026-01-01T00:00:00Z',
      endDate: '2026-12-31T23:59:59Z',
      isActive: true,
    },
  ];

  for (const c of couponsData) {
    db.coupons.set(c.id, {
      _id: c.id,
      ...c,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 6. Seed Sample Active & Completed Orders
  const sampleOrder1 = {
    _id: 'ord_sample_active_1',
    id: 'ord_sample_active_1',
    orderNumber: 'BG-26-10492',
    customerId: 'usr_cust_om',
    customerName: 'Om Salunke',
    customerPhone: '+919876543240',
    restaurantId: 'rest_spice_garden',
    restaurantName: 'Spice Garden',
    restaurantPhone: '+918025551234',
    deliveryPartnerId: 'dp_rajesh',
    deliveryPartnerName: 'Rajesh Kumar',
    deliveryPartnerPhone: '+919876543230',
    items: [
      {
        menuItemId: 'menu_biryani_chicken',
        name: 'Hyderabadi Chicken Dum Biryani',
        price: 289,
        quantity: 2,
        modifiers: [{ name: 'Accompaniment', option: 'Cucumber Raita', price: 30 }],
        subtotal: 638,
        isVegetarian: false,
      },
    ],
    pricing: {
      itemsSubtotal: 578,
      modifierTotal: 60,
      discount: 0,
      couponDiscount: 100,
      tax: 26.9,
      deliveryFee: 42,
      platformFee: 10,
      restaurantCharges: 5,
      total: 622,
      currency: 'INR',
    },
    deliveryAddress: {
      street: '14th Cross, 5th Block, Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560095',
      location: { type: 'Point' as const, coordinates: [77.6256, 12.9352] as [number, number] },
    },
    pickupLocation: {
      type: 'Point' as const,
      coordinates: [77.6208, 12.9344] as [number, number],
    },
    status: OrderStatus.OUT_FOR_DELIVERY,
    paymentStatus: PaymentStatus.CAPTURED,
    paymentMethod: PaymentMethod.RAZORPAY,
    paymentId: 'pay_sample_rzp_9841',
    razorpayOrderId: 'order_sample_rzp_9841',
    couponId: 'cpn_bitego50',
    deliveryOtp: '482910',
    deliveryAttempts: 0,
    timeline: [
      { status: OrderStatus.CREATED, timestamp: new Date(Date.now() - 25 * 60000).toISOString(), actorRole: UserRole.CUSTOMER, actorId: 'usr_cust_om', reason: 'Placed order' },
      { status: OrderStatus.PAYMENT_CONFIRMED, timestamp: new Date(Date.now() - 24 * 60000).toISOString(), actorRole: UserRole.CUSTOMER, actorId: 'usr_cust_om', reason: 'Razorpay captured' },
      { status: OrderStatus.RESTAURANT_ACCEPTED, timestamp: new Date(Date.now() - 22 * 60000).toISOString(), actorRole: UserRole.RESTAURANT_OWNER, actorId: 'usr_owner_spice', reason: 'Accepted by kitchen' },
      { status: OrderStatus.PREPARING, timestamp: new Date(Date.now() - 20 * 60000).toISOString(), actorRole: UserRole.RESTAURANT_OWNER, actorId: 'usr_owner_spice', reason: 'Cooking underway' },
      { status: OrderStatus.READY_FOR_PICKUP, timestamp: new Date(Date.now() - 8 * 60000).toISOString(), actorRole: UserRole.RESTAURANT_OWNER, actorId: 'usr_owner_spice', reason: 'Packed in bag' },
      { status: OrderStatus.PARTNER_ACCEPTED, timestamp: new Date(Date.now() - 7 * 60000).toISOString(), actorRole: UserRole.DELIVERY_PARTNER, actorId: 'dp_rajesh', reason: 'Partner accepted offer' },
      { status: OrderStatus.ORDER_PICKED_UP, timestamp: new Date(Date.now() - 4 * 60000).toISOString(), actorRole: UserRole.DELIVERY_PARTNER, actorId: 'dp_rajesh', reason: 'Picked up from restaurant' },
      { status: OrderStatus.OUT_FOR_DELIVERY, timestamp: new Date(Date.now() - 3 * 60000).toISOString(), actorRole: UserRole.DELIVERY_PARTNER, actorId: 'dp_rajesh', reason: 'Heading to customer' },
    ],
    distanceKm: 2.4,
    durationMinutes: 14,
    createdAt: new Date(Date.now() - 25 * 60000).toISOString(),
    updatedAt: new Date(Date.now() - 3 * 60000).toISOString(),
  };

  db.orders.set(sampleOrder1.id, sampleOrder1);

  // 7. Seed Support Tickets
  const sampleTicket = {
    _id: 'tick_sample_1',
    id: 'tick_sample_1',
    ticketNumber: 'TICK-49182',
    createdBy: 'usr_cust_om',
    creatorName: 'Om Salunke',
    userType: UserRole.CUSTOMER,
    orderId: 'ord_sample_active_1',
    category: 'Delivery ETA',
    priority: TicketPriority.MEDIUM,
    subject: 'Requesting fast delivery for lunch meeting',
    status: SupportTicketStatus.OPEN,
    messages: [
      {
        id: 'msg_1',
        senderId: 'usr_cust_om',
        senderRole: UserRole.CUSTOMER,
        senderName: 'Om Salunke',
        text: 'Hi BiteGo team, could you please ensure the delivery partner calls before ringing the bell?',
        createdAt: new Date(Date.now() - 15 * 60000).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 15 * 60000).toISOString(),
    updatedAt: new Date(Date.now() - 15 * 60000).toISOString(),
  };
  db.supportTickets.set(sampleTicket.id, sampleTicket);

  // 8. Seed Order Chat Messages (Customer <-> Delivery Partner <-> Admin)
  const chatMessages = [
    {
      id: 'chat_msg_1',
      orderId: 'ord_sample_active_1',
      senderId: 'usr_cust_om',
      senderRole: UserRole.CUSTOMER,
      senderName: 'Om Salunke',
      messageText: 'Hi Rajesh, please ring the doorbell twice when you reach the gate.',
      createdAt: new Date(Date.now() - 10 * 60000).toISOString(),
    },
    {
      id: 'chat_msg_2',
      orderId: 'ord_sample_active_1',
      senderId: 'usr_dp_rajesh',
      senderRole: UserRole.DELIVERY_PARTNER,
      senderName: 'Rajesh Kumar',
      messageText: 'Sure Om! Food is picked up and safely packed. Navigating with Google Maps, ETA is 8 minutes.',
      createdAt: new Date(Date.now() - 7 * 60000).toISOString(),
    },
    {
      id: 'chat_msg_3',
      orderId: 'ord_sample_active_1',
      senderId: 'usr_admin_super',
      senderRole: UserRole.ADMIN,
      senderName: 'Aarav (Belzo Ops)',
      messageText: '[Belzo System]: Live tracking is active. Weather conditions are clear.',
      createdAt: new Date(Date.now() - 5 * 60000).toISOString(),
    },
  ];

  for (const msg of chatMessages) {
    db.chatMessages.set(msg.id, {
      _id: msg.id,
      id: msg.id,
      orderId: msg.orderId,
      senderId: msg.senderId,
      senderRole: msg.senderRole,
      senderName: msg.senderName,
      messageText: msg.messageText,
      isFlagged: false,
      isDeleted: false,
      readBy: [msg.senderId],
      createdAt: msg.createdAt,
    });
  }

  console.log('[Seeder] Database population complete!');
  console.log(`[Seeder] Seeded ${db.restaurants.size} restaurants, ${db.menuItems.size} menu items, ${db.users.size} users, ${db.coupons.size} coupons, and active test orders.`);
}

// Auto-run if executed as standalone script
if (process.argv[1]?.includes('seed.ts')) {
  seedDatabase().then(() => {
    console.log('[Seeder] Standalone seed executed successfully.');
    process.exit(0);
  });
}
