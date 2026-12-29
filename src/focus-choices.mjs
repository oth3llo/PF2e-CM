// Fokuszauber, die ein Talent zur Wahl stellt (Qi-Zauber, Warden-Zauber). Erzeugt aus PF2e 8.7.2 (Testserver, Beschreibungen der Talente);
// "oder einen weiteren, den du kennst" ist nicht abgebildet. Tradition null: der Fokuseintrag muss schon da sein (Mönch: göttlich oder okkult).
export const FOCUS_CHOICES = {
 "qi-spells": {
  "tradition": null,
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.ZL8NTvB22NeEWhVG",
    "name": "Inner Upheaval"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.ps0nmhclT6aIXgd8",
    "name": "Qi Rush"
   }
  ]
 },
 "advanced-qi-spells": {
  "tradition": null,
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.oo7YcRC2gcez81PV",
    "name": "Qi Blast"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.Az3PmWnlWSb5ELX9",
    "name": "Shrink the Span"
   }
  ]
 },
 "master-qi-spells": {
  "tradition": null,
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.wTYxxYJWN348oV15",
    "name": "Medusa's Wrath"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.Ovvflf5aFbmBxqq8",
    "name": "Touch of Death"
   }
  ]
 },
 "grandmaster-qi-spells": {
  "tradition": null,
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.mau1Olq58ECF0ZPi",
    "name": "Embrace Nothingness"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.YDMOqndvYFu3OjA6",
    "name": "Qi Form"
   }
  ]
 },
 "initiate-warden": {
  "tradition": "primal",
  "ability": "wis",
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.IWUe32Y5k2QFd7YQ",
    "name": "Gravity Weapon"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.KIV2LqzS5KtqOItV",
    "name": "Heal Companion"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.u2uSeH6YSbK1ajTy",
    "name": "Magic Hide"
   }
  ]
 },
 "advanced-warden": {
  "tradition": "primal",
  "ability": "wis",
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.vGEgI8e7AW6FQ3tP",
    "name": "Animal Feature"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.8rj45fKzCFcB0fxs",
    "name": "Enlarge Companion"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.GfrKNJ9pNeATiKCc",
    "name": "Hunter's Luck"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.RGBZrVRIEDb2G48h",
    "name": "Soothing Mist"
   }
  ]
 },
 "masterful-warden": {
  "tradition": "primal",
  "ability": "wis",
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.QpjHqxwTGdILLvjD",
    "name": "Ephemeral Tracking"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.KktHf7zIAWOr499h",
    "name": "Ranger's Bramble"
   }
  ]
 },
 "peerless-warden": {
  "tradition": "primal",
  "ability": "wis",
  "options": [
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.tj86Rnq3QuQnDtG3",
    "name": "Hunter's Vision"
   },
   {
    "uuid": "Compendium.pf2e.spells-srd.Item.rtA3HRGoy7PQTOhq",
    "name": "Terrain Transposition"
   }
  ]
 }
};

// Hex-Zauber der Hexenlektionen (Slug des Lektions-Merkmals -> Zauber). Das Merkmal liegt nach der Wahl am Bogen.
export const LESSON_HEXES = {
 "lesson-of-the-frozen-queen": "Compendium.pf2e.spells-srd.Item.ZyREiMaul0VhDYh3",
 "lesson-of-favors": "Compendium.pf2e.spells-srd.Item.9gMQPCaFM27PEIh4",
 "lesson-of-renewal": "Compendium.pf2e.spells-srd.Item.pCvJ4yoZJxDtgUMI",
 "lesson-of-vengeance": "Compendium.pf2e.spells-srd.Item.aEitTTb9PnOyidRf",
 "lesson-of-elements": "Compendium.pf2e.spells-srd.Item.f9uqHnNBMU0774SF",
 "lesson-of-life": "Compendium.pf2e.spells-srd.Item.fAlzXtQAASaJx0mY",
 "lesson-of-the-flock": "Compendium.pf2e.spells-srd.Item.gxK5XW4WAXOgY1mN",
 "lesson-of-protection": "Compendium.pf2e.spells-srd.Item.dFejDNEmVj3CwYLL",
 "lesson-of-the-shark": "Compendium.pf2e.spells-srd.Item.CXpOlv2ZZq2jVbRX",
 "lesson-of-calamity": "Compendium.pf2e.spells-srd.Item.X8PSYw6WC2ePYSXd",
 "lesson-of-bargains": "Compendium.pf2e.spells-srd.Item.PcmFpaHPCReNp1BD",
 "lesson-of-mischief": "Compendium.pf2e.spells-srd.Item.FrKPwgFxWIGMGgs4",
 "lesson-of-shadow": "Compendium.pf2e.spells-srd.Item.vhMCd15ZwNJn0zen",
 "lesson-of-vows": "Compendium.pf2e.spells-srd.Item.guHLRnTL1OBUYh0V",
 "lesson-of-memory": "Compendium.pf2e.spells-srd.Item.EFLXGyIz2HZVSmll",
 "lesson-of-dreams": "Compendium.pf2e.spells-srd.Item.NNoKWiWKqJkdD2ln",
 "lesson-of-decay": "Compendium.pf2e.spells-srd.Item.V4jrHiaMh4XuANOP",
 "lesson-of-snow": "Compendium.pf2e.spells-srd.Item.g4MAIQodRDVfNp1B",
 "lesson-of-death": "Compendium.pf2e.spells-srd.Item.nQS4vPm5zprqkzFZ"
};
export const focusChoice = slug => FOCUS_CHOICES[slug] ?? null;
