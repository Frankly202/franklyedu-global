-- Local Supabase seed only. Never apply this seed to production.
begin;

update public.referral_submission_policies
set is_active = false
where locale in ('en', 'tr', 'fr', 'sw')
  and is_active;

insert into public.referral_submission_policies (
  locale,
  policy_version,
  notice_text,
  consent_text,
  is_active
)
values
  (
    'en',
    'referral-privacy-v1.0',
    $$FranklyEdu Global – Referral Programme Privacy Notice

FranklyEdu Global collects and processes personal information submitted through its Student Referral Programme to manage referrals, contact prospective students, verify application and registration progress, and administer referral rewards.

Information may include your contact details and the details of students you refer. Relevant information may be shared with universities and service providers where necessary to process enquiries and referrals.

Information will be retained only for as long as necessary to administer the programme, meet applicable legal obligations and resolve disputes.

You may request access to, correction of, or deletion of your personal information, subject to applicable legal and record-keeping requirements. You may also withdraw your consent where processing is based on consent.

For privacy enquiries, contact: emmanuel@frankedu-global.com$$,
    $$I have read and understood the FranklyEdu Global Referral Programme Privacy Notice. I freely agree to the collection and processing of my personal information for referral programme administration. I confirm that I have informed the student I am referring and obtained their permission to share their contact details with FranklyEdu Global for the purpose of contacting them about educational opportunities.$$,
    true
  ),
  (
    'tr',
    'referral-privacy-v1.0',
    $$FranklyEdu Global – Yönlendirme Programı Gizlilik Bildirimi

FranklyEdu Global, Öğrenci Yönlendirme Programı aracılığıyla iletilen kişisel bilgileri; yönlendirmeleri yönetmek, potansiyel öğrencilerle iletişim kurmak, başvuru ve kayıt süreçlerini doğrulamak ve yönlendirme ödüllerini yönetmek amacıyla toplar ve işler.

Bu bilgiler iletişim bilgilerinizi ve yönlendirdiğiniz öğrencilerin bilgilerini içerebilir. Başvuru ve yönlendirme süreçlerinin yürütülmesi için gerekli olduğunda ilgili bilgiler üniversiteler ve hizmet sağlayıcılarla paylaşılabilir.

Bilgiler, programın yönetilmesi, yasal yükümlülüklerin yerine getirilmesi ve olası uyuşmazlıkların çözülmesi için gerekli olduğu süre boyunca saklanır.

Yürürlükteki mevzuat ve kayıt tutma yükümlülükleri saklı kalmak kaydıyla kişisel bilgilerinize erişim, bunların düzeltilmesi veya silinmesi için talepte bulunabilirsiniz. Ayrıca, işlemenin açık rızanıza dayandığı durumlarda rızanızı geri çekebilirsiniz.

Gizlilikle ilgili sorularınız için: emmanuel@frankedu-global.com$$,
    $$FranklyEdu Global Yönlendirme Programı Gizlilik Bildirimi'ni okuduğumu ve anladığımı onaylıyorum. Kişisel bilgilerimin yönlendirme programının yürütülmesi amacıyla işlenmesine izin veriyorum. Yönlendirdiğim kişinin iletişim bilgilerini FranklyEdu Global ile paylaşmak için gerekli izne sahip olduğumu beyan ediyorum.$$,
    true
  ),
  (
    'fr',
    'referral-privacy-v1.0',
    $$FranklyEdu Global – Avis de confidentialité du programme de parrainage

FranklyEdu Global collecte et traite les informations personnelles soumises dans le cadre de son Programme de parrainage des étudiants afin de gérer les parrainages, de contacter les étudiants potentiels, de vérifier l'état d'avancement des candidatures et des inscriptions, et d'administrer les récompenses liées aux parrainages.

Ces informations peuvent inclure vos coordonnées ainsi que celles des étudiants que vous recommandez. Les informations pertinentes peuvent être partagées avec les universités et les prestataires de services lorsque cela est nécessaire au traitement des demandes et des parrainages.

Les informations sont conservées uniquement pendant la durée nécessaire à l'administration du programme, au respect des obligations légales applicables et au règlement des éventuels litiges.

Vous pouvez demander l'accès à vos informations personnelles, leur rectification ou leur suppression, sous réserve des obligations légales et des exigences applicables en matière de conservation des dossiers. Vous pouvez également retirer votre consentement lorsque le traitement de vos données repose sur celui-ci.

Pour toute question relative à la confidentialité, veuillez contacter : emmanuel@frankedu-global.com$$,
    $$J'ai lu et compris l'Avis de confidentialité du Programme de parrainage de FranklyEdu Global. Je consens librement à la collecte et au traitement de mes informations personnelles dans le cadre de la gestion du programme de parrainage. Je confirme avoir informé l'étudiant que je recommande et obtenu son autorisation pour partager ses coordonnées avec FranklyEdu Global afin que l'entreprise puisse le contacter au sujet des opportunités de formation.$$,
    true
  ),
  (
    'sw',
    'referral-privacy-v1.0',
    $$FranklyEdu Global – Taarifa ya Faragha ya Mpango wa Rufaa

FranklyEdu Global hukusanya na kuchakata taarifa binafsi zinazowasilishwa kupitia Mpango wake wa Rufaa wa Wanafunzi kwa madhumuni ya kusimamia rufaa, kuwasiliana na wanafunzi watarajiwa, kuthibitisha maendeleo ya maombi na usajili, na kusimamia zawadi za rufaa.

Taarifa hizi zinaweza kujumuisha maelezo yako ya mawasiliano pamoja na maelezo ya wanafunzi unaowapendekeza. Taarifa husika zinaweza kushirikiwa na vyuo vikuu na watoa huduma pale inapohitajika ili kushughulikia maombi na rufaa.

Taarifa zitahifadhiwa kwa muda unaohitajika tu ili kusimamia mpango, kutimiza wajibu wa kisheria unaotumika na kutatua migogoro inayoweza kutokea.

Unaweza kuomba kupata taarifa zako binafsi, kuzirekebisha au kuzifuta, kwa kuzingatia masharti ya kisheria na mahitaji ya utunzaji wa kumbukumbu. Pia unaweza kuondoa ridhaa yako pale ambapo uchakataji wa taarifa zako unategemea ridhaa hiyo.

Kwa maswali kuhusu faragha, wasiliana nasi kupitia: emmanuel@frankedu-global.com$$,
    $$Ninathibitisha kwamba nimesoma na kuelewa Taarifa ya Faragha ya Mpango wa Rufaa wa FranklyEdu Global. Ninakubali kuchakatwa kwa taarifa zangu binafsi kwa madhumuni ya kusimamia mpango wa rufaa. Ninathibitisha kwamba nimepata ruhusa inayohitajika kutoka kwa mtu ninayempendekeza ili kushiriki maelezo yake ya mawasiliano na FranklyEdu Global.$$,
    true
  )
on conflict (locale, policy_version) do update
set notice_text = excluded.notice_text,
    consent_text = excluded.consent_text,
    is_active = excluded.is_active;

commit;
