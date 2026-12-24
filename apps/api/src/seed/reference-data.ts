/**
 * Reference data every environment needs: cities, skills, conversation-starter questions, interests.
 * Wording is our own. Edit here, then run the seed again: it is idempotent (safe to repeat).
 */
export interface CitySeed {
  name: string;
  nameAr: string;
  country: string;
  /** The city's centre, to tell whether someone is away from it. */
  latitude: number;
  longitude: number;
}

export const CITIES: CitySeed[] = [
  { name: 'Multan', nameAr: 'ملتان', country: 'PK', latitude: 30.2, longitude: 71.47 },
  { name: 'Lahore', nameAr: 'لاهور', country: 'PK', latitude: 31.52, longitude: 74.36 },
  { name: 'Karachi', nameAr: 'كراتشي', country: 'PK', latitude: 24.86, longitude: 67.01 },
  { name: 'Islamabad', nameAr: 'إسلام آباد', country: 'PK', latitude: 33.68, longitude: 73.05 },
  { name: 'Rawalpindi', nameAr: 'راولبندي', country: 'PK', latitude: 33.57, longitude: 73.02 },
  { name: 'Faisalabad', nameAr: 'فيصل آباد', country: 'PK', latitude: 31.45, longitude: 73.13 },
  { name: 'Peshawar', nameAr: 'بيشاور', country: 'PK', latitude: 34.02, longitude: 71.52 },
  { name: 'Quetta', nameAr: 'كويتا', country: 'PK', latitude: 30.18, longitude: 66.98 },
];

export interface SkillSeed {
  slug: string;
  nameEn: string;
  nameAr: string;
  category: string;
  isFeatured?: boolean;
}

export const SKILLS: SkillSeed[] = [
  // Creative (the quick-pick chips)
  {
    slug: 'photography',
    nameEn: 'Photography',
    nameAr: 'التصوير',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'video-editing',
    nameEn: 'Video Editing',
    nameAr: 'مونتاج الفيديو',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'filmmaking',
    nameEn: 'Filmmaking',
    nameAr: 'صناعة الأفلام',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'graphic-design',
    nameEn: 'Graphic Design',
    nameAr: 'التصميم الجرافيكي',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'ui-ux',
    nameEn: 'UI/UX',
    nameAr: 'تصميم الواجهات',
    category: 'creative',
    isFeatured: true,
  },
  { slug: 'drawing', nameEn: 'Drawing', nameAr: 'الرسم', category: 'creative', isFeatured: true },
  {
    slug: 'painting',
    nameEn: 'Painting',
    nameAr: 'التلوين',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'calligraphy',
    nameEn: 'Calligraphy',
    nameAr: 'الخط',
    category: 'creative',
    isFeatured: true,
  },
  {
    slug: 'music-production',
    nameEn: 'Music Production',
    nameAr: 'إنتاج الموسيقى',
    category: 'creative',
  },
  { slug: 'guitar', nameEn: 'Guitar', nameAr: 'الجيتار', category: 'creative' },
  { slug: 'piano', nameEn: 'Piano', nameAr: 'البيانو', category: 'creative' },
  { slug: 'singing', nameEn: 'Singing', nameAr: 'الغناء', category: 'creative' },
  { slug: 'writing', nameEn: 'Writing', nameAr: 'الكتابة', category: 'creative' },
  { slug: 'poetry', nameEn: 'Poetry', nameAr: 'الشعر', category: 'creative' },
  // Tech and business
  { slug: 'programming', nameEn: 'Programming', nameAr: 'البرمجة', category: 'tech' },
  { slug: 'web-development', nameEn: 'Web Development', nameAr: 'تطوير الويب', category: 'tech' },
  { slug: 'mobile-apps', nameEn: 'Mobile Apps', nameAr: 'تطبيقات الجوال', category: 'tech' },
  { slug: 'data-analysis', nameEn: 'Data Analysis', nameAr: 'تحليل البيانات', category: 'tech' },
  { slug: 'spreadsheets', nameEn: 'Spreadsheets', nameAr: 'جداول البيانات', category: 'tech' },
  { slug: 'marketing', nameEn: 'Marketing', nameAr: 'التسويق', category: 'business' },
  { slug: 'public-speaking', nameEn: 'Public Speaking', nameAr: 'الإلقاء', category: 'business' },
  {
    slug: 'entrepreneurship',
    nameEn: 'Entrepreneurship',
    nameAr: 'ريادة الأعمال',
    category: 'business',
  },
  // Languages
  { slug: 'english', nameEn: 'English', nameAr: 'الإنجليزية', category: 'language' },
  { slug: 'arabic', nameEn: 'Arabic', nameAr: 'العربية', category: 'language' },
  { slug: 'urdu', nameEn: 'Urdu', nameAr: 'الأردية', category: 'language' },
  { slug: 'french', nameEn: 'French', nameAr: 'الفرنسية', category: 'language' },
  // Life and sport
  { slug: 'cooking', nameEn: 'Cooking', nameAr: 'الطبخ', category: 'life' },
  { slug: 'baking', nameEn: 'Baking', nameAr: 'الخبز', category: 'life' },
  { slug: 'gardening', nameEn: 'Gardening', nameAr: 'البستنة', category: 'life' },
  { slug: 'fitness', nameEn: 'Fitness', nameAr: 'اللياقة البدنية', category: 'sport' },
  { slug: 'yoga', nameEn: 'Yoga', nameAr: 'اليوغا', category: 'sport' },
  { slug: 'football', nameEn: 'Football', nameAr: 'كرة القدم', category: 'sport' },
  { slug: 'cricket', nameEn: 'Cricket', nameAr: 'الكريكت', category: 'sport' },
  { slug: 'badminton', nameEn: 'Badminton', nameAr: 'الريشة الطائرة', category: 'sport' },
  { slug: 'chess', nameEn: 'Chess', nameAr: 'الشطرنج', category: 'sport' },
  { slug: 'board-games', nameEn: 'Board games', nameAr: 'ألعاب الطاولة', category: 'sport' },
];

export interface PromptSeed {
  textEn: string;
  textAr: string;
}

/** Conversation starters: short sentences a person finishes about themselves. */
export const PROMPT_QUESTIONS: PromptSeed[] = [
  { textEn: 'The best meal I ever had was…', textAr: 'أفضل وجبة تناولتها كانت…' },
  {
    textEn: 'A skill I would love to learn this year is…',
    textAr: 'مهارة أتمنى تعلمها هذا العام هي…',
  },
  {
    textEn: 'My perfect weekend looks like…',
    textAr: 'عطلة نهاية الأسبوع المثالية بالنسبة لي هي…',
  },
  { textEn: 'You can always get me to say yes with…', textAr: 'تستطيع إقناعي بالموافقة دائمًا بـ…' },
  { textEn: 'Something small that makes my day better is…', textAr: 'شيء صغير يحسّن يومي هو…' },
  {
    textEn: 'The last thing that made me laugh out loud was…',
    textAr: 'آخر ما أضحكني بصوت عالٍ كان…',
  },
  {
    textEn: 'A place in my city everyone should visit is…',
    textAr: 'مكان في مدينتي يجب على الجميع زيارته هو…',
  },
  { textEn: 'I am weirdly good at…', textAr: 'أنا بارع بشكل غريب في…' },
  { textEn: 'My go-to karaoke song is…', textAr: 'أغنيتي المفضلة للكاريوكي هي…' },
  { textEn: 'I get way too excited about…', textAr: 'أتحمس كثيرًا لـ…' },
  {
    textEn: 'A book, show or film I keep recommending is…',
    textAr: 'كتاب أو مسلسل أو فيلم أستمر بترشيحه هو…',
  },
  { textEn: 'The best advice I ever got was…', textAr: 'أفضل نصيحة تلقيتها كانت…' },
  { textEn: 'On a free evening you will find me…', textAr: 'في أمسية فارغة ستجدني…' },
  { textEn: 'A tradition I love is…', textAr: 'تقليد أحبه هو…' },
  { textEn: 'I would teach a class on…', textAr: 'لو أعطيت دورة فستكون عن…' },
  { textEn: 'My ideal first meetup is…', textAr: 'أول لقاء مثالي بالنسبة لي هو…' },
  { textEn: 'Something on my bucket list is…', textAr: 'شيء في قائمة أمنياتي هو…' },
  { textEn: 'I am proud of…', textAr: 'أنا فخور بـ…' },
  { textEn: 'My friends would describe me as…', textAr: 'سيصفني أصدقائي بأنني…' },
  {
    textEn: 'The hobby I would pick up if I had more time is…',
    textAr: 'الهواية التي سأبدأها لو توفر لي وقت أكثر هي…',
  },
];

export interface InterestSeed {
  slug: string;
  nameEn: string;
  nameAr: string;
}

export const INTERESTS: InterestSeed[] = [
  { slug: 'coffee', nameEn: 'Coffee', nameAr: 'القهوة' },
  { slug: 'tea', nameEn: 'Tea', nameAr: 'الشاي' },
  { slug: 'food', nameEn: 'Food', nameAr: 'الطعام' },
  { slug: 'travel', nameEn: 'Travel', nameAr: 'السفر' },
  { slug: 'hiking', nameEn: 'Hiking', nameAr: 'المشي في الطبيعة' },
  { slug: 'board-games', nameEn: 'Board games', nameAr: 'ألعاب الطاولة' },
  { slug: 'video-games', nameEn: 'Video games', nameAr: 'ألعاب الفيديو' },
  { slug: 'movies', nameEn: 'Movies', nameAr: 'الأفلام' },
  { slug: 'music', nameEn: 'Music', nameAr: 'الموسيقى' },
  { slug: 'books', nameEn: 'Books', nameAr: 'الكتب' },
  { slug: 'art', nameEn: 'Art', nameAr: 'الفن' },
  { slug: 'fashion', nameEn: 'Fashion', nameAr: 'الموضة' },
  { slug: 'fitness', nameEn: 'Fitness', nameAr: 'اللياقة' },
  { slug: 'running', nameEn: 'Running', nameAr: 'الجري' },
  { slug: 'cycling', nameEn: 'Cycling', nameAr: 'ركوب الدراجات' },
  { slug: 'sports', nameEn: 'Sports', nameAr: 'الرياضة' },
  { slug: 'technology', nameEn: 'Technology', nameAr: 'التكنولوجيا' },
  { slug: 'startups', nameEn: 'Startups', nameAr: 'الشركات الناشئة' },
  { slug: 'volunteering', nameEn: 'Volunteering', nameAr: 'العمل التطوعي' },
  { slug: 'photography', nameEn: 'Photography', nameAr: 'التصوير' },
  { slug: 'cooking', nameEn: 'Cooking', nameAr: 'الطبخ' },
  { slug: 'pets', nameEn: 'Pets', nameAr: 'الحيوانات الأليفة' },
  { slug: 'languages', nameEn: 'Languages', nameAr: 'اللغات' },
  { slug: 'history', nameEn: 'History', nameAr: 'التاريخ' },
  { slug: 'nature', nameEn: 'Nature', nameAr: 'الطبيعة' },
];
