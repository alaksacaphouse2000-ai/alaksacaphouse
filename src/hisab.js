// হিসাব খাতার কয়েকটি সাধারণ জিনিস
export const partyLabel = (t) => (t === 'supplier' ? 'সাপ্লায়ার' : 'কাস্টমার')

export const METHODS = ['নগদ', 'বিকাশ', 'নগদ অ্যাপ', 'রকেট', 'ব্যাংক']

export const SALE_CAT = 'দোকানের বিক্রি'
export const INCOME_CATS = [SALE_CAT, 'মালিকের জমা', 'অন্যান্য আয়']
export const EXPENSE_CATS = ['মাল কেনা', 'দোকান ভাড়া', 'কর্মচারীর বেতন', 'বিদ্যুৎ বিল', 'যাতায়াত', 'নাস্তা-চা', 'মালিকের খরচ', 'অন্যান্য খরচ']

// আজকের তারিখ (স্থানীয় সময়ে) YYYY-MM-DD
export function today() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
