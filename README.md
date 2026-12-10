# আল আকসা ক্যাপ হাউজ

দোকানের পণ্য (ছবি, বিবরণ, কেনা ও বিক্রয় দাম), ১০টি ক্যাটাগরি × ১০টি সাব ক্যাটাগরি, কাস্টমার আর বাকি খাতা রাখার ওয়েব অ্যাপ। মোবাইলে খুলে "Add to Home screen" করলে অ্যাপের মতো চলে।

- **মালিক:** সব কিছু দেখা, যোগ করা, এডিট করা আর মুছে ফেলা। দাম বদলাতে পিন লাগে।
- **কর্মচারী:** সব দেখতে আর নতুন এন্ট্রি করতে পারে, কিন্তু এডিট বা মুছতে পারে না।
- সব তথ্য আর ছবি Supabase-এ থাকে, তাই মোবাইল বদলালেও কিছু হারায় না।

## চালু করার ধাপ

### ১. Supabase
1. নতুন Supabase প্রজেক্ট খুলুন (Region: Mumbai / ap-south-1)।
2. **SQL Editor**-এ `supabase/schema.sql` ফাইলের পুরো লেখা বসিয়ে **Run** চাপুন।
3. **Authentication → Sign In / Providers → Email**-এ গিয়ে **Confirm email** বন্ধ করুন (অ্যাপে মোবাইল নম্বর দিয়ে লগইন হয়, ইমেইল যাচাই লাগে না)।
4. **Project Settings → API Keys** থেকে Project URL আর Publishable key কপি করুন।

### ২. Vercel
1. Vercel-এ **Add New → Project** থেকে এই GitHub রিপোজিটরি Import করুন।
2. **Environment Variables**-এ দুটো দিন:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable key
3. **Deploy** চাপুন।

### ৩. প্রথমবার ব্যবহার
1. ওয়েবসাইটে **নতুন অ্যাকাউন্ট খুলুন** চেপে মালিক নিজের নাম, মোবাইল নম্বর আর পাসওয়ার্ড দিয়ে অ্যাকাউন্ট খুলবেন। **প্রথম অ্যাকাউন্টটিই মালিক হয়।**
2. অ্যাডমিন পাতা থেকে **দাম বদলানোর পিন** ঠিক করুন।
3. কর্মচারী নিজের মোবাইল থেকে অ্যাকাউন্ট খুললে, মালিক অ্যাডমিন পাতায় তার নামের পাশে **কর্মচারী করুন** চাপবেন।

## নিজের কম্পিউটারে চালানো

```bash
cp .env.example .env   # ভেতরে Supabase-এর URL আর key বসান
npm install
npm run dev
```

---
Designed & Developed by [Mufti Abdus Sabur](https://muftiabdussabur.com)
