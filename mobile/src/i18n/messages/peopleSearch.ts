import type { SearchFailure } from "../../dm/PeoplePicker";
import { defineMessages } from "../core";

/** Why a people search failed (OSO-1172) — Ny samtale, Tilføj deltagere, admin Invitationer. */
export default defineMessages({
  da: {
    failed: (why: SearchFailure): string =>
      ({
        offline: "Ingen internetforbindelse",
        theta: "Der er en fejl på Zeta, beklager. Prøv venligst igen senere.",
        noAccess: "Du har ikke længere adgang til gruppen.",
        signedOut: "Du er logget ud af Zeta",
      })[why],
  },
  en: {
    failed: (why) =>
      ({
        offline: "No internet connection",
        theta: "Something went wrong on Zeta, sorry. Please try again later.",
        noAccess: "You no longer have access to the group.",
        signedOut: "You're signed out of Zeta",
      })[why],
  },
  kl: {
    failed: (why) =>
      ({
        offline: "Internettimut attaveqanngilaq",
        theta: "Kukkuneq Zetameersuuvoq, ajuusaarpugullu. Kingusinnerusukkut misileeqqikkina.",
        noAccess: "Eqimattamut isersinnaajunnaarputit.",
        signedOut: "Zetamit anivutit",
      })[why],
  },
});
