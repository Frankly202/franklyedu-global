export interface ServicePillarTranslation {
  title: string;
  tagline: string;
  description: string;
  points: string[];
  ctaLabel: string;
  href: string;
}

export interface HomeTranslation {
  hero: {
    eyebrow: string;
    titleLine1: string;
    titleHighlight: string;
    subhead: string;
    description: string;
    applyCta: string;
    whatsappCta: string;
    search: {
      destinationLabel: string;
      destinationPlaceholder: string;
      submitBtn: string;
    };
    trustBadge: {
      title: string;
      subtitle: string;
    };
  };
  services: {
    eyebrow: string;
    title: string;
    subtitle: string;
    exploreAll: string;
    education: ServicePillarTranslation;
    properties: ServicePillarTranslation;
    creative: ServicePillarTranslation;
  };
  destinations: {
    eyebrow: string;
    title: string;
    subtitle: string;
    viewAll: string;
    badge: string;
  };
  universities: {
    eyebrow: string;
    title: string;
    subtitle: string;
    browseAll: string;
  };
  properties: {
    eyebrow: string;
    title: string;
    subtitle: string;
    viewAll: string;
    disclaimer: string;
  };
  ctaBanner: {
    eyebrow: string;
    title: string;
    subtitle: string;
    whatsappCta: string;
    consultationCta: string;
    applyCta?: string;
  };
}

export const homeTranslations: Record<"en" | "tr", HomeTranslation> = {
  en: {
    hero: {
      eyebrow: "Education • Property • Digital Services",
      titleLine1: "Clear information for",
      titleHighlight: "your next decision.",
      subhead: "Study options • Property information • Digital services",
      description:
        "FranklyEdu Global helps students, families, and clients ask informed questions about study options, property information, and digital services.",
      applyCta: "Start Application",
      whatsappCta: "Chat on WhatsApp",
      search: {
        destinationLabel: "Study destination",
        destinationPlaceholder: "Germany, UK, Cyprus…",
        submitBtn: "Find Universities",
      },
      trustBadge: {
        title: "Straightforward enquiries",
        subtitle: "Study options • Property information",
      },
    },
    services: {
      eyebrow: "Our Services",
      title: "Study, property, and digital enquiries.",
      subtitle:
        "Ask us about current study information, property details, or digital services. We will confirm what is available.",
      exploreAll: "Explore All Services",
      education: {
        title: "Education & Admissions",
        tagline: "Study information",
        description:
          "Ask about current admissions information and study options. Final International University (FIU) is the only confirmed recruitment relationship.",
        points: [
          "Current programmes and entry requirements need confirmation",
          "Fees, scholarship terms, and intakes may change",
          "Check visa requirements with the relevant authorities",
        ],
        ctaLabel: "Browse Universities",
        href: "/universities",
      },
      properties: {
        title: "Real Estate",
        tagline: "Property enquiries",
        description:
          "Ask about current real estate opportunities and property guidance. Availability, price, and particulars are confirmed directly per enquiry.",
        points: [
          "Current availability on enquiry",
          "Details should be confirmed before proceeding",
          "Independent advice may be appropriate",
        ],
        ctaLabel: "Enquire about Real Estate",
        href: "/contact",
      },
      creative: {
        title: "Digital services",
        tagline: "Digital services",
        description: "Contact us to discuss a digital service request.",
        points: [
          "Scope and availability confirmed per enquiry",
          "Pricing discussed before work begins",
        ],
        ctaLabel: "Get a Quote",
        href: "/contact",
      },
    },
    destinations: {
      eyebrow: "Study destinations",
      title: "Study destinations.",
      subtitle:
        "Browse destinations listed on this site. Current programmes, admissions, costs, and dates vary; contact us to ask about specific options.",
      viewAll: "View All Destinations",
      badge: "Study destination",
    },
    universities: {
      eyebrow: "Universities",
      title: "University directory",
      subtitle:
        "We have a confirmed recruitment relationship with Final International University (FIU). Contact us for current programme and admissions details.",
      browseAll: "Browse All Universities",
    },
    properties: {
      eyebrow: "Property listing",
      title: "Property listing.",
      subtitle:
        "One property listing is shown here. Ask us to confirm its current availability and details.",
      viewAll: "Explore All Properties",
      disclaimer:
        "Listing information may change. Confirm current details before making a decision.",
    },
    ctaBanner: {
      eyebrow: "Get in touch",
      title: "Have a question about your next step?",
      subtitle:
        "Contact FranklyEdu Global to discuss study information, real estate enquiries, or digital services.",
      whatsappCta: "Chat on WhatsApp",
      consultationCta: "Contact us",
      applyCta: "Contact us",
    },
  },
  tr: {
    hero: {
      eyebrow: "Eğitim • Gayrimenkul • Dijital Hizmetler",
      titleLine1: "Bir sonraki kararınız için",
      titleHighlight: "açık bilgiler.",
      subhead: "Eğitim seçenekleri • Gayrimenkul bilgileri • Dijital hizmetler",
      description:
        "FranklyEdu Global; öğrencilere, ailelere ve müşterilere eğitim seçenekleri, gayrimenkul bilgileri ve dijital hizmetler hakkında bilgi edinme konusunda yardımcı olur.",
      applyCta: "Başvuru Yap",
      whatsappCta: "WhatsApp'tan Yazın",
      search: {
        destinationLabel: "Eğitim ülkesi",
        destinationPlaceholder: "Almanya, İngiltere, Kıbrıs…",
        submitBtn: "Üniversite Bul",
      },
      trustBadge: {
        title: "Açık ve doğrudan iletişim",
        subtitle: "Eğitim danışmanlığı • Gayrimenkul bilgileri",
      },
    },
    services: {
      eyebrow: "Hizmetlerimiz",
      title: "Eğitim, gayrimenkul ve dijital hizmetler.",
      subtitle:
        "Güncel eğitim bilgileri, gayrimenkul ayrıntıları veya dijital hizmetler hakkında bilgi alın. Nelerin mevcut olduğunu teyit ederiz.",
      exploreAll: "Tüm Hizmetleri Gör",
      education: {
        title: "Eğitim ve Üniversite Kabulü",
        tagline: "Eğitim bilgileri",
        description:
          "Güncel kabul bilgileri ve eğitim seçeneklerini sorun. Final International University (FIU), doğrulanmış tek öğrenci alım ilişkimizdir.",
        points: [
          "Program ve giriş koşulları güncel olarak teyit edilmelidir",
          "Ücret, burs koşulları ve kayıt dönemleri değişebilir",
          "Vize koşullarını ilgili resmi makamlarla kontrol edin",
        ],
        ctaLabel: "Üniversiteleri İncele",
        href: "/universities",
      },
      properties: {
        title: "Gayrimenkul",
        tagline: "Gayrimenkul danışmanlığı",
        description:
          "Güncel gayrimenkul fırsatları ve mülk danışmanlığı hakkında bilgi alın. Uygunluk, fiyat ve ayrıntılar talebe göre teyit edilir.",
        points: [
          "Güncel uygunluk için bilgi alın",
          "İlerlemeye karar vermeden önce ayrıntıları teyit edin",
          "Bağımsız danışmanlık almayı değerlendirin",
        ],
        ctaLabel: "Gayrimenkul Hakkında Sorun",
        href: "/contact",
      },
      creative: {
        title: "Dijital hizmetler",
        tagline: "Dijital hizmetler",
        description: "Dijital hizmet talebinizi görüşmek için bizimle iletişime geçin.",
        points: [
          "Kapsam ve uygunluk talebe göre teyit edilir",
          "Fiyatlandırma işe başlamadan önce görüşülür",
        ],
        ctaLabel: "Fiyat Teklifi Alın",
        href: "/contact",
      },
    },
    destinations: {
      eyebrow: "Eğitim destinasyonları",
      title: "Eğitim destinasyonları.",
      subtitle:
        "Bu sitede listelenen destinasyonlara göz atın. Programlar, kabul koşulları, ücretler ve tarihler değişebilir; seçenekleri sorun.",
      viewAll: "Tüm Ülkeleri Gör",
      badge: "Eğitim destinasyonu",
    },
    universities: {
      eyebrow: "Üniversiteler",
      title: "Üniversite rehberi",
      subtitle:
        "Final Uluslararası Üniversitesi (FIU) ile doğrulanmış bir öğrenci alım ilişkimiz bulunmaktadır. Güncel program ve kabul bilgileri için bizimle iletişime geçin.",
      browseAll: "Tüm Üniversiteleri İncele",
    },
    properties: {
      eyebrow: "Gayrimenkul ilanı",
      title: "Gayrimenkul ilanı.",
      subtitle: "Bir ilan gösterilmektedir. Güncel uygunluk ve ayrıntıları teyit edin.",
      viewAll: "Tüm Mülkleri Gör",
      disclaimer: "İlan bilgileri değişebilir. Karar vermeden önce güncel ayrıntıları teyit edin.",
    },
    ctaBanner: {
      eyebrow: "İletişim",
      title: "Bir sonraki adımınız hakkında sorunuz mu var?",
      subtitle:
        "Eğitim bilgileri, gayrimenkul danışmanlığı veya dijital hizmetler hakkında FranklyEdu Global ile iletişime geçin.",
      whatsappCta: "WhatsApp ile İletişim",
      consultationCta: "Bize ulaşın",
      applyCta: "Bize ulaşın",
    },
  },
};
