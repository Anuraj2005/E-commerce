const path = require('path');
const dns = require('dns');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Ignore if custom DNS servers cannot be set
}

const { categoriesSeed, productsSeed, instagramPostsSeed } = require('./seedData');

function hasValidMongoUri(uri) {
  if (!uri || typeof uri !== 'string') return false;
  if (
    uri.includes('<username>') ||
    uri.includes('<password>') ||
    uri.includes('<admin>') ||
    uri.includes('<your_user>') ||
    uri.includes('<your_password>')
  ) {
    return false;
  }
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, default: '', trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['customer', 'staff', 'admin'], default: 'customer', index: true },
    savedAddress: {
      addressLine: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    description: { type: String, default: '' },
    highlightCoverImage: {
      url: { type: String, required: true },
      public_id: { type: String, required: true },
    },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const imageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    public_id: { type: String, required: true },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    description: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, default: null },
    stock: { type: Number, required: true, default: 0, min: 0 },
    images: { type: [imageSubSchema], required: true },
    videoUrl: { type: String, default: null },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subCategory: {
      type: String,
      enum: [
        'Gift Hampers',
        'Celebration Hampers',
        'Albums',
        'Bouquets',
        'A5 Frames',
        'Invitation Cards',
        'Event Décor',
      ],
      required: true,
      index: true,
    },
    leadTimeDays: { type: Number, default: 2 },
    inclusions: { type: [String], default: [] },
    dimensions: { type: String, default: '' },
    careInstructions: { type: String, default: '' },
    isCustomizable: { type: Boolean, default: false },
    customizationOptions: {
      allowCustomTag: { type: Boolean, default: false },
      defaultTags: [{ type: String }],
      ribbonColors: [{ type: String }],
      requiresPhotoUpload: { type: Boolean, default: false },
      maxPhotosAllowed: { type: Number, default: 0 },
    },
    ratings: {
      average: { type: Number, default: 5.0, min: 1, max: 5 },
      count: { type: Number, default: 1 },
    },
    badges: [{ type: String, enum: ['NEW', 'SALE', 'BESTSELLER', 'LIMITED'] }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    title: { type: String, required: true },
    slug: { type: String, default: '' },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    image: { type: String, required: true },
    customization: {
      selectedTag: { type: String, default: '' },
      selectedRibbon: { type: String, default: '' },
      customNote: { type: String, default: '' },
      customerUploadedPhotos: [{ type: String }],
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    customer: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
    },
    shippingAddress: {
      addressLine: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    items: [orderItemSchema],
    giftMessage: { type: String, default: '' },
    addGiftCardUpsell: { type: Boolean, default: false },
    couponCode: { type: String, default: null },
    pricing: {
      subtotal: { type: Number, required: true },
      shippingFee: { type: Number, default: 0 },
      giftWrapFee: { type: Number, default: 0 },
      gstAmount: { type: Number, default: 0 },
      discount: { type: Number, default: 0 },
      total: { type: Number, required: true },
    },
    paymentMethod: { type: String, enum: ['COD', 'MOCK_ONLINE', 'RAZORPAY'], default: 'COD' },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED'],
      default: 'PENDING',
    },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    fulfillmentStatus: {
      type: String,
      enum: ['RECEIVED', 'HANDCRAFTING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      default: 'RECEIVED',
    },
    trackingCode: { type: String, default: null },
    requestedDeliveryDate: { type: String, default: '' },
    estimatedDeliveryWindow: { type: String, default: '' },
  },
  { timestamps: true }
);

const instagramPostSchema = new mongoose.Schema(
  {
    caption: { type: String, required: true },
    handle: { type: String, default: '@artisticfusion.in' },
    imageUrl: { type: String, required: true },
    isReel: { type: Boolean, default: false },
    likesCount: { type: Number, default: 280 },
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model('User', userSchema);
const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
const InstagramPost =
  mongoose.models.InstagramPost || mongoose.model('InstagramPost', instagramPostSchema);

async function runSeeder() {
  const uri = process.env.MONGODB_URI;
  if (!hasValidMongoUri(uri)) {
    console.error(
      '\n[SEED ERROR] Please configure your active MONGODB_URI in client/.env.local before running `npm run seed`.\n'
    );
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB Atlas for seeding...');

  if (process.argv[2] === '-d') {
    await Promise.all([
      Order.deleteMany({}),
      InstagramPost.deleteMany({}),
      Product.deleteMany({}),
      Category.deleteMany({}),
      User.deleteMany({}),
    ]);
    console.log('All Artistic Fusion collections cleared.');
    process.exit(0);
  }

  await Promise.all([
    Order.deleteMany({}),
    InstagramPost.deleteMany({}),
    Product.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({ email: { $in: ['admin@artisticfusion.com', 'customer@artisticfusion.com'] } }),
  ]);

  const adminUser = await User.create({
    name: 'Artistic Fusion Studio Admin',
    email: 'admin@artisticfusion.com',
    phone: '9876543210',
    password: process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@12345',
    role: 'admin',
  });

  const demoCustomer = await User.create({
    name: 'Ananya Sharma',
    email: 'customer@artisticfusion.com',
    phone: '9820112233',
    password: 'Customer@123',
    role: 'customer',
    savedAddress: {
      addressLine: '402 Roseate Residency, Indiranagar 12th Main',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
    },
  });

  const createdCategories = await Category.insertMany(categoriesSeed);
  const categoryMap = new Map(createdCategories.map((c) => [c.slug, c._id]));

  const productDocs = productsSeed.map(({ categorySlug, ...rest }) => ({
    ...rest,
    category: categoryMap.get(categorySlug),
  }));
  const createdProducts = await Product.insertMany(productDocs);
  const productSlugMap = new Map(createdProducts.map((p) => [p.slug, p]));

  const instaDocs = instagramPostsSeed.map(({ productSlugs, ...rest }) => ({
    ...rest,
    products: productSlugs.map((slug) => productSlugMap.get(slug)?._id).filter(Boolean),
  }));
  await InstagramPost.insertMany(instaDocs);

  const p1 = productSlugMap.get('wrapped-just-for-you-luxury-hamper');
  const p2 = productSlugMap.get('heirloom-linen-handcrafted-memory-album');

  await Order.insertMany([
    {
      orderNumber: 'AF-904112',
      user: demoCustomer._id,
      customer: {
        name: 'Ananya Sharma',
        email: 'customer@artisticfusion.com',
        phone: '9820112233',
      },
      shippingAddress: {
        addressLine: '402 Roseate Residency, Indiranagar 12th Main',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
      },
      items: [
        {
          product: p1._id,
          title: p1.title,
          slug: p1.slug,
          price: p1.price,
          quantity: 1,
          image: p1.images[0].url,
          customization: {
            selectedTag: 'Happy Birthday',
            selectedRibbon: 'Blush Rose',
            customNote: 'Wishing you the warmest year ahead!',
            customerUploadedPhotos: [],
          },
        },
      ],
      giftMessage: 'Happy Birthday Riya! Hope this handmade box makes you smile.',
      addGiftCardUpsell: false,
      pricing: {
        subtotal: 2499,
        shippingFee: 0,
        giftWrapFee: 0,
        gstAmount: 0,
        discount: 0,
        total: 2499,
      },
      paymentMethod: 'COD',
      paymentStatus: 'PENDING',
      fulfillmentStatus: 'HANDCRAFTING',
    },
    {
      orderNumber: 'AF-904189',
      user: demoCustomer._id,
      customer: {
        name: 'Kabir Mehta',
        email: 'kabir.mehta@example.com',
        phone: '9811445566',
      },
      shippingAddress: {
        addressLine: '18A Gulmohar Park, Hauz Khas',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110049',
      },
      items: [
        {
          product: p2._id,
          title: p2.title,
          slug: p2.slug,
          price: p2.price,
          quantity: 1,
          image: p2.images[0].url,
          customization: {
            selectedTag: 'Our Forever Story',
            selectedRibbon: 'Royal Gold',
            customNote: 'Anniversary Edition',
            customerUploadedPhotos: [
              'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=500&q=80',
            ],
          },
        },
      ],
      giftMessage: 'Happy 3rd Anniversary!',
      addGiftCardUpsell: false,
      pricing: {
        subtotal: 1899,
        shippingFee: 99,
        giftWrapFee: 0,
        gstAmount: 0,
        discount: 0,
        total: 1998,
      },
      paymentMethod: 'COD',
      paymentStatus: 'PENDING',
      fulfillmentStatus: 'RECEIVED',
    },
  ]);

  console.log('\n============================================================');
  console.log('✨ Artistic Fusion MongoDB Atlas Seeding Complete!');
  console.log(`   Admin Login    : ${adminUser.email} / Admin@12345`);
  console.log(`   Demo Customer  : ${demoCustomer.email} / Customer@123`);
  console.log(`   Categories     : ${createdCategories.length}`);
  console.log(`   Products       : ${createdProducts.length}`);
  console.log(`   Instagram UGC  : ${instaDocs.length}`);
  console.log('============================================================\n');

  process.exit(0);
}

runSeeder().catch((err) => {
  console.error('Seeder failed:', err);
  process.exit(1);
});
