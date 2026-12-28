/**
 * Central content and data configuration for FranklyEdu Global.
 * Contains university information, service offerings, and supported destinations.
 */

export interface Destination {
  slug: string;
  name: string;
  region: string;
  flagAssets: string[];
}

export const destinations: Destination[] = [
  {
    slug: "cyprus",
    name: "Cyprus / North Cyprus",
    region: "Europe / Mediterranean",
    flagAssets: ["/flags/cyprus.svg", "/flags/northern-cyprus.svg"],
  },
  {
    slug: "united-kingdom",
    name: "United Kingdom",
    region: "Europe",
    flagAssets: ["/flags/united-kingdom.svg"],
  },
  {
    slug: "canada",
    name: "Canada",
    region: "North America",
    flagAssets: ["/flags/canada.svg"],
  },
  {
    slug: "germany",
    name: "Germany",
    region: "Europe",
    flagAssets: ["/flags/germany.svg"],
  },
  {
    slug: "poland",
    name: "Poland",
    region: "Europe",
    flagAssets: ["/flags/poland.svg"],
  },
  {
    slug: "finland",
    name: "Finland",
    region: "Europe / Nordic",
    flagAssets: ["/flags/finland.svg"],
  },
  {
    slug: "netherlands",
    name: "Netherlands",
    region: "Europe",
    flagAssets: ["/flags/netherlands.svg"],
  },
  {
    slug: "australia",
    name: "Australia",
    region: "Oceania",
    flagAssets: ["/flags/australia.svg"],
  },
  {
    slug: "china",
    name: "China",
    region: "Asia",
    flagAssets: ["/flags/china.svg"],
  },
  {
    slug: "united-states",
    name: "United States",
    region: "North America",
    flagAssets: ["/flags/united-states.svg"],
  },
];

export const subjects = [
  "Business & Management",
  "Engineering & Technology",
  "Computer Science & IT",
  "Health Sciences & Nursing",
  "Law & International Relations",
  "Hospitality & Tourism",
  "Architecture & Fine Arts",
  "Social Sciences & Humanities",
];

export interface University {
  slug: string;
  name: string;
  src?: string;
  logoMark?: string;
  logoSurface?: "dark";
  summary: string;
  country: string;
  countrySlug: string;
  city: string;
  intake?: string;
  officialUrl?: string;
  showOnHome?: boolean;
  studyAreas?: string[];
  studyAreasUrl?: string;
  catalogueExamples?: {
    notice: string;
    englishGuidance?: string;
    levelCoverage?: string;
    sources?: { label: string; url: string }[];
    levels: {
      level?: Course["level"];
      documents?: string;
      groups: { subject: string; programmes: string[] }[];
    }[];
  };
  scholarship?: { summary: string; sourceUrl?: string };
  feeInfo?: {
    summary: string;
    sourceUrl?: string;
    costEstimate?: {
      caption: string;
      note: string;
      rows: { expense: string; undergraduate: string; graduate: string }[];
    };
    selectedSchedule?: {
      caption: string;
      rows: {
        programme: string;
        beforeScholarship: string;
        scholarshipFigure: string;
        total: string;
      }[];
    };
    schedule?: {
      caption: string;
      amountLabel?: string;
      rows: { programme: string; annualTuition: string }[];
    };
  };
}

export const universities: University[] = [
  {
    slug: "final-international-university",
    name: "Final International University (FIU)",
    src: "/Uni-Logos/FIU-logo.png",
    summary:
      "Final International University in Kyrenia offers programmes in engineering, business, health, education and the arts.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Kyrenia (Girne)",
    officialUrl: "https://www.final.edu.tr/",
    studyAreas: [
      "Engineering",
      "Business and Economics",
      "Health Sciences",
      "Education",
      "Architecture & Fine Arts",
    ],
    studyAreasUrl: "https://www.final.edu.tr/en/all-programs",
  },
  {
    slug: "cyprus-international-university",
    name: "Cyprus International University",
    src: "/Uni-Logos/CIU-logo.png",
    summary:
      "Cyprus International University offers undergraduate and postgraduate study in Nicosia across fields from business and engineering to health and education.",
    country: "Northern Cyprus",
    countrySlug: "cyprus",
    city: "North Nicosia",
    officialUrl: "https://ciu.edu.tr/en",
    studyAreas: [
      "Business Administration",
      "International Relations",
      "Computer and Information Technologies",
      "Engineering",
      "Nursing and Health Sciences",
      "Education",
      "Pharmacy",
      "Architecture",
      "Tourism and Hospitality",
      "Master’s and PhD programmes",
    ],
    studyAreasUrl: "https://ciu.edu.tr/en/study",
    scholarship: {
      summary:
        "CIU offers a 50% international undergraduate tuition scholarship; additional academic scholarships may be available. Exact payable tuition depends on the programme and scholarship. Confirm eligibility and payable tuition with CIU through FranklyEdu before applying or making any payment.",
      sourceUrl: "https://ciu.edu.tr/en/become-student/international/fees-and-scholarships",
    },
    feeInfo: {
      summary:
        "Tuition varies by programme, scholarship and academic year; use CIU’s tuition calculator on its official website. Confirm the exact initial payment from the student’s official offer letter. Contact FranklyEdu for guidance on confirming these details with CIU.",
    },
    catalogueExamples: {
      notice:
        "CIU catalogue examples supplied by Frank, not confirmed current programme-level records. Availability, duration, intake, teaching language, programme-specific requirements and fees require confirmation with CIU. These examples are not selectable confirmed courses in the application form.",
      englishGuidance:
        "Supplied notes cite IELTS 5.5 or TOEFL iBT 65; some applicants may take an on-campus proficiency exam. These are not confirmed programme-specific thresholds. Reconfirm accepted English evidence and any exam option with CIU.",
      levels: [
        {
          level: "Bachelor's",
          documents:
            "Bachelor’s document guidance: application form, secondary certificate (WAEC/NECO/equivalent), passport or accepted ID, English evidence where required, and other requested documents. Confirm the exact list with CIU.",
          groups: [
            {
              subject: "Business & Management",
              programmes: [
                "Business Administration",
                "International Business",
                "Accounting and Finance",
                "Marketing",
                "Human Resource Management",
                "Economics",
              ],
            },
            {
              subject: "Engineering & Technology",
              programmes: [
                "Computer Engineering",
                "Software Engineering",
                "Civil Engineering",
                "Electrical and Electronic Engineering",
                "Mechanical Engineering",
              ],
            },
            { subject: "Computer Science & IT", programmes: ["Information Technology"] },
            {
              subject: "Health Sciences & Nursing",
              programmes: [
                "Nursing",
                "Pharmacy",
                "Physiotherapy and Rehabilitation",
                "Nutrition and Dietetics",
              ],
            },
            {
              subject: "Social Sciences & Humanities",
              programmes: ["Psychology", "English Language Teaching"],
            },
            {
              subject: "Law & International Relations",
              programmes: ["International Relations", "Law"],
            },
            {
              subject: "Architecture & Fine Arts",
              programmes: ["Architecture", "Interior Architecture", "Graphic Design"],
            },
            { subject: "Hospitality & Tourism", programmes: ["Tourism and Hotel Management"] },
          ],
        },
        {
          level: "Master's",
          documents:
            "Master’s document guidance: bachelor’s certificate, transcripts, passport or accepted ID, CV, and English evidence where required. Confirm the exact list with CIU.",
          groups: [
            { subject: "Business & Management", programmes: ["MBA", "Finance"] },
            { subject: "Law & International Relations", programmes: ["International Relations"] },
            {
              subject: "Engineering & Technology",
              programmes: ["Computer Engineering", "Engineering"],
            },
            { subject: "Computer Science & IT", programmes: ["Information Technology"] },
            { subject: "Social Sciences & Humanities", programmes: ["Education", "Psychology"] },
          ],
        },
        {
          level: "PhD",
          documents:
            "PhD document guidance: bachelor’s and master’s qualifications, transcripts, CV, research proposal, and English evidence where required. Confirm the exact list with CIU.",
          groups: [
            { subject: "Business & Management", programmes: ["Business Administration"] },
            { subject: "Engineering & Technology", programmes: ["Engineering"] },
            { subject: "Computer Science & IT", programmes: ["Information Technology"] },
            {
              subject: "Social Sciences & Humanities",
              programmes: ["Education", "English Language Teaching"],
            },
            { subject: "Law & International Relations", programmes: ["International Relations"] },
          ],
        },
      ],
    },
  },
  {
    slug: "university-of-kyrenia",
    name: "University of Kyrenia (Girne Üniversitesi)",
    src: "/Uni-Logos/girne-uni-logo.png",
    summary:
      "The University of Kyrenia offers study in aviation, engineering, business and health, alongside postgraduate programmes.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Kyrenia (Girne)",
    officialUrl: "https://kyrenia.edu.tr/?lang=en",
    studyAreas: [
      "Aviation",
      "Business and Maritime Management",
      "Engineering",
      "Health Sciences",
      "Tourism",
      "Postgraduate studies",
    ],
    studyAreasUrl:
      "https://kyrenia.edu.tr/academic/curriculum/curriculums-for-the-2023-2024-academic-year-and-before/?lang=en",
    scholarship: {
      summary:
        "The university’s 2026/2027 postgraduate listing publishes a 25% scholarship rate for international Master’s students. Confirm programme eligibility and payable tuition before applying.",
      sourceUrl: "https://aday.kyrenia.edu.tr/postgraduate-programs/postgraduate-programs/?lang=en",
    },
    feeInfo: {
      summary:
        "The 2026/2027 postgraduate listing gives €1,254 per semester for international students with the 25% scholarship; the stated price includes student service fees and covers four academic semesters. The fifth semester is listed as free, with later extensions charged separately. Confirm the selected programme’s eligibility and payable amount with the University of Kyrenia.",
      sourceUrl: "https://aday.kyrenia.edu.tr/postgraduate-programs/postgraduate-programs/?lang=en",
    },
  },
  {
    slug: "near-east-university",
    name: "Near East University",
    src: "/Uni-Logos/Near_East_University-logo.svg",
    summary:
      "Near East University in Nicosia offers programmes across disciplines including health, engineering, business and architecture.",
    country: "Northern Cyprus",
    countrySlug: "cyprus",
    city: "Nicosia",
    officialUrl: "https://neu.edu.tr/?lang=en",
    studyAreas: [
      "Health Sciences",
      "Engineering and Informatics",
      "Business and Economics",
      "Architecture",
      "Education",
    ],
    studyAreasUrl: "https://aday.neu.edu.tr/?lang=en",
    scholarship: {
      summary:
        "Scholarship opportunities may be available. Contact us to confirm eligibility and current awards with Near East University.",
      sourceUrl: "https://neu.edu.tr/students/scholarships/?lang=en",
    },
    feeInfo: {
      summary:
        "Tuition and scholarship amounts vary by programme. Confirm current availability, payable tuition, additional fees and the initial payment directly with Near East University.",
      selectedSchedule: {
        caption: "NEU 2026/2027 — selected programme annual fee examples (EUR)",
        rows: [
          {
            programme: "Business Administration",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "International Business",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "Computer Engineering",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "Software Engineering",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "Nursing",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "Architecture",
            beforeScholarship: "€5,600",
            scholarshipFigure: "€2,800",
            total: "€3,225",
          },
          {
            programme: "Medicine",
            beforeScholarship: "€12,600",
            scholarshipFigure: "No scholarship figure listed",
            total: "€13,515",
          },
          {
            programme: "Dentistry (English)",
            beforeScholarship: "€11,600",
            scholarshipFigure: "No scholarship figure listed",
            total: "€12,465",
          },
          {
            programme: "Pharmacy",
            beforeScholarship: "€8,600",
            scholarshipFigure: "Special scholarship listed; figure not supplied",
            total: "€4,800",
          },
        ],
      },
    },
    catalogueExamples: {
      notice:
        "NEU catalogue examples supplied by Frank, not confirmed current programme-level records. Programme availability and language of instruction vary and must be confirmed with NEU. Duration, intake, programme-specific requirements and current fees require confirmation. Named examples have no confirmed level assignment and are shown only when no study-level filter is selected.",
      levelCoverage:
        "Supplied level coverage: Associate degree, Bachelor’s, Master’s and PhD. No named Associate degree, Master’s or PhD offerings are confirmed here; no named example is assigned to a level.",
      levels: [
        {
          groups: [
            {
              subject: "Business & Management",
              programmes: [
                "Business Administration",
                "International Business",
                "Economics",
                "Banking and Finance",
                "Human Resource Management",
                "Marketing",
              ],
            },
            {
              subject: "Law & International Relations",
              programmes: ["International Relations", "Law"],
            },
            {
              subject: "Computer Science & IT",
              programmes: [
                "Computer Engineering",
                "Software Engineering",
                "Artificial Intelligence Engineering",
                "Cyber Security Engineering",
                "Information Systems Engineering",
                "Management Information Systems",
                "Data Analysis Engineering",
              ],
            },
            {
              subject: "Engineering & Technology",
              programmes: [
                "Civil Engineering",
                "Electrical and Electronic Engineering",
                "Mechanical Engineering",
                "Biomedical Engineering",
                "Industrial Engineering",
              ],
            },
            {
              subject: "Health Sciences & Nursing",
              programmes: [
                "Medicine",
                "Dentistry",
                "Pharmacy",
                "Nursing",
                "Physiotherapy and Rehabilitation",
                "Nutrition and Dietetics",
                "Veterinary Medicine",
              ],
            },
            {
              subject: "Architecture & Fine Arts",
              programmes: ["Architecture", "Interior Architecture"],
            },
            { subject: "Hospitality & Tourism", programmes: ["Tourism and Hotel Management"] },
            { subject: "Social Sciences & Humanities", programmes: ["English Language Teaching"] },
          ],
        },
      ],
    },
  },
  {
    slug: "eastern-mediterranean-university",
    name: "Eastern Mediterranean University",
    src: "/Uni-Logos/emu-logo-horizontalwhite-en.svg",
    logoSurface: "dark",
    summary:
      "Eastern Mediterranean University in Famagusta offers undergraduate and graduate study across faculties including business, engineering, health and the arts.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Famagusta",
    officialUrl: "https://www.emu.edu.tr/en",
    studyAreas: [
      "Arts & Sciences",
      "Business and Economics",
      "Communication",
      "Computer and Information Sciences",
      "Tourism",
      "Engineering",
      "Architecture",
      "Education",
      "Law",
      "Health Sciences",
    ],
    scholarship: {
      summary:
        "Frank's supplied 2026/2027 fees are for eligible new international students with a 75% scholarship, not a guaranteed award for every applicant. The linked general EMU schedule lists other scholarship tiers and a country-specific 75% tier for Turkmenistan. Confirm eligibility for the supplied 75% fees and your payable amount with EMU through FranklyEdu.",
      sourceUrl:
        "https://www.emu.edu.tr/media/assets/files/tuition-fees/2026-2027-newly-registered-international-tuition-fees.pdf?ver=1",
    },
    feeInfo: {
      summary:
        "These Frank-supplied published 2026/2027 annual advance-payment fees in USD apply to eligible new international students with a 75% scholarship. They are not instalment prices or registration deposit amounts. Confirm the applicable faculty or category, scholarship eligibility and payable amount with EMU. The current registration deposit and instalment arrangements must be confirmed with EMU.",
      sourceUrl:
        "https://www.emu.edu.tr/media/assets/files/tuition-fees/2026-2027-newly-registered-international-tuition-fees.pdf?ver=1",
      schedule: {
        caption:
          "EMU 2026/2027 — supplied annual advance-payment fees with a 75% scholarship (USD)",
        amountLabel: "Annual advance-payment fee (75% scholarship)",
        rows: [
          { programme: "Business and Economics", annualTuition: "$4,450" },
          { programme: "Arts and Sciences", annualTuition: "$4,450" },
          { programme: "Communication", annualTuition: "$4,450" },
          { programme: "Computer and Information Sciences", annualTuition: "$4,450" },
          { programme: "Architecture", annualTuition: "$4,450" },
          { programme: "Engineering", annualTuition: "$4,700" },
          { programme: "Pharmacy", annualTuition: "$5,485" },
          { programme: "Dentistry", annualTuition: "$10,000" },
          { programme: "Medicine", annualTuition: "$14,510" },
          { programme: "Associate degree programmes", annualTuition: "$3,409" },
        ],
      },
    },
  },
  {
    slug: "girne-american-university",
    name: "Girne American University",
    src: "/Uni-Logos/girne-american-university-logo.png",
    summary:
      "Girne American University offers programmes in business, engineering, health, architecture and tourism in Kyrenia.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Kyrenia",
    officialUrl: "https://www.gau.edu.tr/en/",
    studyAreas: [
      "Business and Economics",
      "Engineering",
      "Health Sciences",
      "Architecture",
      "Tourism",
    ],
    studyAreasUrl: "https://www.gau.edu.tr/en/prospective/academic-programs",
    feeInfo: {
      summary:
        "This Frank-supplied published fee schedule is for 2025/2026 only. These figures are not confirmed 2026/2027 rates. Separately from tuition, the supplied schedule lists an additional registration and activity fee of €500 yearly for the listed degree programmes. This charge is not included in the tuition figures; its applicability has not been independently verified for every category. Ask FranklyEdu to confirm current tuition and applicable charges with GAU.",
      schedule: {
        caption: "GAU 2025/2026 — published annual tuition schedule (EUR)",
        amountLabel: "Annual tuition (2025/2026)",
        rows: [
          { programme: "Business", annualTuition: "€7,700" },
          { programme: "Architecture and several other faculties", annualTuition: "€8,000" },
          { programme: "Pharmacy", annualTuition: "€11,000" },
          { programme: "Medicine", annualTuition: "€13,000" },
          { programme: "Civil Aviation Management", annualTuition: "€6,500" },
          { programme: "Pilotage", annualTuition: "€10,000" },
          { programme: "Associate degree programmes", annualTuition: "€6,500" },
          { programme: "Master’s programmes", annualTuition: "€8,000" },
          { programme: "PhD programmes", annualTuition: "€12,500" },
        ],
      },
    },
  },
  {
    slug: "european-university-of-lefke",
    name: "European University of Lefke",
    src: "/Uni-Logos/european-university-of-lefke-logo.png",
    summary:
      "The European University of Lefke brings together faculties in business, engineering, architecture, education and health sciences.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Lefke",
    officialUrl: "https://www.eul.edu.tr/en/",
    studyAreas: [
      "Business and Economics",
      "Engineering",
      "Architecture",
      "Education",
      "Health Sciences",
    ],
    studyAreasUrl: "https://www.eul.edu.tr/en/academic/",
  },
  {
    slug: "cyprus-health-and-social-sciences-university",
    name: "Cyprus Health and Social Sciences University (KSTU)",
    src: "/Uni-Logos/kstu-logo.webp",
    logoSurface: "dark",
    summary:
      "Cyprus Health and Social Sciences University offers health and social sciences programmes alongside business and postgraduate study.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Güzelyurt",
    officialUrl: "https://www.kstu.edu.tr/",
    studyAreas: ["Health Sciences", "Psychology", "Business", "Education"],
    studyAreasUrl: "https://prospective.kstu.edu.tr/",
  },
  {
    slug: "bahcesehir-cyprus-university",
    name: "Bahçeşehir Cyprus University",
    src: "/Uni-Logos/bau-cyprus-logo.webp",
    summary:
      "Bahçeşehir Cyprus University offers programmes in business, engineering, architecture, law, education and tourism.",
    country: "Cyprus / North Cyprus",
    countrySlug: "cyprus",
    city: "Nicosia",
    officialUrl: "https://baucyprus.edu.tr/",
    studyAreas: ["Business", "Engineering", "Architecture", "Law", "Education", "Tourism"],
    studyAreasUrl:
      "https://ects.baucyprus.edu.tr/bilgipaketi/index/akademik/tip/L/menu_id/3_2/ln/en",
    feeInfo: {
      summary:
        "BAU's official international fee page lists a Master's course-registration fee of $600 per course (at least three courses plus a $300 annual social fund paid in advance: $2,100) and a PhD course-registration fee of $1,200 per course (at least two courses plus the fund: $2,700). The page does not identify an academic year. These course-based advance payments are not confirmed acceptance or visa deposits, or full programme costs; the page states that 5% VAT is included. Confirm the intake and payable amount with BAU.",
      sourceUrl: "https://www.baucyprus.edu.tr/tuition-fees",
    },
  },
  {
    slug: "florida-international-university",
    name: "Florida International University (FIU)",
    src: "/Uni-Logos/florida-international-university-logo.png",
    logoSurface: "dark",
    summary:
      "Florida International University in Miami offers undergraduate and graduate degrees across business, technology, health and the arts.",
    country: "United States",
    countrySlug: "united-states",
    city: "Miami, Florida",
    officialUrl: "https://www.fiu.edu/",
    studyAreas: [
      "Business",
      "Computing and Engineering",
      "Health and Life Sciences",
      "Social Sciences and Humanities",
    ],
    studyAreasUrl: "https://www.fiu.edu/academics/degrees-and-programs/",
    feeInfo: {
      summary:
        "FIU’s supplied 2026/2027 non-Florida-resident on-campus cost estimates are shown on View Courses. These are estimates, not guaranteed final costs. F-1/J-1 students generally pay applicable non-Florida-resident rates; additional charges may apply. Confirm deposits, deadlines and financial-documentation requirements directly with FIU; no fixed initial payment is stated.",
      costEstimate: {
        caption: "FIU 2026/2027 — supplied non-Florida-resident on-campus estimates (USD)",
        note: "Expense rows are per semester; estimated annual totals cover fall and spring. The official annual budgets include other allowances, including loan-origination allowances omitted from these supplied rows; not every budget allowance is a charge payable by every student. FIU publishes multiple budgets; confirm the applicable pathway, programme and budget with FIU. These estimates are not scholarship prices or guaranteed invoices.",
        rows: [
          { expense: "Tuition — per semester", undergraduate: "$11,376", graduate: "$10,317" },
          { expense: "Fees — per semester", undergraduate: "$104", graduate: "$199" },
          { expense: "Books and supplies — per semester", undergraduate: "$675", graduate: "$500" },
          { expense: "Housing — per semester", undergraduate: "$5,025", graduate: "$5,025" },
          { expense: "Food — per semester", undergraduate: "$2,595", graduate: "$2,595" },
          { expense: "Transportation — per semester", undergraduate: "$1,515", graduate: "$1,515" },
          {
            expense: "Personal expenses — per semester",
            undergraduate: "$1,784",
            graduate: "$1,784",
          },
          {
            expense: "Estimated annual total — fall and spring",
            undergraduate: "$46,198",
            graduate: "$44,006",
          },
        ],
      },
    },
    catalogueExamples: {
      notice:
        "FIU catalogue examples supplied by Frank, not confirmed current degree records. Confirm exact degree titles, availability, teaching language, duration, intake and requirements against FIU’s official degree catalogue. Undergraduate examples are grouped at Bachelor’s level; graduate examples have no confirmed Master’s or doctoral assignment.",
      levelCoverage:
        "Supplied levels: Bachelor’s, Master’s and doctoral. Graduate examples appear only without a study-level filter; they are not duplicated as confirmed Master’s or PhD programmes.",
      sources: [
        {
          label: "Official degree catalogue",
          url: "https://www.fiu.edu/academics/degrees-and-programs/",
        },
        {
          label: "Official cost estimates",
          url: "https://onestop.fiu.edu/finances/estimate-your-costs/",
        },
        {
          label: "Official international document guidance",
          url: "https://admissions.fiu.edu/international/submit-documents/",
        },
        {
          label: "Official graduate admissions guidance",
          url: "https://admissions.fiu.edu/international/graduate-school/",
        },
      ],
      levels: [
        {
          level: "Bachelor's",
          documents:
            "Bachelor’s document guidance: official secondary-school records and English translations where needed; transfer applicants may need post-secondary transcripts and course-by-course evaluations. Confirm the application, test evidence and immigration documents for your admission pathway with FIU. Requirements vary by pathway and programme.",
          groups: [
            {
              subject: "Business & Management",
              programmes: [
                "Accounting",
                "Finance",
                "Business Administration",
                "International Business",
                "Marketing",
              ],
            },
            { subject: "Computer Science & IT", programmes: ["Computer Science", "IT"] },
            { subject: "Engineering & Technology", programmes: ["Engineering"] },
            {
              subject: "Health Sciences & Nursing",
              programmes: ["Nursing", "Biological Sciences", "Public Health"],
            },
            {
              subject: "Social Sciences & Humanities",
              programmes: ["Psychology", "Communication"],
            },
            { subject: "Law & International Relations", programmes: ["International Relations"] },
          ],
        },
        {
          documents:
            "Master’s and PhD document guidance: official post-secondary transcripts and degree records, with translations and evaluations where required. Departments may request a statement of purpose, recommendation letters, CV and research/writing samples, or a separate application, interview or audition. Confirm English evidence and immigration/financial documents with FIU. Requirements vary by admission pathway and programme; this is not a universal checklist or eligibility guarantee.",
          groups: [
            {
              subject: "Business & Management",
              programmes: ["Business Administration", "Finance", "Accounting"],
            },
            { subject: "Computer Science & IT", programmes: ["Computer Science"] },
            { subject: "Engineering & Technology", programmes: ["Engineering"] },
            { subject: "Health Sciences & Nursing", programmes: ["Public Health"] },
            { subject: "Law & International Relations", programmes: ["International Relations"] },
            { subject: "Social Sciences & Humanities", programmes: ["Psychology", "Education"] },
          ],
        },
      ],
    },
  },
  {
    slug: "university-of-memphis",
    name: "University of Memphis",
    src: "/Uni-Logos/memphis-logo.png",
    summary:
      "The University of Memphis offers undergraduate and graduate study in Tennessee, including programmes in computer science.",
    country: "United States",
    countrySlug: "united-states",
    city: "Memphis, Tennessee",
    officialUrl: "https://www.memphis.edu/",
    studyAreas: ["Computer Science"],
    studyAreasUrl: "https://www.memphis.edu/cs/future_students/undergrad.php",
  },
  {
    slug: "pace-university",
    name: "Pace University",
    src: "/Uni-Logos/pace-logo.png",
    summary:
      "Pace University offers undergraduate and graduate programmes across its New York City and Westchester campuses.",
    country: "United States",
    countrySlug: "united-states",
    city: "New York City and Westchester County",
    officialUrl: "https://www.pace.edu/",
    studyAreas: ["Business", "Computer Science", "Health Sciences", "Arts and Sciences"],
    studyAreasUrl: "https://www.pace.edu/find-your-program/undergraduate",
  },
  {
    slug: "university-of-sunderland",
    name: "University of Sunderland",
    src: "/Uni-Logos/university-sunderland-logo.png",
    summary:
      "The University of Sunderland offers undergraduate and postgraduate study across fields including computing, business and health.",
    country: "United Kingdom",
    countrySlug: "united-kingdom",
    city: "Sunderland, England",
    officialUrl: "https://www.sunderland.ac.uk/",
    studyAreas: ["Computer Science", "Business", "Health Sciences"],
    studyAreasUrl: "https://www.sunderland.ac.uk/international",
  },
  {
    slug: "hof-university-of-applied-sciences",
    name: "Hof University of Applied Sciences",
    src: "/Uni-Logos/hof-logo.gif",
    summary:
      "Hof University of Applied Sciences offers programmes in computer science and nursing alongside other applied disciplines.",
    country: "Germany",
    countrySlug: "germany",
    city: "Hof",
    studyAreas: ["Nursing and Health Sciences"],
    studyAreasUrl:
      "https://www.hof-university.com/fileadmin/user_upload/ask/Flyer_internat_Stdg/Flyer_CCN_web_01-2025.pdf",
    showOnHome: false,
    officialUrl:
      "https://www.hof-university.com/studying-at-hof-university/application-and-admission.html",
  },
  {
    slug: "oth-regensburg",
    name: "OTH Regensburg",
    src: "/Uni-Logos/oth-regensburg-logo.svg",
    summary:
      "OTH Regensburg offers applied study across engineering, business, computing, architecture and health.",
    country: "Germany",
    countrySlug: "germany",
    city: "Regensburg",
    studyAreas: [
      "Nursing and Health Sciences",
      "Engineering",
      "Business",
      "Computer Science",
      "Architecture",
    ],
    studyAreasUrl:
      "https://www.oth-regensburg.de/studiengang/advanced-nursing-practice-studieren-master-1",
    showOnHome: false,
    officialUrl:
      "https://www.oth-regensburg.de/studiengang/advanced-nursing-practice-studieren-master-1",
  },
  {
    slug: "evangelische-hochschule-dresden",
    name: "Evangelische Hochschule Dresden",
    src: "/Uni-Logos/ehs-dresden-logo.png",
    summary:
      "Evangelische Hochschule Dresden focuses on social work, education and nursing, with full-time and work-integrated study options.",
    country: "Germany",
    countrySlug: "germany",
    city: "Dresden",
    studyAreas: ["Nursing and Health Sciences", "Social Work", "Education", "Social Management"],
    studyAreasUrl:
      "https://ehs-dresden.de/studium/studiengaenge/pflege-und-gesundheit/pflege-schwerpunkt-community-health-nursing-chnadvanced-nursing-practice-anp-master-berufsbegleitend/eckdaten-des-studiengangs/",
    showOnHome: false,
    officialUrl:
      "https://ehs-dresden.de/studium/studiengaenge/pflege-und-gesundheit/pflege-schwerpunkt-community-health-nursing-chnadvanced-nursing-practice-anp-master-berufsbegleitend/eckdaten-des-studiengangs/",
  },
];

export interface Course {
  slug: string;
  title: string;
  university: string;
  universitySlug: string;
  country: string;
  level: "Bachelor's" | "Master's" | "PhD" | "Foundation";
  subject: string;
  duration?: string;
  tuition?: string;
  intake?: string;
  language?: string;
  applicationWindow?: string;
  requirements?: string[];
  notice?: string;
  officialUrl: string;
  sourceReviewedAt?: string;
  admissionsUrl?: string;
  frankeduDeadline?: string;
}

export const courses: Course[] = [
  {
    slug: "university-of-kyrenia-computer-engineering",
    title: "Computer Engineering",
    university: "University of Kyrenia (Girne Üniversitesi)",
    universitySlug: "university-of-kyrenia",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    notice: "Confirm the current curriculum and intake with the university.",
    officialUrl:
      "https://engineering.kyrenia.edu.tr/faculties/academic-programs-departments/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "university-of-kyrenia-software-engineering",
    title: "Software Engineering",
    university: "University of Kyrenia (Girne Üniversitesi)",
    universitySlug: "university-of-kyrenia",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    notice: "Confirm the current curriculum and intake with the university.",
    officialUrl:
      "https://engineering.kyrenia.edu.tr/faculties/academic-programs-departments/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "university-of-kyrenia-civil-engineering",
    title: "Civil Engineering",
    university: "University of Kyrenia (Girne Üniversitesi)",
    universitySlug: "university-of-kyrenia",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    notice: "Confirm the current curriculum and intake with the university.",
    officialUrl:
      "https://engineering.kyrenia.edu.tr/faculties/academic-programs-departments/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "university-of-kyrenia-business-administration-masters",
    title: "Business Administration (with Thesis)",
    university: "University of Kyrenia (Girne Üniversitesi)",
    universitySlug: "university-of-kyrenia",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Business & Management",
    language: "English",
    notice:
      "The official programme listing gives a two-year duration; confirm current intake and thesis options.",
    officialUrl: "https://aday.kyrenia.edu.tr/postgraduate-programs/postgraduate-programs/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "university-of-kyrenia-big-data-analytics-masters",
    title: "Big Data Analytics (with Thesis)",
    university: "University of Kyrenia (Girne Üniversitesi)",
    universitySlug: "university-of-kyrenia",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Computer Science & IT",
    language: "English",
    notice: "The official programme listing gives a two-year duration; confirm current intake.",
    officialUrl: "https://aday.kyrenia.edu.tr/postgraduate-programs/postgraduate-programs/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "neu-computer-engineering-bachelors",
    title: "Computer Engineering",
    university: "Near East University",
    universitySlug: "near-east-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    notice:
      "Listed in the official faculty programme catalogue; confirm current intake and curriculum.",
    officialUrl: "https://aif.neu.edu.tr/academic/program-kataloglari/",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "neu-artificial-intelligence-engineering-bachelors",
    title: "Artificial Intelligence Engineering",
    university: "Near East University",
    universitySlug: "near-east-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    language: "English",
    notice:
      "Listed in the official faculty programme catalogue; confirm current intake and curriculum.",
    officialUrl: "https://aif.neu.edu.tr/academic/program-kataloglari/",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "neu-civil-engineering-bachelors",
    title: "Civil Engineering",
    university: "Near East University",
    universitySlug: "near-east-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    officialUrl:
      "https://insaatvecevre.neu.edu.tr/wp-content/uploads/sites/136/2026/02/09/BSc.-Civil-Engineering-Catalogue.pdf?ver=c1bf2723e6a00a72d25531af21b21641",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "neu-computer-engineering-masters",
    title: "Computer Engineering",
    university: "Near East University",
    universitySlug: "near-east-university",
    country: "Northern Cyprus",
    level: "Master's",
    subject: "Engineering & Technology",
    language: "English",
    notice:
      "The official postgraduate programme catalogue lists this subject at Master's level; confirm current intake and study options.",
    officialUrl:
      "https://aday.neu.edu.tr/postgraduate-applications-for-masters-and-phd-programs/postgraduate-programs/?lang=en",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "neu-business-administration-mba",
    title: "Business Administration (MBA)",
    university: "Near East University",
    universitySlug: "near-east-university",
    country: "Northern Cyprus",
    level: "Master's",
    subject: "Business & Management",
    language: "English",
    notice:
      "The available official course catalogue is for 2021/22; confirm the current curriculum and intake.",
    officialUrl:
      "https://iktisat.neu.edu.tr/wp-content/uploads/sites/139/2022/04/28/MBA-PROGRAM-IN-BUSINESS-ADMINISTRATION-2021-22-COURSE-CATALOGUE.pdf?ver=220d4d5bcae70db4f4291558f54db774",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "final-business-administration",
    title: "Business Administration (English)",
    university: "Final International University (FIU)",
    universitySlug: "final-international-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    language: "English",
    officialUrl:
      "https://www.final.edu.tr/en/ufu-7-academic/o-1-faculties/f-14-faculty-of-economics-and-administrative-sciences/i-2-programs/b-35-business-administration-english",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "final-architecture",
    title: "Architecture (4 Years)",
    university: "Final International University (FIU)",
    universitySlug: "final-international-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Architecture & Fine Arts",
    language: "English",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl:
      "https://www.final.edu.tr/en/ufu-7-academic/o-1-faculties/f-20-faculty-of-architecture-and-fine-arts/i-2-programs/b-39-architecture-english",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "final-computer-engineering",
    title: "Computer Engineering",
    university: "Final International University (FIU)",
    universitySlug: "final-international-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    officialUrl:
      "https://www.final.edu.tr/en/ufu-7-academic/o-1-faculties/f-12-faculty-of-engineering/i-2-programs/b-15-computer-engineering-english",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-business-administration",
    title: "Business Administration",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    language: "English",
    officialUrl: "https://ciu.edu.tr/en/programs/undergraduate/business-administration",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-computer-engineering",
    title: "Computer Engineering",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    officialUrl: "https://ciu.edu.tr/en/programs/undergraduate/computer-engineering",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-nursing",
    title: "Nursing",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "Bachelor's",
    subject: "Health Sciences & Nursing",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl: "https://ciu.edu.tr/en/programs/undergraduate/nursing",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-business-administration-mba",
    title: "Business Administration (MBA)",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "Master's",
    subject: "Business & Management",
    officialUrl: "https://ciu.edu.tr/en/programs/postgraduate",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-computer-engineering-msc",
    title: "Computer Engineering (MSc)",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "Master's",
    subject: "Engineering & Technology",
    officialUrl: "https://ciu.edu.tr/en/programs/postgraduate",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ciu-business-administration-phd",
    title: "Business Administration (PhD)",
    university: "Cyprus International University",
    universitySlug: "cyprus-international-university",
    country: "Northern Cyprus",
    level: "PhD",
    subject: "Business & Management",
    officialUrl: "https://ciu.edu.tr/en/programs/postgraduate",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "emu-business-administration",
    title: "Business Administration",
    university: "Eastern Mediterranean University",
    universitySlug: "eastern-mediterranean-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl: "https://fbe.emu.edu.tr/en/academic-units/business-administration",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "emu-international-trade-and-business",
    title: "International Trade and Business",
    university: "Eastern Mediterranean University",
    universitySlug: "eastern-mediterranean-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl: "https://fbe.emu.edu.tr/en/academic-units/business-administration",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "emu-business-administration-mba-thesis",
    title: "Business Administration (with Thesis)",
    university: "Eastern Mediterranean University",
    universitySlug: "eastern-mediterranean-university",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Business & Management",
    officialUrl: "https://fbe.emu.edu.tr/en/academic-units/business-administration",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "gau-computer-engineering",
    title: "Computer Engineering",
    university: "Girne American University",
    universitySlug: "girne-american-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    officialUrl: "https://www.gau.edu.tr/en/prospective/academic-programs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "gau-civil-engineering",
    title: "Civil Engineering",
    university: "Girne American University",
    universitySlug: "girne-american-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    officialUrl: "https://www.gau.edu.tr/en/prospective/academic-programs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "gau-computer-engineering-msc",
    title: "Computer Engineering (MSc)",
    university: "Girne American University",
    universitySlug: "girne-american-university",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Engineering & Technology",
    officialUrl: "https://www.gau.edu.tr/en/prospective/academic-programs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "eul-business-administration",
    title: "Business Administration",
    university: "European University of Lefke",
    universitySlug: "european-university-of-lefke",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl:
      "https://www.eul.edu.tr/en/academic/faculties/faculty-of-economy-and-administrative-sciences/business/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "eul-architecture",
    title: "Architecture",
    university: "European University of Lefke",
    universitySlug: "european-university-of-lefke",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Architecture & Fine Arts",
    language: "English",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl: "https://www.eul.edu.tr/en/programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "eul-business-administration-mba",
    title: "Business Administration (MBA)",
    university: "European University of Lefke",
    universitySlug: "european-university-of-lefke",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Business & Management",
    officialUrl: "https://www.eul.edu.tr/en/programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "kstu-psychology",
    title: "Psychology",
    university: "Cyprus Health and Social Sciences University (KSTU)",
    universitySlug: "cyprus-health-and-social-sciences-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Social Sciences & Humanities",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl: "https://prospective.kstu.edu.tr/programs/bachelor/psychology/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "kstu-physiotherapy-and-rehabilitation",
    title: "Physiotherapy and Rehabilitation",
    university: "Cyprus Health and Social Sciences University (KSTU)",
    universitySlug: "cyprus-health-and-social-sciences-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Health Sciences & Nursing",
    language: "Turkish",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl:
      "https://prospective.kstu.edu.tr/programs/bachelor/physiotherapy-and-rehabilitation/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "kstu-clinical-psychology-masters",
    title: "Clinical Psychology (with Thesis)",
    university: "Cyprus Health and Social Sciences University (KSTU)",
    universitySlug: "cyprus-health-and-social-sciences-university",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Social Sciences & Humanities",
    language: "Turkish",
    notice:
      "Confirm teaching language and professional recognition with the university before applying.",
    officialUrl: "https://prospective.kstu.edu.tr/programs/master/clinical-psychology/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "bau-business-administration",
    title: "Business Administration (EN)",
    university: "Bahçeşehir Cyprus University",
    universitySlug: "bahcesehir-cyprus-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Business & Management",
    language: "English",
    officialUrl: "https://ects.baucyprus.edu.tr/bilgipaketi/index/akademik/tip/L/menu_id/3_2/ln/en",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "bau-computer-engineering",
    title: "Computer Engineering (EN)",
    university: "Bahçeşehir Cyprus University",
    universitySlug: "bahcesehir-cyprus-university",
    country: "Cyprus / North Cyprus",
    level: "Bachelor's",
    subject: "Engineering & Technology",
    language: "English",
    officialUrl: "https://ects.baucyprus.edu.tr/bilgipaketi/index/akademik/tip/L/menu_id/3_2/ln/en",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "bau-business-administration-masters-thesis",
    title: "Master of Business Administration - with Thesis (EN)",
    university: "Bahçeşehir Cyprus University",
    universitySlug: "bahcesehir-cyprus-university",
    country: "Cyprus / North Cyprus",
    level: "Master's",
    subject: "Business & Management",
    language: "English",
    officialUrl:
      "https://ects.baucyprus.edu.tr/bilgipaketi/index/akademik/tip/YL/menu_id/3_3/ln/en",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "florida-international-accounting-bacc",
    title: "Accounting (BACC)",
    university: "Florida International University (FIU)",
    universitySlug: "florida-international-university",
    country: "United States",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl: "https://www.fiu.edu/academics/degrees-and-programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "florida-international-accounting-macc",
    title: "Accounting (MACC)",
    university: "Florida International University (FIU)",
    universitySlug: "florida-international-university",
    country: "United States",
    level: "Master's",
    subject: "Business & Management",
    officialUrl: "https://www.fiu.edu/academics/degrees-and-programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "florida-international-applied-ai-internet-of-things-bs",
    title: "Applied AI & Internet of Things (BS)",
    university: "Florida International University (FIU)",
    universitySlug: "florida-international-university",
    country: "United States",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    officialUrl: "https://www.fiu.edu/academics/degrees-and-programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "pace-computer-science-bs",
    title: "Computer Science, BS",
    university: "Pace University",
    universitySlug: "pace-university",
    country: "United States",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    officialUrl: "https://www.pace.edu/program/computer-science-bs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "pace-accounting-bba",
    title: "Accounting, BBA",
    university: "Pace University",
    universitySlug: "pace-university",
    country: "United States",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl: "https://www.pace.edu/find-your-program/undergraduate",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "memphis-computer-science-bs",
    title: "BS Computer Science",
    university: "University of Memphis",
    universitySlug: "university-of-memphis",
    country: "United States",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    officialUrl: "https://www.memphis.edu/cs/programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "memphis-computer-science-ms",
    title: "MS Computer Science",
    university: "University of Memphis",
    universitySlug: "university-of-memphis",
    country: "United States",
    level: "Master's",
    subject: "Computer Science & IT",
    officialUrl: "https://www.memphis.edu/cs/programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "memphis-computer-science-phd",
    title: "PhD Computer Science",
    university: "University of Memphis",
    universitySlug: "university-of-memphis",
    country: "United States",
    level: "PhD",
    subject: "Computer Science & IT",
    officialUrl: "https://www.memphis.edu/cs/programs/",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "sunderland-computer-science-bsc",
    title: "BSc (Hons) Computer Science",
    university: "University of Sunderland",
    universitySlug: "university-of-sunderland",
    country: "United Kingdom",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    officialUrl: "https://www.sunderland.ac.uk/undergraduate/bsc-hons-computer-science",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "sunderland-business-and-management",
    title: "BA (Hons) Business and Management Stage 1",
    university: "University of Sunderland",
    universitySlug: "university-of-sunderland",
    country: "United Kingdom",
    level: "Bachelor's",
    subject: "Business & Management",
    officialUrl: "https://www.sunderland.ac.uk/undergraduate/ba-hons-business-management",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "sunderland-mba",
    title: "MBA Master of Business Administration",
    university: "University of Sunderland",
    universitySlug: "university-of-sunderland",
    country: "United Kingdom",
    level: "Master's",
    subject: "Business & Management",
    officialUrl: "https://www.sunderland.ac.uk/postgraduate/mba-master-of-business-administration",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "hof-computer-science-bsc",
    title: "Computer Science B.Sc.",
    university: "Hof University of Applied Sciences",
    universitySlug: "hof-university-of-applied-sciences",
    country: "Germany",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    language: "German",
    officialUrl:
      "https://www.hof-university.com/studying-at-hof-university/our-degree-programs/computer-science-bsc.html",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "hof-applied-research-computer-science",
    title: "Applied Research in Computer Science M.Sc.",
    university: "Hof University of Applied Sciences",
    universitySlug: "hof-university-of-applied-sciences",
    country: "Germany",
    level: "Master's",
    subject: "Computer Science & IT",
    language: "English",
    officialUrl:
      "https://www.hof-university.com/about-hof-university/departments/department-for-computer-science.html",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "oth-bachelor-computer-science",
    title: "Bachelor of Computer Science",
    university: "OTH Regensburg",
    universitySlug: "oth-regensburg",
    country: "Germany",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    notice:
      "The official overview lists seven semesters; check the programme page for teaching language and current admission details.",
    officialUrl: "https://www.oth-regensburg.de/en/study/course-overview",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "oth-bachelor-business-information-technology",
    title: "Bachelor of Business Information Technology",
    university: "OTH Regensburg",
    universitySlug: "oth-regensburg",
    country: "Germany",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    notice:
      "The official overview lists seven semesters; check the programme page for teaching language and current admission details.",
    officialUrl: "https://www.oth-regensburg.de/en/study/course-overview",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "oth-international-computer-science",
    title: "International Computer Science (ICS)",
    university: "OTH Regensburg",
    universitySlug: "oth-regensburg",
    country: "Germany",
    level: "Bachelor's",
    subject: "Computer Science & IT",
    language: "English in early semesters; German language study is part of the programme.",
    notice:
      "OTH states German at A2 is required, with B2 expected by the practical-placement semester. Confirm the current language and admission requirements.",
    officialUrl: "https://www.oth-regensburg.de/en/study/international-office/regensburg-model",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "cross-cultural-nursing-practice-hof",
    title: "Cross-Cultural Nursing Practice (M.Sc.)",
    university: "Hof University of Applied Sciences",
    universitySlug: "hof-university-of-applied-sciences",
    country: "Germany",
    level: "Master's",
    subject: "Health Sciences & Nursing",
    duration: "Current duration not confirmed",
    tuition: "Current fees not confirmed",
    intake: "Spring 2027 availability not confirmed",
    applicationWindow: "Not confirmed in current official sources",
    language: "Programme-specific language requirements need confirmation",
    requirements: [
      "Current programme-specific entry requirements need confirmation from Hof.",
      "Hof's general admissions page lists TOEFL iBT 90 or IELTS 6.5 for English-taught programmes and German B2 for German-taught programmes; it does not confirm this programme's specific thresholds.",
    ],
    notice:
      "The available official programme flyer is dated 2025, and the programme-specific page is currently unavailable. Confirm that the programme and Spring 2027 intake are open directly with Hof.",
    officialUrl:
      "https://www.hof-university.com/fileadmin/user_upload/ask/Flyer_internat_Stdg/Flyer_CCN_web_01-2025.pdf",
    admissionsUrl:
      "https://www.hof-university.com/studying-at-hof-university/application-and-admission.html",
    frankeduDeadline:
      "FranklyEdu document-sharing deadline: 15 November 2026. This is a preparation target set by FranklyEdu, not a confirmed Hof application deadline.",
  },
  {
    slug: "advanced-nursing-practice-oth-regensburg",
    title: "Advanced Nursing Practice (M.Sc.)",
    university: "OTH Regensburg",
    universitySlug: "oth-regensburg",
    country: "Germany",
    level: "Master's",
    subject: "Health Sciences & Nursing",
    duration: "3 theoretical study semesters; full-time",
    tuition:
      "A student-services contribution is payable at OTH; see the current fee schedule for the amount.",
    intake: "Summer semester 2027; exact start date not specified by OTH",
    applicationWindow:
      "15 November–15 January for summer semesters; confirm the year-specific dates in the OTH portal.",
    language: "German; DSH 3 or equivalent is required by the start of study.",
    requirements: [
      "A nursing-science or nursing-related higher-education degree with 210 ECTS; at least 180 ECTS is required, including at least 30 ECTS in nursing-science modules.",
      "Permission to use a professional title under §1(1), sentence 1 of the German Nursing Professions Act (PflBG) is required.",
    ],
    notice:
      "The university states that the programme is offered subject to a sufficient number of qualified applications. Confirm current availability and requirements directly with OTH.",
    officialUrl:
      "https://www.oth-regensburg.de/studiengang/advanced-nursing-practice-studieren-master-1",
  },
  {
    slug: "ehs-dresden-social-work-ba",
    title: "Soziale Arbeit (Bachelor of Arts)",
    university: "Evangelische Hochschule Dresden",
    universitySlug: "evangelische-hochschule-dresden",
    country: "Germany",
    level: "Bachelor's",
    subject: "Social Sciences & Humanities",
    notice: "Full-time programme; confirm language and professional recognition with EHS.",
    officialUrl:
      "https://ehs-dresden.de/studium/studiengaenge/soziale-arbeit/soziale-arbeit-bachelor/eckdaten-des-studiengangs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "ehs-dresden-social-work-ma",
    title: "Soziale Arbeit (Master of Arts)",
    university: "Evangelische Hochschule Dresden",
    universitySlug: "evangelische-hochschule-dresden",
    country: "Germany",
    level: "Master's",
    subject: "Social Sciences & Humanities",
    notice: "Full-time programme; confirm language and professional recognition with EHS.",
    officialUrl:
      "https://ehs-dresden.de/studium/studiengaenge/soziale-arbeit/soziale-arbeit-master-of-arts/eckdaten-des-studiengangs",
    sourceReviewedAt: "2026-12-19",
  },
  {
    slug: "pace-computer-science-ms",
    title: "Computer Science, MS",
    university: "Pace University",
    universitySlug: "pace-university",
    country: "United States",
    level: "Master's",
    subject: "Computer Science & IT",
    language: "English",
    officialUrl: "https://www.pace.edu/program/computer-science-ms",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "pace-nursing-bs",
    title: "Nursing, BS",
    university: "Pace University",
    universitySlug: "pace-university",
    country: "United States",
    level: "Bachelor's",
    subject: "Health Sciences & Nursing",
    language: "English",
    notice:
      "Pace lists this programme as not F-1 visa eligible. Confirm suitability for your immigration status with the university.",
    officialUrl: "https://www.pace.edu/program/nursing-bs",
    sourceReviewedAt: "2026-12-20",
  },
  {
    slug: "community-health-nursing-ehs-dresden",
    title:
      "Pflege – Schwerpunkt Community Health Nursing (CHN)/Advanced Nursing Practice (ANP) (M.Sc.)",
    university: "Evangelische Hochschule Dresden",
    universitySlug: "evangelische-hochschule-dresden",
    country: "Germany",
    level: "Master's",
    subject: "Health Sciences & Nursing",
    duration: "5 semesters; part-time",
    tuition: "Current fees and semester contributions need confirmation with EHS.",
    intake: "Summer semester; the university lists 1 March as the start date.",
    applicationWindow: "5 January annually; confirm the 2027 deadline with EHS.",
    language: "German; C1 is required for applicants with foreign qualifications.",
    requirements: [
      "A first higher-education degree in nursing or a related field; alternatively, another higher-education degree together with completed nursing vocational training.",
      "Relevant professional work alongside study: at least 12 hours per week; 20 hours are recommended.",
      "A motivation letter of about three pages is part of the application.",
    ],
    notice:
      "Confirm the 2027 intake, application requirements and current fees directly with EHS before making plans.",
    officialUrl:
      "https://ehs-dresden.de/studium/studiengaenge/pflege-und-gesundheit/pflege-schwerpunkt-community-health-nursing-chnadvanced-nursing-practice-anp-master-berufsbegleitend/eckdaten-des-studiengangs/",
    admissionsUrl:
      "https://ehs-dresden.de/studium/studiengaenge/pflege-und-gesundheit/pflege-schwerpunkt-community-health-nursing-chnadvanced-nursing-practice-anp-master-berufsbegleitend/studienvoraussetzungen/",
  },
];

export interface Scholarship {
  slug: string;
  universitySlug: string;
  awardName: string;
  type: "scholarship" | "tuition-discount" | "bursary";
  coverageBasis: "tuition-only" | "tuition-and-living-costs" | "unspecified";
  amount?: string;
  levels: (Course["level"] | "Associate degree")[];
  eligibility: string;
  deadline?: string;
  deadlineAt?: string;
  officialSource?: string;
  sourceReviewedAt?: string;
  statusNote?: string;
  currentStatus: "confirmed-current" | "official-info-unconfirmed" | "awaiting-verification";
}

export const scholarships: Scholarship[] = [
  {
    slug: "ciu-international-undergraduate-tuition-scholarship",
    universitySlug: "cyprus-international-university",
    awardName: "International Student Scholarship",
    type: "scholarship",
    coverageBasis: "tuition-only",
    amount: "50%",
    levels: ["Bachelor's"],
    eligibility:
      "International undergraduate applicants; confirm eligibility, programme-specific payable tuition and conditions with CIU.",
    officialSource: "https://ciu.edu.tr/en/become-student/international/fees-and-scholarships",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "confirmed-current",
  },
  {
    slug: "ciu-undergraduate-academic-merit-scholarship",
    universitySlug: "cyprus-international-university",
    awardName: "Academic Scholarship",
    type: "scholarship",
    coverageBasis: "tuition-only",
    amount: "50%–100% of tuition",
    levels: ["Bachelor's"],
    eligibility:
      "Prospective undergraduates may apply based on academic merit; CIU determines awards. Confirm current conditions.",
    officialSource: "https://ciu.edu.tr/en/become-student/international/fees-and-scholarships",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "confirmed-current",
  },
  {
    slug: "neu-international-undergraduate-scholarship",
    universitySlug: "near-east-university",
    awardName: "International Undergraduate Scholarship",
    type: "scholarship",
    coverageBasis: "tuition-only",
    amount: "Up to 50% of tuition",
    levels: ["Bachelor's"],
    eligibility:
      "Frank-supplied information says international undergraduates in most departments may receive up to 50%, excluding Medicine and Dentistry. Confirm eligibility and payable tuition with NEU.",
    officialSource: "https://neu.edu.tr/students/scholarships/?lang=en",
    statusNote: "Confirm the current award and eligibility with NEU.",
    currentStatus: "awaiting-verification",
  },
  {
    slug: "emu-international-student-partial-tuition-waiver",
    universitySlug: "eastern-mediterranean-university",
    awardName: "International Student Partial Tuition Waiver",
    type: "tuition-discount",
    coverageBasis: "tuition-only",
    amount: "25% or 50% tuition waiver; individual decisions vary",
    levels: ["Bachelor's"],
    eligibility:
      "EMU says international undergraduate applicants may request consideration during online application; decisions depend on academic performance and programme.",
    officialSource: "https://io.emu.edu.tr/en/students/prospective-students/scholarships",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "kyrenia-2026-27-international-graduate-scholarship",
    universitySlug: "university-of-kyrenia",
    awardName: "International Graduate Scholarship — 2026/2027 Fall",
    type: "scholarship",
    coverageBasis: "unspecified",
    levels: ["Master's", "PhD"],
    eligibility:
      "Published for prospective international Master's and PhD applicants; the listed Fall 2026/2027 application period ended on 18 September 2026.",
    deadline: "18 September 2026",
    deadlineAt: "2026-09-18",
    officialSource: "https://aday.kyrenia.edu.tr/scholarships/?lang=en",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The published application window has passed. No new or currently open intake has been confirmed.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "gau-high-honour-scholarship",
    universitySlug: "girne-american-university",
    awardName: "High Honour Scholarship",
    type: "scholarship",
    coverageBasis: "tuition-only",
    amount: "75% or 100% additional tuition scholarship",
    levels: [],
    eligibility:
      "GAU students with a CGPA of 3.50 or above after their first academic year may apply; awards are subject to availability and university conditions.",
    officialSource: "https://www.gau.edu.tr/en/prospective/page/financial-aid-and-scholarships",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "eul-international-merit-admission-scholarship",
    universitySlug: "european-university-of-lefke",
    awardName: "International Merit-Based Admission Scholarship",
    type: "scholarship",
    coverageBasis: "tuition-only",
    amount: "50%–100% of tuition",
    levels: [],
    eligibility:
      "International applicants are evaluated on academic performance after completing EUL's online admissions application.",
    officialSource:
      "https://www.eul.edu.tr/en/student-affairs/scholarships-and-tuition-fee-reductions/scholarships-and-tuition-fees/",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "eul-international-low-income-scholarship",
    universitySlug: "european-university-of-lefke",
    awardName: "International Low-Income Scholarship",
    type: "scholarship",
    coverageBasis: "unspecified",
    levels: [],
    eligibility:
      "EUL describes free education or grants for qualifying international students from low- or lower-middle-income countries, with a quota of five students per country.",
    officialSource:
      "https://www.eul.edu.tr/en/student-affairs/scholarships-and-tuition-fee-reductions/scholarships-and-tuition-fees/",
    sourceReviewedAt: "2026-12-19",
    statusNote: "Confirm the current award coverage and conditions with EUL.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "bau-international-undergraduate-scholarship-rates",
    universitySlug: "bahcesehir-cyprus-university",
    awardName: "International Undergraduate Tuition Scholarship Rates",
    type: "tuition-discount",
    coverageBasis: "tuition-only",
    amount: "50%, 75% or 100%; published annual fees vary by programme",
    levels: ["Associate degree", "Bachelor's"],
    eligibility:
      "BAU publishes scholarship-rate tuition figures for international Associate and Bachelor's programmes; individual eligibility and current intake terms require confirmation.",
    officialSource: "https://baucyprus.edu.tr/tuition-fees/",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "final-international-student-scholarship",
    universitySlug: "final-international-university",
    awardName: "International Student Scholarship",
    type: "tuition-discount",
    coverageBasis: "tuition-only",
    amount: "30%–100%; 50% automatic in most departments, per the official page",
    levels: [],
    eligibility:
      "The official Final International University page describes scholarship consideration for international students; candidates are assessed individually.",
    officialSource: "https://newstudents.final.edu.tr/438-scholarship-and-placement-examination",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The official page is not dated to a current intake. Confirm current rates and availability with the university.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "fiu-gold-and-blue-scholarship",
    universitySlug: "florida-international-university",
    awardName: "Gold and Blue Scholarship",
    type: "scholarship",
    coverageBasis: "unspecified",
    amount: "$4,000–$24,000 distributed over four years",
    levels: ["Bachelor's"],
    eligibility:
      "For entering first-time-in-college students, including eligible international students seeking an F-1 visa; merit consideration is automatic after a complete freshman admission application.",
    deadline: "16 December 2026",
    deadlineAt: "2026-12-16",
    officialSource: "https://admissions.fiu.edu/cost-and-aid/scholarships/",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The listed deadline has passed. Confirm the next application cycle and its conditions with FIU.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "memphis-international-undergraduate-merit-scholarship",
    universitySlug: "university-of-memphis",
    awardName: "International Undergraduate Merit Scholarships",
    type: "scholarship",
    coverageBasis: "unspecified",
    levels: ["Bachelor's"],
    eligibility:
      "For newly admitted, first-time, degree-seeking international students studying on campus with F-1 or J-1 status; continuing students and students receiving other university funding are excluded.",
    officialSource: "https://www.memphis.edu/scholarships/international_students/",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The current award amounts and applicable admission cycle need confirmation with the University of Memphis.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "pace-international-first-year-merit-scholarship",
    universitySlug: "pace-university",
    awardName: "International First-Year Merit Scholarship",
    type: "scholarship",
    coverageBasis: "unspecified",
    levels: ["Bachelor's"],
    eligibility:
      "Pace says first-year international applicants are considered for academic merit scholarships during admission review; any award is stated in the acceptance packet.",
    officialSource:
      "https://www.pace.edu/iss/legal-and-financial-resources/financial-aid-international-students",
    sourceReviewedAt: "2026-10-25",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "hof-deutschlandstipendium-2026-27",
    universitySlug: "hof-university-of-applied-sciences",
    awardName: "Deutschlandstipendium — 2026/2027",
    type: "scholarship",
    coverageBasis: "unspecified",
    amount: "€300 per month",
    levels: ["Bachelor's", "Master's"],
    eligibility:
      "The official 2026/2027 call includes first-year applicants and enrolled Bachelor's and Master's students; nationality-independent eligibility is stated.",
    deadline: "30 June 2026",
    deadlineAt: "2026-06-30",
    officialSource:
      "https://www.hof-university.com/fileadmin/user_upload/studienfoerderung/Ausschreibung_Hof_2026_27_engl.pdf",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The published 2026/2027 application period ended on 30 June 2026; a current application window is not confirmed.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "sunderland-journey-award-2028-29",
    universitySlug: "university-of-sunderland",
    awardName: "Journey to Sunderland Award — 2028/2029",
    type: "bursary",
    coverageBasis: "unspecified",
    amount: "£1,000",
    levels: [],
    eligibility:
      "For eligible students joining in September 2028 from the colleges listed by Sunderland; no broader eligibility is stated.",
    officialSource: "https://www.sunderland.ac.uk/scholarships-and-bursaries/",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The award is published for September 2028 entry. Confirm application availability and full conditions with Sunderland.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "oth-stibet-scholarship",
    universitySlug: "oth-regensburg",
    awardName: "STIBET Scholarship (DAAD)",
    type: "scholarship",
    coverageBasis: "unspecified",
    levels: [],
    eligibility:
      "International degree-seeking students from the third semester may apply; awards are made for one semester at a time and may be reapplied for.",
    officialSource:
      "https://www.oth-regensburg.de/en/study/international-office/studying-in-regensburg/international-students/studies-and-everyday-life/student-financing",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The official overview does not publish a current deadline or award amount; confirm current terms with OTH Regensburg.",
    currentStatus: "official-info-unconfirmed",
  },
  {
    slug: "oth-daad-prize",
    universitySlug: "oth-regensburg",
    awardName: "DAAD Prize",
    type: "scholarship",
    coverageBasis: "unspecified",
    amount: "€1,000",
    levels: [],
    eligibility:
      "The official OTH page describes the prize for outstanding achievements by international students at German universities.",
    officialSource:
      "https://www.oth-regensburg.de/en/study/international-office/studying-in-regensburg/international-students/studies-and-everyday-life/student-financing",
    sourceReviewedAt: "2026-10-25",
    statusNote:
      "The current OTH selection cycle and detailed eligibility are not stated on the source page.",
    currentStatus: "official-info-unconfirmed",
  },
];

export interface SupportService {
  slug: string;
  title: string;
  description: string;
  details: string[];
}

export const supportServices: SupportService[] = [
  {
    slug: "admissions",
    title: "Study Options & Admissions Enquiries",
    description:
      "Discuss your study plans and ask about current admissions information. Final International University (FIU) is the only confirmed recruitment relationship.",
    details: [
      "Available programmes, fees, and entry requirements need confirmation from the institution.",
      "Visa and immigration requirements should be checked with the relevant authorities.",
    ],
  },
  {
    slug: "property-investment",
    title: "Property Information",
    description: "Contact us to ask about property information and any current listing details.",
    details: [
      "Availability and pricing should be confirmed for each listing.",
      "Property details should be reviewed independently before making a decision.",
    ],
  },
  {
    slug: "career-digital",
    title: "Digital Services",
    description: "Contact us to discuss your digital service requirements.",
    details: ["Scope, availability, and pricing are discussed per enquiry."],
  },
];

export interface MarketplaceItem {
  slug: string;
  title: string;
  category: string;
  price: string;
  location: string;
  description: string;
}

export const marketplaceItems: MarketplaceItem[] = [];

export interface Listing {
  slug: string;
  title: string;
  type: string;
  price: string;
  location?: string;
  bedrooms?: number;
  features: string[];
  availableFrom?: string;
  image?: string;
  imageAlt?: string;
  detailSlug?: string;
}

export interface PropertyGalleryImage {
  src: string;
  previewSrc: string;
  thumbnailSrc: string;
  width: number;
  alt: string;
  title: string;
  category: string;
}

export interface PropertyDetail {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  reference: string;
  propertyType: string;
  location?: string;
  priceDisplay: string;
  description: string[];
  highlights: string[];
  gallery: PropertyGalleryImage[];
  contactEmail: string;
  contactPhone: string;
  whatsappMessage: string;
}

export const aboutContent = {
  mission:
    "FranklyEdu Global shares information about study options, property, and digital services. Contact us to ask what is currently available.",
  office: "Lefkoşa, North Cyprus",
  values: [
    {
      title: "Clear information",
      text: "Admissions, fees, availability, and other details can change. Ask us to confirm current information before making a decision.",
    },
    {
      title: "No assumed details",
      text: "We distinguish confirmed information from details that still need to be checked.",
    },
    {
      title: "A clear next step",
      text: "Contact us with your question and we will discuss the information or service you are looking for.",
    },
  ],
  team: [] as { name: string; role: string }[],
};

/** Mock data for the student dashboard prototype. All data is for preview and demonstration purposes only. */
export const mockStudent = {
  name: "Sample Applicant (Prototype Preview)",
  email: "demo@example.com",
  nationality: "International Applicant",
  targetIntake: "Upcoming Intake",
  savedUniversities: ["final-international-university"],
  applications: [
    {
      id: "DEMO-001",
      programme: "Sample Programme Application (Prototype Preview)",
      university: "Final International University (FIU)",
      status: "Under review",
      progress: 50,
    },
  ],
  checklist: [
    { item: "Passport copy", done: true },
    { item: "Academic transcripts", done: true },
    { item: "English proficiency proof", done: false },
    { item: "Statement of purpose", done: false },
    { item: "Financial evidence", done: false },
  ],
};
