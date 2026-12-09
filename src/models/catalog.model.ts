import mongoose, { Schema } from 'mongoose';

const CategorySchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    icon: String,
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const MenuItemSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    description: { type: String, default: '' },
    images: [{ type: String }],
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 },
    taxPercent: { type: Number, default: 5 },
    preparationTimeMinutes: { type: Number, default: 20 },
    isVegetarian: { type: Boolean, default: false },
    spiceLevel: { type: String, enum: ['MILD', 'MEDIUM', 'HOT'], default: 'MEDIUM' },
    isAvailable: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    rating: { type: Number, default: 0 },
    orderCount: { type: Number, default: 0 },
    modifiers: [{ name: String, options: [{ name: String, price: Number }] }],
  },
  { timestamps: true },
);

MenuItemSchema.index({ restaurantId: 1, isAvailable: 1, isActive: 1 });
export const CategoryModel = mongoose.models.Category || mongoose.model('Category', CategorySchema);
export const MenuItemModel = mongoose.models.MenuItem || mongoose.model('MenuItem', MenuItemSchema);
