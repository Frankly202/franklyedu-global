import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commonTranslations } from "../data/translations/common";
import { localizeText, localizeTree } from "../data/translations/localize";

describe("localized branding", () => {
  it("preserves translated copy and dynamic enquiry messages with the corrected name", () => {
    const expected = {
      en: {
        about: "About FranklyEdu Global",
        university:
          "Hello FranklyEdu Global, I'd like to ask about current admissions information at Example University.",
        course: "Hello FranklyEdu Global, I'd like to ask about Computing at Example University.",
      },
      tr: {
        about: "FranklyEdu Global hakkında",
        university:
          "Merhaba FranklyEdu Global, Example University kurumunun güncel kabul bilgileri hakkında bilgi almak istiyorum.",
        course:
          "Merhaba FranklyEdu Global, Example University bünyesindeki Computing programı hakkında bilgi almak istiyorum.",
      },
      fr: {
        about: "À propos de FranklyEdu Global",
        university:
          "Bonjour FranklyEdu Global, je souhaite me renseigner sur les admissions actuelles à Example University.",
        course:
          "Bonjour FranklyEdu Global, je souhaite me renseigner sur Computing à Example University.",
      },
      sw: {
        about: "Kuhusu FranklyEdu Global",
        university:
          "Habari FranklyEdu Global, ningependa kuuliza kuhusu udahili wa sasa katika Example University.",
        course:
          "Habari FranklyEdu Global, ningependa kuuliza kuhusu Computing katika Example University.",
      },
    } as const;

    for (const locale of ["en", "tr", "fr", "sw"] as const) {
      const common =
        locale === "tr" ? commonTranslations.tr : localizeTree(locale, commonTranslations.en);
      assert.equal(localizeText(locale, "About FranklyEdu Global"), expected[locale].about);
      assert.equal(
        common.cards.whatsappMessages.university("Example University"),
        expected[locale].university,
      );
      assert.equal(
        common.cards.whatsappMessages.course("Computing", "Example University"),
        expected[locale].course,
      );
    }
  });
});
