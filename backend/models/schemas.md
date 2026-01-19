# GreenTrace - MongoDB Schema Design

## Table of Contents
1. [Users Schema](#users-schema)
2. [Products Schema](#products-schema)
3. [Orders Schema](#orders-schema)
4. [Questions Schema](#questions-schema)
5. [Answers Schema](#answers-schema)
6. [Articles Schema](#articles-schema)
7. [MandiPrices Schema](#mandiprices-schema)
8. [Reviews Schema](#reviews-schema)
9. [Transactions Schema](#transactions-schema)
10. [Notifications Schema](#notifications-schema)

---

## Users Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  // Authentication Fields
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    index: true
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false // Don't return password by default
  },
  role: {
    type: String,
    enum: ['farmer', 'expert', 'consumer', 'admin'],
    required: [true, 'User role is required'],
    default: 'consumer',
    index: true
  },

  // Profile Information
  profile: {
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: [50, 'First name cannot exceed 50 characters']
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      maxlength: [50, 'Last name cannot exceed 50 characters']
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/, 'Please provide a valid phone number'],
      index: true
    },
    avatar: {
      type: String,
      default: null
    },
    address: {
      street: {
        type: String,
        trim: true
      },
      city: {
        type: String,
        trim: true,
        index: true
      },
      state: {
        type: String,
        trim: true,
        index: true
      },
      zipCode: {
        type: String,
        trim: true
      },
      country: {
        type: String,
        trim: true,
        default: 'India'
      },
      coordinates: {
        lat: {
          type: Number,
          min: -90,
          max: 90
        },
        lng: {
          type: Number,
          min: -180,
          max: 180
        }
      }
    },
    verified: {
      type: Boolean,
      default: false
    },
    verificationToken: String,
    verificationExpires: Date
  },

  // Farmer-Specific Profile
  farmerProfile: {
    farmName: {
      type: String,
      trim: true,
      maxlength: [100, 'Farm name cannot exceed 100 characters']
    },
    farmSize: {
      type: Number,
      min: [0, 'Farm size cannot be negative']
    },
    farmSizeUnit: {
      type: String,
      enum: ['acres', 'hectares'],
      default: 'acres'
    },
    farmType: {
      type: String,
      enum: ['organic', 'conventional', 'mixed'],
      default: 'conventional'
    },
    crops: [{
      type: String,
      trim: true
    }],
    certifications: [{
      type: String,
      trim: true
    }],
    yearsOfExperience: {
      type: Number,
      min: [0, 'Experience cannot be negative'],
      default: 0
    },
    bankDetails: {
      accountNumber: {
        type: String,
        select: false
      },
      ifscCode: {
        type: String,
        select: false
      },
      bankName: {
        type: String,
        select: false
      }
    }
  },

  // Expert-Specific Profile
  expertProfile: {
    specialization: [{
      type: String,
      enum: [
        'crop-management',
        'pest-control',
        'soil-health',
        'irrigation',
        'harvesting',
        'marketing',
        'organic-farming',
        'disease-management',
        'fertilizer-management',
        'other'
      ]
    }],
    qualifications: [{
      degree: {
        type: String,
        trim: true
      },
      institution: {
        type: String,
        trim: true
      },
      year: {
        type: Number,
        min: [1900, 'Invalid year'],
        max: [new Date().getFullYear(), 'Year cannot be in the future']
      }
    }],
    experience: {
      type: Number,
      min: [0, 'Experience cannot be negative'],
      default: 0
    },
    rating: {
      type: Number,
      min: [0, 'Rating cannot be negative'],
      max: [5, 'Rating cannot exceed 5'],
      default: 0
    },
    totalConsultations: {
      type: Number,
      min: [0, 'Total consultations cannot be negative'],
      default: 0
    },
    bio: {
      type: String,
      maxlength: [1000, 'Bio cannot exceed 1000 characters']
    },
    availability: {
      status: {
        type: String,
        enum: ['available', 'busy', 'offline'],
        default: 'offline'
      },
      workingHours: {
        start: {
          type: String,
          match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)']
        },
        end: {
          type: String,
          match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)']
        }
      }
    },
    verified: {
      type: Boolean,
      default: false
    }
  },

  // Consumer-Specific Profile
  consumerProfile: {
    preferences: {
      preferredCrops: [{
        type: String,
        trim: true
      }],
      organicOnly: {
        type: Boolean,
        default: false
      },
      maxDistance: {
        type: Number,
        min: [0, 'Distance cannot be negative'],
        default: 50 // km
      }
    }
  },

  // Account Status
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  lastLogin: {
    type: Date,
    default: null
  },
  passwordChangedAt: Date,
  passwordResetToken: String,
  passwordResetExpires: Date
}, {
  timestamps: true, // Adds createdAt and updatedAt
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ 'profile.phone': 1 });
userSchema.index({ 'profile.address.city': 1 });
userSchema.index({ 'profile.address.state': 1 });
userSchema.index({ createdAt: -1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.profile.firstName} ${this.profile.lastName}`;
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Pre-save middleware to set passwordChangedAt
userSchema.pre('save', function(next) {
  if (!this.isModified('password') || this.isNew) return next();
  
  this.passwordChangedAt = Date.now() - 1000; // Subtract 1 second to ensure token is created after password change
  next();
});

// Instance method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Instance method to check if password changed after token was issued
userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

module.exports = mongoose.model('User', userSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439011",
  "email": "farmer.john@example.com",
  "role": "farmer",
  "profile": {
    "firstName": "John",
    "lastName": "Doe",
    "phone": "+91-9876543210",
    "avatar": "https://cdn.greentrace.com/avatars/user-123.jpg",
    "address": {
      "street": "123 Farm Road",
      "city": "Pune",
      "state": "Maharashtra",
      "zipCode": "411001",
      "country": "India",
      "coordinates": {
        "lat": 18.5204,
        "lng": 73.8567
      }
    },
    "verified": true
  },
  "farmerProfile": {
    "farmName": "Green Valley Farm",
    "farmSize": 25,
    "farmSizeUnit": "acres",
    "farmType": "organic",
    "crops": ["Tomato", "Potato", "Onion"],
    "certifications": ["Organic Certified", "FSSAI"],
    "yearsOfExperience": 10
  },
  "isActive": true,
  "lastLogin": "2024-01-15T10:30:00.000Z",
  "createdAt": "2024-01-01T08:00:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

---

## Products Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Farmer ID is required'],
    index: true
  },
  name: {
    type: String,
    required: [true, 'Product name is required'],
    trim: true,
    maxlength: [100, 'Product name cannot exceed 100 characters'],
    index: true
  },
  description: {
    type: String,
    required: [true, 'Product description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  category: {
    type: String,
    enum: ['vegetables', 'fruits', 'grains', 'spices', 'herbs', 'flowers', 'other'],
    required: [true, 'Product category is required'],
    index: true
  },
  subCategory: {
    type: String,
    trim: true
  },
  images: [{
    type: String,
    required: true,
    validate: {
      validator: function(v) {
        return v && v.length > 0;
      },
      message: 'At least one image is required'
    }
  }],
  price: {
    amount: {
      type: Number,
      required: [true, 'Price amount is required'],
      min: [0, 'Price cannot be negative']
    },
    unit: {
      type: String,
      enum: ['kg', 'ton', 'quintal', 'piece', 'bunch', 'dozen'],
      required: [true, 'Price unit is required']
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD']
    }
  },
  quantity: {
    available: {
      type: Number,
      required: [true, 'Available quantity is required'],
      min: [0, 'Available quantity cannot be negative']
    },
    total: {
      type: Number,
      required: [true, 'Total quantity is required'],
      min: [0, 'Total quantity cannot be negative']
    },
    unit: {
      type: String,
      enum: ['kg', 'ton', 'quintal', 'piece', 'bunch', 'dozen'],
      required: [true, 'Quantity unit is required']
    }
  },
  quality: {
    grade: {
      type: String,
      enum: ['A', 'B', 'C'],
      default: 'B'
    },
    organic: {
      type: Boolean,
      default: false,
      index: true
    },
    certification: {
      type: String,
      trim: true
    }
  },
  location: {
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      index: true
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      index: true
    },
    coordinates: {
      lat: {
        type: Number,
        min: -90,
        max: 90
      },
      lng: {
        type: Number,
        min: -180,
        max: 180
      }
    }
  },
  harvestDate: {
    type: Date,
    validate: {
      validator: function(v) {
        return !v || v <= new Date();
      },
      message: 'Harvest date cannot be in the future'
    }
  },
  expiryDate: {
    type: Date,
    validate: {
      validator: function(v) {
        return !v || v > new Date();
      },
      message: 'Expiry date must be in the future'
    }
  },
  status: {
    type: String,
    enum: ['active', 'sold-out', 'expired', 'draft', 'archived'],
    default: 'draft',
    index: true
  },
  views: {
    type: Number,
    default: 0,
    min: 0
  },
  favorites: {
    type: Number,
    default: 0,
    min: 0
  },
  rating: {
    average: {
      type: Number,
      default: 0,
      min: [0, 'Rating cannot be negative'],
      max: [5, 'Rating cannot exceed 5']
    },
    count: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  specifications: {
    weight: Number,
    dimensions: String,
    packaging: String,
    storage: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
productSchema.index({ farmerId: 1, status: 1 });
productSchema.index({ category: 1, status: 1 });
productSchema.index({ 'location.city': 1, 'location.state': 1, status: 1 });
productSchema.index({ tags: 1 });
productSchema.index({ 'quality.organic': 1, status: 1 });
productSchema.index({ 'rating.average': -1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ views: -1 });
productSchema.index({ favorites: -1 });

// Text search index
productSchema.index({
  name: 'text',
  description: 'text',
  tags: 'text'
});

// Virtual for availability percentage
productSchema.virtual('availabilityPercentage').get(function() {
  if (this.quantity.total === 0) return 0;
  return Math.round((this.quantity.available / this.quantity.total) * 100);
});

// Pre-save middleware to update status based on quantity
productSchema.pre('save', function(next) {
  if (this.quantity.available === 0 && this.status === 'active') {
    this.status = 'sold-out';
  }
  if (this.expiryDate && new Date() > this.expiryDate && this.status !== 'expired') {
    this.status = 'expired';
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439012",
  "farmerId": "507f1f77bcf86cd799439011",
  "name": "Organic Tomatoes",
  "description": "Fresh organic tomatoes grown without pesticides. Perfect for salads and cooking.",
  "category": "vegetables",
  "subCategory": "tomatoes",
  "images": [
    "https://cdn.greentrace.com/products/tomato-1.jpg",
    "https://cdn.greentrace.com/products/tomato-2.jpg"
  ],
  "price": {
    "amount": 50,
    "unit": "kg",
    "currency": "INR"
  },
  "quantity": {
    "available": 200,
    "total": 250,
    "unit": "kg"
  },
  "quality": {
    "grade": "A",
    "organic": true,
    "certification": "NPOP Certified"
  },
  "location": {
    "city": "Pune",
    "state": "Maharashtra",
    "coordinates": {
      "lat": 18.5204,
      "lng": 73.8567
    }
  },
  "harvestDate": "2024-01-10T00:00:00.000Z",
  "expiryDate": "2024-01-25T00:00:00.000Z",
  "status": "active",
  "views": 150,
  "favorites": 25,
  "rating": {
    "average": 4.5,
    "count": 12
  },
  "tags": ["organic", "fresh", "pesticide-free", "local"],
  "createdAt": "2024-01-10T08:00:00.000Z",
  "updatedAt": "2024-01-15T10:00:00.000Z"
}
```

---

## Orders Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  consumerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Consumer ID is required'],
    index: true
  },
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Farmer ID is required'],
    index: true
  },
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    name: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: [true, 'Item quantity is required'],
      min: [0.01, 'Quantity must be greater than 0']
    },
    unit: {
      type: String,
      required: true
    },
    price: {
      type: Number,
      required: [true, 'Item price is required'],
      min: [0, 'Price cannot be negative']
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  pricing: {
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative']
    },
    shipping: {
      type: Number,
      default: 0,
      min: [0, 'Shipping cost cannot be negative']
    },
    tax: {
      type: Number,
      default: 0,
      min: [0, 'Tax cannot be negative']
    },
    discount: {
      type: Number,
      default: 0,
      min: [0, 'Discount cannot be negative']
    },
    total: {
      type: Number,
      required: [true, 'Total is required'],
      min: [0, 'Total cannot be negative']
    }
  },
  shipping: {
    address: {
      street: {
        type: String,
        required: [true, 'Shipping street address is required'],
        trim: true
      },
      city: {
        type: String,
        required: [true, 'Shipping city is required'],
        trim: true
      },
      state: {
        type: String,
        required: [true, 'Shipping state is required'],
        trim: true
      },
      zipCode: {
        type: String,
        required: [true, 'Shipping zip code is required'],
        trim: true
      },
      country: {
        type: String,
        default: 'India',
        trim: true
      },
      coordinates: {
        lat: Number,
        lng: Number
      }
    },
    method: {
      type: String,
      enum: ['standard', 'express', 'pickup'],
      default: 'standard'
    },
    trackingNumber: {
      type: String,
      default: null
    },
    estimatedDelivery: {
      type: Date,
      default: null
    },
    actualDelivery: {
      type: Date,
      default: null
    }
  },
  payment: {
    method: {
      type: String,
      enum: ['online', 'cod', 'bank-transfer'],
      required: [true, 'Payment method is required']
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'refunded'],
      default: 'pending',
      index: true
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null
    },
    paidAt: {
      type: Date,
      default: null
    }
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'],
    default: 'pending',
    index: true
  },
  notes: {
    type: String,
    maxlength: [500, 'Notes cannot exceed 500 characters']
  },
  cancelledAt: {
    type: Date,
    default: null
  },
  cancellationReason: {
    type: String,
    maxlength: [500, 'Cancellation reason cannot exceed 500 characters']
  },
  statusHistory: [{
    status: {
      type: String,
      required: true
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    note: String
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ consumerId: 1, createdAt: -1 });
orderSchema.index({ farmerId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ 'payment.status': 1 });
orderSchema.index({ 'payment.transactionId': 1 });
orderSchema.index({ createdAt: -1 });

// Pre-save middleware to generate order number
orderSchema.pre('save', async function(next) {
  if (!this.orderNumber) {
    const count = await mongoose.model('Order').countDocuments();
    this.orderNumber = `GT-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
  }
  next();
});

// Pre-save middleware to track status changes
orderSchema.pre('save', function(next) {
  if (this.isModified('status') && !this.isNew) {
    this.statusHistory.push({
      status: this.status,
      changedAt: new Date(),
      changedBy: this.farmerId // Can be updated based on who changed it
    });
  }
  next();
});

module.exports = mongoose.model('Order', orderSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439013",
  "orderNumber": "GT-2024-000123",
  "consumerId": "507f1f77bcf86cd799439014",
  "farmerId": "507f1f77bcf86cd799439011",
  "items": [
    {
      "productId": "507f1f77bcf86cd799439012",
      "name": "Organic Tomatoes",
      "quantity": 10,
      "unit": "kg",
      "price": 50,
      "subtotal": 500
    }
  ],
  "pricing": {
    "subtotal": 500,
    "shipping": 50,
    "tax": 55,
    "discount": 0,
    "total": 605
  },
  "shipping": {
    "address": {
      "street": "456 Consumer Street",
      "city": "Mumbai",
      "state": "Maharashtra",
      "zipCode": "400001",
      "country": "India"
    },
    "method": "standard",
    "trackingNumber": "TRACK123456789",
    "estimatedDelivery": "2024-01-20T00:00:00.000Z"
  },
  "payment": {
    "method": "online",
    "status": "completed",
    "transactionId": "507f1f77bcf86cd799439015",
    "paidAt": "2024-01-15T10:30:00.000Z"
  },
  "status": "shipped",
  "statusHistory": [
    {
      "status": "pending",
      "changedAt": "2024-01-15T10:00:00.000Z"
    },
    {
      "status": "confirmed",
      "changedAt": "2024-01-15T10:15:00.000Z"
    },
    {
      "status": "shipped",
      "changedAt": "2024-01-15T11:00:00.000Z"
    }
  ],
  "createdAt": "2024-01-15T10:00:00.000Z",
  "updatedAt": "2024-01-15T11:00:00.000Z"
}
```

---

## Questions Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  questionNumber: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Farmer ID is required'],
    index: true
  },
  subject: {
    type: String,
    required: [true, 'Question subject is required'],
    trim: true,
    maxlength: [200, 'Subject cannot exceed 200 characters']
  },
  category: {
    type: String,
    enum: [
      'crop-management',
      'pest-control',
      'soil-health',
      'irrigation',
      'harvesting',
      'marketing',
      'disease-management',
      'fertilizer-management',
      'organic-farming',
      'other'
    ],
    required: [true, 'Question category is required'],
    index: true
  },
  description: {
    type: String,
    required: [true, 'Question description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  images: [{
    type: String,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Invalid image URL'
    }
  }],
  status: {
    type: String,
    enum: ['pending', 'answered', 'closed', 'archived'],
    default: 'pending',
    index: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium',
    index: true
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  location: {
    city: {
      type: String,
      trim: true
    },
    state: {
      type: String,
      trim: true
    },
    coordinates: {
      lat: Number,
      lng: Number
    }
  },
  views: {
    type: Number,
    default: 0,
    min: 0
  },
  upvotes: {
    type: Number,
    default: 0,
    min: 0
  },
  acceptedAnswerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Answer',
    default: null
  },
  answerCount: {
    type: Number,
    default: 0,
    min: 0
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
questionSchema.index({ questionNumber: 1 }, { unique: true });
questionSchema.index({ farmerId: 1, status: 1 });
questionSchema.index({ category: 1, status: 1 });
questionSchema.index({ status: 1, priority: 1, createdAt: -1 });
questionSchema.index({ tags: 1 });
questionSchema.index({ createdAt: -1 });
questionSchema.index({ views: -1 });
questionSchema.index({ upvotes: -1 });

// Text search index
questionSchema.index({
  subject: 'text',
  description: 'text',
  tags: 'text'
});

// Pre-save middleware to generate question number
questionSchema.pre('save', async function(next) {
  if (!this.questionNumber) {
    const count = await mongoose.model('Question').countDocuments();
    this.questionNumber = `Q-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Question', questionSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439016",
  "questionNumber": "Q-2024-000456",
  "farmerId": "507f1f77bcf86cd799439011",
  "subject": "Yellow leaves on tomato plants",
  "category": "disease-management",
  "description": "My tomato plants are showing yellow leaves starting from the bottom. The leaves are turning yellow and falling off. What could be the cause and how can I treat it?",
  "images": [
    "https://cdn.greentrace.com/questions/tomato-yellow-leaves-1.jpg"
  ],
  "status": "answered",
  "priority": "high",
  "tags": ["tomato", "yellow-leaves", "disease", "treatment"],
  "location": {
    "city": "Pune",
    "state": "Maharashtra"
  },
  "views": 45,
  "upvotes": 3,
  "acceptedAnswerId": "507f1f77bcf86cd799439017",
  "answerCount": 2,
  "createdAt": "2024-01-10T08:00:00.000Z",
  "updatedAt": "2024-01-12T10:00:00.000Z"
}
```

---

## Answers Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  questionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Question',
    required: [true, 'Question ID is required'],
    index: true
  },
  expertId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Expert ID is required'],
    index: true
  },
  content: {
    type: String,
    required: [true, 'Answer content is required'],
    maxlength: [5000, 'Answer cannot exceed 5000 characters']
  },
  images: [{
    type: String,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Invalid image URL'
    }
  }],
  resources: [{
    type: {
      type: String,
      enum: ['article', 'video', 'document', 'website'],
      required: true
    },
    title: {
      type: String,
      required: true
    },
    url: {
      type: String,
      required: true
    }
  }],
  isAccepted: {
    type: Boolean,
    default: false,
    index: true
  },
  upvotes: {
    type: Number,
    default: 0,
    min: 0
  },
  downvotes: {
    type: Number,
    default: 0,
    min: 0
  },
  helpful: {
    type: Number,
    default: 0,
    min: 0
  },
  verified: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
answerSchema.index({ questionId: 1, createdAt: -1 });
answerSchema.index({ expertId: 1, createdAt: -1 });
answerSchema.index({ isAccepted: 1 });
answerSchema.index({ upvotes: -1 });
answerSchema.index({ createdAt: -1 });

// Pre-save middleware to update question answer count
answerSchema.pre('save', async function(next) {
  if (this.isNew) {
    await mongoose.model('Question').findByIdAndUpdate(
      this.questionId,
      { $inc: { answerCount: 1 } }
    );
  }
  next();
});

// Pre-save middleware to update question status when answer is accepted
answerSchema.pre('save', async function(next) {
  if (this.isModified('isAccepted') && this.isAccepted) {
    await mongoose.model('Question').findByIdAndUpdate(
      this.questionId,
      { 
        status: 'answered',
        acceptedAnswerId: this._id
      }
    );
  }
  next();
});

module.exports = mongoose.model('Answer', answerSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439017",
  "questionId": "507f1f77bcf86cd799439016",
  "expertId": "507f1f77bcf86cd799439018",
  "content": "Yellow leaves on tomato plants starting from the bottom is typically a sign of early blight or nutrient deficiency. Here's what you can do:\n\n1. Check for fungal infections - Early blight causes yellowing leaves\n2. Ensure proper nitrogen levels in soil\n3. Water at the base, avoid wetting leaves\n4. Apply fungicide if needed\n5. Remove affected leaves to prevent spread",
  "images": [
    "https://cdn.greentrace.com/answers/treatment-guide.jpg"
  ],
  "resources": [
    {
      "type": "article",
      "title": "Tomato Disease Management Guide",
      "url": "https://greentrace.com/articles/tomato-diseases"
    },
    {
      "type": "video",
      "title": "Treating Yellow Leaves on Tomatoes",
      "url": "https://greentrace.com/videos/tomato-treatment"
    }
  ],
  "isAccepted": true,
  "upvotes": 8,
  "downvotes": 0,
  "helpful": 5,
  "verified": true,
  "createdAt": "2024-01-11T10:00:00.000Z",
  "updatedAt": "2024-01-12T09:00:00.000Z"
}
```

---

## Articles Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Article title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters'],
    index: true
  },
  slug: {
    type: String,
    unique: true,
    required: true,
    lowercase: true,
    trim: true,
    index: true
  },
  authorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Author ID is required'],
    index: true
  },
  authorName: {
    type: String,
    required: [true, 'Author name is required']
  },
  category: {
    type: String,
    enum: [
      'crop-guide',
      'pest-management',
      'soil-care',
      'irrigation',
      'organic-farming',
      'market-trends',
      'success-stories',
      'technology',
      'sustainability',
      'other'
    ],
    required: [true, 'Article category is required'],
    index: true
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  content: {
    type: String,
    required: [true, 'Article content is required'],
    maxlength: [50000, 'Content cannot exceed 50000 characters']
  },
  excerpt: {
    type: String,
    maxlength: [500, 'Excerpt cannot exceed 500 characters']
  },
  featuredImage: {
    type: String,
    validate: {
      validator: function(v) {
        return !v || /^https?:\/\/.+/.test(v);
      },
      message: 'Invalid image URL'
    }
  },
  images: [{
    type: String,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Invalid image URL'
    }
  }],
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft',
    index: true
  },
  views: {
    type: Number,
    default: 0,
    min: 0
  },
  likes: {
    type: Number,
    default: 0,
    min: 0
  },
  comments: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    userName: {
      type: String,
      required: true
    },
    content: {
      type: String,
      required: [true, 'Comment content is required'],
      maxlength: [1000, 'Comment cannot exceed 1000 characters']
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  readingTime: {
    type: Number, // in minutes
    default: 0
  },
  publishedAt: {
    type: Date,
    default: null,
    index: true
  },
  featured: {
    type: Boolean,
    default: false,
    index: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
articleSchema.index({ slug: 1 }, { unique: true });
articleSchema.index({ authorId: 1, status: 1 });
articleSchema.index({ category: 1, status: 1 });
articleSchema.index({ status: 1, publishedAt: -1 });
articleSchema.index({ featured: 1, status: 1, publishedAt: -1 });
articleSchema.index({ tags: 1 });
articleSchema.index({ views: -1 });
articleSchema.index({ likes: -1 });
articleSchema.index({ createdAt: -1 });

// Text search index
articleSchema.index({
  title: 'text',
  content: 'text',
  excerpt: 'text',
  tags: 'text'
});

// Pre-save middleware to generate slug
articleSchema.pre('save', function(next) {
  if (!this.slug && this.title) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

// Pre-save middleware to calculate reading time
articleSchema.pre('save', function(next) {
  if (this.isModified('content')) {
    const wordsPerMinute = 200;
    const wordCount = this.content.split(/\s+/).length;
    this.readingTime = Math.ceil(wordCount / wordsPerMinute);
  }
  next();
});

// Pre-save middleware to set publishedAt
articleSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'published' && !this.publishedAt) {
    this.publishedAt = new Date();
  }
  next();
});

module.exports = mongoose.model('Article', articleSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439019",
  "title": "Complete Guide to Organic Tomato Farming",
  "slug": "complete-guide-to-organic-tomato-farming",
  "authorId": "507f1f77bcf86cd799439018",
  "authorName": "Dr. Rajesh Kumar",
  "category": "organic-farming",
  "tags": ["tomato", "organic", "farming", "guide", "best-practices"],
  "content": "<h1>Introduction</h1><p>Organic tomato farming...</p>",
  "excerpt": "Learn the complete process of growing organic tomatoes from seed to harvest.",
  "featuredImage": "https://cdn.greentrace.com/articles/organic-tomato-featured.jpg",
  "images": [
    "https://cdn.greentrace.com/articles/tomato-1.jpg",
    "https://cdn.greentrace.com/articles/tomato-2.jpg"
  ],
  "status": "published",
  "views": 1250,
  "likes": 45,
  "comments": [
    {
      "userId": "507f1f77bcf86cd799439011",
      "userName": "John Doe",
      "content": "Very helpful article!",
      "createdAt": "2024-01-15T10:00:00.000Z"
    }
  ],
  "readingTime": 8,
  "publishedAt": "2024-01-01T08:00:00.000Z",
  "featured": true,
  "createdAt": "2023-12-28T10:00:00.000Z",
  "updatedAt": "2024-01-01T08:00:00.000Z"
}
```

---

## MandiPrices Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const mandiPriceSchema = new mongoose.Schema({
  crop: {
    type: String,
    required: [true, 'Crop name is required'],
    trim: true,
    index: true
  },
  category: {
    type: String,
    enum: ['vegetables', 'fruits', 'grains', 'spices', 'herbs', 'flowers', 'other'],
    required: [true, 'Category is required'],
    index: true
  },
  market: {
    name: {
      type: String,
      required: [true, 'Market name is required'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'Market city is required'],
      trim: true,
      index: true
    },
    state: {
      type: String,
      required: [true, 'Market state is required'],
      trim: true,
      index: true
    },
    coordinates: {
      lat: {
        type: Number,
        min: -90,
        max: 90
      },
      lng: {
        type: Number,
        min: -180,
        max: 180
      }
    }
  },
  price: {
    min: {
      type: Number,
      required: [true, 'Minimum price is required'],
      min: [0, 'Price cannot be negative']
    },
    max: {
      type: Number,
      required: [true, 'Maximum price is required'],
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: function(v) {
          return v >= this.price.min;
        },
        message: 'Maximum price must be greater than or equal to minimum price'
      }
    },
    average: {
      type: Number,
      required: [true, 'Average price is required'],
      min: [0, 'Price cannot be negative']
    },
    unit: {
      type: String,
      enum: ['kg', 'quintal', 'ton'],
      required: [true, 'Price unit is required']
    },
    currency: {
      type: String,
      default: 'INR',
      enum: ['INR', 'USD']
    }
  },
  volume: {
    type: Number,
    min: [0, 'Volume cannot be negative'],
    default: 0
  },
  trend: {
    type: String,
    enum: ['up', 'down', 'stable'],
    default: 'stable'
  },
  changePercent: {
    type: Number,
    default: 0
  },
  previousPrice: {
    type: Number,
    default: null
  },
  source: {
    type: String,
    trim: true,
    default: 'manual'
  },
  date: {
    type: Date,
    required: [true, 'Price date is required'],
    index: true,
    default: Date.now
  },
  verified: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
mandiPriceSchema.index({ crop: 1, 'market.city': 1, date: -1 });
mandiPriceSchema.index({ category: 1, date: -1 });
mandiPriceSchema.index({ 'market.city': 1, 'market.state': 1, date: -1 });
mandiPriceSchema.index({ date: -1 });
mandiPriceSchema.index({ crop: 1, date: -1 });
mandiPriceSchema.index({ verified: 1 });

// Compound index for efficient queries
mandiPriceSchema.index({ crop: 1, 'market.city': 1, 'market.state': 1, date: -1 });

// Pre-save middleware to calculate change percent
mandiPriceSchema.pre('save', function(next) {
  if (this.previousPrice && this.previousPrice > 0) {
    this.changePercent = ((this.price.average - this.previousPrice) / this.previousPrice) * 100;
    
    if (this.changePercent > 0) {
      this.trend = 'up';
    } else if (this.changePercent < 0) {
      this.trend = 'down';
    } else {
      this.trend = 'stable';
    }
  }
  next();
});

module.exports = mongoose.model('MandiPrice', mandiPriceSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439020",
  "crop": "Tomato",
  "category": "vegetables",
  "market": {
    "name": "Pune Agricultural Market",
    "city": "Pune",
    "state": "Maharashtra",
    "coordinates": {
      "lat": 18.5204,
      "lng": 73.8567
    }
  },
  "price": {
    "min": 45,
    "max": 65,
    "average": 55,
    "unit": "kg",
    "currency": "INR"
  },
  "volume": 5000,
  "trend": "up",
  "changePercent": 5.5,
  "previousPrice": 52,
  "source": "market-api",
  "date": "2024-01-15T00:00:00.000Z",
  "verified": true,
  "createdAt": "2024-01-15T08:00:00.000Z",
  "updatedAt": "2024-01-15T08:00:00.000Z"
}
```

---

## Reviews Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: [true, 'Order ID is required'],
    index: true
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required'],
    index: true
  },
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Farmer ID is required'],
    index: true
  },
  consumerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Consumer ID is required'],
    index: true
  },
  rating: {
    type: Number,
    required: [true, 'Rating is required'],
    min: [1, 'Rating must be at least 1'],
    max: [5, 'Rating cannot exceed 5'],
    index: true
  },
  title: {
    type: String,
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  comment: {
    type: String,
    maxlength: [1000, 'Comment cannot exceed 1000 characters']
  },
  images: [{
    type: String,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+/.test(v);
      },
      message: 'Invalid image URL'
    }
  }],
  helpful: {
    type: Number,
    default: 0,
    min: 0
  },
  verifiedPurchase: {
    type: Boolean,
    default: true,
    index: true
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'flagged'],
    default: 'pending',
    index: true
  },
  moderationNote: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
reviewSchema.index({ productId: 1, createdAt: -1 });
reviewSchema.index({ farmerId: 1, createdAt: -1 });
reviewSchema.index({ consumerId: 1, createdAt: -1 });
reviewSchema.index({ orderId: 1 }, { unique: true }); // One review per order
reviewSchema.index({ rating: 1 });
reviewSchema.index({ verifiedPurchase: 1, status: 1 });
reviewSchema.index({ status: 1, createdAt: -1 });

// Compound index to prevent duplicate reviews
reviewSchema.index({ consumerId: 1, productId: 1 }, { unique: true });

// Pre-save middleware to update product rating
reviewSchema.post('save', async function() {
  const Review = mongoose.model('Review');
  const Product = mongoose.model('Product');
  
  const reviews = await Review.find({ 
    productId: this.productId,
    status: 'approved'
  });
  
  if (reviews.length > 0) {
    const averageRating = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
    
    await Product.findByIdAndUpdate(this.productId, {
      'rating.average': Math.round(averageRating * 10) / 10,
      'rating.count': reviews.length
    });
  }
});

// Pre-save middleware to update farmer rating (if applicable)
reviewSchema.post('save', async function() {
  const Review = mongoose.model('Review');
  const User = mongoose.model('User');
  
  const reviews = await Review.find({ 
    farmerId: this.farmerId,
    status: 'approved'
  });
  
  if (reviews.length > 0) {
    const averageRating = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
    
    await User.findByIdAndUpdate(this.farmerId, {
      'farmerProfile.rating': Math.round(averageRating * 10) / 10
    });
  }
});

module.exports = mongoose.model('Review', reviewSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439021",
  "orderId": "507f1f77bcf86cd799439013",
  "productId": "507f1f77bcf86cd799439012",
  "farmerId": "507f1f77bcf86cd799439011",
  "consumerId": "507f1f77bcf86cd799439014",
  "rating": 5,
  "title": "Excellent quality tomatoes",
  "comment": "The tomatoes were fresh, organic, and exactly as described. Fast delivery and great packaging. Highly recommended!",
  "images": [
    "https://cdn.greentrace.com/reviews/tomato-review-1.jpg"
  ],
  "helpful": 12,
  "verifiedPurchase": true,
  "status": "approved",
  "createdAt": "2024-01-20T10:00:00.000Z",
  "updatedAt": "2024-01-20T10:00:00.000Z"
}
```

---

## Transactions Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  transactionNumber: {
    type: String,
    unique: true,
    required: true,
    index: true
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: [true, 'Order ID is required'],
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  type: {
    type: String,
    enum: ['payment', 'refund', 'payout'],
    required: [true, 'Transaction type is required'],
    index: true
  },
  amount: {
    type: Number,
    required: [true, 'Transaction amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  currency: {
    type: String,
    default: 'INR',
    enum: ['INR', 'USD']
  },
  paymentMethod: {
    type: String,
    enum: ['credit-card', 'debit-card', 'upi', 'netbanking', 'wallet', 'cod', 'bank-transfer'],
    required: [true, 'Payment method is required']
  },
  paymentGateway: {
    type: String,
    enum: ['stripe', 'razorpay', 'paytm', 'phonepe', 'cashfree', 'manual'],
    default: 'razorpay'
  },
  gatewayTransactionId: {
    type: String,
    default: null,
    index: true
  },
  gatewayResponse: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded'],
    default: 'pending',
    index: true
  },
  failureReason: {
    type: String,
    maxlength: [500, 'Failure reason cannot exceed 500 characters']
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  processedAt: {
    type: Date,
    default: null
  },
  refundedAt: {
    type: Date,
    default: null
  },
  refundAmount: {
    type: Number,
    default: 0,
    min: [0, 'Refund amount cannot be negative']
  },
  refundReason: {
    type: String,
    maxlength: [500, 'Refund reason cannot exceed 500 characters']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
transactionSchema.index({ transactionNumber: 1 }, { unique: true });
transactionSchema.index({ orderId: 1 });
transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index({ type: 1, status: 1 });
transactionSchema.index({ status: 1, createdAt: -1 });
transactionSchema.index({ gatewayTransactionId: 1 });
transactionSchema.index({ createdAt: -1 });

// Pre-save middleware to generate transaction number
transactionSchema.pre('save', async function(next) {
  if (!this.transactionNumber) {
    const count = await mongoose.model('Transaction').countDocuments();
    this.transactionNumber = `TXN-${new Date().getFullYear()}-${String(count + 1).padStart(8, '0')}`;
  }
  next();
});

// Pre-save middleware to set processedAt
transactionSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'completed' && !this.processedAt) {
    this.processedAt = new Date();
  }
  if (this.isModified('status') && this.status === 'refunded' && !this.refundedAt) {
    this.refundedAt = new Date();
  }
  next();
});

module.exports = mongoose.model('Transaction', transactionSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439015",
  "transactionNumber": "TXN-2024-00001234",
  "orderId": "507f1f77bcf86cd799439013",
  "userId": "507f1f77bcf86cd799439014",
  "type": "payment",
  "amount": 605,
  "currency": "INR",
  "paymentMethod": "upi",
  "paymentGateway": "razorpay",
  "gatewayTransactionId": "pay_abc123xyz",
  "gatewayResponse": {
    "id": "pay_abc123xyz",
    "status": "captured",
    "amount": 60500,
    "currency": "INR"
  },
  "status": "completed",
  "metadata": {
    "device": "mobile",
    "ip": "192.168.1.1"
  },
  "processedAt": "2024-01-15T10:30:00.000Z",
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

---

## Notifications Schema

### Schema Definition

```javascript
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  type: {
    type: String,
    enum: [
      'order',
      'question',
      'answer',
      'message',
      'price-alert',
      'review',
      'article',
      'system',
      'payment',
      'consultation'
    ],
    required: [true, 'Notification type is required'],
    index: true
  },
  title: {
    type: String,
    required: [true, 'Notification title is required'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  message: {
    type: String,
    required: [true, 'Notification message is required'],
    maxlength: [500, 'Message cannot exceed 500 characters']
  },
  link: {
    type: String,
    validate: {
      validator: function(v) {
        return !v || /^https?:\/\/.+/.test(v) || v.startsWith('/');
      },
      message: 'Invalid link format'
    }
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  read: {
    type: Boolean,
    default: false,
    index: true
  },
  readAt: {
    type: Date,
    default: null
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium',
    index: true
  },
  expiresAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1, createdAt: -1 });
notificationSchema.index({ read: 1, createdAt: -1 });
notificationSchema.index({ type: 1, createdAt: -1 });
notificationSchema.index({ priority: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index for auto-deletion

// Pre-save middleware to set readAt
notificationSchema.pre('save', function(next) {
  if (this.isModified('read') && this.read && !this.readAt) {
    this.readAt = new Date();
  }
  if (this.isModified('read') && !this.read) {
    this.readAt = null;
  }
  next();
});

module.exports = mongoose.model('Notification', notificationSchema);
```

### Example Document

```json
{
  "_id": "507f1f77bcf86cd799439022",
  "userId": "507f1f77bcf86cd799439014",
  "type": "order",
  "title": "Order Confirmed",
  "message": "Your order GT-2024-000123 has been confirmed and is being processed.",
  "link": "/dashboard/orders/507f1f77bcf86cd799439013",
  "metadata": {
    "orderId": "507f1f77bcf86cd799439013",
    "orderNumber": "GT-2024-000123"
  },
  "read": false,
  "readAt": null,
  "priority": "high",
  "expiresAt": null,
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

---

## Schema Relationships Summary

### Relationships Diagram

```
Users (Farmers)
    ↓ (1:N)
Products
    ↓ (1:N)
Orders ──→ Transactions
    ↓ (1:1)
Reviews

Users (Farmers)
    ↓ (1:N)
Questions
    ↓ (1:N)
Answers ←── Users (Experts)

Users (Experts)
    ↓ (1:N)
Articles

Orders ──→ Notifications
Questions ──→ Notifications
Answers ──→ Notifications
```

### Key Relationships

1. **Users → Products**: One farmer can have many products
2. **Users → Orders**: One consumer can have many orders
3. **Users → Questions**: One farmer can ask many questions
4. **Users → Answers**: One expert can provide many answers
5. **Users → Articles**: One expert can write many articles
6. **Products → Orders**: One product can be in many orders (via items array)
7. **Orders → Transactions**: One order has one transaction
8. **Orders → Reviews**: One order can have one review
9. **Questions → Answers**: One question can have many answers
10. **Users → Notifications**: One user can have many notifications

---

## Indexing Strategy Summary

### Performance Optimization Indexes

**Single Field Indexes:**
- Email, role, status fields (high query frequency)
- Timestamps (for sorting)
- Foreign keys (for joins)

**Compound Indexes:**
- `{ farmerId: 1, status: 1 }` - Filter products by farmer and status
- `{ category: 1, status: 1 }` - Filter products by category and status
- `{ userId: 1, read: 1, createdAt: -1 }` - Get unread notifications

**Text Indexes:**
- Products: name, description, tags
- Questions: subject, description, tags
- Articles: title, content, excerpt, tags

**TTL Indexes:**
- Notifications: expiresAt (auto-delete expired notifications)

---

## Validation Rules Summary

### Common Validations

1. **Required Fields**: All critical fields marked as required
2. **String Length**: Max length constraints on text fields
3. **Number Ranges**: Min/max constraints on numeric fields
4. **Enums**: Restricted values for status, type fields
5. **Email Format**: Regex validation for email addresses
6. **URL Format**: Validation for image/document URLs
7. **Date Validation**: Future/past date constraints
8. **Unique Constraints**: Email, orderNumber, transactionNumber, etc.

---

## Default Values Summary

### Common Defaults

- `status`: Usually 'pending' or 'draft'
- `isActive`: true
- `verified`: false
- `views`, `likes`, `favorites`: 0
- `rating.average`: 0
- `createdAt`, `updatedAt`: Auto-managed by Mongoose
- `currency`: 'INR'
- `priority`: 'medium'

---

*Schema Version: 1.0*  
*Last Updated: 2024*  
*Mongoose Version: 7.0+*
