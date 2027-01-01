import { CategoryModel } from '../schemas/category.schema.js';

const INITIAL_CATEGORIES = [
  {
    name: 'Rice',
    slug: 'rice',
    description: 'Indian Basmati and Non-Basmati export rice varieties.',
    isActive: true,
    sortOrder: 1,
  },
  {
    name: 'Soybean',
    slug: 'soybean',
    description: 'Indian Non-GMO yellow soybeans and processed soybean derivatives.',
    isActive: true,
    sortOrder: 2,
  },
] as const;

export async function seedCategories(): Promise<number> {
  let count = 0;
  for (const cat of INITIAL_CATEGORIES) {
    await CategoryModel.findOneAndUpdate(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true, new: true, runValidators: true },
    );
    count += 1;
  }
  return count;
}
