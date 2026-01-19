# GreenTrace - Technical Architecture Document

## Table of Contents
1. [System Architecture](#system-architecture)
2. [Database Schema](#database-schema)
3. [API Endpoint Structure](#api-endpoint-structure)
4. [Frontend Component Structure](#frontend-component-structure)
5. [Authentication & Authorization Flow](#authentication--authorization-flow)
6. [Scalability Considerations](#scalability-considerations)
7. [Security Best Practices](#security-best-practices)
8. [Deployment Strategy](#deployment-strategy)

---

## System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Web App    │  │  Mobile Web  │  │   Admin     │          │
│  │  (Next.js)   │  │  (Next.js)   │  │  Dashboard  │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
└─────────┼──────────────────┼──────────────────┼─────────────────┘
          │                  │                  │
          │ HTTPS/WSS        │ HTTPS/WSS        │ HTTPS/WSS
          │                  │                  │
┌─────────┼──────────────────┼──────────────────┼─────────────────┐
│         │                  │                  │                 │
│  ┌──────▼──────────────────▼──────────────────▼──────┐          │
│  │           API GATEWAY / LOAD BALANCER              │          │
│  │         (Nginx / AWS ALB / Cloudflare)             │          │
│  └──────────────────────┬─────────────────────────────┘          │
│                         │                                          │
│  ┌──────────────────────▼─────────────────────────────┐          │
│  │              BACKEND SERVICES LAYER                 │          │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │          │
│  │  │   Auth       │  │   API        │  │  WebSocket│ │          │
│  │  │   Service    │  │   Service    │  │  Service │ │          │
│  │  │  (Express)   │  │  (Express)   │  │ (Socket.io│ │          │
│  │  └──────┬───────┘  └──────┬───────┘  └─────┬─────┘ │          │
│  └─────────┼──────────────────┼─────────────────┼──────┘          │
│            │                  │                 │                  │
│  ┌─────────▼──────────────────▼─────────────────▼──────┐          │
│  │              DATA & CACHE LAYER                      │          │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │          │
│  │  │   MongoDB    │  │   Redis      │  │  Elastic │ │          │
│  │  │  (Primary)   │  │  (Cache)     │  │  Search  │ │          │
│  │  └──────────────┘  └──────────────┘  └──────────┘ │          │
│  └─────────────────────────────────────────────────────┘          │
│                                                                   │
│  ┌─────────────────────────────────────────────────────┐          │
│  │           EXTERNAL SERVICES & INTEGRATIONS          │          │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │          │
│  │  │   Payment    │  │   SMS/Email  │  │  Weather │ │          │
│  │  │   Gateway    │  │   Service    │  │   API    │ │          │
│  │  │ (Stripe/Razorpay)│ (Twilio/SendGrid)│ (OpenWeather)│ │          │
│  │  └──────────────┘  └──────────────┘  └──────────┘ │          │
│  └─────────────────────────────────────────────────────┘          │
└───────────────────────────────────────────────────────────────────┘
```

### Technology Stack

**Frontend:**
- Next.js 14+ (App Router)
- React 18+
- TypeScript
- Tailwind CSS
- Zustand/Redux Toolkit (State Management)
- React Query (Data Fetching)
- Socket.io-client (Real-time)
- React Hook Form + Zod (Form Validation)

**Backend:**
- Node.js 20+
- Express.js
- TypeScript
- MongoDB with Mongoose
- Redis (Caching & Sessions)
- Socket.io (WebSocket)
- JWT (Authentication)
- Bcrypt (Password Hashing)
- Multer (File Uploads)
- Nodemailer (Email Service)

**Database:**
- MongoDB Atlas (Primary Database)
- Redis (Caching, Sessions, Real-time Data)
- Elasticsearch (Search & Analytics - Optional)

**DevOps & Infrastructure:**
- Docker & Docker Compose
- Nginx (Reverse Proxy)
- PM2 (Process Management)
- GitHub Actions (CI/CD)
- AWS/Vercel/Heroku (Deployment)

---

## Database Schema

### Collections Overview

#### 1. Users Collection
```javascript
{
  _id: ObjectId,
  email: String (unique, required, indexed),
  password: String (hashed, required),
  role: Enum ['farmer', 'expert', 'consumer', 'admin'] (required, indexed),
  profile: {
    firstName: String (required),
    lastName: String (required),
    phone: String (indexed),
    avatar: String (URL),
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
      coordinates: {
        lat: Number,
        lng: Number
      }
    },
    verified: Boolean (default: false),
    verificationToken: String,
    verificationExpires: Date
  },
  // Farmer-specific fields
  farmerProfile: {
    farmName: String,
    farmSize: Number, // in acres/hectares
    farmType: Enum ['organic', 'conventional', 'mixed'],
    crops: [String], // crop names
    certifications: [String],
    yearsOfExperience: Number
  },
  // Expert-specific fields
  expertProfile: {
    specialization: [String], // ['crop-management', 'pest-control', etc.]
    qualifications: [{
      degree: String,
      institution: String,
      year: Number
    }],
    experience: Number, // years
    rating: Number (default: 0),
    totalConsultations: Number (default: 0),
    bio: String,
    availability: {
      status: Enum ['available', 'busy', 'offline'],
      workingHours: {
        start: String,
        end: String
      }
    }
  },
  // Consumer-specific fields
  consumerProfile: {
    preferences: {
      preferredCrops: [String],
      organicOnly: Boolean,
      maxDistance: Number // km
    },
    orderHistory: [ObjectId] // references to Orders
  },
  isActive: Boolean (default: true),
  lastLogin: Date,
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 2. Products Collection
```javascript
{
  _id: ObjectId,
  farmerId: ObjectId (required, indexed, ref: 'User'),
  name: String (required, indexed),
  description: String (required),
  category: Enum ['vegetables', 'fruits', 'grains', 'spices', 'herbs', 'other'] (required, indexed),
  subCategory: String,
  images: [String] (required, min: 1), // URLs
  price: {
    amount: Number (required),
    unit: Enum ['kg', 'ton', 'quintal', 'piece', 'bunch'] (required),
    currency: String (default: 'INR')
  },
  quantity: {
    available: Number (required),
    total: Number (required),
    unit: Enum ['kg', 'ton', 'quintal', 'piece', 'bunch']
  },
  quality: {
    grade: Enum ['A', 'B', 'C'],
    organic: Boolean (default: false),
    certification: String
  },
  location: {
    city: String (indexed),
    state: String (indexed),
    coordinates: {
      lat: Number,
      lng: Number
    }
  },
  harvestDate: Date,
  expiryDate: Date,
  status: Enum ['active', 'sold-out', 'expired', 'draft'] (default: 'draft', indexed),
  views: Number (default: 0),
  favorites: Number (default: 0),
  rating: {
    average: Number (default: 0),
    count: Number (default: 0)
  },
  tags: [String] (indexed),
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 3. Orders Collection
```javascript
{
  _id: ObjectId,
  orderNumber: String (unique, required, indexed), // e.g., GT-2024-001234
  consumerId: ObjectId (required, indexed, ref: 'User'),
  farmerId: ObjectId (required, indexed, ref: 'User'),
  items: [{
    productId: ObjectId (required, ref: 'Product'),
    name: String (required), // snapshot
    quantity: Number (required),
    unit: String (required),
    price: Number (required), // snapshot
    subtotal: Number (required)
  }],
  pricing: {
    subtotal: Number (required),
    shipping: Number (default: 0),
    tax: Number (default: 0),
    discount: Number (default: 0),
    total: Number (required)
  },
  shipping: {
    address: {
      street: String (required),
      city: String (required),
      state: String (required),
      zipCode: String (required),
      country: String (required),
      coordinates: {
        lat: Number,
        lng: Number
      }
    },
    method: Enum ['standard', 'express', 'pickup'],
    trackingNumber: String,
    estimatedDelivery: Date
  },
  payment: {
    method: Enum ['online', 'cod', 'bank-transfer'],
    status: Enum ['pending', 'processing', 'completed', 'failed', 'refunded'] (default: 'pending', indexed),
    transactionId: String,
    paidAt: Date
  },
  status: Enum ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'] (default: 'pending', indexed),
  notes: String,
  cancelledAt: Date,
  cancellationReason: String,
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 4. Consultations Collection
```javascript
{
  _id: ObjectId,
  consultationNumber: String (unique, required, indexed), // e.g., CON-2024-001234
  farmerId: ObjectId (required, indexed, ref: 'User'),
  expertId: ObjectId (required, indexed, ref: 'User'),
  subject: String (required),
  category: Enum ['crop-management', 'pest-control', 'soil-health', 'irrigation', 'harvesting', 'marketing', 'other'] (required, indexed),
  description: String (required),
  images: [String], // URLs
  status: Enum ['pending', 'accepted', 'in-progress', 'completed', 'cancelled'] (default: 'pending', indexed),
  priority: Enum ['low', 'medium', 'high', 'urgent'] (default: 'medium'),
  messages: [{
    senderId: ObjectId (required, ref: 'User'),
    senderRole: Enum ['farmer', 'expert'],
    content: String (required),
    attachments: [String], // URLs
    read: Boolean (default: false),
    createdAt: Date (required)
  }],
  solution: {
    provided: Boolean (default: false),
    content: String,
    resources: [{
      type: Enum ['article', 'video', 'document'],
      title: String,
      url: String
    }],
    providedAt: Date
  },
  rating: {
    score: Number, // 1-5
    comment: String,
    ratedAt: Date
  },
  scheduledAt: Date, // for video/voice calls
  completedAt: Date,
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 5. PriceData Collection (Real-time Prices)
```javascript
{
  _id: ObjectId,
  crop: String (required, indexed),
  category: String (required, indexed),
  market: {
    name: String (required),
    city: String (required, indexed),
    state: String (required, indexed),
    coordinates: {
      lat: Number,
      lng: Number
    }
  },
  price: {
    min: Number (required),
    max: Number (required),
    average: Number (required),
    unit: String (required), // 'kg', 'quintal', etc.
    currency: String (default: 'INR')
  },
  volume: Number, // quantity traded
  trend: Enum ['up', 'down', 'stable'],
  changePercent: Number,
  source: String, // data source
  date: Date (required, indexed),
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 6. Articles Collection (Knowledge Hub)
```javascript
{
  _id: ObjectId,
  title: String (required, indexed),
  slug: String (unique, required, indexed),
  authorId: ObjectId (required, ref: 'User'),
  authorName: String (required),
  category: Enum ['crop-guide', 'pest-management', 'soil-care', 'irrigation', 'organic-farming', 'market-trends', 'success-stories'] (required, indexed),
  tags: [String] (indexed),
  content: String (required), // HTML/Markdown
  excerpt: String,
  featuredImage: String (URL),
  images: [String], // URLs
  status: Enum ['draft', 'published', 'archived'] (default: 'draft', indexed),
  views: Number (default: 0),
  likes: Number (default: 0),
  comments: [{
    userId: ObjectId (ref: 'User'),
    userName: String,
    content: String (required),
    createdAt: Date (required)
  }],
  publishedAt: Date (indexed),
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 7. Reviews Collection
```javascript
{
  _id: ObjectId,
  orderId: ObjectId (ref: 'Order'),
  productId: ObjectId (ref: 'Product'),
  farmerId: ObjectId (ref: 'User'),
  consumerId: ObjectId (required, ref: 'User'),
  rating: Number (required, min: 1, max: 5, indexed),
  title: String,
  comment: String,
  images: [String], // URLs
  helpful: Number (default: 0),
  verifiedPurchase: Boolean (default: false),
  createdAt: Date (indexed),
  updatedAt: Date
}
```

#### 8. Notifications Collection
```javascript
{
  _id: ObjectId,
  userId: ObjectId (required, indexed, ref: 'User'),
  type: Enum ['order', 'consultation', 'message', 'price-alert', 'system'] (required, indexed),
  title: String (required),
  message: String (required),
  link: String, // URL to related resource
  read: Boolean (default: false, indexed),
  metadata: Object, // flexible data
  createdAt: Date (indexed)
}
```

#### 9. Favorites Collection
```javascript
{
  _id: ObjectId,
  userId: ObjectId (required, indexed, ref: 'User'),
  productId: ObjectId (required, indexed, ref: 'Product'),
  createdAt: Date (indexed)
}
// Compound index: { userId: 1, productId: 1 } (unique)
```

#### 10. Sessions Collection (Redis/In-Memory)
```javascript
{
  sessionId: String (unique),
  userId: ObjectId,
  role: String,
  ipAddress: String,
  userAgent: String,
  expiresAt: Date,
  createdAt: Date
}
```

### Database Indexes

**Users Collection:**
- `{ email: 1 }` (unique)
- `{ role: 1 }`
- `{ 'profile.phone': 1 }`
- `{ createdAt: -1 }`

**Products Collection:**
- `{ farmerId: 1, status: 1 }`
- `{ category: 1, status: 1 }`
- `{ 'location.city': 1, 'location.state': 1 }`
- `{ tags: 1 }`
- `{ createdAt: -1 }`
- `{ rating.average: -1 }` (for sorting)
- Text index on `name`, `description`, `tags`

**Orders Collection:**
- `{ consumerId: 1, createdAt: -1 }`
- `{ farmerId: 1, createdAt: -1 }`
- `{ orderNumber: 1 }` (unique)
- `{ status: 1, createdAt: -1 }`
- `{ 'payment.status': 1 }`

**Consultations Collection:**
- `{ farmerId: 1, status: 1 }`
- `{ expertId: 1, status: 1 }`
- `{ category: 1, status: 1 }`
- `{ createdAt: -1 }`

**PriceData Collection:**
- `{ crop: 1, 'market.city': 1, date: -1 }`
- `{ category: 1, date: -1 }`
- `{ date: -1 }`

**Articles Collection:**
- `{ slug: 1 }` (unique)
- `{ category: 1, status: 1 }`
- `{ authorId: 1 }`
- `{ publishedAt: -1 }`
- Text index on `title`, `content`, `tags`

---

## API Endpoint Structure

### Base URL
- Development: `http://localhost:5000/api/v1`
- Production: `https://api.greentrace.com/api/v1`

### Authentication Endpoints

```
POST   /auth/register              - Register new user
POST   /auth/login                 - User login
POST   /auth/logout                - User logout
POST   /auth/refresh-token         - Refresh access token
POST   /auth/forgot-password       - Request password reset
POST   /auth/reset-password        - Reset password with token
POST   /auth/verify-email          - Verify email address
POST   /auth/resend-verification   - Resend verification email
GET    /auth/me                    - Get current user profile
PUT    /auth/me                    - Update current user profile
POST   /auth/change-password       - Change password (authenticated)
```

### User Management Endpoints

```
GET    /users                      - Get all users (admin only)
GET    /users/:id                  - Get user by ID
PUT    /users/:id                  - Update user (self or admin)
DELETE /users/:id                  - Delete user (admin only)
GET    /users/:id/products         - Get products by user
GET    /users/:id/orders           - Get orders by user
GET    /users/:id/reviews          - Get reviews by user
PUT    /users/:id/profile          - Update user profile
PUT    /users/:id/farmer-profile   - Update farmer profile
PUT    /users/:id/expert-profile   - Update expert profile
PUT    /users/:id/consumer-profile - Update consumer profile
```

### Product Endpoints

```
GET    /products                   - Get all products (with filters)
GET    /products/:id               - Get product by ID
POST   /products                   - Create product (farmer only)
PUT    /products/:id               - Update product (owner or admin)
DELETE /products/:id               - Delete product (owner or admin)
GET    /products/search            - Search products
GET    /products/categories        - Get all categories
GET    /products/featured          - Get featured products
POST   /products/:id/favorite      - Add to favorites
DELETE /products/:id/favorite      - Remove from favorites
GET    /products/favorites         - Get user's favorites
POST   /products/:id/view          - Increment view count
```

**Query Parameters for GET /products:**
- `category` - Filter by category
- `city` - Filter by city
- `state` - Filter by state
- `minPrice` - Minimum price
- `maxPrice` - Maximum price
- `organic` - Filter organic products (true/false)
- `farmerId` - Filter by farmer
- `sort` - Sort by: `price-asc`, `price-desc`, `newest`, `rating`, `popular`
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)
- `search` - Text search

### Order Endpoints

```
GET    /orders                     - Get user's orders
GET    /orders/:id                 - Get order by ID
POST   /orders                     - Create order (consumer only)
PUT    /orders/:id                 - Update order status
PUT    /orders/:id/cancel          - Cancel order
PUT    /orders/:id/status          - Update order status (farmer/admin)
GET    /orders/:id/tracking        - Get order tracking info
POST   /orders/:id/payment         - Process payment
GET    /orders/:id/invoice         - Get order invoice (PDF)
```

### Consultation Endpoints

```
GET    /consultations              - Get user's consultations
GET    /consultations/:id          - Get consultation by ID
POST   /consultations              - Create consultation (farmer only)
PUT    /consultations/:id          - Update consultation
PUT    /consultations/:id/accept   - Accept consultation (expert only)
PUT    /consultations/:id/complete - Mark as completed
POST   /consultations/:id/messages - Send message
GET    /consultations/:id/messages - Get messages
PUT    /consultations/:id/rating   - Rate consultation
GET    /consultations/available-experts - Get available experts
```

### Price Data Endpoints

```
GET    /prices                     - Get price data
GET    /prices/:crop               - Get price for specific crop
GET    /prices/markets             - Get all markets
GET    /prices/trends              - Get price trends
POST   /prices/alerts              - Create price alert (consumer)
GET    /prices/alerts              - Get user's price alerts
DELETE /prices/alerts/:id          - Delete price alert
GET    /prices/historical          - Get historical prices
```

**Query Parameters for GET /prices:**
- `crop` - Filter by crop name
- `city` - Filter by city
- `state` - Filter by state
- `category` - Filter by category
- `startDate` - Start date (ISO format)
- `endDate` - End date (ISO format)
- `limit` - Number of records

### Article/Knowledge Hub Endpoints

```
GET    /articles                   - Get all articles
GET    /articles/:id               - Get article by ID
GET    /articles/slug/:slug        - Get article by slug
POST   /articles                   - Create article (expert/admin)
PUT    /articles/:id               - Update article (author/admin)
DELETE /articles/:id               - Delete article (author/admin)
GET    /articles/categories         - Get article categories
GET    /articles/featured          - Get featured articles
POST   /articles/:id/like          - Like article
POST   /articles/:id/comment       - Add comment
GET    /articles/:id/comments      - Get article comments
PUT    /articles/:id/publish       - Publish article
```

### Review Endpoints

```
GET    /reviews                    - Get reviews
GET    /reviews/:id                - Get review by ID
POST   /reviews                    - Create review (consumer only)
PUT    /reviews/:id                - Update review (owner)
DELETE /reviews/:id                - Delete review (owner/admin)
GET    /reviews/product/:productId - Get reviews for product
GET    /reviews/farmer/:farmerId   - Get reviews for farmer
POST   /reviews/:id/helpful       - Mark review as helpful
```

### Notification Endpoints

```
GET    /notifications              - Get user's notifications
GET    /notifications/unread      - Get unread notifications count
PUT    /notifications/:id/read    - Mark notification as read
PUT    /notifications/read-all    - Mark all as read
DELETE /notifications/:id         - Delete notification
PUT    /notifications/preferences  - Update notification preferences
```

### Admin Endpoints

```
GET    /admin/stats                - Get platform statistics
GET    /admin/users                - Get all users with filters
GET    /admin/orders               - Get all orders
GET    /admin/products             - Get all products
GET    /admin/consultations        - Get all consultations
PUT    /admin/users/:id/status     - Update user status
PUT    /admin/products/:id/status - Update product status
GET    /admin/analytics            - Get analytics data
POST   /admin/broadcast            - Send broadcast notification
```

### File Upload Endpoints

```
POST   /upload/image               - Upload image (single)
POST   /upload/images              - Upload multiple images
POST   /upload/document            - Upload document
DELETE /upload/:filename           - Delete uploaded file
```

### WebSocket Events

```
Connection: ws://api.greentrace.com
Events:
  - connect                    - Client connects
  - disconnect                 - Client disconnects
  - join:room                  - Join a room (e.g., consultation room)
  - leave:room                 - Leave a room
  - consultation:message       - Send consultation message
  - consultation:typing        - Typing indicator
  - order:status-update        - Order status update
  - price:update               - Real-time price update
  - notification:new           - New notification
```

---

## Frontend Component Structure

### Next.js App Router Structure

```
app/
├── (auth)/
│   ├── login/
│   │   └── page.tsx
│   ├── register/
│   │   └── page.tsx
│   ├── forgot-password/
│   │   └── page.tsx
│   └── reset-password/
│       └── page.tsx
├── (dashboard)/
│   ├── dashboard/
│   │   ├── page.tsx              # Dashboard home
│   │   └── layout.tsx
│   ├── products/
│   │   ├── page.tsx              # Products list
│   │   ├── new/
│   │   │   └── page.tsx          # Create product
│   │   └── [id]/
│   │       ├── page.tsx          # Product details
│   │       └── edit/
│   │           └── page.tsx      # Edit product
│   ├── orders/
│   │   ├── page.tsx              # Orders list
│   │   └── [id]/
│   │       └── page.tsx          # Order details
│   ├── consultations/
│   │   ├── page.tsx              # Consultations list
│   │   └── [id]/
│   │       └── page.tsx          # Consultation chat
│   └── profile/
│       ├── page.tsx              # Profile view
│       └── edit/
│           └── page.tsx          # Edit profile
├── (marketplace)/
│   ├── page.tsx                  # Marketplace home
│   ├── products/
│   │   ├── page.tsx              # Browse products
│   │   └── [id]/
│   │       └── page.tsx          # Product details
│   ├── prices/
│   │   └── page.tsx              # Price data
│   └── knowledge/
│       ├── page.tsx              # Knowledge hub
│       └── [slug]/
│           └── page.tsx          # Article details
├── api/
│   └── webhooks/
│       └── route.ts              # Webhook handlers
├── layout.tsx                    # Root layout
└── page.tsx                      # Home page

components/
├── common/
│   ├── Header.tsx
│   ├── Footer.tsx
│   ├── Navbar.tsx
│   ├── Sidebar.tsx
│   ├── Button.tsx
│   ├── Input.tsx
│   ├── Card.tsx
│   ├── Modal.tsx
│   ├── Loading.tsx
│   ├── ErrorBoundary.tsx
│   └── Toast.tsx
├── auth/
│   ├── LoginForm.tsx
│   ├── RegisterForm.tsx
│   ├── ForgotPasswordForm.tsx
│   └── ResetPasswordForm.tsx
├── marketplace/
│   ├── ProductCard.tsx
│   ├── ProductList.tsx
│   ├── ProductFilters.tsx
│   ├── ProductDetails.tsx
│   ├── PriceChart.tsx
│   ├── PriceTable.tsx
│   └── SearchBar.tsx
├── dashboard/
│   ├── StatsCard.tsx
│   ├── OrderCard.tsx
│   ├── ProductForm.tsx
│   ├── OrderStatusBadge.tsx
│   └── DashboardSidebar.tsx
├── consultation/
│   ├── ConsultationCard.tsx
│   ├── ConsultationChat.tsx
│   ├── MessageBubble.tsx
│   ├── ExpertList.tsx
│   └── ConsultationForm.tsx
├── knowledge/
│   ├── ArticleCard.tsx
│   ├── ArticleList.tsx
│   ├── ArticleContent.tsx
│   ├── CommentSection.tsx
│   └── CategoryFilter.tsx
└── admin/
    ├── AdminDashboard.tsx
    ├── UserManagement.tsx
    ├── Analytics.tsx
    └── ContentManagement.tsx

lib/
├── api/
│   ├── client.ts                 # Axios instance
│   ├── auth.ts                   # Auth API calls
│   ├── products.ts               # Product API calls
│   ├── orders.ts                 # Order API calls
│   ├── consultations.ts          # Consultation API calls
│   ├── prices.ts                 # Price API calls
│   └── articles.ts               # Article API calls
├── hooks/
│   ├── useAuth.ts
│   ├── useProducts.ts
│   ├── useOrders.ts
│   ├── useConsultations.ts
│   └── useWebSocket.ts
├── utils/
│   ├── format.ts                 # Format helpers
│   ├── validation.ts             # Validation schemas
│   ├── constants.ts              # Constants
│   └── errors.ts                 # Error handling
└── store/
    ├── authStore.ts              # Auth state (Zustand)
    ├── cartStore.ts              # Cart state
    └── notificationStore.ts      # Notification state

styles/
├── globals.css
└── components.css

public/
├── images/
├── icons/
└── fonts/
```

### Key Components Description

**Common Components:**
- `Header`: Main navigation header with user menu
- `Footer`: Site footer with links and info
- `Navbar`: Responsive navigation bar
- `Button`: Reusable button component with variants
- `Input`: Form input with validation
- `Card`: Card container component
- `Modal`: Modal dialog component
- `Loading`: Loading spinner/skeleton
- `Toast`: Toast notification component

**Marketplace Components:**
- `ProductCard`: Display product in grid/list
- `ProductList`: List of products with pagination
- `ProductFilters`: Filter sidebar for products
- `ProductDetails`: Detailed product view with images, reviews
- `PriceChart`: Price trend visualization
- `PriceTable`: Tabular price data display

**Dashboard Components:**
- `StatsCard`: Dashboard statistics card
- `OrderCard`: Order summary card
- `ProductForm`: Create/edit product form
- `OrderStatusBadge`: Order status indicator

**Consultation Components:**
- `ConsultationChat`: Real-time chat interface
- `MessageBubble`: Individual message display
- `ExpertList`: List of available experts
- `ConsultationForm`: Create consultation form

---

## Authentication & Authorization Flow

### Authentication Flow

#### 1. Registration Flow
```
User fills registration form
    ↓
Frontend validates input
    ↓
POST /auth/register
    ↓
Backend validates data
    ↓
Hash password (bcrypt)
    ↓
Create user in MongoDB
    ↓
Generate verification token
    ↓
Send verification email
    ↓
Return success response
    ↓
User receives email
    ↓
Click verification link
    ↓
POST /auth/verify-email?token=xxx
    ↓
Backend verifies token
    ↓
Update user.verified = true
    ↓
User can now login
```

#### 2. Login Flow
```
User enters credentials
    ↓
POST /auth/login
    ↓
Backend validates credentials
    ↓
Check if email exists
    ↓
Compare password (bcrypt)
    ↓
Check if account is active
    ↓
Generate JWT tokens:
  - Access Token (15 min expiry)
  - Refresh Token (7 days expiry)
    ↓
Store refresh token in Redis
    ↓
Set HTTP-only cookie (refresh token)
    ↓
Return access token + user data
    ↓
Frontend stores access token (memory/state)
    ↓
Attach token to subsequent requests
```

#### 3. Token Refresh Flow
```
Access token expires
    ↓
API returns 401 Unauthorized
    ↓
Frontend calls POST /auth/refresh-token
    ↓
Backend validates refresh token (from cookie)
    ↓
Check refresh token in Redis
    ↓
Generate new access token
    ↓
Return new access token
    ↓
Frontend updates token
    ↓
Retry original request
```

#### 4. Password Reset Flow
```
User clicks "Forgot Password"
    ↓
POST /auth/forgot-password
    ↓
Backend generates reset token
    ↓
Store token in Redis (15 min expiry)
    ↓
Send reset email with link
    ↓
User clicks link
    ↓
POST /auth/reset-password
    ↓
Backend validates token
    ↓
Hash new password
    ↓
Update user password
    ↓
Invalidate reset token
    ↓
Return success
```

### Authorization Flow

#### Role-Based Access Control (RBAC)

**Roles:**
- `farmer`: Can create products, manage orders, request consultations
- `expert`: Can respond to consultations, write articles
- `consumer`: Can browse products, place orders, write reviews
- `admin`: Full access to all resources

#### Authorization Middleware

```javascript
// Middleware: requireAuth
- Verify JWT token
- Attach user to request object
- Continue to next middleware

// Middleware: requireRole(['farmer', 'expert'])
- Check if user role is in allowed roles
- Return 403 if not authorized

// Middleware: requireOwnership
- Check if user owns the resource
- Or check if user is admin
- Return 403 if not authorized
```

#### Permission Matrix

| Resource | Farmer | Expert | Consumer | Admin |
|----------|--------|--------|----------|-------|
| View Products | ✅ | ✅ | ✅ | ✅ |
| Create Product | ✅ | ❌ | ❌ | ✅ |
| Edit Own Product | ✅ | ❌ | ❌ | ✅ |
| Delete Own Product | ✅ | ❌ | ❌ | ✅ |
| Place Order | ❌ | ❌ | ✅ | ✅ |
| View Own Orders | ✅ | ❌ | ✅ | ✅ |
| Update Order Status | ✅ (own) | ❌ | ❌ | ✅ |
| Create Consultation | ✅ | ❌ | ❌ | ✅ |
| Accept Consultation | ❌ | ✅ | ❌ | ✅ |
| View Consultations | ✅ (own) | ✅ (own) | ❌ | ✅ |
| Create Article | ❌ | ✅ | ❌ | ✅ |
| Edit Article | ❌ | ✅ (own) | ❌ | ✅ |
| Write Review | ❌ | ❌ | ✅ | ✅ |
| View Admin Panel | ❌ | ❌ | ❌ | ✅ |

### Session Management

**Access Token:**
- Stored in: Frontend state/memory (NOT localStorage)
- Expiry: 15 minutes
- Sent in: Authorization header (`Bearer <token>`)

**Refresh Token:**
- Stored in: HTTP-only cookie
- Expiry: 7 days
- Sent automatically with requests

**Session Storage:**
- Redis key: `session:<userId>:<sessionId>`
- Contains: user data, IP address, user agent
- Expiry: 7 days (matches refresh token)

---

## Scalability Considerations

### Horizontal Scaling

**Backend:**
- Stateless API design (no server-side sessions)
- Load balancer distributes requests across multiple Node.js instances
- Use PM2 cluster mode or container orchestration (Kubernetes)
- Database connection pooling

**Database:**
- MongoDB replica sets for read scaling
- Sharding for large datasets (by region or user ID)
- Read replicas for analytics queries

**Caching:**
- Redis cluster for distributed caching
- CDN for static assets (images, documents)
- Application-level caching for frequently accessed data

### Vertical Scaling

- Increase server resources (CPU, RAM) as needed
- Optimize database queries and indexes
- Use connection pooling effectively

### Performance Optimization

**Database:**
- Proper indexing on frequently queried fields
- Aggregation pipelines for complex queries
- Pagination for large result sets
- Database query optimization and profiling

**API:**
- Response compression (gzip)
- Rate limiting per user/IP
- Request validation and sanitization
- Efficient error handling

**Frontend:**
- Code splitting and lazy loading
- Image optimization and lazy loading
- Service workers for offline support
- CDN for static assets

### Caching Strategy

**Redis Cache Layers:**
1. **Session Cache**: User sessions (7 days TTL)
2. **API Response Cache**: Frequently accessed data (5-15 min TTL)
   - Product listings
   - Price data
   - Article listings
3. **Query Result Cache**: Expensive queries (1-5 min TTL)
   - Search results
   - Analytics data

**Cache Invalidation:**
- On data updates, invalidate related cache keys
- Use cache tags for related data
- TTL-based expiration for time-sensitive data

### Database Optimization

**Indexing Strategy:**
- Index all foreign keys
- Index frequently filtered fields
- Compound indexes for common query patterns
- Text indexes for search functionality

**Query Optimization:**
- Use `select()` to limit fields returned
- Use `lean()` for read-only queries
- Aggregation pipelines for complex operations
- Avoid N+1 queries (use populate/aggregate)

### Real-time Features

**WebSocket Scaling:**
- Socket.io with Redis adapter for multi-server support
- Room-based messaging (one room per consultation)
- Rate limiting on WebSocket events
- Connection pooling

### Monitoring & Analytics

- Application Performance Monitoring (APM): New Relic, Datadog
- Error tracking: Sentry
- Log aggregation: ELK Stack or CloudWatch
- Metrics: Prometheus + Grafana
- Uptime monitoring: Pingdom, UptimeRobot

---

## Security Best Practices

### Authentication Security

1. **Password Security:**
   - Minimum 8 characters, require complexity
   - Bcrypt hashing (salt rounds: 12)
   - Password strength validation
   - Rate limiting on login attempts (5 attempts per 15 min)

2. **Token Security:**
   - JWT with strong secret key (256-bit)
   - Short-lived access tokens (15 min)
   - Refresh tokens in HTTP-only cookies
   - Token rotation on refresh
   - Blacklist compromised tokens in Redis

3. **Session Security:**
   - Secure cookies (HTTPS only)
   - SameSite cookie attribute
   - CSRF protection tokens
   - Session timeout after inactivity

### API Security

1. **Input Validation:**
   - Validate all inputs (use Zod/Joi)
   - Sanitize user inputs
   - Parameterized queries (MongoDB injection prevention)
   - File upload validation (type, size limits)

2. **Rate Limiting:**
   - Per IP: 100 requests/minute
   - Per user: 1000 requests/hour
   - Stricter limits on auth endpoints
   - Use Redis for distributed rate limiting

3. **CORS:**
   - Whitelist allowed origins
   - Restrict methods and headers
   - No credentials for public endpoints

4. **Headers:**
   - Helmet.js for security headers
   - X-Content-Type-Options: nosniff
   - X-Frame-Options: DENY
   - X-XSS-Protection: 1; mode=block
   - Strict-Transport-Security

### Data Security

1. **Database:**
   - Encrypted connections (TLS)
   - Database user with least privileges
   - Regular backups (encrypted)
   - No sensitive data in logs

2. **Data Encryption:**
   - Encrypt sensitive fields at rest (credit cards, SSN)
   - Use MongoDB field-level encryption for PII
   - Encrypt backups

3. **PII Protection:**
   - Minimize data collection
   - Anonymize analytics data
   - GDPR compliance (right to deletion)
   - Data retention policies

### File Upload Security

1. **Validation:**
   - Whitelist allowed file types
   - Maximum file size (10MB for images)
   - Scan for malware (optional)
   - Rename files (prevent path traversal)

2. **Storage:**
   - Store outside web root
   - Use cloud storage (S3) with signed URLs
   - Virus scanning on upload
   - Image processing to remove EXIF data

### Application Security

1. **Dependencies:**
   - Regular dependency updates
   - Automated vulnerability scanning (npm audit, Snyk)
   - Lock file versioning

2. **Error Handling:**
   - Don't expose stack traces in production
   - Generic error messages to users
   - Detailed errors in logs only
   - Error tracking (Sentry)

3. **Logging:**
   - No sensitive data in logs
   - Structured logging
   - Log access attempts
   - Monitor for suspicious activity

### Network Security

1. **HTTPS:**
   - SSL/TLS certificates (Let's Encrypt)
   - Force HTTPS redirects
   - HSTS headers

2. **Firewall:**
   - Restrict database access (IP whitelist)
   - Close unnecessary ports
   - Use VPC for cloud deployments

### Compliance

1. **GDPR:**
   - Privacy policy
   - Cookie consent
   - Data export functionality
   - Right to deletion

2. **PCI DSS (if handling payments):**
   - Use payment gateway (Stripe, Razorpay)
   - Don't store card details
   - Secure payment flow

---

## Deployment Strategy

### Environment Setup

**Environments:**
1. **Development**: Local development
2. **Staging**: Pre-production testing
3. **Production**: Live environment

### Development Environment

**Local Setup:**
```bash
# Backend
- Node.js 20+
- MongoDB (local or Atlas)
- Redis (local or cloud)
- Environment variables (.env)

# Frontend
- Node.js 20+
- Next.js dev server
- Environment variables (.env.local)
```

**Docker Compose (Optional):**
```yaml
services:
  - MongoDB
  - Redis
  - Backend API
  - Frontend (Next.js)
```

### Staging Environment

**Purpose:**
- Testing before production
- Client demos
- Integration testing

**Setup:**
- Similar to production but with test data
- Separate MongoDB database
- Separate Redis instance
- Staging domain: `staging.greentrace.com`

### Production Environment

#### Infrastructure Options

**Option 1: Cloud Platform (Recommended)**
- **Frontend**: Vercel (Next.js optimized) or Netlify
- **Backend**: AWS EC2, DigitalOcean, Heroku, or Railway
- **Database**: MongoDB Atlas
- **Cache**: Redis Cloud or AWS ElastiCache
- **Storage**: AWS S3 or Cloudinary (for images)
- **CDN**: Cloudflare or AWS CloudFront

**Option 2: Self-Hosted**
- VPS (DigitalOcean, Linode, AWS EC2)
- Docker containers
- Nginx reverse proxy
- SSL certificates (Let's Encrypt)

#### Deployment Architecture

```
Internet
    ↓
Cloudflare/CDN (DDoS protection, caching)
    ↓
Load Balancer (Nginx/ALB)
    ↓
┌─────────────┐  ┌─────────────┐
│  Backend 1  │  │  Backend 2  │  (PM2 cluster or containers)
└──────┬──────┘  └──────┬──────┘
       │                │
       └────────┬───────┘
                │
    ┌───────────┼───────────┐
    │           │           │
MongoDB Atlas  Redis Cloud  S3/Cloudinary
```

#### Deployment Process

**CI/CD Pipeline (GitHub Actions):**

```yaml
# .github/workflows/deploy.yml
1. On push to main branch
2. Run tests (unit, integration)
3. Build Docker images
4. Push to container registry
5. Deploy to staging
6. Run smoke tests
7. Deploy to production (manual approval)
8. Health checks
9. Rollback on failure
```

**Manual Deployment Steps:**

1. **Backend:**
   ```bash
   git pull origin main
   npm install
   npm run build
   pm2 restart greentrace-api
   ```

2. **Frontend:**
   ```bash
   git pull origin main
   npm install
   npm run build
   # Vercel: auto-deploys
   # Or: npm run start (PM2)
   ```

#### Environment Variables

**Backend (.env):**
```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://...
REDIS_URL=redis://...
JWT_SECRET=...
JWT_REFRESH_SECRET=...
JWT_EXPIRE=15m
JWT_REFRESH_EXPIRE=7d
EMAIL_HOST=smtp.sendgrid.net
EMAIL_PORT=587
EMAIL_USER=...
EMAIL_PASS=...
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_BUCKET=...
STRIPE_SECRET_KEY=...
FRONTEND_URL=https://greentrace.com
```

**Frontend (.env.local):**
```env
NEXT_PUBLIC_API_URL=https://api.greentrace.com
NEXT_PUBLIC_WS_URL=wss://api.greentrace.com
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=...
```

#### Monitoring & Maintenance

**Health Checks:**
- `/health` endpoint (database, Redis connectivity)
- Uptime monitoring (every 1 minute)
- Alert on downtime

**Backup Strategy:**
- MongoDB: Daily automated backups (Atlas)
- Redis: Snapshot backups
- File storage: Versioned backups (S3)
- Retention: 30 days

**Scaling Strategy:**
- Start with 1 backend instance
- Monitor CPU, memory, request rate
- Scale horizontally when CPU > 70%
- Auto-scaling based on metrics

**Disaster Recovery:**
- Regular backups
- Multi-region deployment (future)
- Database replication
- Rollback procedures documented

### Domain & SSL

- Domain: `greentrace.com`
- API subdomain: `api.greentrace.com`
- SSL: Let's Encrypt (free) or commercial certificate
- Auto-renewal setup

### Performance Monitoring

- **APM**: New Relic or Datadog
- **Error Tracking**: Sentry
- **Analytics**: Google Analytics, Mixpanel
- **Uptime**: Pingdom, UptimeRobot
- **Logs**: CloudWatch, Papertrail, or ELK

---

## Additional Considerations

### API Versioning
- Current version: `/api/v1`
- Future versions: `/api/v2`, etc.
- Maintain backward compatibility for at least 6 months

### Documentation
- API Documentation: Swagger/OpenAPI
- Frontend Storybook (component library)
- Developer documentation
- User guides

### Testing Strategy
- Unit tests (Jest)
- Integration tests
- E2E tests (Playwright/Cypress)
- Load testing (Artillery, k6)

### Internationalization (Future)
- Multi-language support
- Currency conversion
- Regional pricing

---

## Conclusion

This architecture provides a solid foundation for GreenTrace as a scalable, secure, and maintainable agricultural marketplace platform. The modular design allows for incremental development and easy feature additions.

**Next Steps:**
1. Set up development environment
2. Initialize project repositories
3. Set up CI/CD pipeline
4. Begin Phase 2: Backend Development

---

*Document Version: 1.0*  
*Last Updated: 2024*
