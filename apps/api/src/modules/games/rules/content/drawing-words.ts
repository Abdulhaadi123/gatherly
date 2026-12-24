/** Things anybody can draw in a minute, in both languages. A guess in either one counts. */
const PAIRS: [en: string, ar: string][] = [
  ['cat', 'قطة'], ['dog', 'كلب'], ['fish', 'سمكة'], ['bird', 'طائر'], ['camel', 'جمل'],
  ['horse', 'حصان'], ['elephant', 'فيل'], ['snake', 'ثعبان'], ['spider', 'عنكبوت'], ['turtle', 'سلحفاة'],
  ['butterfly', 'فراشة'], ['rabbit', 'أرنب'], ['lion', 'أسد'], ['giraffe', 'زرافة'], ['bee', 'نحلة'],
  ['tree', 'شجرة'], ['flower', 'زهرة'], ['cactus', 'صبار'], ['leaf', 'ورقة شجر'], ['mushroom', 'فطر'],
  ['sun', 'شمس'], ['moon', 'قمر'], ['star', 'نجمة'], ['cloud', 'سحابة'], ['rain', 'مطر'],
  ['rainbow', 'قوس قزح'], ['snowman', 'رجل ثلج'], ['mountain', 'جبل'], ['island', 'جزيرة'], ['volcano', 'بركان'],
  ['house', 'بيت'], ['door', 'باب'], ['window', 'نافذة'], ['bridge', 'جسر'], ['castle', 'قلعة'],
  ['tent', 'خيمة'], ['mosque', 'مسجد'], ['lighthouse', 'منارة'], ['ladder', 'سلم'], ['key', 'مفتاح'],
  ['car', 'سيارة'], ['bus', 'حافلة'], ['bicycle', 'دراجة'], ['train', 'قطار'], ['boat', 'قارب'],
  ['plane', 'طائرة'], ['rocket', 'صاروخ'], ['balloon', 'بالون'], ['helicopter', 'مروحية'], ['truck', 'شاحنة'],
  ['apple', 'تفاحة'], ['banana', 'موزة'], ['mango', 'مانجو'], ['watermelon', 'بطيخ'], ['pineapple', 'أناناس'],
  ['carrot', 'جزرة'], ['egg', 'بيضة'], ['pizza', 'بيتزا'], ['burger', 'برغر'], ['ice cream', 'آيس كريم'],
  ['cake', 'كعكة'], ['bread', 'خبز'], ['tea', 'شاي'], ['coffee', 'قهوة'], ['bottle', 'زجاجة'],
  ['spoon', 'ملعقة'], ['fork', 'شوكة'], ['knife', 'سكين'], ['table', 'طاولة'], ['chair', 'كرسي'],
  ['bed', 'سرير'], ['lamp', 'مصباح'], ['clock', 'ساعة'], ['book', 'كتاب'], ['pencil', 'قلم رصاص'],
  ['scissors', 'مقص'], ['umbrella', 'مظلة'], ['glasses', 'نظارة'], ['hat', 'قبعة'], ['shoe', 'حذاء'],
  ['shirt', 'قميص'], ['ring', 'خاتم'], ['crown', 'تاج'], ['bag', 'حقيبة'], ['gift', 'هدية'],
  ['phone', 'هاتف'], ['camera', 'كاميرا'], ['television', 'تلفاز'], ['computer', 'حاسوب'], ['robot', 'روبوت'],
  ['guitar', 'غيتار'], ['drum', 'طبل'], ['football', 'كرة قدم'], ['cricket bat', 'مضرب كريكت'], ['kite', 'طائرة ورقية'],
  ['trophy', 'كأس'], ['dice', 'نرد'], ['swing', 'أرجوحة'], ['hammer', 'مطرقة'], ['candle', 'شمعة'],
  ['fire', 'نار'], ['map', 'خريطة'], ['flag', 'علم'], ['heart', 'قلب'], ['eye', 'عين'],
  ['hand', 'يد'], ['tooth', 'سن'], ['skeleton', 'هيكل عظمي'], ['ghost', 'شبح'], ['pyramid', 'هرم'],
  ['anchor', 'مرساة'], ['fan', 'مروحة'], ['mirror', 'مرآة'], ['envelope', 'ظرف'], ['battery', 'بطارية'],
]; // prettier-ignore

export const DRAWING_WORDS = PAIRS.map(([en, ar]) => ({ en, ar }));
