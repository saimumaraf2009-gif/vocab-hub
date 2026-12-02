# VocabHub — Supabase Account & Cloud Sync Setup (v3.02)

VocabHub এখন guest-first: সাইটে ঢুকলেই Dashboard খুলবে, account ছাড়াই learning sections ব্যবহার করা যাবে। Guest progress ঐ browser-এ সাময়িকভাবে থাকবে; Create account বা Sign in করলে সেটি Supabase account-এ import হবে। এরপর একই account দিয়ে অন্য device-এ sign in করলে একই profile, XP, শেখা শব্দের progress, exam/practice history, achievement ও preferences পাওয়া যাবে।

## ১. Supabase configuration

`supabase-config.js`-এ এই Project URL ও Publishable Key রাখা আছে। Publishable key browser-এ থাকা স্বাভাবিক। `service_role` বা `sb_secret_...` key কখনো HTML/JavaScript বা GitHub repository-তে যোগ করবে না।

## ২. Supabase URL Configuration

Supabase Dashboard → Authentication → URL Configuration:

**Site URL**

`https://saimumaraf2009-gif.github.io/vocab-hub/`

**Redirect URLs**-এ যোগ করো:

`https://saimumaraf2009-gif.github.io/vocab-hub/`

`https://saimumaraf2009-gif.github.io/vocab-hub/**`

এই path Email Confirmation এবং Password Reset callback হিসেবে ব্যবহৃত হয়। নিজের hosting URL বদলালে দুটো URL-ই সেই অনুযায়ী বদলাবে।

## ৩. Email Provider

Authentication → Sign In / Providers → Email:

- Email provider enabled থাকতে হবে।
- Minimum password length: 8।
- Email confirmation চালু থাকলে ব্যবহারকারীকে confirmation link খুলতে হবে।

## ৪. Profile table ও public profile setup

আগের Auth setup-এ `public.profiles` table এবং নতুন account-এর জন্য profile row তৈরির trigger চালু থাকতে হবে। `supabase-public-profile.sql` এই ZIP-এ আছে; public name, institution, class ও avatar sync করতে সেটি একবার চালাও (আগে সফলভাবে চালানো থাকলে আবার জরুরি নয়)। Private bio, location, learning goal, personal progress ও preferences সেখানে রাখা হয় না; সেগুলো private `user_app_data` table-এ থাকে।

## ৫. Account data table তৈরি — বাধ্যতামূলক

Supabase Dashboard → SQL Editor-এ `supabase-account-sync.sql` ফাইলের সম্পূর্ণ SQL চালাও। এটি:

- `public.user_app_data` table তৈরি করবে; প্রতি Supabase account-এর জন্য একটি row থাকবে।
- Row-এর owner হবে `auth.uid()`; এটি email account-এর স্থায়ী ID, তাই email পরে বদলালেও data একই account-এ থাকবে।
- RLS দিয়ে প্রত্যেক account-কে শুধু নিজের row পড়তে দেবে।
- Revision-checked `save_vh_account_data` RPC দিয়ে data save করবে; একাধিক device থেকে একসঙ্গে update হলে conflict ধরে merge/retry করবে।

এই SQL না চালালে app sign-in করলেও ব্যক্তিগত data load/save করতে পারবে না।

## ৬. GitHub Pages-এ deploy

ZIP extract করে repository root-এ সব ফাইল upload/replace করো। বিশেষভাবে `cloud-data.js`, `supabase-account-sync.sql`, `supabase-auth.js`, `supabase-public-profile.sql`, `public-profile.js`, `index.html`, `script.js`, `style.css` ও `sw.js` যেন deploy হয়। Deployment শেষ হলে `Ctrl + Shift + R` দিয়ে hard refresh করো।

## ৭. Guest progress ও পুরোনো browser data import

Guest হিসেবে ব্যবহারের সময় progress এই browser-এর `vocabhub.guest.v1` key-তে সেভ হয়। পুরোনো `vocabhub.v2` / `vocabhub.v1` data থাকলেও সেটি guest view-তে পড়া হয়। Visitor যখন Create account বা Sign in করে এবং Supabase account session তৈরি হয়, তখন guest ও legacy data cloud row-এর সঙ্গে merge করে save করা হয়। Save সফল হলে guest/legacy keys মুছে যায়; failure হলে browser copy রেখে দেওয়া হয়, যাতে পরে retry করা যায়.

## ৮. অন্য device-এ ব্যবহার ও পরীক্ষা

1. প্রতিটি device/browser-এ একই email/password দিয়ে sign in করো।
2. Profile name বা daily goal বদলে save হওয়া পর্যন্ত অপেক্ষা করো।
3. দ্বিতীয় device-এ একই account খুললে একই profile ও learning data দেখা উচিত।
4. Supabase → Table Editor → `user_app_data`-এ নিজের `user_id`, `account_email`, `revision`, `updated_at` দেখতে পারবে। অন্য user-এর row RLS-এ বন্ধ থাকবে।

## Storage & limitations

- পুরোনো `assets/script.js` একটি অব্যবহৃত local-first কপি ছিল; নতুন app এটি ব্যবহার করত না। ভুল করে সেটি deploy না হয়, সে জন্য release থেকে বাদ দেওয়া হয়েছে।

- Personal profile, XP, learning progress, session history, settings, custom words, শব্দের edit/delete পরিবর্তন এবং নিজের saved feedback Supabase account data-তে থাকে।
- Signed-in personal data Supabase-এ থাকে। Guest progress শুধু এই browser-এর `vocabhub.guest.v1` key-তে থাকে; sign up/sign in করে account data load হলে তা account-এ import হয় এবং guest/legacy keys মুছে যায়.
- Supabase Auth session token browser storage-এ থাকে; নতুন device-এ cloud progress পেতে একই account দিয়ে sign in করতে হবে।
- Vocabulary ও question-bank-এর মূল static files project-এর সঙ্গে deploy হয়; এগুলো user profile data নয়।
- Live Supabase-এ SQL execute ও GitHub Pages deploy এই ZIP থেকে স্বয়ংক্রিয় হয় না; Dashboard-এ SQL চালিয়ে এবং site deploy করে তারপর পরীক্ষা করতে হবে।
