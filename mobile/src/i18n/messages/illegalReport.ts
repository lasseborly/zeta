import type { components } from "@theta/api-client";
import { defineMessages } from "../core";

export type IllegalContentCategory = components["schemas"]["IllegalContentCategory"];

/** The categories in the form's order, as the web's `ILLEGAL_CONTENT_CATEGORIES`. */
export const ILLEGAL_CONTENT_CATEGORIES: readonly IllegalContentCategory[] = [
  "threats",
  "hate_speech",
  "child_sexual_material",
  "intimate_images",
  "fraud",
  "other",
];

const CATEGORY_DA: Record<IllegalContentCategory, string> = {
  threats: "Trusler eller vold",
  hate_speech: "Hadtale",
  child_sexual_material: "Seksuelt materiale med børn",
  intimate_images: "Deling af intime billeder uden samtykke",
  fraud: "Svindel",
  other: "Andet ulovligt",
};
const CATEGORY_EN: Record<IllegalContentCategory, string> = {
  threats: "Threats or violence",
  hate_speech: "Hate speech",
  child_sexual_material: "Sexual material involving children",
  intimate_images: "Sharing intimate images without consent",
  fraud: "Fraud",
  other: "Other illegal content",
};

const en = {
  routeLegend: "What is the report about?",
  routeRules: "Breaks the group's rules",
  routeRulesHint: "Goes to the group's admins.",
  routeRulesHintDm: "Goes to the admins of a group you share.",
  routeIllegal: "Illegal content",
  routeIllegalHint: "Goes to Zeta. The group's admins won't be told.",
  categoryLegend: "What kind of illegal content?",
  category: (category: IllegalContentCategory) => CATEGORY_EN[category],
  more: "Tell us more (optional)",
  moreRequired: "Say briefly what is illegal",
  thanks: "Thanks for your report",
  receipt: "Zeta's team will look at it. The group's admins won't be told.",
  already: "You've already reported this to Zeta. The team is looking at it.",
  failed: "The report wasn't sent. Please try again.",
  introDm: "The report goes to Zeta. Zeta's staff can see the messages from this person in this conversation.",
  onlyIllegal: "The report goes to Zeta, as illegal content. The group's admins won't be told.",
  dmReportedAdmins: "You've already reported this person to a group's admins. You can still report illegal content to Zeta.",
  dmReportedStaff: "You've already reported this person to Zeta. You can still report illegal content.",
  dmReportedIllegal: "You've already reported illegal content from this person to Zeta.",
};

/**
 * "ULOVLIGT INDHOLD" (OSO-1594): the Anmeld page's first choice, between the
 * group's admins and Zeta, the six categories and the receipt. The web's
 * `illegalReport` messages, word for word.
 */
export default defineMessages({
  da: {
    routeLegend: "Hvad handler anmeldelsen om?",
    routeRules: "Bryder gruppens regler",
    routeRulesHint: "Går til gruppens administratorer.",
    routeRulesHintDm: "Går til administratorerne i en gruppe, I deler.",
    routeIllegal: "Ulovligt indhold",
    routeIllegalHint: "Går til Zeta. Gruppens administratorer får det ikke at vide.",
    categoryLegend: "Hvilken slags ulovligt indhold?",
    category: (category: IllegalContentCategory) => CATEGORY_DA[category],
    more: "Fortæl gerne mere (valgfrit)",
    moreRequired: "Skriv kort, hvad der er ulovligt",
    thanks: "Tak for din anmeldelse",
    receipt: "Zeta's team kigger på den. Gruppens administratorer får det ikke at vide.",
    already: "Du har allerede anmeldt det her til Zeta. Teamet kigger på det.",
    failed: "Anmeldelsen blev ikke sendt. Prøv igen.",
    /** Under the choice, a person reported as illegal content where a group is shared. */
    introDm: "Anmeldelsen går til Zeta. Zetas medarbejdere kan se beskederne fra personen i denne samtale.",
    /** Over the categories when Zeta's is the only route open: a moderator, a non-member, a rule report already filed. */
    onlyIllegal: "Anmeldelsen går til Zeta som ulovligt indhold. Gruppens administratorer får det ikke at vide.",
    /** A person in a conversation: one of the two reports is filed, and the other is the form. */
    dmReportedAdmins: "Du har allerede anmeldt personen til en gruppes administratorer. Du kan stadig anmelde ulovligt indhold til Zeta.",
    dmReportedStaff: "Du har allerede anmeldt personen til Zeta. Du kan stadig anmelde ulovligt indhold.",
    dmReportedIllegal: "Du har allerede anmeldt ulovligt indhold fra personen til Zeta.",
  },
  en,
  // A first draft (2026-11-30) for the translator; Danish to readers until she has reviewed it.
  kl: {
    routeLegend: "Nalunaarutiginninneq sumut tunngava?",
    routeRules: "Eqimattap malittarisassaanik unioqqutitsivoq",
    routeRulesHint: "Eqimattap aqutsisuinut ingerlavoq.",
    routeRulesHintDm: "Eqimattami marluullusi ilaasortaaffigisassinni aqutsisunut ingerlavoq.",
    routeIllegal: "Imarisaq inatsisinik unioqqutitsisoq",
    routeIllegalHint: "Zeta-mut ingerlavoq. Eqimattap aqutsisui ilisimatinneqassanngillat.",
    categoryLegend: "Imarisami inatsisinik unioqqutitsineq qanoq ittoq?",
    category: (category: IllegalContentCategory) =>
      ({
        threats: "Sioorasaarineq iml. nakuuserneq",
        hate_speech: "Uumissuilluni oqalunneq",
        child_sexual_material: "Meeqqanik kinguaassiutitigut kannguttaatsuliornermut tunngasut",
        intimate_images: "Akuerineqarnani assinik qaninngoornermut tunngasunik siammarterineq",
        fraud: "Peqquserlunneq",
        other: "Inerteqqutaasut allat",
      })[category],
    more: "Annertunerusumik oqaluttuarit (piumagaanni)",
    moreRequired: "Qanoq inatsisinik unioqqutitsinersoq naatsumik allaguk",
    thanks: "Nalunaarutiginninninnut qujanaq",
    receipt: "Zeta-p sulisuisa misissussavaat. Eqimattap aqutsisui ilisimatinneqassanngillat.",
    already: "Una Zeta-mut nalunaarutigereerpat. Sulisut misissorpaat.",
    failed: "Nalunaarutiginninneq nassiunneqanngilaq. Misileeqqigit.",
    introDm: "Nalunaarutiginninneq Zeta-mut ingerlavoq. Zeta-p sulisuisa inuup oqaloqatigiinnermi matumani oqariartuutai takusinnaavaat.",
    onlyIllegal: "Imarisap inatsisinik unioqqutitsineranik nalunaarutiginninneq Zeta-mut ingerlavoq. Eqimattap aqutsisui ilisimatinneqassanngillat.",
    dmReportedAdmins: "Inuk eqimattap aqutsisuinut nalunaarutigereerpat. Imarisami inatsisinik unioqqutitsineq suli Zeta-mut nalunaarutigisinnaavat.",
    dmReportedStaff: "Inuk Zeta-mut nalunaarutigereerpat. Imarisaq inatsisinik unioqqutitsisoq suli nalunaarutigisinnaavat.",
    dmReportedIllegal: "Inuup taassuma imarisani inatsisinik unioqqutitsinera Zetamut nalunaarutigereerpat.",
  },
  klPending: [
    "category",
  ],
});
