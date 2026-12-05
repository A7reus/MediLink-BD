/** U7 staff workflow UX: procurement comparison/confirmation and institution adjustment review. */
export const staffUxEn = {
  // ---------------------------------------------------------------- P05 procurement
  "ph.po.bestPrice": "Best price",
  "ph.po.bestPriceNamed": "Best price for {name} across distributors",
  "ph.po.cheaperAt": "{price} at {name}",
  "ph.po.fastest": "Fastest delivery",
  "ph.po.lowestMin": "Lowest minimum",
  "ph.po.placeTitle": "Place purchase order with {name}?",
  "ph.po.placeBody":
    "{lines} · total {total} · expected {eta}. The distributor confirms by phone (simulated).",
  "ph.po.placeConfirm": "Place order",
  "ph.po.placedToast": "{id} placed with {name}",
  "ph.po.receivedToast": "{id} received · inventory updated once",

  // ---------------------------------------------------------------- I02 adjustment review
  "inst.adj.review": "Review adjustment",
  "inst.adj.reviewSub": "Check the change before it is written to the audit log.",
  "inst.adj.sumLine": "Line",
  "inst.adj.sumChange": "Change",
  "inst.adj.sumAvailable": "Available",
  "inst.adj.sumPending": "Pending screening",
  "inst.adj.sumReason": "Reason",
  "inst.adj.sumExpiry": "Expiry",
  "inst.adj.confirm": "Confirm adjustment",
  "inst.adj.edit": "Edit",

  // ---------------------------------------------------------------- P02 POS keyboard + scan
  "ph.pos.scanExpired": "Batch {batch} of {name} is expired and can’t be sold.",
  "ph.pos.scanUnlisted": "Batch {batch} of {name} is not listed for sale.",
  "ph.pos.scanReserved": "{name}: all sellable stock is reserved for online orders.",
  "ph.pos.scanOut": "{name} is out of stock.",
  "ph.pos.kAdd": "Add highlighted",
  "ph.pos.kPick": "Pick result",
  "ph.pos.resultsHint": "{count} matches · ↑/↓ to pick, Enter to add",
  "ph.an.chartHint": "Use ← and → to read each day’s sales.",
};

export const staffUxBn: Record<keyof typeof staffUxEn, string> = {
  "ph.po.bestPrice": "সেরা দাম",
  "ph.po.bestPriceNamed": "সব পরিবেশকের মধ্যে {name}-এর সেরা দাম",
  "ph.po.cheaperAt": "{name}-এ {price}",
  "ph.po.fastest": "দ্রুততম ডেলিভারি",
  "ph.po.lowestMin": "সর্বনিম্ন ন্যূনতম অর্ডার",
  "ph.po.placeTitle": "{name}-এর কাছে ক্রয় আদেশ দেবেন?",
  "ph.po.placeBody": "{lines} · মোট {total} · প্রত্যাশিত {eta}। পরিবেশক ফোনে নিশ্চিত করবে (সিমুলেটেড)।",
  "ph.po.placeConfirm": "অর্ডার দিন",
  "ph.po.placedToast": "{name}-এর কাছে {id} দেওয়া হয়েছে",
  "ph.po.receivedToast": "{id} গ্রহণ করা হয়েছে · ইনভেন্টরি একবার হালনাগাদ",

  "inst.adj.review": "সমন্বয় যাচাই করুন",
  "inst.adj.reviewSub": "অডিট লগে লেখার আগে পরিবর্তনটি দেখে নিন।",
  "inst.adj.sumLine": "লাইন",
  "inst.adj.sumChange": "পরিবর্তন",
  "inst.adj.sumAvailable": "প্রাপ্য",
  "inst.adj.sumPending": "স্ক্রিনিং বাকি",
  "inst.adj.sumReason": "কারণ",
  "inst.adj.sumExpiry": "মেয়াদ",
  "inst.adj.confirm": "সমন্বয় নিশ্চিত করুন",
  "inst.adj.edit": "সম্পাদনা",

  "ph.pos.scanExpired": "{name}-এর ব্যাচ {batch} মেয়াদোত্তীর্ণ, বিক্রি করা যাবে না।",
  "ph.pos.scanUnlisted": "{name}-এর ব্যাচ {batch} বিক্রির জন্য তালিকাভুক্ত নয়।",
  "ph.pos.scanReserved": "{name}: বিক্রয়যোগ্য সব স্টক অনলাইন অর্ডারের জন্য সংরক্ষিত।",
  "ph.pos.scanOut": "{name} স্টকে নেই।",
  "ph.pos.kAdd": "হাইলাইট করা যোগ করুন",
  "ph.pos.kPick": "ফলাফল বাছুন",
  "ph.pos.resultsHint": "{count}টি মিল · ↑/↓ দিয়ে বাছুন, Enter দিয়ে যোগ করুন",
  "ph.an.chartHint": "প্রতিদিনের বিক্রি দেখতে ← এবং → ব্যবহার করুন।",
};
