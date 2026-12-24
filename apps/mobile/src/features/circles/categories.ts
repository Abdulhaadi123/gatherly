import type Ionicons from '@expo/vector-icons/Ionicons';

/** The twelve circle categories, in the order the create form and the filter list show them. */
export const CIRCLE_CATEGORIES = [
  'TECHNOLOGY',
  'BUSINESS',
  'ARTS_CULTURE',
  'SPORTS_FITNESS',
  'EDUCATION',
  'SOCIAL',
  'HOBBIES',
  'GAMING',
  'FOOD_COOKING',
  'TRAVEL_OUTDOORS',
  'WELLNESS',
  'OTHER',
] as const;
export type CircleCategory = (typeof CIRCLE_CATEGORIES)[number];

type IconName = keyof typeof Ionicons.glyphMap;

/** The little badge on a circle's cover. */
export const CATEGORY_ICON: Record<CircleCategory, IconName> = {
  TECHNOLOGY: 'hardware-chip-outline',
  BUSINESS: 'briefcase-outline',
  ARTS_CULTURE: 'color-palette-outline',
  SPORTS_FITNESS: 'barbell-outline',
  EDUCATION: 'school-outline',
  SOCIAL: 'chatbubbles-outline',
  HOBBIES: 'camera-outline',
  GAMING: 'game-controller-outline',
  FOOD_COOKING: 'restaurant-outline',
  TRAVEL_OUTDOORS: 'airplane-outline',
  WELLNESS: 'leaf-outline',
  OTHER: 'sparkles-outline',
};

/** i18n key of a category's name. */
export const categoryLabelKey = (category: string) => `circles.category.${category}`;
