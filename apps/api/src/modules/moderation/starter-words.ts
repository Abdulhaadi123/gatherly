/**
 * What is blocked until the moderators keep their own list (admin panel, "Blocked words"). Only
 * slurs, threats and what sexualises children: ordinary swearing is left to reports.
 */
export const STARTER_WORDS: readonly string[] = [
  // English
  'nigger*',
  'nigga*',
  'faggot*',
  'kike',
  'kikes',
  'tranny',
  'trannies',
  'kill yourself',
  'kys',
  'child porn*',
  'childporn*',
  'kiddie porn*',
  // Roman Urdu
  'madarchod*',
  'maderchod*',
  'behenchod*',
  'bhenchod*',
  'behnchod*',
  'bhosdike',
  'bhosdi*',
  'chutiya*',
  'gashti',
  'randi',
  // Urdu
  'مادرچود',
  'بہن چود',
  'بھوسڑی',
  // Arabic
  'شرموطة',
  'قحبة',
];
