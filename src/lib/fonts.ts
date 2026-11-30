export interface FontOption {
  id: string;
  label: string;
  family: string;
  category: string;
}

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Alex+Brush&family=Allura&family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Aref+Ruqaa:wght@400;700&family=Blinker:wght@200;300;400;600;700&family=Cairo:wght@300;400;600;700&family=Cinzel:wght@400;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700&family=El+Messiri:wght@400;500;600;700&family=Great+Vibes&family=Gulzar&family=Lateef:wght@300;400;600;700&family=Marhey:wght@400;600;700&family=Mirza:wght@400;600;700&family=Montserrat:wght@200;300;400;500;600;700&family=Noto+Naskh+Arabic:wght@400;600;700&family=PT+Serif:ital,wght@0,400;0,700;1,400;1,700&family=Parisienne&family=Pinyon+Script&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700&family=Rakkas&family=Reem+Kufi:wght@400;600;700&family=Sacramento&family=Scheherazade+New:wght@400;700&family=Tajawal:wght@300;400;500;700&display=swap';

export const ENGLISH_FONTS: FontOption[] = [
  {
    id: 'sacramento',
    label: 'Sacramento (Delicate Monoline Script)',
    family: "'Sacramento', cursive",
    category: 'Script'
  },
  {
    id: 'greatvibes',
    label: 'Great Vibes (Classic Flowing Calligraphy)',
    family: "'Great Vibes', cursive",
    category: 'Script'
  },
  {
    id: 'alexbrush',
    label: 'Alex Brush (Signature Brush Script)',
    family: "'Alex Brush', cursive",
    category: 'Script'
  },
  {
    id: 'pinyon',
    label: 'Pinyon Script (Aristocratic Formal Script)',
    family: "'Pinyon Script', cursive",
    category: 'Script'
  },
  {
    id: 'allura',
    label: 'Allura (Soft Romantic Calligraphy)',
    family: "'Allura', cursive",
    category: 'Script'
  },
  {
    id: 'parisienne',
    label: 'Parisienne (Light Parisian Script)',
    family: "'Parisienne', cursive",
    category: 'Script'
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond (Luxury Editorial Serif)',
    family: "'Cormorant Garamond', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'ptserif',
    label: 'PT Serif (Evite Classic Serif)',
    family: "'PT Serif', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'playfair',
    label: 'Playfair Display (High-Contrast Serif)',
    family: "'Playfair Display', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'cinzel',
    label: 'Cinzel (Regal Engraved Capitals)',
    family: "'Cinzel', Georgia, serif",
    category: 'Serif'
  }
];

export const ARABIC_FONTS: FontOption[] = [
  {
    id: 'arefruqaa',
    label: 'Aref Ruqaa — عارف رقعة (Calligraphic Ruqaa)',
    family: "'Aref Ruqaa', serif",
    category: 'Calligraphy'
  },
  {
    id: 'amiri',
    label: 'Amiri — أميري (Classic Royal Naskh)',
    family: "'Amiri', serif",
    category: 'Classic Naskh'
  },
  {
    id: 'elmessiri',
    label: 'El Messiri — المسيري (Graceful Calligraphic)',
    family: "'El Messiri', sans-serif",
    category: 'Calligraphy'
  },
  {
    id: 'reemkufi',
    label: 'Reem Kufi — ريم كوفي (Ornamental Kufi)',
    family: "'Reem Kufi', sans-serif",
    category: 'Kufi'
  },
  {
    id: 'rakkas',
    label: 'Rakkas — رقّاص (Bold Display Ruqaa)',
    family: "'Rakkas', serif",
    category: 'Display'
  },
  {
    id: 'marhey',
    label: 'Marhey — مرحي (Fluid Hand-Lettered)',
    family: "'Marhey', sans-serif",
    category: 'Calligraphy'
  },
  {
    id: 'gulzar',
    label: 'Gulzar — كلزار (Nastaliq Calligraphy)',
    family: "'Gulzar', serif",
    category: 'Nastaliq'
  },
  {
    id: 'scheherazade',
    label: 'Scheherazade New — شهرزاد (Literary Naskh)',
    family: "'Scheherazade New', serif",
    category: 'Classic Naskh'
  },
  {
    id: 'lateef',
    label: 'Lateef — لطيف (Delicate Flowing Naskh)',
    family: "'Lateef', serif",
    category: 'Classic Naskh'
  },
  {
    id: 'mirza',
    label: 'Mirza — ميرزا (Editorial Persian/Arabic Serif)',
    family: "'Mirza', serif",
    category: 'Display'
  },
  {
    id: 'notonaskh',
    label: 'Noto Naskh — نوتو نسخ (Formal Traditional)',
    family: "'Noto Naskh Arabic', serif",
    category: 'Classic Naskh'
  },
  {
    id: 'tajawal',
    label: 'Tajawal — تجوّل (Sleek Contemporary)',
    family: "'Tajawal', sans-serif",
    category: 'Modern'
  },
  {
    id: 'cairo',
    label: 'Cairo — القاهرة (Clean Geometric)',
    family: "'Cairo', sans-serif",
    category: 'Modern'
  }
];

export const BODY_FONTS: FontOption[] = [
  {
    id: 'blinker',
    label: 'Blinker (Evite Geometric Sans)',
    family: "'Blinker', sans-serif",
    category: 'Sans'
  },
  {
    id: 'montserrat',
    label: 'Montserrat (Clean Modern Sans)',
    family: "'Montserrat', sans-serif",
    category: 'Sans'
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond (Classic Serif)',
    family: "'Cormorant Garamond', Georgia, serif",
    category: 'Serif'
  }
];

export function resolveEnglishFont(id?: string, fallbackId = 'cormorant'): string {
  return (
    ENGLISH_FONTS.find((f) => f.id === id)?.family ||
    ENGLISH_FONTS.find((f) => f.id === fallbackId)?.family ||
    "'Cormorant Garamond', Georgia, serif"
  );
}

export function resolveArabicFont(id?: string, fallbackId = 'amiri'): string {
  return (
    ARABIC_FONTS.find((f) => f.id === id)?.family ||
    ARABIC_FONTS.find((f) => f.id === fallbackId)?.family ||
    "'Amiri', serif"
  );
}

export function resolveBodyFont(id?: string): string {
  return (
    BODY_FONTS.find((f) => f.id === id)?.family || "'Blinker', sans-serif"
  );
}
