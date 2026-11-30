export interface FontOption {
  id: string;
  label: string;
  family: string;
  category: string;
}

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?' +
  [
    // English Script & Calligraphic Wedding Fonts
    'family=Alex+Brush',
    'family=Allura',
    'family=Dancing+Script:wght@400;600;700',
    'family=Great+Vibes',
    'family=Italianno',
    'family=Lavishly+Yours',
    'family=Mea+Culpa',
    'family=Monsieur+La+Doulaise',
    'family=Mrs+Saint+Delafield',
    'family=Parisienne',
    'family=Petit+Formal+Script',
    'family=Pinyon+Script',
    'family=Rouge+Script',
    'family=Sacramento',
    'family=Tangerine:wght@400;700',
    // English Luxury & Editorial Serifs
    'family=Bodoni+Moda:ital,wght@0,400;0,600;0,700;1,400',
    'family=Cinzel:wght@400;600;700',
    'family=Cinzel+Decorative:wght@400;700',
    'family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
    'family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400',
    'family=Libre+Baskerville:ital,wght@0,400;0,700;1,400',
    'family=PT+Serif:ital,wght@0,400;0,700;1,400;1,700',
    'family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
    // Body Sans Fonts
    'family=Blinker:wght@200;300;400;600;700',
    'family=Lato:wght@300;400;700',
    'family=Montserrat:wght@200;300;400;500;600;700',
    // Arabic Calligraphic, Ruqaa, Diwani/Nastaliq, Kufi & Naskh Fonts
    'family=Alkalami',
    'family=Almarai:wght@300;400;700',
    'family=Amiri:ital,wght@0,400;0,700;1,400;1,700',
    'family=Amiri+Quran',
    'family=Aref+Ruqaa:wght@400;700',
    'family=Aref+Ruqaa+Ink:wght@400;700',
    'family=Cairo:wght@300;400;600;700',
    'family=Changa:wght@300;400;600;700',
    'family=El+Messiri:wght@400;500;600;700',
    'family=Gulzar',
    'family=Harmattan:wght@400;600;700',
    'family=Katibeh',
    'family=Kufam:wght@400;600;700',
    'family=Lalezar',
    'family=Lateef:wght@300;400;600;700',
    'family=Lemonada:wght@400;600;700',
    'family=Mada:wght@300;400;600;700',
    'family=Marhey:wght@400;600;700',
    'family=Mirza:wght@400;600;700',
    'family=Noto+Kufi+Arabic:wght@400;600;700',
    'family=Noto+Naskh+Arabic:wght@400;600;700',
    'family=Qahiri',
    'family=Rakkas',
    'family=Readex+Pro:wght@300;400;600;700',
    'family=Reem+Kufi:wght@400;600;700',
    'family=Reem+Kufi+Fun:wght@400;600;700',
    'family=Scheherazade+New:wght@400;700',
    'family=Tajawal:wght@300;400;500;700',
    'family=Vibes'
  ].join('&') +
  '&display=swap';

export const ENGLISH_FONTS: FontOption[] = [
  // Script & Calligraphy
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
    id: 'tangerine',
    label: 'Tangerine (Tall Chancery Calligraphy)',
    family: "'Tangerine', cursive",
    category: 'Script'
  },
  {
    id: 'italianno',
    label: 'Italianno (Graceful Italian Script)',
    family: "'Italianno', cursive",
    category: 'Script'
  },
  {
    id: 'petitformal',
    label: 'Petit Formal Script (Engraved Invitation Script)',
    family: "'Petit Formal Script', cursive",
    category: 'Script'
  },
  {
    id: 'monsieur',
    label: 'Monsieur La Doulaise (Ornate Royal Copperplate)',
    family: "'Monsieur La Doulaise', cursive",
    category: 'Script'
  },
  {
    id: 'lavishlyyours',
    label: 'Lavishly Yours (Flourished Wedding Script)',
    family: "'Lavishly Yours', cursive",
    category: 'Script'
  },
  {
    id: 'meaculpa',
    label: 'Mea Culpa (Formal Calligraphic Script)',
    family: "'Mea Culpa', cursive",
    category: 'Script'
  },
  {
    id: 'mrssaintdelafield',
    label: 'Mrs Saint Delafield (Vintage Ink Signature)',
    family: "'Mrs Saint Delafield', cursive",
    category: 'Script'
  },
  {
    id: 'rougescript',
    label: 'Rouge Script (Romantic Handwritten)',
    family: "'Rouge Script', cursive",
    category: 'Script'
  },
  {
    id: 'dancingscript',
    label: 'Dancing Script (Warm Flowing Script)',
    family: "'Dancing Script', cursive",
    category: 'Script'
  },
  // Luxury & Classic Serifs
  {
    id: 'cormorant',
    label: 'Cormorant Garamond (Luxury Editorial Serif)',
    family: "'Cormorant Garamond', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'playfair',
    label: 'Playfair Display (High-Contrast Serif)',
    family: "'Playfair Display', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'bodonimoda',
    label: 'Bodoni Moda (Couture Vogue Serif)',
    family: "'Bodoni Moda', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'cinzel',
    label: 'Cinzel (Regal Engraved Capitals)',
    family: "'Cinzel', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'cinzeldecorative',
    label: 'Cinzel Decorative (Ornamental Monogram Capitals)',
    family: "'Cinzel Decorative', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'ebgaramond',
    label: 'EB Garamond (Timeless Classical Garamond)',
    family: "'EB Garamond', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'librebaskerville',
    label: 'Libre Baskerville (Refined Book Serif)',
    family: "'Libre Baskerville', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'ptserif',
    label: 'PT Serif (Evite Classic Serif)',
    family: "'PT Serif', Georgia, serif",
    category: 'Serif'
  }
];

export const ARABIC_FONTS: FontOption[] = [
  // Calligraphic, Ruqaa & Traditional Scripts
  {
    id: 'arefruqaa',
    label: 'Aref Ruqaa — عارف رقعة (Calligraphic Ruqaa)',
    family: "'Aref Ruqaa', serif",
    category: 'Calligraphy'
  },
  {
    id: 'arefruqaaink',
    label: 'Aref Ruqaa Ink — عارف رقعة حبر (Ink Calligraphy)',
    family: "'Aref Ruqaa Ink', serif",
    category: 'Calligraphy'
  },
  {
    id: 'amiri',
    label: 'Amiri — أميري (Classic Royal Naskh)',
    family: "'Amiri', serif",
    category: 'Classic Naskh'
  },
  {
    id: 'amiriquaran',
    label: 'Amiri Quran — أميري مصحفي (Ornate Classical Naskh)',
    family: "'Amiri Quran', serif",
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
    id: 'reemkufifun',
    label: 'Reem Kufi Fun — ريم كوفي فني (Expressive Kufi)',
    family: "'Reem Kufi Fun', sans-serif",
    category: 'Kufi'
  },
  {
    id: 'rakkas',
    label: 'Rakkas — رقّاص (Bold Display Ruqaa)',
    family: "'Rakkas', serif",
    category: 'Display'
  },
  {
    id: 'katibeh',
    label: 'Katibeh — كتيبة (Royal Thuluth-Inspired Display)',
    family: "'Katibeh', serif",
    category: 'Calligraphy'
  },
  {
    id: 'vibes',
    label: 'Vibes — فايبز (Festive Calligraphic Script)',
    family: "'Vibes', serif",
    category: 'Calligraphy'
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
    id: 'alkalami',
    label: 'Alkalami — القلمي (Reed-Pen Manuscript)',
    family: "'Alkalami', serif",
    category: 'Calligraphy'
  },
  {
    id: 'qahiri',
    label: 'Qahiri — قاهري (Historic Kufi Manuscript)',
    family: "'Qahiri', sans-serif",
    category: 'Kufi'
  },
  {
    id: 'kufam',
    label: 'Kufam — كوفام (Architectural Kufi)',
    family: "'Kufam', sans-serif",
    category: 'Kufi'
  },
  {
    id: 'notokufi',
    label: 'Noto Kufi Arabic — نوتو كوفي (Balanced Geometric Kufi)',
    family: "'Noto Kufi Arabic', sans-serif",
    category: 'Kufi'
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
    id: 'harmattan',
    label: 'Harmattan — هرمتان (Soft Traditional Naskh)',
    family: "'Harmattan', sans-serif",
    category: 'Classic Naskh'
  },
  {
    id: 'mirza',
    label: 'Mirza — ميرزا (Editorial Persian/Arabic Serif)',
    family: "'Mirza', serif",
    category: 'Display'
  },
  {
    id: 'lalezar',
    label: 'Lalezar — لاله زار (Bold Decorative Headline)',
    family: "'Lalezar', system-ui",
    category: 'Display'
  },
  {
    id: 'lemonada',
    label: 'Lemonada — ليمونادة (Warm Rounded Script)',
    family: "'Lemonada', cursive",
    category: 'Calligraphy'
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
  },
  {
    id: 'almarai',
    label: 'Almarai — المراعي (Minimalist Modern)',
    family: "'Almarai', sans-serif",
    category: 'Modern'
  },
  {
    id: 'readexpro',
    label: 'Readex Pro — ريدكس برو (Crisp Contemporary)',
    family: "'Readex Pro', sans-serif",
    category: 'Modern'
  },
  {
    id: 'changa',
    label: 'Changa — تشانغا (Structured Display)',
    family: "'Changa', sans-serif",
    category: 'Modern'
  },
  {
    id: 'mada',
    label: 'Mada — مدى (Clean Humanist Sans)',
    family: "'Mada', sans-serif",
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
    id: 'lato',
    label: 'Lato (Warm Humanist Sans)',
    family: "'Lato', sans-serif",
    category: 'Sans'
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond (Classic Serif)',
    family: "'Cormorant Garamond', Georgia, serif",
    category: 'Serif'
  },
  {
    id: 'ebgaramond',
    label: 'EB Garamond (Traditional Serif)',
    family: "'EB Garamond', Georgia, serif",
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
