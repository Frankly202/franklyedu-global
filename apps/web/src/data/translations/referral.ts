import type { Locale } from "@/lib/locale";

export interface ReferralTranslation {
  homePromo: {
    eyebrow: string;
    title: string;
    description: string;
    status: string;
    cta: string;
    pause: string;
    resume: string;
  };
  publicPage: {
    journeyTitle: string;
    journeyIntro: string;
    journey: { title: string; description: string }[];
    benefitTitle: string;
    benefitAmount: string;
    benefitDetails: string;
    benefitNotice: string;
    faqTitle: string;
    faqs: { question: string; answer: string }[];
    ctaTitle: string;
    ctaDescription: string;
    ctaJoin: string;
    ctaContact: string;
    ctaLogin: string;
    noCollectionNote: string;
  };
  participant: {
    title: string;
    subtitle: string;
    loading: string;
    accountStatus: string;
    verified: string;
    totalReferrals: string;
    enrolledReferrals: string;
    dashboard: {
      verificationUnavailable: string;
      metricUnavailable: string;
      pendingReferrals: string;
      rejectedReferrals: string;
      earnedRewards: string;
      pendingRewards: string;
      activityTitle: string;
      activityUnavailable: string;
      activityType: string;
      referralRecorded: string;
      rewardCreated: string;
      rewardReviewed: string;
      rewardPaid: string;
      rewardResultsNotice: string;
      rewardResultsEmpty: string;
      referralResultsNotice: string;
      referralResultsEmpty: string;
      currentStatus: string;
      securityTitle: string;
      securityDescription: string;
      processTitle: string;
      processSteps: string[];
      opportunities: string;
      partnership: string;
      support: string;
      future: string;
    };
    empty: string;
    unavailable: string;
    retry: string;
    referralLinkTitle: string;
    referralLinkDescription: string;
    copyLink: string;
    linkCopied: string;
    linkCopyFailed: string;
    referralCodeLabel: string;
    referralLinkNotice: string;
    myReferralsTitle: string;
    myReferralsEmpty: string;
    referralReferenceLabel: string;
    referralStatusLabel: string;
    referralDateLabel: string;
    referralAdmissionConfirmationLabel: string;
    referralRegistrationConfirmationLabel: string;
    manualConfirmationStatuses: {
      unconfirmed: string;
      confirmed: string;
    };
    referralStatuses: {
      submitted: string;
      contacted: string;
      applicationInProgress: string;
      enrolled: string;
      notEligible: string;
      withdrawn: string;
    };
    myRewardsTitle: string;
    myRewardsDescription: string;
    myRewardsEmpty: string;
    rewardDecisionLabel: string;
    rewardApprovalLabel: string;
    rewardApprovalStatuses: {
      pending: string;
      approved: string;
      rejected: string;
      legacy_unknown: string;
      unavailable: string;
    };
    rewardAmountLabel: string;
    rewardCreatedDateLabel: string;
    rewardReviewedDateLabel: string;
    rewardPaymentLabel: string;
    rewardPaymentDateLabel: string;
    rewardPaymentNotRecorded: string;
    rewardDecisions: {
      pending: string;
      qualified: string;
      ineligible: string;
    };
    submission: {
      startTitle: string;
      startDescription: string;
      startCta: string;
      title: string;
      description: string;
      loading: string;
      unavailable: string;
      studentName: string;
      studentEmail: string;
      studentPhone: string;
      noticeHeading: string;
      consentHeading: string;
      submit: string;
      submitting: string;
      validationError: string;
      successTitle: string;
      successDescription: string;
      reviewTitle: string;
      referenceLabel: string;
      dateLabel: string;
      policyChanged: string;
      idempotencyConflict: string;
      rateLimited: string;
      signedOut: string;
      backToDashboard: string;
    };
  };
  recovery: {
    title: string;
    resetTitle: string;
    description: string;
    disabled: string;
    sent: string;
    success: string;
    invalid: string;
    unavailable: string;
    validation: string;
    busy: string;
    send: string;
    update: string;
  };
  registration: {
    description: string;
    email: string;
    password: string;
    confirmPassword: string;
    noticeHeading: string;
    consentHeading: string;
    consentLabel: string;
    readMore: string;
    closeNotice: string;
    passwordRequirements: string;
    passwordTooShort: string;
    passwordTooLong: string;
    passwordMeetsRequirements: string;
    passwordMismatch: string;
    passwordsMatch: string;
    consentRequired: string;
    loadingPolicy: string;
    policyUnavailable: string;
    policyChanged: string;
    validationError: string;
    rateLimited: string;
    unavailable: string;
    confirmationRequired: string;
    submit: string;
    submitting: string;
    continue: string;
  };
  landing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    statusTitle: string;
    status: string;
    privacyStatus: string;
    join: string;
    login: string;
    contact: string;
  };
  authUnavailable: {
    signupTitle: string;
    loginTitle: string;
    description: string;
    returnToProgramme: string;
  };
  authForm: {
    description: string;
    email: string;
    password: string;
    showPassword: string;
    hidePassword: string;
    submit: string;
    submitting: string;
    signedIn: string;
    emailConfirmed: string;
    linkExpired: string;
    linkInvalid: string;
    forgotPassword: string;
    invalidCredentials: string;
    unavailable: string;
    signOut: string;
    signingOut: string;
  };
}

export const referralTranslations: Record<Locale, ReferralTranslation> = {
  en: {
    homePromo: {
      eyebrow: "Student Referral Programme",
      title: "Explore a more connected study journey",
      description:
        "Learn about the programme and create a participant account after reviewing the active privacy notice.",
      status: "Participant registration is available",
      cta: "Explore the programme",
      pause: "Pause announcement",
      resume: "Resume announcement",
    },
    publicPage: {
      journeyTitle: "How the programme is taking shape",
      journeyIntro:
        "The final participation steps are still being prepared. For now, here is what you can do:",
      journey: [
        {
          title: "Explore the information",
          description:
            "Read what is confirmed here. Eligibility and complete programme terms are not yet published.",
        },
        {
          title: "Ask a general question",
          description:
            "Contact FranklyEdu for clarification. Please do not send prospective students’ personal details.",
        },
        {
          title: "Create a participant account",
          description:
            "Review the active localized privacy notice and consent before creating an account. Referral submission availability is shown in the protected area.",
        },
      ],
      benefitTitle: "What is confirmed about the reward",
      benefitAmount: "Initial programme reference: €170; approved terms apply",
      benefitDetails:
        "Enrolment and reward qualification are separate decisions. An authorized administrator must confirm each; this page does not qualify or promise a reward.",
      benefitNotice:
        "Public eligibility criteria and full reward terms are still awaiting approval. No reward is currently being issued through this page.",
      faqTitle: "Frequently asked questions",
      faqs: [
        {
          question: "Who can take part?",
          answer:
            "Eligibility criteria have not yet been approved for publication, so we cannot confirm who qualifies. Please check back when the full terms are available.",
        },
        {
          question: "How do I refer a student?",
          answer:
            "Create a participant account and use the protected referral area only when its approved notice and consent are available. Do not send student details by email.",
        },
        {
          question: "Is the €170 reward guaranteed?",
          answer:
            "No. €170 is the initial programme reference, not a guarantee of payment. The applicable amount and qualification depend on approved terms; an authorized administrator must separately confirm enrolment and reward qualification.",
        },
        {
          question: "When will registration open?",
          answer:
            "Participant registration is available when an approved localized privacy notice is active. Registration remains disabled for any language without one.",
        },
        {
          question: "Can I still ask about studying abroad?",
          answer:
            "Yes. The existing study enquiry and application routes remain available and separate from the referral programme.",
        },
      ],
      ctaTitle: "Interested in taking part?",
      ctaDescription:
        "Create an account to access your participant dashboard. Referral submission availability is shown after you sign in.",
      ctaJoin: "Create a participant account",
      ctaContact: "Ask a general question",
      ctaLogin: "Log in",
      noCollectionNote:
        "This page does not collect participant or student information. Do not submit personal details until an approved collection notice and process are published.",
    },
    participant: {
      title: "Participant dashboard",
      subtitle: "A private overview of the records linked to your account.",
      loading: "Loading your participant overview…",
      accountStatus: "Account access",
      verified: "Verified",
      totalReferrals: "Referrals recorded",
      enrolledReferrals: "Enrolled",
      dashboard: {
        verificationUnavailable: "Member verification status unavailable",
        metricUnavailable: "Unavailable",
        pendingReferrals: "Pending referrals",
        rejectedReferrals: "Rejected or duplicate",
        earnedRewards: "Earned rewards",
        pendingRewards: "Pending rewards",
        activityTitle: "Recent activity",
        activityUnavailable:
          "Recent events from the available referral and reward records are shown here. The complete activity history is not available yet.",
        activityType: "Activity",
        referralRecorded: "Referral recorded",
        rewardCreated: "Reward record created",
        rewardReviewed: "Reward decision reviewed",
        rewardPaid: "Reward payment",
        rewardResultsNotice:
          "The records returned here may not include your complete reward history.",
        rewardResultsEmpty:
          "No reward records were returned. The complete reward history is unavailable.",
        referralResultsNotice: "The referrals returned may not include all your records.",
        referralResultsEmpty:
          "No referral records were returned. The referral list may be incomplete.",
        currentStatus: "Current status",
        securityTitle: "Secure & transparent",
        securityDescription:
          "Your dashboard shows records linked to your account. Referral and reward decisions are reviewed separately.",
        processTitle: "Referral process",
        processSteps: [
          "Submit a referral when submissions are available.",
          "FranklyEdu reviews the referral and registration.",
          "Reward eligibility is assessed under the programme terms.",
          "An approved reward is recorded separately from payment.",
        ],
        opportunities: "Global opportunities",
        partnership: "FranklyEdu support",
        support: "Contact our team",
        future: "A better future",
      },
      empty: "No referrals are recorded for this account yet.",
      unavailable: "The participant account is temporarily unavailable. Please try again later.",
      retry: "Try again",
      referralLinkTitle: "My referral link",
      referralLinkDescription: "Your unique programme link is generated for your account.",
      copyLink: "Copy link",
      linkCopied: "Referral link copied.",
      linkCopyFailed: "Could not copy the link. Select and copy it above.",
      referralCodeLabel: "Your referral code",
      referralLinkNotice:
        "The public link opens programme information. Check this protected area for current submission availability.",
      myReferralsTitle: "My referrals",
      myReferralsEmpty: "There are no referrals recorded for your account.",
      referralReferenceLabel: "Reference",
      referralStatusLabel: "Status",
      referralDateLabel: "Recorded",
      referralAdmissionConfirmationLabel: "University admission confirmation",
      referralRegistrationConfirmationLabel: "Successful registration confirmation",
      manualConfirmationStatuses: {
        unconfirmed: "Not confirmed",
        confirmed: "Confirmed",
      },
      referralStatuses: {
        submitted: "Submitted",
        contacted: "Contacted",
        applicationInProgress: "Application in progress",
        enrolled: "Enrolled",
        notEligible: "Not eligible",
        withdrawn: "Withdrawn",
      },
      myRewardsTitle: "My rewards",
      myRewardsDescription:
        "This view shows persisted qualification and payment records only. You cannot change decisions or payment status here.",
      myRewardsEmpty: "There are no reward qualification records for your account.",
      rewardDecisionLabel: "Decision",
      rewardApprovalLabel: "Approval",
      rewardApprovalStatuses: {
        pending: "Awaiting approval",
        approved: "Approved",
        rejected: "Rejected",
        legacy_unknown: "Historical approval unknown",
        unavailable: "Approval status unavailable",
      },
      rewardAmountLabel: "Qualified reward amount",
      rewardCreatedDateLabel: "Record created",
      rewardReviewedDateLabel: "Decision reviewed",
      rewardPaymentLabel: "Payment record",
      rewardPaymentDateLabel: "Paid on",
      rewardPaymentNotRecorded: "No payment record exists.",
      rewardDecisions: {
        pending: "Pending review",
        qualified: "Qualified",
        ineligible: "Ineligible",
      },
      submission: {
        startTitle: "Refer a student",
        startDescription:
          "Submit a referral through the secure participant area when an approved localized notice is available.",
        startCta: "Refer a student",
        title: "Refer a student",
        description:
          "Only submit after an approved information notice and consent text are displayed below. Do not send student details until then.",
        loading: "Checking whether referral submissions are available…",
        unavailable:
          "Referral submissions are unavailable on this page right now. Do not submit student details here.",
        studentName: "Student's full name",
        studentEmail: "Student's email address",
        studentPhone: "Student's phone number (optional)",
        noticeHeading: "Information notice",
        consentHeading: "Consent",
        submit: "Submit referral",
        submitting: "Submitting securely…",
        validationError: "Check the student details and consent, then try again.",
        successTitle: "Referral received",
        successDescription:
          "Your referral has been recorded. You can view its reference and status in My Referrals.",
        reviewTitle:
          "The referral was received and flagged for additional review. This is not a decision about eligibility.",
        referenceLabel: "Referral reference",
        dateLabel: "Recorded",
        policyChanged:
          "The notice changed before submission. Reload this page and review the current notice.",
        idempotencyConflict:
          "This retry key was already used with different details. Review your entry and submit again.",
        rateLimited: "Too many submissions were attempted. Please wait before trying again.",
        signedOut: "Your session has ended. Log in again to continue.",
        backToDashboard: "Back to participant dashboard",
      },
    },
    recovery: {
      title: "Recover your account",
      resetTitle: "Reset your password",
      description: "Recover access to an existing account.",
      disabled: "Password recovery is not available on this page yet.",
      sent: "If recovery is available for this account, instructions will be sent. Check your email.",
      success: "Your password has been updated. Log in with your new password.",
      invalid: "This recovery link is invalid or expired. Request a new link.",
      unavailable: "Recovery could not be completed. Please try again or request a new link.",
      validation: "Use at least 6 characters, no more than 72 UTF-8 bytes, and matching passwords.",
      busy: "Please wait…",
      send: "Send recovery instructions",
      update: "Update password",
    },
    registration: {
      description:
        "Create an account to access your private participant dashboard. Review the current privacy notice and consent before continuing.",
      email: "Email address",
      password: "Password",
      confirmPassword: "Confirm password",
      noticeHeading: "Privacy notice",
      consentHeading: "Consent",
      consentLabel: "I agree to the privacy notice and consent.",
      readMore: "Read more",
      closeNotice: "Close privacy notice",
      passwordRequirements: "Use at least 6 characters and no more than 72 UTF-8 bytes.",
      passwordTooShort: "Use at least 6 characters.",
      passwordTooLong: "Use no more than 72 UTF-8 bytes.",
      passwordMeetsRequirements: "Password meets the minimum length requirement.",
      passwordMismatch: "Passwords do not match.",
      passwordsMatch: "Passwords match.",
      consentRequired: "Accept the privacy notice and consent before continuing.",
      loadingPolicy: "Loading the current approved privacy notice…",
      policyUnavailable:
        "Registration is unavailable because no approved privacy notice is active for this language.",
      policyChanged:
        "The privacy notice changed. Reload this page and review the current notice before continuing.",
      validationError: "Check your details, matching passwords, and required consent.",
      rateLimited:
        "Too many registration attempts were sent recently. Please wait a few minutes and try again.",
      unavailable: "Registration could not be completed. Please try again later.",
      confirmationRequired:
        "Your request was received. If email confirmation is required, complete it and log in; otherwise, log in to continue.",
      submit: "Create account",
      submitting: "Creating account…",
      continue: "Accept and continue",
    },
    landing: {
      eyebrow: "FranklyEdu Global",
      title: "Student Referral Programme",
      subtitle:
        "A clear overview of what is confirmed, what is still pending, and how to stay informed.",
      statusTitle: "Participant registration is available",
      status:
        "Create an account after reviewing the active localized privacy notice and consent. Registration is disabled for any language without an approved notice.",
      privacyStatus:
        "Please contact FranklyEdu if you have questions while the programme information is being finalized.",
      join: "Join the programme",
      login: "Log in",
      contact: "Contact FranklyEdu",
    },
    authUnavailable: {
      signupTitle: "Create a participant account",
      loginTitle: "Login",
      description: "Manage your FranklyEdu referral programme account.",
      returnToProgramme: "Return to the referral programme",
    },
    authForm: {
      description: "Sign in to access your participant dashboard.",
      email: "Email address",
      password: "Password",
      showPassword: "Show password",
      hidePassword: "Hide password",
      submit: "Log in",
      submitting: "Logging in…",
      signedIn: "You are signed in.",
      emailConfirmed: "Your email address has been confirmed. Log in below to continue.",
      linkExpired:
        "This confirmation link has expired or was already used. If you already confirmed your email, log in below.",
      linkInvalid: "This link is no longer valid. Log in below or request a new link.",
      forgotPassword: "Forgot your password?",
      invalidCredentials: "Unable to log in. Check your details or try again later.",
      unavailable: "Login is temporarily unavailable. Please try again later.",
      signOut: "Log out",
      signingOut: "Logging out…",
    },
  },
  tr: {
    homePromo: {
      eyebrow: "Öğrenci Tavsiye Programı",
      title: "Daha bağlantılı bir eğitim yolculuğunu keşfedin",
      description:
        "Programı inceleyin ve etkin gizlilik bildirimini okuduktan sonra katılımcı hesabı oluşturun.",
      status: "Katılımcı kaydı kullanılabilir",
      cta: "Programı inceleyin",
      pause: "Duyuruyu duraklat",
      resume: "Duyuruyu sürdür",
    },
    publicPage: {
      journeyTitle: "Program nasıl şekilleniyor?",
      journeyIntro: "Katılımın nihai adımları hazırlanmaktadır. Şimdilik yapabilecekleriniz:",
      journey: [
        {
          title: "Bilgileri inceleyin",
          description:
            "Burada doğrulanmış bilgileri okuyun. Uygunluk ölçütleri ve program şartlarının tamamı henüz yayımlanmadı.",
        },
        {
          title: "Genel bir soru sorun",
          description:
            "Açıklama için FranklyEdu ile iletişime geçin. Lütfen potansiyel öğrencilerin kişisel bilgilerini göndermeyin.",
        },
        {
          title: "Katılımcı hesabı oluşturun",
          description:
            "Hesap oluşturmadan önce yerelleştirilmiş etkin gizlilik bildirimini ve onayı inceleyin. Tavsiye gönderiminin kullanılabilirliği korumalı alanda gösterilir.",
        },
      ],
      benefitTitle: "Ödül hakkında doğrulanmış bilgi",
      benefitAmount: "Başlangıç program referansı: 170 €; onaylı şartlar geçerlidir",
      benefitDetails:
        "Kayıt ve ödül uygunluğu ayrı kararlardır. Her biri yetkili bir yönetici tarafından doğrulanmalıdır; bu sayfa ödül onayı veya vaadi vermez.",
      benefitNotice:
        "Kamuya açık uygunluk ölçütleri ve ödül şartlarının tamamı onay bekliyor. Bu sayfadan şu anda ödül verilmemektedir.",
      faqTitle: "Sık sorulan sorular",
      faqs: [
        {
          question: "Kimler katılabilir?",
          answer:
            "Uygunluk ölçütleri henüz yayımlanmak üzere onaylanmadı; bu nedenle kimlerin uygun olduğunu doğrulayamıyoruz. Şartların tamamı yayımlandığında tekrar kontrol edin.",
        },
        {
          question: "Bir öğrenciyi nasıl tavsiye edebilirim?",
          answer:
            "Katılımcı hesabı oluşturun ve yalnızca korumalı alanda onaylı bildirim ve onay mevcut olduğunda tavsiye gönderin. Öğrenci bilgilerini e-postayla göndermeyin.",
        },
        {
          question: "170 € ödül garanti mi?",
          answer:
            "Hayır. 170 € başlangıç program referansıdır, ödeme garantisi değildir. Geçerli tutar ve uygunluk onaylı şartlara bağlıdır; yetkili bir yönetici kayıt ve ödül uygunluğunu ayrı ayrı doğrulamalıdır.",
        },
        {
          question: "Kayıt ne zaman açılacak?",
          answer:
            "Onaylı yerelleştirilmiş gizlilik bildirimi etkin olduğunda katılımcı kaydı kullanılabilir. Etkin bildirim bulunmayan dillerde kayıt kapalı kalır.",
        },
        {
          question: "Yurt dışında eğitim hakkında yine de bilgi alabilir miyim?",
          answer:
            "Evet. Mevcut eğitim bilgi ve başvuru yolları kullanılabilir ve tavsiye programından ayrıdır.",
        },
      ],
      ctaTitle: "Katılmakla ilgileniyor musunuz?",
      ctaDescription:
        "Katılımcı panelinize erişmek için hesap oluşturun. Tavsiye gönderiminin kullanılabilirliği giriş yaptıktan sonra gösterilir.",
      ctaJoin: "Katılımcı hesabı oluşturun",
      ctaContact: "Genel bir soru sorun",
      ctaLogin: "Giriş yap",
      noCollectionNote:
        "Bu sayfa katılımcı veya öğrenci bilgisi toplamaz. Onaylı bir veri toplama bildirimi ve süreç yayımlanana kadar kişisel bilgi göndermeyin.",
    },
    participant: {
      title: "Katılımcı paneli",
      subtitle: "Hesabınızla ilişkilendirilmiş kayıtlara özel genel bakış.",
      loading: "Katılımcı genel bakışınız yükleniyor…",
      accountStatus: "Hesap erişimi",
      verified: "Doğrulandı",
      totalReferrals: "Kaydedilen tavsiyeler",
      enrolledReferrals: "Kayıt olanlar",
      dashboard: {
        verificationUnavailable: "Üye doğrulama durumu kullanılamıyor",
        metricUnavailable: "Kullanılamıyor",
        pendingReferrals: "Bekleyen tavsiyeler",
        rejectedReferrals: "Reddedilen veya yinelenen",
        earnedRewards: "Kazanılan ödüller",
        pendingRewards: "Bekleyen ödüller",
        activityTitle: "Son etkinlikler",
        activityUnavailable:
          "Mevcut tavsiye ve ödül kayıtlarındaki son olaylar burada gösterilir. Tam etkinlik geçmişi henüz kullanılamıyor.",
        activityType: "Etkinlik",
        referralRecorded: "Tavsiye kaydedildi",
        rewardCreated: "Ödül kaydı oluşturuldu",
        rewardReviewed: "Ödül kararı incelendi",
        rewardPaid: "Ödül ödemesi",
        rewardResultsNotice: "Burada gösterilen kayıtlar ödül geçmişinizin tamamını içermeyebilir.",
        rewardResultsEmpty: "Ödül kaydı alınmadı. Ödül geçmişinin tamamı kullanılamıyor.",
        referralResultsNotice: "Gösterilen tavsiyeler tüm kayıtlarınızı içermeyebilir.",
        referralResultsEmpty: "Tavsiye kaydı alınmadı. Tavsiye listesi eksik olabilir.",
        currentStatus: "Güncel durum",
        securityTitle: "Güvenli ve şeffaf",
        securityDescription:
          "Paneliniz hesabınıza bağlı kayıtları gösterir. Tavsiye ve ödül kararları ayrı ayrı incelenir.",
        processTitle: "Tavsiye süreci",
        processSteps: [
          "Gönderimler açık olduğunda tavsiyenizi gönderin.",
          "FranklyEdu tavsiyeyi ve kaydı inceler.",
          "Ödül uygunluğu program koşullarına göre değerlendirilir.",
          "Onaylanan ödül, ödemeden ayrı olarak kaydedilir.",
        ],
        opportunities: "Küresel fırsatlar",
        partnership: "FranklyEdu desteği",
        support: "Ekibimizle iletişime geçin",
        future: "Daha iyi bir gelecek",
      },
      empty: "Bu hesap için henüz tavsiye kaydı yok.",
      unavailable:
        "Katılımcı hesabı geçici olarak kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
      retry: "Tekrar deneyin",
      referralLinkTitle: "Tavsiye bağlantım",
      referralLinkDescription: "Benzersiz program bağlantınız hesabınız için oluşturulmuştur.",
      copyLink: "Bağlantıyı kopyala",
      linkCopied: "Tavsiye bağlantısı kopyalandı.",
      linkCopyFailed: "Bağlantı kopyalanamadı. Yukarıdan seçip kopyalayın.",
      referralCodeLabel: "Tavsiye kodunuz",
      referralLinkNotice:
        "Herkese açık bağlantı program bilgilerini açar. Gönderim durumunu bu korumalı alandan kontrol edin.",
      myReferralsTitle: "Tavsiyelerim",
      myReferralsEmpty: "Hesabınız için kayıtlı tavsiye bulunmuyor.",
      referralReferenceLabel: "Referans",
      referralStatusLabel: "Durum",
      referralDateLabel: "Kayıt tarihi",
      referralAdmissionConfirmationLabel: "Üniversite kabul onayı",
      referralRegistrationConfirmationLabel: "Başarılı kayıt onayı",
      manualConfirmationStatuses: {
        unconfirmed: "Henüz onaylanmadı",
        confirmed: "Onaylandı",
      },
      referralStatuses: {
        submitted: "Gönderildi",
        contacted: "İletişime geçildi",
        applicationInProgress: "Başvuru devam ediyor",
        enrolled: "Kayıt oldu",
        notEligible: "Uygun değil",
        withdrawn: "Geri çekildi",
      },
      myRewardsTitle: "Ödüllerim",
      myRewardsDescription:
        "Bu görünüm yalnızca kaydedilmiş yeterlilik ve ödeme kayıtlarını gösterir. Buradan kararları veya ödeme durumunu değiştiremezsiniz.",
      myRewardsEmpty: "Hesabınız için ödül yeterlilik kaydı bulunmuyor.",
      rewardDecisionLabel: "Karar",
      rewardApprovalLabel: "Onay",
      rewardApprovalStatuses: {
        pending: "Onay bekliyor",
        approved: "Onaylandı",
        rejected: "Reddedildi",
        legacy_unknown: "Geçmiş onay durumu bilinmiyor",
        unavailable: "Onay durumu kullanılamıyor",
      },
      rewardAmountLabel: "Yeterli bulunan ödül tutarı",
      rewardCreatedDateLabel: "Kayıt oluşturuldu",
      rewardReviewedDateLabel: "Karar incelendi",
      rewardPaymentLabel: "Ödeme kaydı",
      rewardPaymentDateLabel: "Ödeme tarihi",
      rewardPaymentNotRecorded: "Ödeme kaydı bulunmuyor.",
      rewardDecisions: {
        pending: "İnceleme bekliyor",
        qualified: "Uygun bulundu",
        ineligible: "Uygun değil",
      },
      submission: {
        startTitle: "Bir öğrenciyi tavsiye edin",
        startDescription:
          "Onaylı ve yerelleştirilmiş bir bildirim mevcut olduğunda güvenli katılımcı alanından tavsiye gönderin.",
        startCta: "Bir öğrenciyi tavsiye edin",
        title: "Bir öğrenciyi tavsiye edin",
        description:
          "Yalnızca onaylı bilgilendirme bildirimi ve rıza metni aşağıda gösterildiğinde gönderim yapın. O zamana kadar öğrenci bilgisi göndermeyin.",
        loading: "Tavsiye gönderimlerinin kullanılabilirliği kontrol ediliyor…",
        unavailable:
          "Tavsiye gönderimleri şu anda bu sayfada kullanılamıyor. Buradan öğrenci bilgisi göndermeyin.",
        studentName: "Öğrencinin tam adı",
        studentEmail: "Öğrencinin e-posta adresi",
        studentPhone: "Öğrencinin telefon numarası (isteğe bağlı)",
        noticeHeading: "Bilgilendirme metni",
        consentHeading: "Onay",
        submit: "Tavsiyeyi gönder",
        submitting: "Güvenli şekilde gönderiliyor…",
        validationError: "Öğrenci bilgilerini ve onayı kontrol edip tekrar deneyin.",
        successTitle: "Tavsiye alındı",
        successDescription:
          "Tavsiyeniz kaydedildi. Referansını ve durumunu Tavsiyelerim bölümünde görebilirsiniz.",
        reviewTitle:
          "Tavsiye alındı ve ek inceleme için işaretlendi. Bu, uygunluk hakkında bir karar değildir.",
        referenceLabel: "Tavsiye referansı",
        dateLabel: "Kayıt tarihi",
        policyChanged:
          "Gönderimden önce bildirim değişti. Bu sayfayı yenileyip güncel bildirimi inceleyin.",
        idempotencyConflict:
          "Bu yeniden deneme anahtarı farklı bilgilerle zaten kullanıldı. Bilgilerinizi gözden geçirip tekrar gönderin.",
        rateLimited: "Çok fazla gönderim denendi. Lütfen tekrar denemeden önce bekleyin.",
        signedOut: "Oturumunuz sona erdi. Devam etmek için yeniden giriş yapın.",
        backToDashboard: "Katılımcı paneline dön",
      },
    },
    recovery: {
      title: "Hesabınızı kurtarın",
      resetTitle: "Şifrenizi sıfırlayın",
      description: "Mevcut bir hesaba erişimi kurtarın. Kayıt hâlâ kullanılamaz.",
      disabled: "Şifre kurtarma bu sayfada henüz kullanılamıyor.",
      sent: "Bu hesap için kurtarma kullanılabiliyorsa talimatlar gönderilecektir. E-postanızı kontrol edin.",
      success: "Şifreniz güncellendi. Yeni şifrenizle giriş yapın.",
      invalid: "Bu kurtarma bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı isteyin.",
      unavailable: "Kurtarma tamamlanamadı. Tekrar deneyin veya yeni bir bağlantı isteyin.",
      validation: "En az 6 karakter, en fazla 72 UTF-8 bayt ve eşleşen şifreler kullanın.",
      busy: "Lütfen bekleyin…",
      send: "Kurtarma talimatlarını gönder",
      update: "Şifreyi güncelle",
    },
    registration: {
      description:
        "Özel katılımcı panelinize erişmek için hesap oluşturun. Devam etmeden önce güncel gizlilik bildirimini ve onayı inceleyin.",
      email: "E-posta adresi",
      password: "Şifre",
      confirmPassword: "Şifreyi doğrula",
      noticeHeading: "Gizlilik bildirimi",
      consentHeading: "Onay",
      consentLabel: "Gizlilik bildirimini ve onayı kabul ediyorum.",
      readMore: "Daha fazla oku",
      closeNotice: "Gizlilik bildirimini kapat",
      passwordRequirements: "En az 6 karakter ve en fazla 72 UTF-8 bayt kullanın.",
      passwordTooShort: "En az 6 karakter kullanın.",
      passwordTooLong: "En fazla 72 UTF-8 bayt kullanın.",
      passwordMeetsRequirements: "Şifre en az uzunluk gereksinimini karşılıyor.",
      passwordMismatch: "Şifreler eşleşmiyor.",
      passwordsMatch: "Şifreler eşleşiyor.",
      consentRequired: "Devam etmeden önce gizlilik bildirimini ve onayı kabul edin.",
      loadingPolicy: "Güncel onaylı gizlilik bildirimi yükleniyor…",
      policyUnavailable:
        "Bu dil için onaylanmış etkin bir gizlilik bildirimi bulunmadığından kayıt kullanılamıyor.",
      policyChanged:
        "Gizlilik bildirimi değişti. Devam etmeden önce bu sayfayı yenileyip güncel bildirimi inceleyin.",
      validationError: "Bilgilerinizi, eşleşen şifreleri ve gerekli onayı kontrol edin.",
      rateLimited:
        "Yakın zamanda çok fazla kayıt denemesi yapıldı. Lütfen birkaç dakika bekleyip tekrar deneyin.",
      unavailable: "Kayıt tamamlanamadı. Lütfen daha sonra tekrar deneyin.",
      confirmationRequired:
        "İsteğiniz alındı. E-posta onayı gerekiyorsa tamamlayıp giriş yapın; gerekmiyorsa devam etmek için giriş yapın.",
      submit: "Hesap oluştur",
      submitting: "Hesap oluşturuluyor…",
      continue: "Kabul et ve devam et",
    },
    landing: {
      eyebrow: "FranklyEdu Global",
      title: "Öğrenci Tavsiye Programı",
      subtitle:
        "Doğrulanan bilgileri, bekleyen konuları ve programdan nasıl haberdar olabileceğinizi keşfedin.",
      statusTitle: "Katılımcı kaydı kullanılabilir",
      status:
        "Etkin yerelleştirilmiş gizlilik bildirimini ve onayı inceledikten sonra hesap oluşturun. Onaylı bildirimin bulunmadığı dillerde kayıt kapalıdır.",
      privacyStatus:
        "Program bilgileri tamamlanırken sorularınız için lütfen FranklyEdu ile iletişime geçin.",
      join: "Programa katıl",
      login: "Giriş yap",
      contact: "FranklyEdu ile iletişim",
    },
    authUnavailable: {
      signupTitle: "Katılımcı hesabı oluşturun",
      loginTitle: "Giriş yap",
      description: "FranklyEdu tavsiye programı hesabınızı yönetin.",
      returnToProgramme: "Tavsiye programına dön",
    },
    authForm: {
      description: "Katılımcı panelinize erişmek için giriş yapın.",
      email: "E-posta adresi",
      password: "Şifre",
      showPassword: "Şifreyi göster",
      hidePassword: "Şifreyi gizle",
      submit: "Giriş yap",
      submitting: "Giriş yapılıyor…",
      signedIn: "Giriş yaptınız.",
      emailConfirmed: "E-posta adresiniz onaylandı. Devam etmek için aşağıdan giriş yapın.",
      linkExpired:
        "Bu onay bağlantısının süresi dolmuş veya daha önce kullanılmış. E-postanızı zaten onayladıysanız aşağıdan giriş yapın.",
      linkInvalid:
        "Bu bağlantı artık geçerli değil. Aşağıdan giriş yapın veya yeni bağlantı isteyin.",
      forgotPassword: "Şifrenizi mi unuttunuz?",
      invalidCredentials: "Giriş yapılamadı. Bilgilerinizi kontrol edip tekrar deneyin.",
      unavailable: "Giriş geçici olarak kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
      signOut: "Çıkış yap",
      signingOut: "Çıkış yapılıyor…",
    },
  },
  fr: {
    homePromo: {
      eyebrow: "Programme de recommandation d’étudiants",
      title: "Découvrez un parcours d’études plus connecté",
      description:
        "Découvrez le programme et créez un compte participant après avoir consulté l’avis de confidentialité en vigueur.",
      status: "Les inscriptions des participants sont ouvertes",
      cta: "Découvrir le programme",
      pause: "Mettre l’annonce en pause",
      resume: "Reprendre l’annonce",
    },
    publicPage: {
      journeyTitle: "Comment le programme se met en place",
      journeyIntro:
        "Les étapes définitives de participation sont en préparation. Pour l’instant, vous pouvez :",
      journey: [
        {
          title: "Consulter les informations",
          description:
            "Lisez les éléments confirmés ici. Les critères d’admissibilité et les conditions complètes ne sont pas encore publiés.",
        },
        {
          title: "Poser une question générale",
          description:
            "Contactez FranklyEdu pour obtenir des précisions. N’envoyez pas les renseignements personnels d’étudiants potentiels.",
        },
        {
          title: "Créer un compte participant",
          description:
            "Consultez l’avis de confidentialité localisé et le consentement en vigueur avant de créer un compte. La disponibilité des recommandations est indiquée dans l’espace sécurisé.",
        },
      ],
      benefitTitle: "Ce qui est confirmé au sujet de la récompense",
      benefitAmount: "Référence initiale du programme : 170 € ; conditions approuvées applicables",
      benefitDetails:
        "L’inscription et l’admissibilité à la récompense sont deux décisions distinctes. Un administrateur autorisé doit confirmer chacune ; cette page ne valide ni ne promet de récompense.",
      benefitNotice:
        "Les critères d’admissibilité publics et les conditions complètes de la récompense attendent encore leur approbation. Aucune récompense n’est actuellement versée depuis cette page.",
      faqTitle: "Questions fréquentes",
      faqs: [
        {
          question: "Qui peut participer ?",
          answer:
            "Les critères d’admissibilité n’ont pas encore été approuvés pour publication ; nous ne pouvons donc pas confirmer qui est admissible. Consultez à nouveau cette page lorsque les conditions complètes seront disponibles.",
        },
        {
          question: "Comment recommander un étudiant ?",
          answer:
            "Créez un compte participant et utilisez l’espace sécurisé uniquement lorsque l’avis et le consentement approuvés y sont disponibles. N’envoyez pas de renseignements sur un étudiant par e-mail.",
        },
        {
          question: "La récompense de 170 € est-elle garantie ?",
          answer:
            "Non. 170 € est la référence initiale du programme, sans garantie de paiement. Le montant applicable et l’admissibilité dépendent des conditions approuvées ; un administrateur autorisé doit confirmer séparément l’inscription et l’admissibilité.",
        },
        {
          question: "Quand les inscriptions ouvriront-elles ?",
          answer:
            "L’inscription est disponible lorsqu’un avis de confidentialité localisé et approuvé est actif. Elle reste désactivée pour toute langue sans avis approuvé.",
        },
        {
          question: "Puis-je quand même poser une question sur les études à l’étranger ?",
          answer:
            "Oui. Les parcours existants de demande d’information et de candidature restent disponibles et sont distincts du programme de recommandation.",
        },
      ],
      ctaTitle: "Vous souhaitez participer ?",
      ctaDescription:
        "Créez un compte pour accéder à votre tableau de bord participant. La disponibilité des recommandations est indiquée après connexion.",
      ctaJoin: "Créer un compte participant",
      ctaContact: "Poser une question générale",
      ctaLogin: "Se connecter",
      noCollectionNote:
        "Cette page ne recueille aucune information sur les participants ou les étudiants. N’envoyez pas de renseignements personnels avant la publication d’une notice et d’un processus de collecte approuvés.",
    },
    participant: {
      title: "Tableau de bord participant",
      subtitle: "Un aperçu privé des enregistrements associés à votre compte.",
      loading: "Chargement de votre aperçu participant…",
      accountStatus: "Accès au compte",
      verified: "Vérifié",
      totalReferrals: "Recommandations enregistrées",
      enrolledReferrals: "Inscrits",
      dashboard: {
        verificationUnavailable: "Statut de vérification du membre indisponible",
        metricUnavailable: "Indisponible",
        pendingReferrals: "Recommandations en attente",
        rejectedReferrals: "Rejetées ou en double",
        earnedRewards: "Récompenses acquises",
        pendingRewards: "Récompenses en attente",
        activityTitle: "Activité récente",
        activityUnavailable:
          "Les événements récents des recommandations et récompenses disponibles sont affichés ici. L’historique complet n’est pas encore disponible.",
        activityType: "Activité",
        referralRecorded: "Recommandation enregistrée",
        rewardCreated: "Dossier de récompense créé",
        rewardReviewed: "Décision sur la récompense examinée",
        rewardPaid: "Paiement de la récompense",
        rewardResultsNotice:
          "Les résultats affichés peuvent ne pas inclure tout votre historique de récompenses.",
        rewardResultsEmpty:
          "Aucun dossier de récompense n’a été renvoyé. L’historique complet est indisponible.",
        referralResultsNotice:
          "Les recommandations affichées peuvent ne pas inclure tous vos dossiers.",
        referralResultsEmpty:
          "Aucune recommandation n’a été renvoyée. La liste peut être incomplète.",
        currentStatus: "Statut actuel",
        securityTitle: "Sécurité et transparence",
        securityDescription:
          "Votre tableau de bord affiche les données liées à votre compte. Les décisions sur les recommandations et les récompenses sont examinées séparément.",
        processTitle: "Processus de recommandation",
        processSteps: [
          "Envoyez une recommandation lorsque les envois sont disponibles.",
          "FranklyEdu examine la recommandation et l’inscription.",
          "L’admissibilité à la récompense est évaluée selon les conditions du programme.",
          "Une récompense approuvée est enregistrée séparément du paiement.",
        ],
        opportunities: "Perspectives internationales",
        partnership: "Accompagnement FranklyEdu",
        support: "Contacter notre équipe",
        future: "Un avenir meilleur",
      },
      empty: "Aucune recommandation n’est encore enregistrée pour ce compte.",
      unavailable:
        "Le compte participant est temporairement indisponible. Veuillez réessayer plus tard.",
      retry: "Réessayer",
      referralLinkTitle: "Mon lien de recommandation",
      referralLinkDescription: "Votre lien unique vers le programme est généré pour votre compte.",
      copyLink: "Copier le lien",
      linkCopied: "Lien de recommandation copié.",
      linkCopyFailed: "Impossible de copier le lien. Sélectionnez-le et copiez-le ci-dessus.",
      referralCodeLabel: "Votre code de recommandation",
      referralLinkNotice:
        "Le lien public ouvre les informations du programme. Consultez cet espace sécurisé pour vérifier si les envois sont disponibles.",
      myReferralsTitle: "Mes recommandations",
      myReferralsEmpty: "Aucune recommandation n’est enregistrée pour votre compte.",
      referralReferenceLabel: "Référence",
      referralStatusLabel: "Statut",
      referralDateLabel: "Enregistrée le",
      referralAdmissionConfirmationLabel: "Confirmation de l’admission universitaire",
      referralRegistrationConfirmationLabel: "Confirmation de l’inscription réussie",
      manualConfirmationStatuses: {
        unconfirmed: "Non confirmé",
        confirmed: "Confirmé",
      },
      referralStatuses: {
        submitted: "Soumise",
        contacted: "Contacté",
        applicationInProgress: "Candidature en cours",
        enrolled: "Inscrit",
        notEligible: "Non admissible",
        withdrawn: "Retirée",
      },
      myRewardsTitle: "Mes récompenses",
      myRewardsDescription:
        "Cette vue affiche uniquement les décisions d’admissibilité et paiements enregistrés. Vous ne pouvez pas modifier les décisions ni les paiements ici.",
      myRewardsEmpty:
        "Aucune décision d’admissibilité à une récompense n’est enregistrée pour votre compte.",
      rewardDecisionLabel: "Décision",
      rewardApprovalLabel: "Approbation",
      rewardApprovalStatuses: {
        pending: "En attente d’approbation",
        approved: "Approuvée",
        rejected: "Rejetée",
        legacy_unknown: "Approbation historique inconnue",
        unavailable: "Statut d’approbation indisponible",
      },
      rewardAmountLabel: "Montant de la récompense admissible",
      rewardCreatedDateLabel: "Enregistrement créé",
      rewardReviewedDateLabel: "Décision examinée",
      rewardPaymentLabel: "Enregistrement de paiement",
      rewardPaymentDateLabel: "Payé le",
      rewardPaymentNotRecorded: "Aucun paiement n’est enregistré.",
      rewardDecisions: {
        pending: "En attente d’examen",
        qualified: "Admissible",
        ineligible: "Non admissible",
      },
      submission: {
        startTitle: "Recommander un étudiant",
        startDescription:
          "Envoyez une recommandation dans l’espace participant sécurisé lorsqu’une notice approuvée et localisée est disponible.",
        startCta: "Recommander un étudiant",
        title: "Recommander un étudiant",
        description:
          "N’envoyez une recommandation que lorsque la notice d’information et le texte de consentement approuvés sont affichés ci-dessous. N’envoyez pas de renseignements sur un étudiant d’ici là.",
        loading: "Vérification de la disponibilité des recommandations…",
        unavailable:
          "Les recommandations ne sont pas disponibles sur cette page actuellement. N’envoyez pas d’informations sur un étudiant ici.",
        studentName: "Nom complet de l’étudiant",
        studentEmail: "Adresse e-mail de l’étudiant",
        studentPhone: "Téléphone de l’étudiant (facultatif)",
        noticeHeading: "Notice d’information",
        consentHeading: "Consentement",
        submit: "Envoyer la recommandation",
        submitting: "Envoi sécurisé…",
        validationError:
          "Vérifiez les coordonnées de l’étudiant et le consentement, puis réessayez.",
        successTitle: "Recommandation reçue",
        successDescription:
          "Votre recommandation a été enregistrée. Consultez sa référence et son statut dans Mes recommandations.",
        reviewTitle:
          "La recommandation a été reçue et signalée pour un examen complémentaire. Cela ne constitue pas une décision d’admissibilité.",
        referenceLabel: "Référence de recommandation",
        dateLabel: "Enregistrée le",
        policyChanged:
          "La notice a changé avant l’envoi. Rechargez cette page et consultez la notice actuelle.",
        idempotencyConflict:
          "Cette clé de nouvelle tentative a déjà été utilisée avec des informations différentes. Vérifiez votre saisie et réessayez.",
        rateLimited:
          "Trop de tentatives d’envoi ont été effectuées. Veuillez patienter avant de réessayer.",
        signedOut: "Votre session a expiré. Reconnectez-vous pour continuer.",
        backToDashboard: "Retour au tableau de bord participant",
      },
    },
    recovery: {
      title: "Récupérer votre compte",
      resetTitle: "Réinitialiser votre mot de passe",
      description:
        "Récupérez l’accès à un compte existant. Les inscriptions restent indisponibles.",
      disabled: "La récupération du mot de passe n’est pas encore disponible sur cette page.",
      sent: "Si la récupération est disponible pour ce compte, des instructions seront envoyées. Consultez votre e-mail.",
      success: "Votre mot de passe a été modifié. Connectez-vous avec le nouveau mot de passe.",
      invalid: "Ce lien est invalide ou a expiré. Demandez un nouveau lien.",
      unavailable: "La récupération n’a pas pu aboutir. Réessayez ou demandez un nouveau lien.",
      validation:
        "Utilisez au moins 6 caractères, au plus 72 octets UTF-8 et des mots de passe identiques.",
      busy: "Veuillez patienter…",
      send: "Envoyer les instructions",
      update: "Modifier le mot de passe",
    },
    registration: {
      description:
        "Créez un compte pour accéder à votre tableau de bord participant privé. Consultez l’avis de confidentialité et le consentement en vigueur avant de continuer.",
      email: "Adresse e-mail",
      password: "Mot de passe",
      confirmPassword: "Confirmer le mot de passe",
      noticeHeading: "Avis de confidentialité",
      consentHeading: "Consentement",
      consentLabel: "J’accepte l’avis de confidentialité et le consentement.",
      readMore: "Lire la suite",
      closeNotice: "Fermer l’avis de confidentialité",
      passwordRequirements: "Utilisez au moins 6 caractères et au plus 72 octets UTF-8.",
      passwordTooShort: "Utilisez au moins 6 caractères.",
      passwordTooLong: "Utilisez au plus 72 octets UTF-8.",
      passwordMeetsRequirements: "Le mot de passe respecte la longueur minimale.",
      passwordMismatch: "Les mots de passe ne correspondent pas.",
      passwordsMatch: "Les mots de passe correspondent.",
      consentRequired: "Acceptez l’avis de confidentialité et le consentement pour continuer.",
      loadingPolicy: "Chargement de l’avis de confidentialité approuvé en vigueur…",
      policyUnavailable:
        "L’inscription est indisponible car aucun avis de confidentialité approuvé n’est actif dans cette langue.",
      policyChanged:
        "L’avis de confidentialité a changé. Rechargez cette page et consultez l’avis en vigueur avant de continuer.",
      validationError:
        "Vérifiez vos informations, la concordance des mots de passe et le consentement obligatoire.",
      rateLimited:
        "Trop de tentatives d’inscription ont été effectuées récemment. Veuillez patienter quelques minutes avant de réessayer.",
      unavailable: "L’inscription n’a pas abouti. Veuillez réessayer plus tard.",
      confirmationRequired:
        "Votre demande a été reçue. Si une confirmation par e-mail est requise, terminez-la puis connectez-vous ; sinon, connectez-vous pour continuer.",
      submit: "Créer un compte",
      submitting: "Création du compte…",
      continue: "Accepter et continuer",
    },
    landing: {
      eyebrow: "FranklyEdu Global",
      title: "Programme de recommandation d’étudiants",
      subtitle:
        "Découvrez clairement ce qui est confirmé, ce qui reste en attente et comment rester informé.",
      statusTitle: "Les inscriptions des participants sont ouvertes",
      status:
        "Créez un compte après avoir consulté l’avis de confidentialité localisé et le consentement en vigueur. L’inscription est désactivée pour toute langue sans avis approuvé.",
      privacyStatus:
        "Veuillez contacter FranklyEdu si vous avez des questions pendant la finalisation des informations du programme.",
      join: "Rejoindre le programme",
      login: "Se connecter",
      contact: "Contacter FranklyEdu",
    },
    authUnavailable: {
      signupTitle: "Créer un compte participant",
      loginTitle: "Connexion",
      description: "Gérez votre compte du programme de recommandation FranklyEdu.",
      returnToProgramme: "Retour au programme de recommandation",
    },
    authForm: {
      description: "Connectez-vous pour accéder à votre tableau de bord participant.",
      email: "Adresse e-mail",
      password: "Mot de passe",
      showPassword: "Afficher le mot de passe",
      hidePassword: "Masquer le mot de passe",
      submit: "Se connecter",
      submitting: "Connexion…",
      signedIn: "Vous êtes connecté.",
      emailConfirmed:
        "Votre adresse e-mail a été confirmée. Connectez-vous ci-dessous pour continuer.",
      linkExpired:
        "Ce lien de confirmation a expiré ou a déjà été utilisé. Si votre e-mail est déjà confirmé, connectez-vous ci-dessous.",
      linkInvalid:
        "Ce lien n'est plus valide. Connectez-vous ci-dessous ou demandez un nouveau lien.",
      forgotPassword: "Mot de passe oublié ?",
      invalidCredentials: "Connexion impossible. Vérifiez vos informations ou réessayez plus tard.",
      unavailable: "La connexion est temporairement indisponible. Veuillez réessayer plus tard.",
      signOut: "Se déconnecter",
      signingOut: "Déconnexion…",
    },
  },
  sw: {
    homePromo: {
      eyebrow: "Mpango wa Rufaa wa Wanafunzi",
      title: "Gundua safari ya masomo yenye muunganiko zaidi",
      description:
        "Fahamu kuhusu mpango na ufungue akaunti ya mshiriki baada ya kusoma notisi ya sasa ya faragha.",
      status: "Usajili wa washiriki unapatikana",
      cta: "Fahamu kuhusu mpango",
      pause: "Sitisha tangazo",
      resume: "Endelea na tangazo",
    },
    publicPage: {
      journeyTitle: "Mpango unaandaliwaje?",
      journeyIntro: "Hatua za mwisho za ushiriki bado zinaandaliwa. Kwa sasa, unaweza:",
      journey: [
        {
          title: "Soma taarifa",
          description:
            "Soma taarifa zilizothibitishwa hapa. Vigezo vya kustahiki na masharti kamili ya mpango bado hayajachapishwa.",
        },
        {
          title: "Uliza swali la jumla",
          description:
            "Wasiliana na FranklyEdu kwa ufafanuzi. Tafadhali usitume taarifa binafsi za wanafunzi watarajiwa.",
        },
        {
          title: "Fungua akaunti ya mshiriki",
          description:
            "Kagua notisi ya faragha iliyotafsiriwa na ridhaa inayotumika kabla ya kufungua akaunti. Uwepo wa uwasilishaji wa rufaa utaonyeshwa katika eneo lililolindwa.",
        },
      ],
      benefitTitle: "Yaliyothibitishwa kuhusu zawadi",
      benefitAmount: "Kiasi cha mwanzo cha programu: €170; masharti yaliyoidhinishwa yanatumika",
      benefitDetails:
        "Uandikishaji na kustahiki zawadi ni maamuzi tofauti. Msimamizi aliyeidhinishwa lazima athibitishe kila moja; ukurasa huu hauidhinishi wala kuahidi zawadi.",
      benefitNotice:
        "Vigezo vya kustahiki kwa umma na masharti kamili ya zawadi bado yanasubiri idhini. Hakuna zawadi inayotolewa kupitia ukurasa huu kwa sasa.",
      faqTitle: "Maswali yanayoulizwa mara kwa mara",
      faqs: [
        {
          question: "Nani anaweza kushiriki?",
          answer:
            "Vigezo vya kustahiki bado havijaidhinishwa kuchapishwa, kwa hiyo hatuwezi kuthibitisha nani anastahiki. Angalia tena masharti kamili yatakapopatikana.",
        },
        {
          question: "Ninawezaje kumrejelea mwanafunzi?",
          answer:
            "Fungua akaunti ya mshiriki na utumie eneo lililolindwa tu wakati notisi na ridhaa iliyoidhinishwa inapatikana. Usitume taarifa za mwanafunzi kwa barua pepe.",
        },
        {
          question: "Je, zawadi ya €170 imehakikishwa?",
          answer:
            "Hapana. €170 ni kiasi cha mwanzo cha programu, si ahadi ya malipo. Kiasi kinachotumika na kustahiki hutegemea masharti yaliyoidhinishwa; msimamizi aliyeidhinishwa lazima athibitishe kando uandikishaji na kustahiki zawadi.",
        },
        {
          question: "Usajili utafunguliwa lini?",
          answer:
            "Usajili unapatikana wakati notisi ya faragha iliyoidhinishwa na kutafsiriwa inatumika. Usajili hubaki umezimwa kwa lugha isiyo na notisi iliyoidhinishwa.",
        },
        {
          question: "Bado ninaweza kuuliza kuhusu kusoma nje ya nchi?",
          answer:
            "Ndiyo. Njia zilizopo za kuulizia masomo na kutuma maombi zinaendelea kupatikana na ni tofauti na mpango wa rufaa.",
        },
      ],
      ctaTitle: "Ungependa kushiriki?",
      ctaDescription:
        "Fungua akaunti ili ufikie dashibodi yako ya mshiriki. Uwepo wa uwasilishaji wa rufaa utaonyeshwa baada ya kuingia.",
      ctaJoin: "Fungua akaunti ya mshiriki",
      ctaContact: "Uliza swali la jumla",
      ctaLogin: "Ingia",
      noCollectionNote:
        "Ukurasa huu haukusanyi taarifa za washiriki au wanafunzi. Usitume taarifa binafsi kabla notisi na utaratibu ulioidhinishwa wa ukusanyaji haujachapishwa.",
    },
    participant: {
      title: "Dashibodi ya mshiriki",
      subtitle: "Muhtasari wa faragha kutoka kwenye rekodi zinazohusishwa na akaunti yako.",
      loading: "Inapakia muhtasari wa mshiriki…",
      accountStatus: "Ufikiaji wa akaunti",
      verified: "Imethibitishwa",
      totalReferrals: "Rufaa zilizorekodiwa",
      enrolledReferrals: "Waliojiandikisha",
      dashboard: {
        verificationUnavailable: "Hali ya uthibitisho wa mwanachama haipatikani",
        metricUnavailable: "Haipatikani",
        pendingReferrals: "Rufaa zinazosubiri",
        rejectedReferrals: "Zilizokataliwa au zilizojirudia",
        earnedRewards: "Zawadi zilizopatikana",
        pendingRewards: "Zawadi zinazosubiri",
        activityTitle: "Shughuli za hivi karibuni",
        activityUnavailable:
          "Matukio ya hivi karibuni kutoka kwenye rekodi za rufaa na zawadi zinazopatikana yanaonyeshwa hapa. Historia kamili bado haipatikani.",
        activityType: "Shughuli",
        referralRecorded: "Rufaa imerekodiwa",
        rewardCreated: "Rekodi ya zawadi imeundwa",
        rewardReviewed: "Uamuzi wa zawadi umekaguliwa",
        rewardPaid: "Malipo ya zawadi",
        rewardResultsNotice:
          "Rekodi zilizoonyeshwa huenda zisijumuishe historia yako yote ya zawadi.",
        rewardResultsEmpty: "Hakuna rekodi za zawadi zilizorejeshwa. Historia kamili haipatikani.",
        referralResultsNotice: "Rufaa zilizorejeshwa huenda zisijumuishe rekodi zako zote.",
        referralResultsEmpty:
          "Hakuna rekodi za rufaa zilizorejeshwa. Orodha inaweza kuwa haijakamilika.",
        currentStatus: "Hali ya sasa",
        securityTitle: "Usalama na uwazi",
        securityDescription:
          "Dashibodi yako inaonyesha rekodi zinazohusishwa na akaunti yako. Maamuzi ya rufaa na zawadi hukaguliwa tofauti.",
        processTitle: "Mchakato wa rufaa",
        processSteps: [
          "Tuma rufaa wakati uwasilishaji unapatikana.",
          "FranklyEdu hukagua rufaa na uandikishaji.",
          "Ustahiki wa zawadi hupimwa kwa masharti ya mpango.",
          "Zawadi iliyoidhinishwa hurekodiwa tofauti na malipo.",
        ],
        opportunities: "Fursa za kimataifa",
        partnership: "Msaada wa FranklyEdu",
        support: "Wasiliana na timu yetu",
        future: "Mustakabali bora",
      },
      empty: "Hakuna rufaa zilizorekodiwa kwa akaunti hii bado.",
      unavailable: "Akaunti ya mshiriki haipatikani kwa sasa. Tafadhali jaribu tena baadaye.",
      retry: "Jaribu tena",
      referralLinkTitle: "Kiungo changu cha rufaa",
      referralLinkDescription:
        "Kiungo chako cha kipekee cha programu kimetengenezwa kwa akaunti yako.",
      copyLink: "Nakili kiungo",
      linkCopied: "Kiungo cha rufaa kimenakiliwa.",
      linkCopyFailed: "Kiungo hakijanakiliwa. Chagua na ukinakili hapo juu.",
      referralCodeLabel: "Msimbo wako wa rufaa",
      referralLinkNotice:
        "Kiungo cha umma kinafungua taarifa za mpango. Angalia eneo hili lililolindwa ili kujua kama uwasilishaji unapatikana.",
      myReferralsTitle: "Rufaa zangu",
      myReferralsEmpty: "Hakuna rufaa zilizorekodiwa kwa akaunti yako.",
      referralReferenceLabel: "Rejeleo",
      referralStatusLabel: "Hali",
      referralDateLabel: "Tarehe iliyorekodiwa",
      referralAdmissionConfirmationLabel: "Uthibitisho wa udahili wa chuo kikuu",
      referralRegistrationConfirmationLabel: "Uthibitisho wa usajili uliofanikiwa",
      manualConfirmationStatuses: {
        unconfirmed: "Haijathibitishwa",
        confirmed: "Imethibitishwa",
      },
      referralStatuses: {
        submitted: "Imewasilishwa",
        contacted: "Mawasiliano yamefanywa",
        applicationInProgress: "Maombi yanaendelea",
        enrolled: "Amejiandikisha",
        notEligible: "Hastahili",
        withdrawn: "Imeondolewa",
      },
      myRewardsTitle: "Zawadi zangu",
      myRewardsDescription:
        "Mwonekano huu unaonyesha rekodi zilizohifadhiwa za ustahiki na malipo pekee. Huwezi kubadilisha maamuzi au hali ya malipo hapa.",
      myRewardsEmpty: "Hakuna rekodi za ustahiki wa zawadi kwenye akaunti yako.",
      rewardDecisionLabel: "Uamuzi",
      rewardApprovalLabel: "Idhini",
      rewardApprovalStatuses: {
        pending: "Inasubiri idhini",
        approved: "Imeidhinishwa",
        rejected: "Imekataliwa",
        legacy_unknown: "Idhini ya awali haijulikani",
        unavailable: "Hali ya idhini haipatikani",
      },
      rewardAmountLabel: "Kiasi cha zawadi iliyostahili",
      rewardCreatedDateLabel: "Rekodi imeundwa",
      rewardReviewedDateLabel: "Uamuzi umekaguliwa",
      rewardPaymentLabel: "Rekodi ya malipo",
      rewardPaymentDateLabel: "Imelipwa tarehe",
      rewardPaymentNotRecorded: "Hakuna rekodi ya malipo.",
      rewardDecisions: {
        pending: "Inasubiri kukaguliwa",
        qualified: "Imestahili",
        ineligible: "Haistahili",
      },
      submission: {
        startTitle: "Mrejelee mwanafunzi",
        startDescription:
          "Tuma rufaa kupitia eneo salama la mshiriki wakati notisi iliyoidhinishwa na kutafsiriwa inapatikana.",
        startCta: "Mrejelee mwanafunzi",
        title: "Mrejelee mwanafunzi",
        description:
          "Tuma rufaa tu wakati notisi ya taarifa na maandishi ya ridhaa yaliyoidhinishwa yanaonyeshwa hapa chini. Usitume taarifa za mwanafunzi kabla ya hapo.",
        loading: "Inakagua kama uwasilishaji wa rufaa unapatikana…",
        unavailable:
          "Uwasilishaji wa rufaa haupatikani kwenye ukurasa huu kwa sasa. Usitume taarifa za mwanafunzi hapa.",
        studentName: "Jina kamili la mwanafunzi",
        studentEmail: "Anwani ya barua pepe ya mwanafunzi",
        studentPhone: "Nambari ya simu ya mwanafunzi (si lazima)",
        noticeHeading: "Notisi ya taarifa",
        consentHeading: "Ridhaa",
        submit: "Wasilisha rufaa",
        submitting: "Inawasilisha kwa usalama…",
        validationError: "Kagua maelezo ya mwanafunzi na ridhaa, kisha ujaribu tena.",
        successTitle: "Rufaa imepokelewa",
        successDescription:
          "Rufaa yako imerekodiwa. Unaweza kuona rejeleo na hali yake kwenye Rufaa Zangu.",
        reviewTitle:
          "Rufaa imepokelewa na kuwekewa alama ya ukaguzi wa ziada. Huu si uamuzi kuhusu kustahiki.",
        referenceLabel: "Rejeleo la rufaa",
        dateLabel: "Tarehe iliyorekodiwa",
        policyChanged:
          "Notisi ilibadilika kabla ya uwasilishaji. Pakia upya ukurasa huu na usome notisi ya sasa.",
        idempotencyConflict:
          "Ufunguo huu wa kujaribu tena tayari ulitumika na maelezo tofauti. Kagua ulichoingiza na utume tena.",
        rateLimited:
          "Majaribio mengi ya uwasilishaji yamefanywa. Tafadhali subiri kabla ya kujaribu tena.",
        signedOut: "Kipindi chako kimeisha. Ingia tena ili kuendelea.",
        backToDashboard: "Rudi kwenye dashibodi ya mshiriki",
      },
    },
    recovery: {
      title: "Rejesha akaunti yako",
      resetTitle: "Weka upya nenosiri",
      description: "Rejesha ufikiaji wa akaunti iliyopo.",
      disabled: "Urejeshaji wa nenosiri bado haupatikani kwenye ukurasa huu.",
      sent: "Ikiwa urejeshaji unapatikana kwa akaunti hii, maelekezo yatatumwa. Angalia barua pepe yako.",
      success: "Nenosiri lako limebadilishwa. Ingia kwa nenosiri jipya.",
      invalid: "Kiungo hiki si halali au kimeisha muda. Omba kiungo kipya.",
      unavailable: "Urejeshaji haujakamilika. Jaribu tena au omba kiungo kipya.",
      validation:
        "Tumia angalau herufi 6, si zaidi ya baiti 72 za UTF-8, na manenosiri yanayolingana.",
      busy: "Tafadhali subiri…",
      send: "Tuma maelekezo ya urejeshaji",
      update: "Badilisha nenosiri",
    },
    registration: {
      description:
        "Fungua akaunti ili ufikie dashibodi yako ya faragha ya mshiriki. Kagua notisi ya sasa ya faragha na ridhaa kabla ya kuendelea.",
      email: "Anwani ya barua pepe",
      password: "Nenosiri",
      confirmPassword: "Thibitisha nenosiri",
      noticeHeading: "Notisi ya faragha",
      consentHeading: "Ridhaa",
      consentLabel: "Ninakubali notisi ya faragha na ridhaa.",
      readMore: "Soma zaidi",
      closeNotice: "Funga notisi ya faragha",
      passwordRequirements: "Tumia angalau herufi 6 na si zaidi ya baiti 72 za UTF-8.",
      passwordTooShort: "Tumia angalau herufi 6.",
      passwordTooLong: "Tumia si zaidi ya baiti 72 za UTF-8.",
      passwordMeetsRequirements: "Nenosiri linatimiza urefu wa chini unaohitajika.",
      passwordMismatch: "Manenosiri hayalingani.",
      passwordsMatch: "Manenosiri yanalingana.",
      consentRequired: "Kubali notisi ya faragha na ridhaa kabla ya kuendelea.",
      loadingPolicy: "Inapakia notisi ya sasa ya faragha iliyoidhinishwa…",
      policyUnavailable:
        "Usajili haupatikani kwa sababu hakuna notisi ya faragha iliyoidhinishwa kwa lugha hii.",
      policyChanged:
        "Notisi ya faragha imebadilika. Pakia upya ukurasa huu na usome notisi ya sasa kabla ya kuendelea.",
      validationError: "Kagua maelezo yako, manenosiri yanayolingana na ridhaa inayohitajika.",
      rateLimited:
        "Majaribio mengi sana ya usajili yametumwa hivi karibuni. Tafadhali subiri dakika chache kisha ujaribu tena.",
      unavailable: "Usajili haujakamilika. Tafadhali jaribu tena baadaye.",
      confirmationRequired:
        "Ombi lako limepokelewa. Ikiwa uthibitishaji wa barua pepe unahitajika, ukamilishe kisha uingie; la sivyo, ingia ili kuendelea.",
      submit: "Fungua akaunti",
      submitting: "Inafungua akaunti…",
      continue: "Kubali na uendelee",
    },
    landing: {
      eyebrow: "FranklyEdu Global",
      title: "Mpango wa Rufaa wa Wanafunzi",
      subtitle:
        "Pata muhtasari wazi wa yaliyothibitishwa, yanayosubiri na jinsi ya kupata taarifa mpya.",
      statusTitle: "Usajili wa washiriki unapatikana",
      status:
        "Fungua akaunti baada ya kusoma notisi ya faragha iliyotafsiriwa na ridhaa inayotumika. Usajili umezimwa kwa lugha isiyo na notisi iliyoidhinishwa.",
      privacyStatus:
        "Tafadhali wasiliana na FranklyEdu ukiwa na maswali wakati taarifa za mpango zinakamilishwa.",
      join: "Jiunge na mpango",
      login: "Ingia",
      contact: "Wasiliana na FranklyEdu",
    },
    authUnavailable: {
      signupTitle: "Fungua akaunti ya mshiriki",
      loginTitle: "Ingia",
      description: "Dhibiti akaunti yako ya mpango wa rufaa wa FranklyEdu.",
      returnToProgramme: "Rudi kwenye mpango wa rufaa",
    },
    authForm: {
      description: "Ingia ili ufikie dashibodi yako ya mshiriki.",
      email: "Anwani ya barua pepe",
      password: "Nenosiri",
      showPassword: "Onyesha nenosiri",
      hidePassword: "Ficha nenosiri",
      submit: "Ingia",
      submitting: "Inaingia…",
      signedIn: "Umeingia.",
      emailConfirmed: "Anwani yako ya barua pepe imethibitishwa. Ingia hapa chini ili kuendelea.",
      linkExpired:
        "Kiungo hiki cha uthibitisho kimeisha muda wake au tayari kimetumika. Ikiwa tayari umethibitisha barua pepe yako, ingia hapa chini.",
      linkInvalid: "Kiungo hiki si halali tena. Ingia hapa chini au omba kiungo kipya.",
      forgotPassword: "Umesahau nenosiri?",
      invalidCredentials: "Imeshindwa kuingia. Kagua maelezo yako au ujaribu tena baadaye.",
      unavailable: "Kuingia hakupatikani kwa muda. Tafadhali jaribu tena baadaye.",
      signOut: "Toka",
      signingOut: "Inatoka…",
    },
  },
};
