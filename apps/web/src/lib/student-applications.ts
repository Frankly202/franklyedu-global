export type ApplicationLocale = "en" | "tr" | "fr" | "sw";

export type StudentApplicationStatus =
  | "submitted"
  | "under_review"
  | "documents_requested"
  | "submitted_to_university"
  | "offer_received"
  | "enrolled"
  | "not_eligible"
  | "withdrawn";

export type StudentApplicationStudyLevel =
  "bachelors" | "masters" | "phd" | "foundation" | "diploma";

export interface StudentApplicationSubmissionPayload {
  idempotencyKey: string;
  destinationSlug: string;
  universitySlug: string | null;
  courseSlug: string | null;
  universityName: string | null;
  courseTitle: string | null;
  studyLevel: StudentApplicationStudyLevel;
  intake: string;
  applicantName: string;
  applicantPhone: string;
  applicantNationality: string;
  documentChecklist: Record<string, boolean>;
  applicantNotes: string | null;
  locale: ApplicationLocale;
}

export interface StudentApplicationSubmissionResult {
  id: string;
  reference: string;
  status: StudentApplicationStatus;
  createdAt: string;
  idempotentReplay: boolean;
}

export interface StudentApplicationSummary {
  id: string;
  reference: string;
  destinationSlug: string;
  universitySlug: string | null;
  courseSlug: string | null;
  universityName: string | null;
  courseTitle: string | null;
  studyLevel: StudentApplicationStudyLevel;
  intake: string;
  status: StudentApplicationStatus;
  advisorNote: string | null;
  locale: ApplicationLocale;
  createdAt: string;
  updatedAt: string;
}

export interface StudentApplicationStatusHistoryItem {
  id: number;
  fromStatus: StudentApplicationStatus | null;
  toStatus: StudentApplicationStatus;
  actorRole: "student" | "admin" | "system";
  visibleNote: string | null;
  createdAt: string;
}

export interface StudentApplicationDetail extends StudentApplicationSummary {
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantNationality: string;
  documentChecklist: Record<string, boolean>;
  applicantNotes: string | null;
  statusHistory: StudentApplicationStatusHistoryItem[];
}

export type StudentApplicationSubmitActionResult =
  | { status: "submitted"; application: StudentApplicationSubmissionResult }
  | { status: "duplicate" }
  | { status: "rate-limited" }
  | { status: "email-unverified" }
  | { status: "suspended" }
  | { status: "unauthorized" }
  | { status: "invalid" }
  | { status: "unavailable" };

export type StudentApplicationsListState =
  | { status: "ready"; email: string; applications: StudentApplicationSummary[] }
  | { status: "unauthenticated" }
  | { status: "unavailable"; errorCode?: string };

export type StudentApplicationDetailState =
  | { status: "ready"; email: string; application: StudentApplicationDetail }
  | { status: "not-found"; email: string }
  | { status: "unauthenticated" }
  | { status: "unavailable"; errorCode?: string };

export function normalizeStudyLevel(raw: string | undefined | null): StudentApplicationStudyLevel {
  const value = (raw ?? "").trim().toLowerCase();
  if (value.includes("master") || value.includes("mba") || value.includes("msc")) return "masters";
  if (value.includes("phd") || value.includes("doctor")) return "phd";
  if (value.includes("foundation") || value.includes("prep")) return "foundation";
  if (value.includes("diploma") || value.includes("associate")) return "diploma";
  return "bachelors";
}

export const applicationStatusBadgeClass: Record<StudentApplicationStatus, string> = {
  submitted: "bg-sky/10 text-sky border-sky/25",
  under_review: "bg-amber-50 text-amber-800 border-amber-200",
  documents_requested: "bg-orange-50 text-orange-800 border-orange-200",
  submitted_to_university: "bg-indigo-50 text-indigo-800 border-indigo-200",
  offer_received: "bg-emerald-50 text-emerald-800 border-emerald-200",
  enrolled: "bg-emerald-100 text-emerald-900 border-emerald-300",
  not_eligible: "bg-rose-50 text-rose-800 border-rose-200",
  withdrawn: "bg-slate-100 text-slate-700 border-slate-200",
};

export const applicationStatusLabels: Record<
  ApplicationLocale,
  Record<StudentApplicationStatus, string>
> = {
  en: {
    submitted: "Submitted",
    under_review: "Under review",
    documents_requested: "Documents requested",
    submitted_to_university: "Submitted to university",
    offer_received: "Offer received",
    enrolled: "Enrolled",
    not_eligible: "Not eligible",
    withdrawn: "Withdrawn",
  },
  tr: {
    submitted: "Gönderildi",
    under_review: "İnceleniyor",
    documents_requested: "Belge istendi",
    submitted_to_university: "Üniversiteye iletildi",
    offer_received: "Kabul teklifi alındı",
    enrolled: "Kayıt tamamlandı",
    not_eligible: "Uygun değil",
    withdrawn: "Geri çekildi",
  },
  fr: {
    submitted: "Soumise",
    under_review: "En cours d’examen",
    documents_requested: "Documents demandés",
    submitted_to_university: "Transmise à l’université",
    offer_received: "Offre reçue",
    enrolled: "Inscrit",
    not_eligible: "Non éligible",
    withdrawn: "Retirée",
  },
  sw: {
    submitted: "Imewasilishwa",
    under_review: "Inakaguliwa",
    documents_requested: "Nyaraka zimeombwa",
    submitted_to_university: "Imetumwa chuoni",
    offer_received: "Ofa imepokelewa",
    enrolled: "Amesajiliwa",
    not_eligible: "Hastahiki",
    withdrawn: "Imeondolewa",
  },
};

export const studentApplicationsCopy = {
  en: {
    eyebrow: "Student Portal",
    listTitle: "My Applications",
    listSubtitle: "Track your submitted university application requests and advisor updates.",
    newApplicationBtn: "New application",
    emptyTitle: "No applications yet",
    emptyBody:
      "When you submit a university application request, it will appear here with a reference number and live status timeline.",
    startFirstBtn: "Start your first application",
    viewDetailsBtn: "View details",
    backToList: "Back to My Applications",
    referenceLabel: "Reference",
    intakeLabel: "Intake",
    levelLabel: "Study level",
    submittedOnLabel: "Submitted",
    advisorUpdateLabel: "Advisor update",
    timelineTitle: "Status timeline",
    detailsTitle: "Application details",
    checklistTitle: "Document readiness checklist",
    checklistReady: "Ready",
    checklistPending: "Not yet ready",
    notesLabel: "Applicant notes",
    whatsappHandoffTitle: "Optional WhatsApp follow-up",
    whatsappHandoffBody:
      "Your application is saved in your portal. If you would like to message an advisor on WhatsApp, include your reference number below.",
    whatsappHandoffBtn: "Message advisor on WhatsApp",
    confirmationEyebrow: "Application saved",
    confirmationTitle: "Your application request has been received",
    confirmationBody:
      "We have saved your request to your student portal. Track every status update anytime from My Applications.",
    trackApplicationBtn: "View application status",
    allApplicationsBtn: "All my applications",
    submitAnotherBtn: "Submit another application",
    duplicateError:
      "You already have an active application for this university, programme, and intake. You can track it in My Applications.",
    rateLimitError:
      "You have reached the limit of 5 application submissions within 24 hours. Please try again later.",
    emailUnverifiedError: "Please verify your email address before submitting an application.",
    suspendedError: "This account is currently unable to submit applications.",
    invalidError:
      "Please review your application fields and ensure all required details are valid.",
    sessionExpiredError:
      "Your session has expired. Please sign in again to submit your application.",
    signInAgainBtn: "Sign in again",
    genericError: "We could not save your application right now. Please try again.",
    retryBtn: "Try again",
    retryingBtn: "Retrying...",
    submittingBtn: "Submitting...",
    notFoundTitle: "Application not found",
    notFoundBody: "We could not find an application with this reference in your account.",
    unavailableTitle: "Could not load your applications",
    unavailableBody:
      "We encountered a server or network error while loading your applications. Your saved applications are safe — please try again.",
    checklistHint: "Tick the documents you already have ready (no file upload required yet).",
    notesPlaceholder:
      "Optional notes for your advisor (preferred language, scholarship questions, etc.)",
  },
  tr: {
    eyebrow: "Öğrenci Portalı",
    listTitle: "Başvurularım",
    listSubtitle:
      "Gönderdiğiniz üniversite başvuru taleplerini ve danışman güncellemelerini takip edin.",
    newApplicationBtn: "Yeni başvuru",
    emptyTitle: "Henüz başvuru yok",
    emptyBody:
      "Bir üniversite başvuru talebi gönderdiğinizde referans numarası ve durum geçmişiyle burada görünür.",
    startFirstBtn: "İlk başvurunuzu başlatın",
    viewDetailsBtn: "Detayları gör",
    backToList: "Başvurularıma dön",
    referenceLabel: "Referans",
    intakeLabel: "Dönem",
    levelLabel: "Eğitim düzeyi",
    submittedOnLabel: "Gönderim tarihi",
    advisorUpdateLabel: "Danışman notu",
    timelineTitle: "Durum geçmişi",
    detailsTitle: "Başvuru bilgileri",
    checklistTitle: "Belge hazırlık listesi",
    checklistReady: "Hazır",
    checklistPending: "Henüz hazır değil",
    notesLabel: "Başvuru notları",
    whatsappHandoffTitle: "İsteğe bağlı WhatsApp takibi",
    whatsappHandoffBody:
      "Başvurunuz portalınıza kaydedildi. İsterseniz aşağıdaki referans numaranızla danışmanımıza WhatsApp üzerinden yazabilirsiniz.",
    whatsappHandoffBtn: "Danışmana WhatsApp ile yaz",
    confirmationEyebrow: "Başvuru kaydedildi",
    confirmationTitle: "Başvuru talebiniz alındı",
    confirmationBody:
      "Talebiniz öğrenci portalınıza kaydedildi. Tüm durum güncellemelerini Başvurularım sayfasından takip edebilirsiniz.",
    trackApplicationBtn: "Başvuru durumunu gör",
    allApplicationsBtn: "Tüm başvurularım",
    submitAnotherBtn: "Başka bir başvuru gönder",
    duplicateError: "Bu üniversite, program ve dönem için zaten aktif bir başvurunuz bulunuyor.",
    rateLimitError:
      "24 saat içinde en fazla 5 başvuru gönderme sınırına ulaştınız. Lütfen daha sonra tekrar deneyin.",
    emailUnverifiedError: "Başvuru göndermeden önce lütfen e-posta adresinizi doğrulayın.",
    suspendedError: "Bu hesap şu anda başvuru gönderemiyor.",
    invalidError:
      "Lütfen başvuru alanlarınızı kontrol edin ve zorunlu bilgilerin geçerli olduğundan emin olun.",
    sessionExpiredError:
      "Oturumunuzun süresi doldu. Başvurunuzu göndermek için lütfen yeniden giriş yapın.",
    signInAgainBtn: "Yeniden giriş yap",
    genericError: "Başvurunuz şu anda kaydedilemedi. Lütfen tekrar deneyin.",
    retryBtn: "Tekrar dene",
    retryingBtn: "Yeniden deneniyor...",
    submittingBtn: "Gönderiliyor...",
    notFoundTitle: "Başvuru bulunamadı",
    notFoundBody: "Hesabınızda bu referansa sahip bir başvuru bulunamadı.",
    unavailableTitle: "Başvurularınız yüklenemedi",
    unavailableBody:
      "Başvurularınız yüklenirken bir sunucu veya ağ hatası oluştu. Kayıtlı başvurularınız güvende — lütfen tekrar deneyin.",
    checklistHint:
      "Halihazırda hazır olan belgeleri işaretleyin (şimdilik dosya yüklemesi gerekmez).",
    notesPlaceholder: "Danışmanınız için isteğe bağlı notlar",
  },
  fr: {
    eyebrow: "Portail Étudiant",
    listTitle: "Mes Candidatures",
    listSubtitle:
      "Suivez vos demandes de candidature universitaire et les mises à jour de votre conseiller.",
    newApplicationBtn: "Nouvelle candidature",
    emptyTitle: "Aucune candidature pour le moment",
    emptyBody:
      "Dès que vous soumettez une demande de candidature universitaire, elle apparaît ici avec son numéro de référence et son suivi.",
    startFirstBtn: "Démarrer votre première candidature",
    viewDetailsBtn: "Voir les détails",
    backToList: "Retour à Mes Candidatures",
    referenceLabel: "Référence",
    intakeLabel: "Rentrée",
    levelLabel: "Niveau d’études",
    submittedOnLabel: "Soumise le",
    advisorUpdateLabel: "Note du conseiller",
    timelineTitle: "Historique du statut",
    detailsTitle: "Détails de la candidature",
    checklistTitle: "Liste de préparation des documents",
    checklistReady: "Prêt",
    checklistPending: "Pas encore prêt",
    notesLabel: "Notes du candidat",
    whatsappHandoffTitle: "Suivi WhatsApp facultatif",
    whatsappHandoffBody:
      "Votre candidature est enregistrée dans votre portail. Vous pouvez aussi contacter un conseiller sur WhatsApp avec votre numéro de référence.",
    whatsappHandoffBtn: "Écrire à un conseiller sur WhatsApp",
    confirmationEyebrow: "Candidature enregistrée",
    confirmationTitle: "Votre demande de candidature a bien été reçue",
    confirmationBody:
      "Votre dossier est enregistré dans votre portail étudiant. Suivez chaque mise à jour depuis Mes Candidatures.",
    trackApplicationBtn: "Voir l’état de la candidature",
    allApplicationsBtn: "Toutes mes candidatures",
    submitAnotherBtn: "Soumettre une autre candidature",
    duplicateError:
      "Vous avez déjà une candidature active pour cette université, ce programme et cette rentrée.",
    rateLimitError:
      "Vous avez atteint la limite de 5 candidatures en 24 heures. Veuillez réessayer plus tard.",
    emailUnverifiedError: "Veuillez vérifier votre adresse e-mail avant de postuler.",
    suspendedError: "Ce compte ne peut pas soumettre de candidatures actuellement.",
    invalidError:
      "Veuillez vérifier les champs de votre candidature et vous assurer que tous les détails requis sont valides.",
    sessionExpiredError:
      "Votre session a expiré. Veuillez vous reconnecter pour soumettre votre candidature.",
    signInAgainBtn: "Se reconnecter",
    genericError: "Impossible d’enregistrer votre candidature pour le moment. Veuillez réessayer.",
    retryBtn: "Réessayer",
    retryingBtn: "Nouvelle tentative...",
    submittingBtn: "Envoi en cours...",
    notFoundTitle: "Candidature introuvable",
    notFoundBody: "Aucune candidature avec cette référence n’a été trouvée sur votre compte.",
    unavailableTitle: "Impossible de charger vos candidatures",
    unavailableBody:
      "Une erreur serveur ou réseau s’est produite lors du chargement de vos candidatures. Vos dossiers enregistrés sont en sécurité — veuillez réessayer.",
    checklistHint: "Cochez les documents déjà prêts (aucun téléversement requis pour le moment).",
    notesPlaceholder: "Notes facultatives pour votre conseiller",
  },
  sw: {
    eyebrow: "Lango la Wanafunzi",
    listTitle: "Maombi Yangu",
    listSubtitle: "Fuatilia maombi yako ya vyuo vikuu na taarifa kutoka kwa mshauri wako.",
    newApplicationBtn: "Ombi jipya",
    emptyTitle: "Hakuna maombi bado",
    emptyBody:
      "Ukishawasilisha ombi la chuo kikuu, litaonekana hapa pamoja na namba ya rejea na historia ya hatua.",
    startFirstBtn: "Anza ombi lako la kwanza",
    viewDetailsBtn: "Tazama maelezo",
    backToList: "Rudi kwenye Maombi Yangu",
    referenceLabel: "Rejea",
    intakeLabel: "Muhula",
    levelLabel: "Kiwango cha masomo",
    submittedOnLabel: "Tarehe ya kuwasilisha",
    advisorUpdateLabel: "Taarifa ya mshauri",
    timelineTitle: "Historia ya hali",
    detailsTitle: "Maelezo ya ombi",
    checklistTitle: "Orodha ya maandalizi ya nyaraka",
    checklistReady: "Tayari",
    checklistPending: "Bado haijawa tayari",
    notesLabel: "Maelezo ya mwombaji",
    whatsappHandoffTitle: "Ufuatiliaji wa hiari kupitia WhatsApp",
    whatsappHandoffBody:
      "Ombi lako limehifadhiwa kwenye lango lako. Ukipenda kuwasiliana na mshauri kupitia WhatsApp, tumia namba yako ya rejea hapa chini.",
    whatsappHandoffBtn: "Wasiliana na mshauri kupitia WhatsApp",
    confirmationEyebrow: "Ombi limehifadhiwa",
    confirmationTitle: "Ombi lako la chuo kikuu limepokelewa",
    confirmationBody:
      "Tumehifadhi ombi lako kwenye lango lako la mwanafunzi. Fuatilia kila hatua kupitia Maombi Yangu.",
    trackApplicationBtn: "Tazama hali ya ombi",
    allApplicationsBtn: "Maombi yangu yote",
    submitAnotherBtn: "Wasilisha ombi jingine",
    duplicateError: "Tayari una ombi linaloendelea kwa chuo hiki, kozi hii na muhula huu.",
    rateLimitError: "Umefikia kikomo cha maombi 5 ndani ya saa 24. Tafadhali jaribu tena baadaye.",
    emailUnverifiedError: "Tafadhali thibitisha barua pepe yako kabla ya kuwasilisha ombi.",
    suspendedError: "Akaunti hii haiwezi kuwasilisha maombi kwa sasa.",
    invalidError:
      "Tafadhali kagua sehemu za ombi lako na uhakikishe taarifa zote zinazohitajika ni sahihi.",
    sessionExpiredError: "Kipindi chako kimeisha. Tafadhali ingia tena ili kuwasilisha ombi lako.",
    signInAgainBtn: "Ingia tena",
    genericError: "Hatukuweza kuhifadhi ombi lako kwa sasa. Tafadhali jaribu tena.",
    retryBtn: "Jaribu tena",
    retryingBtn: "Inajaribu tena...",
    submittingBtn: "Inawasilisha...",
    notFoundTitle: "Ombi halikupatikana",
    notFoundBody: "Hatukupata ombi lenye namba hii ya rejea kwenye akaunti yako.",
    unavailableTitle: "Imeshindwa kupakia maombi yako",
    unavailableBody:
      "Hitilafu ya seva au mtandao imetokea wakati wa kupakia maombi yako. Maombi yako yaliyohifadhiwa yako salama — tafadhali jaribu tena.",
    checklistHint: "Weka alama kwenye nyaraka ulizonazo tayari (hakuna upakiaji wa faili bado).",
    notesPlaceholder: "Maelezo ya hiari kwa mshauri wako",
  },
} as const;
