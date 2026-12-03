import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IInstagramPost extends Document {
  caption: string;
  handle: string;
  imageUrl: string;
  isReel: boolean;
  likesCount: number;
  products: mongoose.Types.ObjectId[];
  displayOrder: number;
  isActive: boolean;
}

const instagramPostSchema = new Schema<IInstagramPost>(
  {
    caption: { type: String, required: true },
    handle: { type: String, default: '@artisticfusion.in' },
    imageUrl: { type: String, required: true },
    isReel: { type: Boolean, default: false },
    likesCount: { type: Number, default: 280 },
    products: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
);

const InstagramPost: Model<IInstagramPost> =
  mongoose.models.InstagramPost ||
  mongoose.model<IInstagramPost>('InstagramPost', instagramPostSchema);
export default InstagramPost;
