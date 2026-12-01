import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Section } from "@/components/site/Section";
import { UniversityCard, ListingCard } from "@/components/site/ListingCards";
import { destinations, realEstateListings, universities } from "@/data/content";
import { images, whatsappLink } from "@/data/site";
import { pageMeta } from "@/lib/seo";
import { useTranslations } from "@/data/translations";
import { localizeText, localizeTree } from "@/data/translations/localize";
import {
  GraduationCap,
  Building2,
  Palette,
  Check,
  ArrowRight,
  MessageCircle,
  UsersRound,
  Pause,
  Play,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Frankedu Global | Study, Property, and Digital Services",
      "Ask Frankedu Global about study information, property listings, and digital services.",
      { path: "/" },
    ),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const { locale, home: t, referral } = useTranslations();
  const localizedDestinations = localizeTree(locale, destinations);
  const localizedUniversities = localizeTree(
    locale,
    universities.filter((university) => university.showOnHome !== false),
  );
  const localizedProperties = localizeTree(locale, realEstateListings);

  const [country, setCountry] = useState("");
  const [referralAnnouncementPaused, setReferralAnnouncementPaused] = useState(false);

  return (
    <>
      {/* 1. Multi-Pillar Hero */}
      <section data-home-hero className="relative overflow-hidden bg-navy text-white">
        {/* Subtle Background Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 select-none overflow-hidden"
        >
          <img
            src="/logo-watermark-white.webp"
            alt=""
            fetchPriority="high"
            className="absolute -top-10 -right-16 h-80 w-auto max-w-none object-contain opacity-8 sm:h-96 sm:opacity-10 lg:-top-16 lg:right-1/4 lg:h-[30rem]"
          />
        </div>

        <div className="container-site relative z-10 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            {/* Left Column: Headlines, Value Prop, Search & CTAs */}
            <div className="min-w-0 space-y-6 lg:col-span-7">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-sky-contrast">
                <span>{t.hero.eyebrow}</span>
              </div>

              <h1 className="break-words text-3xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
                <span className="block text-white">{t.hero.titleLine1}</span>
                <span className="block text-sky-contrast">{t.hero.titleHighlight}</span>
              </h1>

              <p className="font-display text-sm font-semibold uppercase tracking-wider text-sky-contrast sm:text-base">
                {t.hero.subhead}
              </p>

              <p className="max-w-xl text-base leading-relaxed text-navy-muted sm:text-lg">
                {t.hero.description}
              </p>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/application"
                  className="btn btn-light flex items-center gap-2 font-bold shadow-md"
                >
                  <span>{t.hero.applyCta}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href={whatsappLink()}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline-light flex items-center gap-2 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/10"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  <span>{t.hero.whatsappCta}</span>
                </a>
              </div>

              <Link
                to="/referrals"
                data-home-referral-ribbon
                className="group flex min-h-20 items-center gap-3 rounded-2xl border border-sky-contrast/35 bg-white/10 p-4 text-left shadow-sm transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-contrast sm:gap-4 sm:p-5"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-contrast text-navy sm:h-12 sm:w-12">
                  <UsersRound aria-hidden="true" className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold tracking-wide text-sky-contrast uppercase">
                    {referral.homePromo.eyebrow}
                  </span>
                  <span className="mt-1 block text-sm leading-snug font-semibold text-white sm:text-base">
                    {referral.homePromo.title}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-navy-muted sm:text-sm">
                    {referral.homePromo.description}
                  </span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-sky-contrast transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
                />
              </Link>

              {/* Interactive Search Filter Box */}
              <form
                className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border-2 border-cream bg-white p-4 text-navy shadow-panel sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate({
                    to: "/universities",
                    search: { country: country || undefined },
                  });
                }}
              >
                <label className="grid min-w-0 gap-1">
                  <span className="eyebrow text-[0.7rem] font-bold text-muted-foreground">
                    {t.hero.search.destinationLabel}
                  </span>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="field w-full min-w-0 py-2.5 text-sm font-medium"
                  >
                    <option value="">{t.hero.search.destinationPlaceholder}</option>
                    {localizedDestinations.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="btn btn-primary w-full font-bold sm:w-auto">
                  {t.hero.search.submitBtn}
                </button>
              </form>
            </div>

            {/* Right Column: Brand image and enquiry information */}
            <div className="min-w-0 lg:col-span-5" data-home-hero-image-column>
              <div
                data-referral-marquee
                data-paused={referralAnnouncementPaused}
                className="mb-4 flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-sky-contrast/25 bg-white px-3 py-2.5 text-navy shadow-sm sm:mb-5"
              >
                <Link
                  to="/referrals"
                  data-referral-marquee-link
                  aria-label={`${referral.homePromo.title}. ${referral.homePromo.cta}`}
                  className="min-w-0 flex-1 overflow-hidden rounded-md text-sm font-semibold text-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="referral-marquee-track" aria-hidden="true">
                    {[0, 1].map((copy) => (
                      <span
                        key={copy}
                        className="flex shrink-0 items-center gap-8 pr-8 whitespace-nowrap"
                        data-referral-marquee-copy={copy}
                      >
                        <span>{referral.homePromo.title}</span>
                        <span aria-hidden="true" className="text-sky">
                          •
                        </span>
                        <span>{referral.homePromo.description}</span>
                        <span aria-hidden="true" className="text-sky">
                          •
                        </span>
                      </span>
                    ))}
                  </span>
                </Link>
                <button
                  type="button"
                  data-referral-marquee-control
                  aria-label={
                    referralAnnouncementPaused
                      ? referral.homePromo.resume
                      : referral.homePromo.pause
                  }
                  onClick={() => setReferralAnnouncementPaused((paused) => !paused)}
                  className="referral-marquee-controls inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {referralAnnouncementPaused ? (
                    <Play aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  <span className="sr-only sm:not-sr-only">
                    {referralAnnouncementPaused
                      ? referral.homePromo.resume
                      : referral.homePromo.pause}
                  </span>
                </button>
              </div>
              <div className="relative mx-auto max-w-md lg:max-w-none">
                <div
                  data-home-hero-image
                  className="relative aspect-[4/5] overflow-hidden rounded-2xl border-2 border-white/20 bg-navy-soft shadow-panel"
                >
                  <img
                    src={images.hero}
                    srcSet={`${images.heroMobile} 768w, ${images.hero} ${images.heroWidth}w`}
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    alt={images.heroAlt}
                    width={images.heroWidth}
                    height={images.heroHeight}
                    fetchPriority="high"
                    className="h-full w-full object-cover object-[center_15%]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/20 to-transparent" />
                  <div className="absolute right-4 bottom-4 left-4 rounded-xl border border-white/20 bg-white/95 p-4 text-navy shadow-card backdrop-blur-xs">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 shrink-0 text-navy" />
                      <p className="font-display text-xs font-bold uppercase tracking-wider text-navy">
                        {t.hero.trustBadge.title}
                      </p>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {t.hero.trustBadge.subtitle}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Section className="border-b border-border bg-white py-10 sm:py-14">
        <div
          data-home-referral-section
          className="grid grid-cols-1 items-center gap-6 rounded-3xl bg-cream p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-10 lg:p-10"
        >
          <div className="min-w-0 max-w-3xl">
            <p className="eyebrow text-sky">{referral.homePromo.eyebrow}</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
              {referral.homePromo.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {referral.homePromo.description}
            </p>
            <p className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed font-semibold text-amber-950 sm:text-sm">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
              {referral.homePromo.status}
            </p>
          </div>
          <Link
            to="/referrals"
            className="btn btn-primary min-h-12 w-full justify-center gap-2 sm:w-auto"
          >
            {referral.homePromo.cta}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </Section>

      {/* 2. Services Section (4 Pillars) */}
      <Section className="py-14 sm:py-20">
        <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-sky">{t.services.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              {t.services.title}
            </h2>
            <p className="mt-3 text-base text-muted-foreground sm:text-lg">{t.services.subtitle}</p>
          </div>
          <Link
            to="/services"
            className="btn btn-outline-dark inline-flex max-w-full items-center gap-1.5 self-start text-sm font-semibold sm:whitespace-nowrap"
          >
            <span>{t.services.exploreAll}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: Education */}
          <div className="card-light flex flex-col p-6 transition-all duration-200 motion-safe:hover:-translate-y-1 hover:shadow-panel">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-white shadow-xs">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-navy">{t.services.education.title}</h3>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-sky">
              {t.services.education.tagline}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t.services.education.description}
            </p>
            <ul className="mt-4 space-y-2 border-t border-border pt-4 text-xs text-foreground">
              {t.services.education.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-sky" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              <Link
                to={t.services.education.href}
                className="btn btn-primary flex w-full items-center justify-center gap-1.5 text-xs font-bold"
              >
                <span>{t.services.education.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Properties */}
          <div className="card-light flex flex-col p-6 transition-all duration-200 motion-safe:hover:-translate-y-1 hover:shadow-panel">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-white shadow-xs">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-navy">{t.services.properties.title}</h3>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-sky">
              {t.services.properties.tagline}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t.services.properties.description}
            </p>
            <ul className="mt-4 space-y-2 border-t border-border pt-4 text-xs text-foreground">
              {t.services.properties.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-sky" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              <Link
                to={t.services.properties.href}
                className="btn btn-primary flex w-full items-center justify-center gap-1.5 text-xs font-bold"
              >
                <span>{t.services.properties.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Creative */}
          <div className="card-light flex flex-col p-6 transition-all duration-200 motion-safe:hover:-translate-y-1 hover:shadow-panel">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-white shadow-xs">
              <Palette className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-navy">{t.services.creative.title}</h3>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-sky">
              {t.services.creative.tagline}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t.services.creative.description}
            </p>
            <ul className="mt-4 space-y-2 border-t border-border pt-4 text-xs text-foreground">
              {t.services.creative.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-sky" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              <Link
                to={t.services.creative.href}
                className="btn btn-primary flex w-full items-center justify-center gap-1.5 text-xs font-bold"
              >
                <span>{t.services.creative.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </Section>

      {/* 3. Popular Destinations */}
      <Section className="border-t border-border bg-muted/40 py-14 sm:py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-sky">{t.destinations.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              {t.destinations.title}
            </h2>
            <p className="mt-3 text-base text-muted-foreground">{t.destinations.subtitle}</p>
          </div>
          <Link
            to="/countries"
            className="btn btn-outline-dark inline-flex max-w-full items-center gap-1.5 self-start text-sm font-semibold sm:whitespace-nowrap"
          >
            <span>{t.destinations.viewAll}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {localizedDestinations.slice(0, 6).map((d) => (
            <Link
              key={d.slug}
              to="/contact"
              className="group card-light flex flex-col p-6 transition-all duration-200 motion-safe:hover:-translate-y-1 hover:shadow-panel"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow text-[0.7rem] text-sky">{d.region}</span>
                <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-[11px] font-semibold text-navy">
                  {t.destinations.badge}
                </span>
              </div>
              <h3 className="mt-2 text-xl font-bold text-navy group-hover:text-sky">{d.name}</h3>
              <div className="mt-auto flex items-center gap-1 pt-4 text-xs font-semibold text-navy group-hover:text-sky">
                <span>{localizeText(locale, "Ask about options")}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform motion-safe:group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* 4. University Pathways */}
      <Section tone="dark" className="py-14 sm:py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-sky-contrast">{t.universities.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {t.universities.title}
            </h2>
            <p className="mt-3 text-base text-navy-muted">{t.universities.subtitle}</p>
          </div>
          <Link
            to="/universities"
            className="btn btn-outline-light inline-flex max-w-full items-center gap-1.5 self-start text-sm font-semibold sm:whitespace-nowrap"
          >
            <span>{t.universities.browseAll}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {localizedUniversities.map((u) => (
            <UniversityCard key={u.slug} u={u} />
          ))}
        </div>
      </Section>

      {/* 5. Featured Properties */}
      <Section className="py-14 sm:py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-sky">{t.properties.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              {t.properties.title}
            </h2>
            <p className="mt-3 text-base text-muted-foreground">{t.properties.subtitle}</p>
          </div>
          <Link
            to="/real-estate"
            className="btn btn-outline-dark inline-flex max-w-full items-center gap-1.5 self-start text-sm font-semibold sm:whitespace-nowrap"
          >
            <span>{t.properties.viewAll}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {localizedProperties.slice(0, 2).map((l) => (
            <ListingCard key={l.slug} l={l} />
          ))}
        </div>

        <p className="mt-6 text-xs italic text-muted-foreground">{t.properties.disclaimer}</p>
      </Section>

      {/* 6. Closing Consultation CTA Banner */}
      <section className="relative overflow-hidden bg-navy text-white">
        {/* Subtle Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 select-none overflow-hidden"
        >
          <img
            src="/logo-watermark-white.webp"
            alt=""
            className="absolute -bottom-10 -right-8 h-64 w-auto max-w-none object-contain opacity-10 sm:h-80"
          />
        </div>

        <div className="container-site relative z-10 py-14 text-center sm:py-18">
          <p className="eyebrow font-bold tracking-wider text-sky-contrast">
            {t.ctaBanner.eyebrow}
          </p>
          <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl lg:text-5xl">
            {t.ctaBanner.title}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-navy-muted sm:text-lg">
            {t.ctaBanner.subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noreferrer"
              className="btn btn-light flex items-center gap-2 font-bold shadow-md"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <span>{t.ctaBanner.whatsappCta}</span>
            </a>
            <Link
              to="/contact"
              className="btn btn-outline-light flex items-center gap-2 border-white/30 hover:bg-white/10"
            >
              <span>{t.ctaBanner.consultationCta}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
