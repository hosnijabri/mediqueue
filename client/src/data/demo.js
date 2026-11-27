// ─────────────────────────────────────────────────────────────────────────────
// DEMO DATA — Phase 1 only.
// This data is STATIC and FAKE. It is used so the UI looks realistic
// while we build the real database (Phase 3) and API (Phase 4).
// Every item here will eventually come from the PostgreSQL database.
// ─────────────────────────────────────────────────────────────────────────────

export const departments = [
  {
    id: 1,
    slug: 'cardiology',
    name: { en: 'Cardiology', ar: 'أمراض القلب' },
    description: {
      en: 'Heart and cardiovascular system specialists.',
      ar: 'متخصصون في القلب والجهاز الوعائي الدموي.',
    },
    icon: 'Heart',        // Lucide icon name
    color: 'rose',        // Tailwind color family for accents
    doctorCount: 4,
  },
  {
    id: 2,
    slug: 'dermatology',
    name: { en: 'Dermatology', ar: 'الأمراض الجلدية' },
    description: {
      en: 'Skin, hair, and nail conditions and treatments.',
      ar: 'أمراض وعلاجات الجلد والشعر والأظافر.',
    },
    icon: 'Sparkles',
    color: 'amber',
    doctorCount: 3,
  },
  {
    id: 3,
    slug: 'neurology',
    name: { en: 'Neurology', ar: 'طب الأعصاب' },
    description: {
      en: 'Brain, spine, and nervous system disorders.',
      ar: 'اضطرابات الدماغ والعمود الفقري والجهاز العصبي.',
    },
    icon: 'Brain',
    color: 'violet',
    doctorCount: 3,
  },
  {
    id: 4,
    slug: 'orthopedics',
    name: { en: 'Orthopedics', ar: 'جراحة العظام' },
    description: {
      en: 'Bones, joints, muscles, and related injuries.',
      ar: 'العظام والمفاصل والعضلات والإصابات المرتبطة بها.',
    },
    icon: 'Bone',
    color: 'blue',
    doctorCount: 4,
  },
  {
    id: 5,
    slug: 'pediatrics',
    name: { en: 'Pediatrics', ar: 'طب الأطفال' },
    description: {
      en: 'Medical care for infants, children, and adolescents.',
      ar: 'الرعاية الطبية للرضع والأطفال والمراهقين.',
    },
    icon: 'Baby',
    color: 'green',
    doctorCount: 5,
  },
  {
    id: 6,
    slug: 'ophthalmology',
    name: { en: 'Ophthalmology', ar: 'طب العيون' },
    description: {
      en: 'Eye health, vision correction, and eye surgery.',
      ar: 'صحة العيون وتصحيح البصر وجراحات العيون.',
    },
    icon: 'Eye',
    color: 'cyan',
    doctorCount: 3,
  },
  {
    id: 7,
    slug: 'general',
    name: { en: 'General Medicine', ar: 'الطب العام' },
    description: {
      en: 'Primary care and general health consultations.',
      ar: 'الرعاية الأولية والاستشارات الصحية العامة.',
    },
    icon: 'Stethoscope',
    color: 'teal',
    doctorCount: 6,
  },
  {
    id: 8,
    slug: 'radiology',
    name: { en: 'Radiology', ar: 'الأشعة' },
    description: {
      en: 'Medical imaging, X-rays, MRI, and CT scans.',
      ar: 'التصوير الطبي والأشعة السينية والرنين المغناطيسي والتصوير المقطعي.',
    },
    icon: 'ScanLine',
    color: 'indigo',
    doctorCount: 2,
  },
];

export const doctors = [
  // Cardiology
  {
    id: 1,
    departmentId: 1,
    name: { en: 'Dr. Ahmed Al-Rashid', ar: 'د. أحمد الرشيد' },
    specialization: { en: 'Interventional Cardiologist', ar: 'طبيب قلب تداخلي' },
    experience: 14,
    avatar: null,   // Will be replaced with real photos in production
    isAvailable: true,
    patientsToday: 8,
    rating: 4.9,
    bio: {
      en: 'Specialist in coronary artery disease, angioplasty, and heart failure management.',
      ar: 'متخصص في أمراض الشريان التاجي ورأب الوعاء وإدارة فشل القلب.',
    },
  },
  {
    id: 2,
    departmentId: 1,
    name: { en: 'Dr. Mariem Ben Ali', ar: 'د. مريم بن علي' },
    specialization: { en: 'Cardiac Electrophysiologist', ar: 'طبيبة فيزيولوجيا كهربية قلبية' },
    experience: 10,
    avatar: null,
    isAvailable: false,
    patientsToday: 6,
    rating: 4.8,
    bio: {
      en: 'Expert in heart rhythm disorders, pacemakers, and ablation procedures.',
      ar: 'خبيرة في اضطرابات ضربات القلب وأجهزة تنظيم القلب وإجراءات الاستئصال.',
    },
  },
  // Dermatology
  {
    id: 3,
    departmentId: 2,
    name: { en: 'Dr. Sami Khalil', ar: 'د. سامي خليل' },
    specialization: { en: 'Dermatologist & Cosmetologist', ar: 'طبيب جلدية وتجميل' },
    experience: 8,
    avatar: null,
    isAvailable: true,
    patientsToday: 12,
    rating: 4.7,
    bio: {
      en: 'Specialist in acne, eczema, psoriasis, and cosmetic dermatology procedures.',
      ar: 'متخصص في حب الشباب والأكزيما والصدفية وإجراءات الجلدية التجميلية.',
    },
  },
  {
    id: 4,
    departmentId: 2,
    name: { en: 'Dr. Yasmine Trabelsi', ar: 'د. ياسمين الطرابلسي' },
    specialization: { en: 'Pediatric Dermatologist', ar: 'طبيبة جلدية أطفال' },
    experience: 7,
    avatar: null,
    isAvailable: true,
    patientsToday: 9,
    rating: 4.9,
    bio: {
      en: 'Focused on skin conditions affecting infants and children.',
      ar: 'متخصصة في أمراض الجلد التي تصيب الرضع والأطفال.',
    },
  },
  // Neurology
  {
    id: 5,
    departmentId: 3,
    name: { en: 'Dr. Karim Mansour', ar: 'د. كريم منصور' },
    specialization: { en: 'Neurologist', ar: 'طبيب أعصاب' },
    experience: 16,
    avatar: null,
    isAvailable: true,
    patientsToday: 7,
    rating: 4.9,
    bio: {
      en: 'Expert in epilepsy, stroke management, and neurodegenerative diseases.',
      ar: 'خبير في الصرع وإدارة السكتة الدماغية والأمراض التنكسية العصبية.',
    },
  },
  // General Medicine
  {
    id: 6,
    departmentId: 7,
    name: { en: 'Dr. Sara Bouaziz', ar: 'د. سارة بوعزيز' },
    specialization: { en: 'General Practitioner', ar: 'طبيبة عامة' },
    experience: 5,
    avatar: null,
    isAvailable: true,
    patientsToday: 15,
    rating: 4.6,
    bio: {
      en: 'Primary care physician focusing on preventive medicine and chronic disease management.',
      ar: 'طبيبة رعاية أولية تركز على الطب الوقائي وإدارة الأمراض المزمنة.',
    },
  },
  // Pediatrics
  {
    id: 7,
    departmentId: 5,
    name: { en: 'Dr. Youssef Amara', ar: 'د. يوسف عمارة' },
    specialization: { en: 'Pediatrician', ar: 'طبيب أطفال' },
    experience: 11,
    avatar: null,
    isAvailable: true,
    patientsToday: 10,
    rating: 4.8,
    bio: {
      en: 'Caring for children from newborn through adolescence with a gentle approach.',
      ar: 'يرعى الأطفال من الولادة حتى المراهقة بأسلوب لطيف.',
    },
  },
  // Orthopedics
  {
    id: 8,
    departmentId: 4,
    name: { en: 'Dr. Nour El-Din Hassan', ar: 'د. نور الدين حسن' },
    specialization: { en: 'Orthopedic Surgeon', ar: 'جراح عظام' },
    experience: 13,
    avatar: null,
    isAvailable: false,
    patientsToday: 5,
    rating: 4.7,
    bio: {
      en: 'Specialist in joint replacement, sports injuries, and spinal disorders.',
      ar: 'متخصص في استبدال المفاصل وإصابات الرياضة واضطرابات العمود الفقري.',
    },
  },
];

// Demo queue data — shows what a live queue looks like
export const demoQueue = [
  { ticketNumber: 42, status: 'in_progress', name: 'Ali Hassan',    waitMins: 0  },
  { ticketNumber: 43, status: 'called',      name: 'Fatima Zahra',  waitMins: 5  },
  { ticketNumber: 44, status: 'waiting',     name: 'Omar Khelil',   waitMins: 15 },
  { ticketNumber: 45, status: 'waiting',     name: 'Rania Slim',    waitMins: 25 },
  { ticketNumber: 46, status: 'waiting',     name: 'Tarek Mejri',   waitMins: 35 },
];

// Hospital statistics for the home page hero section
export const hospitalStats = {
  patients:    '12,400+',
  doctors:     '48',
  departments: '12',
  avgWait:     '18',
};
