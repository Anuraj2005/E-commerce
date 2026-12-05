# Artistic Fusion — Full-Stack Handcrafted E-Commerce Platform

> *“something handmade is so much more beautiful”*

**Artistic Fusion** is a production-ready D2C e-commerce platform combining the high-converting visual hierarchy of **Joker & Witch** with Artistic Fusion’s pastel handcrafted aesthetic. Built as a unified **Next.js 14 App Router** application, it pairs the storefront and `/admin` studio with serverless **Next.js API Routes (`/api/v1/*`)**, **Pusher Channels** for real-time broadcasts, **MongoDB Atlas** persistence, and **Direct Signed Cloudinary** browser-to-CDN image uploads—all deployed together on **Vercel**.

---

## 1. Architecture & Project Structure

```text
artistic-fusion/
├── package.json                  # Workspace scripts for dev, build, start, lint, typecheck & seeding
└── client/                       # Unified Next.js 14 Storefront, /admin Studio & API Routes (Deploy -> Vercel)
    ├── app/
    │   ├── page.tsx              # Storefront Home (Hero Slider, 7 Story Highlights, Featured Crafts, Instagram Grid)
    │   ├── collections/[slug]/   # Dynamic collection & filter views
    │   ├── products/[slug]/      # Product detail page with Craft Customization Engine & PIN estimator
    │   ├── cart/                 # Full shopping bag view
    │   ├── checkout/             # Amazon/Flipkart-style checkout with inline auth & atomic COD orders
    │   ├── order-success/[id]/   # Live order confirmation & fulfillment tracker (Pusher-synced)
    │   ├── account/              # Customer profile & order history
    │   ├── admin/                # Protected /admin Craft Studio (Live Metrics, Products, Orders Kanban)
    │   └── api/
    │       ├── revalidate/       # Optional manual ISR revalidation endpoint
    │       └── v1/               # Serverless Next.js Route Handlers (Node.js runtime)
    │           ├── auth/         # register, login, logout, me, profile (HttpOnly JWT cookies + Bearer)
    │           ├── products/     # Catalog CRUD, stock updates & native Next.js revalidatePath()
    │           ├── categories/   # 7 Story Highlight categories & collection lookups
    │           ├── media/        # Cryptographic Cloudinary upload signature endpoint
    │           ├── orders/       # Atomic checkout, my-orders, order details & live Kanban status updates
    │           ├── admin/stats/  # Storefront KPIs & revenue analytics
    │           ├── instagram/    # Shoppable Instagram UGC lookbook feed
    │           └── health/       # MongoDB Atlas, Cloudinary & Pusher connectivity check
    ├── components/               # AnnouncementBar, Navbar, MobileBottomNav, HeroSlider, StoryHighlights, ProductCard, CartDrawer
    ├── lib/
    │   ├── api.ts                # Same-origin `/api/v1` fetch client
    │   ├── pusherClient.ts       # Browser Pusher Channels subscriber (`pusher-js`)
    │   ├── cloudinaryUpload.ts   # Direct browser-to-Cloudinary signed uploader
    │   ├── pincodeEstimator.ts   # Rule-based 6-digit Indian PIN code delivery estimator
    │   └── server/               # Server-only modules (cached MongoDB connector, Pusher server SDK, Cloudinary, JWT/RBAC, dev memory fallback)
    ├── models/                   # Mongoose schemas (User, Category, Product, Order, InstagramPost)
    ├── seed/                     # Comprehensive catalog, 7 Story Highlights, UGC & Admin seeder (`seeder.js`)
    └── store/                    # Zustand stores (Cart + Wishlist, Auth, Real-Time Pusher Catalog)
```

### Why Unified Next.js API Routes + Pusher?
- **Single Vercel Deployment (No Render Needed)**: Storefront UI, `/admin` portal, and `/api/v1/*` backend endpoints deploy together in one Vercel project—eliminating separate backend hosting, cross-origin CORS/cookie issues, and cross-server ISR webhook hops (`revalidatePath` runs natively inside API routes).
- **Serverless-Native Real-Time Events**: Because Vercel Serverless Functions are stateless and cannot host persistent Socket.io TCP servers, **Pusher Channels** provides managed WebSocket fan-out (`pusher` server SDK triggers events from API routes on channel `artistic-fusion`; `pusher-js` subscribes in the browser) with zero free-tier cold-start spin-downs.

---

## 2. Highlighted Capabilities

- **Joker & Witch Visual Architecture**: Auto-rotating crimson announcement ticker, sticky header with dropdowns & instant search modal, 7 Instagram-style circular Story Highlights, `4:5` signature product cards with **exterior-to-unboxed hover flip**, and a 6-tile shoppable Instagram lookbook.
- **Mobile-First Experience**: Dedicated fixed mobile bottom navigation bar (`Home`, `Categories`, `Bag` with live counter, `Account`) plus slide-out Ajax cart drawer with a ₹1,999 Free Express Delivery progress bar.
- **Craft Customization Engine**: Preset or custom foil gift tag selector, visual satin ribbon color swatches (with custom admin color palette creation), conditional customer photo upload widget (for Albums & A5 Frames), and a rule-based 6-digit Indian PIN code delivery estimator.
- **Amazon / Flipkart Checkout Flow**: Guests browse and customize freely across the entire site, then sign in or register inline at Step 1 of `/checkout` before placing a **Cash on Delivery (COD)** order with atomic inventory deduction.
- **Zero-Buffer Signed Cloudinary Uploads**: Both admin product photography and customer keepsake photos upload directly from the browser to Cloudinary CDN using time-bound cryptographic signatures generated by `POST /api/v1/media/upload-signature`.
- **Real-Time Pusher Synchronization**: Stock adjustments or price edits in `/admin/products`, new customer order placements, and Kanban fulfillment updates broadcast over Pusher Channels (`product:updated`, `order:created`, `order:updated`)—updating open browsers live in under 500ms.

---

## 3. Local Development Setup

### Prerequisites
- **Node.js** `v20+` and **npm** `v10+`
- Active **MongoDB Atlas** connection string, **Cloudinary** credentials, and **Pusher Channels** keys *(Note: In local development, if `MONGODB_URI` is not configured in `client/.env.local`, the API automatically falls back to an in-memory store pre-populated from `client/seed/seedData.js`. If Pusher keys are not yet added, the app still runs normally with live Pusher sync gracefully disabled until keys are pasted).*

### Step 1: Install Dependencies
From the repository root folder:
```bash
npm install
```

### Step 2: Configure Environment Variables (`client/.env.local`)
Copy `client/.env.local.example` to `client/.env.local` and paste your credentials:
```env
# Database & Authentication (Server-Only)
NODE_ENV=development
MONGODB_URI=mongodb+srv://<your_user>:<your_password>@<your_cluster>.mongodb.net/artistic_fusion?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_strong_random_64_char_secret
JWT_EXPIRES_IN=7d

# Cloudinary Signed Uploads
CLOUDINARY_CLOUD_NAME=your_actual_cloud_name
CLOUDINARY_API_KEY=your_actual_api_key
CLOUDINARY_API_SECRET=your_actual_api_secret
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your_actual_cloud_name

# Pusher Channels (Real-Time WebSocket Events)
PUSHER_APP_ID=your_pusher_app_id
PUSHER_KEY=your_pusher_key
PUSHER_SECRET=your_pusher_secret
PUSHER_CLUSTER=ap2
NEXT_PUBLIC_PUSHER_KEY=your_pusher_key
NEXT_PUBLIC_PUSHER_CLUSTER=ap2

# Same-Origin Next.js API Base Path
NEXT_PUBLIC_API_URL=/api/v1
REVALIDATION_SECRET=artistic_fusion_isr_secret_token
```

### Step 3: Seed Your MongoDB Atlas Database
Populate the 7 Story Highlight Categories, 12 Handcrafted Products (with dual hover-flip imagery), and 6 Shoppable Instagram Posts (optionally set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `client/.env.local` if you also want the seeder to create an administrator account):
```bash
npm run seed
```
*(Reads `MONGODB_URI` from `client/.env.local`. To wipe seeded collections later, run `npm run seed:destroy`.)*

### Step 4: Start the Unified Next.js App & API
```bash
npm run dev
```
- **Storefront**: http://localhost:3000
- **Admin Craft Studio**: http://localhost:3000/admin
- **Next.js API & Health Check**: http://localhost:3000/api/v1/health

---

## 4. Step-by-Step Production Deployment Guide (Vercel + Pusher)

The production architecture deploys the entire **Next.js Storefront, Admin Studio, and `/api/v1/*` Serverless API Routes** as a **single project on Vercel**, backed by **Pusher Channels** (real-time WebSockets), **MongoDB Atlas** (database), and **Cloudinary CDN** (signed media uploads).

---

### Step 1: Push Project to GitHub
1. Commit and push all changes to your GitHub repository (`.gitignore` already excludes `node_modules/`, `.next/`, and `.env*` files):
   ```bash
   git add .
   git commit -m "feat: migrate backend to Next.js API Routes and Pusher Channels"
   git push origin main
   ```

---

### Step 2: Prepare MongoDB Atlas for Serverless Access
1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com/).
2. Navigate to **Database Access** → ensure your database user has **Read and write to any database** privileges and note the password (URL-encode special characters like `@` as `%40` if present).
3. Navigate to **Network Access** → click **Add IP Address** → choose **Allow Access from Anywhere (`0.0.0.0/0`)** so Vercel Serverless Functions can connect across dynamic outbound IPs.
4. Click **Connect → Drivers** on your cluster and copy your connection string:
   ```text
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/artistic_fusion?retryWrites=true&w=majority
   ```
5. If you have not seeded your Atlas database yet, paste that `MONGODB_URI` into your local `client/.env.local` and run `npm run seed` once from your machine to populate all initial categories, products, highlights, and the admin user. *(Change the default admin password in production when going live!)*

---

### Step 3: Verify Cloudinary Credentials
1. Log in to your [Cloudinary Console](https://console.cloudinary.com/).
2. On the **Dashboard / Programmable Media** overview, copy:
   - **Cloud Name** (`CLOUDINARY_CLOUD_NAME` and `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`)
   - **API Key** (`CLOUDINARY_API_KEY`)
   - **API Secret** (`CLOUDINARY_API_SECRET`) — click the eye icon to reveal it
3. No unsigned upload preset or manual folder creation is required—`POST /api/v1/media/upload-signature` cryptographically signs direct uploads into `artistic_fusion/products` and `artistic_fusion/customer_uploads`.

---

### Step 4: Set Up Pusher Channels for Real-Time Sync
1. Sign in to the [Pusher Dashboard](https://dashboard.pusher.com/) and click **Channels → Create app**.
2. Configure your Channels app:
   - **Name**: `artistic-fusion-prod`
   - **Cluster**: `ap2 (Asia Pacific - Mumbai)` *(recommended for lowest latency across India)*
   - **Frontend / Backend**: `React` / `Node.js`
3. Open **App Keys** in the left sidebar and copy:
   - `app_id` → `PUSHER_APP_ID`
   - `key` → `PUSHER_KEY` **and** `NEXT_PUBLIC_PUSHER_KEY`
   - `secret` → `PUSHER_SECRET`
   - `cluster` → `PUSHER_CLUSTER` **and** `NEXT_PUBLIC_PUSHER_CLUSTER` (e.g., `ap2`)

---

### Step 5: Deploy on Vercel (Single Project — No `vercel.json` Required)

> [!IMPORTANT]
> **Avoiding the Vercel `vercel.json` / multi-service prompt:**
> Because the unified Next.js app (Storefront + Admin + `/api/v1/*` API Routes) lives inside the `client/` workspace folder, **you MUST set Root Directory to `client`** during Vercel import. Once `Root Directory` is set to `client`, Vercel automatically detects **Next.js** and deploys everything with **zero `vercel.json` required**.

1. Sign in to [Vercel](https://vercel.com/new) and click **Add New → Project**.
2. Import your GitHub repository (`E-commerce`).
3. Configure the Vercel project settings:
   - **Root Directory**: Click **Edit**, select **`client`**, and click **Continue**.
   - **Framework Preset**: Auto-detected as `Next.js`
   - **Build Command**: `npm run build` *(default)*
   - **Output Directory**: `.next` *(default)*
4. Expand **Environment Variables** and add all server and client keys in one place:

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | `mongodb+srv://<user>:<pass>@cluster0.xxx.mongodb.net/artistic_fusion?retryWrites=true&w=majority` |
   | `JWT_SECRET` | *(Generate a strong 64-character random string)* |
   | `JWT_EXPIRES_IN` | `7d` |
   | `CLOUDINARY_CLOUD_NAME` | `<your_cloudinary_cloud_name>` |
   | `CLOUDINARY_API_KEY` | `<your_cloudinary_api_key>` |
   | `CLOUDINARY_API_SECRET` | `<your_cloudinary_api_secret>` |
   | `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `<your_cloudinary_cloud_name>` |
   | `PUSHER_APP_ID` | `<your_pusher_app_id>` |
   | `PUSHER_KEY` | `<your_pusher_key>` |
   | `PUSHER_SECRET` | `<your_pusher_secret>` |
   | `PUSHER_CLUSTER` | `ap2` |
   | `NEXT_PUBLIC_PUSHER_KEY` | `<your_pusher_key>` |
   | `NEXT_PUBLIC_PUSHER_CLUSTER` | `ap2` |
   | `GOOGLE_CLIENT_ID` | `<your_google_oauth_client_id>.apps.googleusercontent.com` *(Optional: enables Sign in with Google)* |
   | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | `<your_google_oauth_client_id>.apps.googleusercontent.com` *(Same Client ID)* |
   | `NEXT_PUBLIC_API_URL` | `/api/v1` |
   | `REVALIDATION_SECRET` | *(Optional shared secret token for `/api/revalidate`)* |

5. Click **Deploy**. Once finished, Vercel will assign your live production URL (e.g., `https://artistic-fusion.vercel.app`).
6. *(Recommended for India)* Go to **Vercel Project Settings → Functions → Function Region** and choose **Mumbai, India (`bom1`)** so API routes execute close to your MongoDB Atlas cluster and Indian shoppers.
7. Open `https://<your-vercel-domain>/api/v1/health` in your browser and verify it responds with:
   ```json
   {
     "success": true,
     "status": "ok",
     "service": "artistic-fusion-nextjs-api",
     "database": "mongodb-atlas",
     "cloudinary": "configured",
     "realtime": "pusher",
     "googleAuth": "configured"
   }
   ```

---

### Step 5b: Enable Free Sign in with Google (Optional)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Go to **Google Auth Platform → Branding / Audience** (OAuth Consent Screen), choose **External**, enter your app name (`Artistic Fusion`) and support email, and save.
3. Go to **Clients → Create Client → Web application**:
   - Under **Authorized JavaScript origins**, add:
     - `https://<your-vercel-domain>` (e.g., `https://e-commerce-n-bf4e.vercel.app`)
     - `http://localhost:3000`
   - Click **Create** and copy the **Client ID** (`xxxx.apps.googleusercontent.com`).
4. Add both `GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` with that Client ID in **Vercel → Settings → Environment Variables** and redeploy. The **Continue with Google** button automatically appears alongside Email/Password login in the Sign-In modal, Checkout Step 1, and `/admin`.

---

### Step 6: Enabling Live Razorpay Payments (When Moving Beyond COD)
The checkout and `Order` schema natively include `RAZORPAY` fields (`razorpayOrderId`, `razorpayPaymentId`, `paymentStatus: 'PAID'`). When you are ready to enable live UPI, Cards, and NetBanking in INR:
1. Create a merchant account at [Razorpay Dashboard](https://dashboard.razorpay.com/) and generate **API Keys** (`Key ID` & `Key Secret`).
2. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `NEXT_PUBLIC_RAZORPAY_KEY_ID` to **Vercel Environment Variables** and redeploy.
3. Load `https://checkout.razorpay.com/v1/checkout.js` in `/checkout` to exchange a Razorpay order signature before invoking `POST /api/v1/orders` with `paymentMethod: 'RAZORPAY'`.

---

## 5. Post-Deployment Verification Checklist
- [ ] **Storefront Parity**: Open `/` on desktop and mobile; verify Announcement Bar rotation, 7 Story Highlights, 4:5 hover-flip Product Cards, and Mobile Bottom Navigation.
- [ ] **Serverless API Health**: Visit `/api/v1/health` on your Vercel URL and confirm `database: "mongodb-atlas"`, `cloudinary: "configured"`, and `realtime: "pusher"`.
- [ ] **Direct Cloudinary Upload**: Log into `/admin/products/new` with your administrator account, upload two product photos, and confirm in browser DevTools Network tab that image binaries post directly to `https://api.cloudinary.com/v1_1/<cloud_name>/image/upload`.
- [ ] **Real-Time Pusher Stock Sync**: Open a product page in one browser window and `/admin/products` in another; click `+` or `-` on stock in Admin and confirm the storefront updates immediately via Pusher Channels (visible in Pusher Debug Console) without page refresh.
- [ ] **End-to-End COD Order & Kanban**: Add a customized hamper to your bag, proceed to `/checkout`, place a Cash on Delivery order, and advance the order from `RECEIVED` → `HANDCRAFTING` → `SHIPPED` in `/admin/orders` while watching the customer Order Confirmation tracker update live.
