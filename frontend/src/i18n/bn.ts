import type { Messages } from "./en";

/**
 * Bangla UI strings. Typed as `Messages`, so a missing or unknown key is a compile error.
 * Wording follows Figma 34:615 / 34:785 where the frame shows it (e.g. "ডেমো · রোগী").
 */
export const bn: Messages = {
  // ---------------------------------------------------------------- shell
  "shell.skipToMain": "মূল বিষয়বস্তুতে যান",
  "shell.demoData": "ডেমো ডেটা",
  "shell.demoRole": "ডেমো ভূমিকা",
  "shell.demoChip": "ডেমো · {role}",
  "shell.switchRole": "ডেমো ভূমিকা: {role}। ভূমিকা বদলান",
  "shell.openNavigation": "নেভিগেশন খুলুন",
  "shell.navigation": "নেভিগেশন",
  "shell.close": "বন্ধ করুন",
  "shell.back": "ফিরে যান",
  "shell.notifications": "বিজ্ঞপ্তি",
  "shell.language": "ভাষা",
  "shell.languageSwitch": "ভাষা: বাংলা। ইংরেজিতে বদলান",
  "shell.home": "MediLink BD হোম",
  "shell.primaryNav": "প্রধান",
  "shell.searchMedicines": "ওষুধ খুঁজুন",
  "shell.locationLabel": "ডেলিভারি / খোঁজার এলাকা",
  "shell.changeLocation": "এলাকা বদলান",
  "shell.ok": "ঠিক আছে",

  // ---------------------------------------------------------------- roles
  "role.patient": "রোগী",
  "role.pharmacy": "ফার্মেসি",
  "role.institution": "প্রতিষ্ঠান",

  // ---------------------------------------------------------------- patient navigation
  "nav.home": "হোম",
  "nav.medicines": "ওষুধ",
  "nav.blood": "রক্ত",
  "nav.orders": "অর্ডার",
  "nav.profile": "প্রোফাইল",
  "nav.donorMode": "রক্তদাতা মোড",

  // ---------------------------------------------------------------- staff shell
  "staff.navigation": "{portal} নেভিগেশন",
  "staff.sectionOperations": "কার্যক্রম",
  "staff.sectionBloodNetwork": "রক্ত নেটওয়ার্ক",
  "staff.dashboard": "ড্যাশবোর্ড",
  "staff.pos": "POS টার্মিনাল",
  "staff.inventory": "মজুদ",
  "staff.onlineOrders": "অনলাইন অর্ডার",
  "staff.procurement": "ক্রয়",
  "staff.analytics": "বিশ্লেষণ ও প্ল্যান",
  "staff.bloodInventory": "রক্তের মজুদ",
  "staff.requests": "অনুরোধ",
  "staff.settings": "সেটিংস",
  "staff.help": "সহায়তা ও ডেমো তথ্য",
  "staff.switchSite": "{name}, {detail}। শাখা বদলান",
  "staff.stockSynced": "স্টক সিঙ্ক হয়েছে",
  "staff.syncedDetail": "২ মিনিট আগে · ডেমো",
  "staff.planFree": "ফ্রি প্ল্যান",
  "staff.planPro": "প্রো প্ল্যান",
  "staff.planService": "সার্ভিস প্ল্যান",
  "staff.institutionDetail": "ব্লাড ব্যাংক · যাচাইকৃত (ডেমো)",
  "staff.ownerRole": "মালিক · ডেমো",
  "staff.officerRole": "ব্লাড ব্যাংক কর্মকর্তা · ডেমো",
  "staff.searchPharmacy": "ওষুধ, ব্যাচ, অর্ডার আইডি খুঁজুন",
  "staff.searchInstitution": "অনুরোধ আইডি, গ্রুপ খুঁজুন",
  "staff.helpTitle": "সহায়তা ও ডেমো তথ্য",
  "staff.helpBody":
    "এটি একটি ডেমো। ফার্মেসি, স্টক, অর্ডার ও মানুষ সবই কাল্পনিক এবং তিনটি পোর্টালে একসাথে ভাগ করা। প্রতিটি দিক দেখতে ডেমো ভূমিকা বদলান; আপনার পরিবর্তন এই ব্রাউজারেই থাকে।",
  "staff.settingsTitle": "সেটিংস",
  "staff.settingsBody":
    'অ্যাকাউন্ট ও শাখার সেটিংস এই ডেমোর অংশ নয়। সাবস্ক্রিপশন প্ল্যান "বিশ্লেষণ ও প্ল্যান" থেকে পরিচালনা করুন।',

  // ---------------------------------------------------------------- page titles
  "page.patient.home": "হোম",
  "page.patient.medicines": "ওষুধ খুঁজুন",
  "page.patient.results": "কাছের ফার্মেসি",
  "page.patient.pharmacy": "ফার্মেসির বিবরণ",
  "page.patient.checkout": "চেকআউট",
  "page.patient.orders": "অর্ডার",
  "page.patient.bloodRequest": "রক্তের অনুরোধ",
  "page.patient.bloodMatch": "রক্তদাতা খোঁজা",
  "page.patient.donor": "রক্তদাতা মোড",
  "page.patient.profile": "প্রোফাইল",

  // ---------------------------------------------------------------- placeholder screens
  "screen.inProgressTitle": "স্ক্রিনটি তৈরি হচ্ছে",
  "screen.inProgressBody": "এই স্ক্রিনটি প্রস্তুত করা হচ্ছে। ডেমোর বাকি অংশ দেখতে নেভিগেশন ব্যবহার করুন।",
};
