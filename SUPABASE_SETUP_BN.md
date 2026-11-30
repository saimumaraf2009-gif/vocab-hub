# VocabHub — Supabase Authentication Setup

এই সংস্করণে Email/Password account registration, login, email confirmation redirect, password reset এবং logout যোগ করা হয়েছে। VocabHub-এর vocabulary, XP, streak, exam history ও অন্যান্য learning records এখনো LocalStorage-এ থাকে; এগুলো Supabase-এ sync হয় না।

## ১. Supabase configuration

`supabase-config.js`-এ এই Project URL ও Publishable Key রাখা হয়েছে:

- Project URL: `https://jjohaptxyevipbmgmszl.supabase.co`
- Publishable Key: `sb_publishable_...`

Publishable Key browser code-এ থাকা স্বাভাবিক। `service_role` বা `sb_secret_...` key কখনো এই ফাইলে, HTML/JavaScript-এ, বা GitHub repository-তে যোগ করবে না। `profiles` এবং অন্য database table-এ Row Level Security (RLS) ও সঠিক policy চালু রাখতে হবে।

## ২. Supabase URL Configuration

Supabase Dashboard → Authentication → URL Configuration:

**Site URL**

`https://saimumaraf2009-gif.github.io/vocab-hub/`

**Redirect URLs**-এ দুটো entry যোগ করো:

`https://saimumaraf2009-gif.github.io/vocab-hub/`

`https://saimumaraf2009-gif.github.io/vocab-hub/**`

এই path-ই Email Confirmation এবং Password Reset callback হিসেবে ব্যবহৃত হয়।

## ৩. Email Provider

Authentication → Sign In / Providers → Email:

- Email provider enabled থাকতে হবে।
- Minimum password length: 8
- Email confirmation চালু থাকলে ব্যবহারকারীকে inbox থেকে email confirm করতে হবে।

## ৪. Automatic Profile Trigger

নতুন User-এর metadata-তে `display_name` পাঠানো হয়। Database trigger-টি `NEW.raw_user_meta_data ->> 'display_name'` থেকে নাম নিয়ে `public.profiles`-এ row তৈরি করবে। তাই `public.profiles` table-এ অন্তত `id` ও `display_name` column এবং `id`-তে `auth.users.id`-এর উপযুক্ত reference/constraint থাকতে হবে। Trigger SQL সফলভাবে একবার execute করা থাকতে হবে।

## ৫. GitHub Pages-এ Update

ZIP extract করে repository-এর root-এ থাকা ফাইলগুলোর সঙ্গে এই ZIP-এর ফাইলগুলো update করতে হবে। বিশেষভাবে নতুন `supabase-config.js` ও `supabase-auth.js` ফাইলও upload করতে হবে। তারপর GitHub Pages deployment শেষ হলে live site reload করবে।

Browser cache বা PWA service worker পুরোনো file ধরে রাখলে hard refresh (Ctrl+Shift+R) বা কিছুক্ষণ পর আবার reload করো।

## ৬. Test flow

1. VocabHub → Profile → Create account।
2. Display name, email ও কমপক্ষে 8-character password দাও।
3. Email confirmation চালু থাকলে inbox থেকে confirm link খোলো।
4. Profile page-এ ফিরে account signed-in status দেখো।
5. Sign out করে একই email/password দিয়ে Sign in করো।
6. Forgot password দিয়ে reset email flow পরীক্ষা করো।
7. Supabase → Authentication → Users-এ নতুন user আছে এবং Table Editor → `profiles`-এ একই user ID-এর row তৈরি হয়েছে কি না দেখো।

## ৭. গুরুত্বপূর্ণ সীমাবদ্ধতা

এই release শুধু authentication ও automatic profile creation flow যুক্ত করে। Learning data migration/cloud sync, cross-device progress, cloud leaderboard, এবং user-specific progress isolation পরবর্তী কাজ। একাধিক account একই browser-এ ব্যবহার করলে বর্তমান LocalStorage progress এখনো shared browser data হিসেবেই থাকবে; তাই public/shared device-এ ব্যক্তিগত progress ধরে নেওয়া যাবে না।
