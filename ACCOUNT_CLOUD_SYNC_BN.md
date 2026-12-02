# VocabHub 3.02 — Guest-first access & account learning sync

সাইটে ঢুকতে এখন login বাধ্যতামূলক নয়। প্রথমেই Dashboard খুলবে এবং guest হিসেবে সব learning section ব্যবহার করা যাবে। Guest অবস্থায় progress ও profile এই browser-এর `vocabhub.guest.v1` key-তে থাকবে; অন্য device-এ sync হবে না। Create account বা Sign in করলে guest data একবার Supabase account-এ import হবে। এরপর একই email account-এ sign in করলে প্রতিটি device-এ একই profile ও learning record লোড হবে। Database-এর ownership key হলো Supabase `auth.uid()`—এটি email account-এর স্থায়ী user ID; email পরে পরিবর্তন হলেও একই account-এর data বিচ্ছিন্ন হবে না।

## কী কী এখন account-এর সঙ্গে sync হয়

- Profile: নাম, ছবি, প্রতিষ্ঠান, ক্লাস, অবস্থান, learning goal, favourite category ও bio
- XP, word-by-word progress, revision/mistake data
- Practice/game session history, streak-এ ব্যবহৃত history, achievements ও rewards
- Preferences: theme, daily goal, answer sound, game setup preferences
- এই account-এর নিজস্ব saved feedback, custom-added words এবং নিজের করা word edit/delete

Static vocabulary/question-bank files এখনও repository-তে থাকে; ব্যবহারকারীর ব্যক্তিগত progress সেগুলোতে লেখা হয় না। Public profile table-এ আগের public fields (নাম, প্রতিষ্ঠান, ক্লাস, avatar) থাকবে। ব্যক্তিগত profile details ও learning data `user_app_data` টেবিলে থাকবে এবং RLS-এর মাধ্যমে শুধু নিজস্ব account পড়তে পারবে।

## ১. Supabase SQL চালাও

Supabase Dashboard → SQL Editor-এ `supabase-account-sync.sql` ফাইলের পুরো SQL চালাও। এতে:

- `public.user_app_data` private table তৈরি হবে;
- `auth.uid()`-ভিত্তিক Row Level Security যোগ হবে;
- `save_vh_account_data` RPC revision check করে concurrent device update নিরাপদে merge/retry করতে সাহায্য করবে।

আগের public profile setup না করে থাকলে `supabase-public-profile.sql`-ও একবার চালাও। আগের Auth user/profile trigger setup বহাল থাকতে হবে।

## ২. GitHub Pages-এ deploy

ZIP extract করে repository-এর root-এ সব ফাইল replace/upload করো। `cloud-data.js`, নতুন `supabase-account-sync.sql`, `supabase-auth.js`, `public-profile.js`, `index.html`, `script.js`, `style.css` এবং `sw.js` অবশ্যই deploy হবে। GitHub Pages deployment শেষ হলে hard refresh (`Ctrl + Shift + R`) করো।

## ৩. Guest progress ও পুরোনো browser data import

Guest হিসেবে ব্যবহারের সময় progress `vocabhub.guest.v1` key-তে এই browser-এ সেভ হয়। পুরোনো `vocabhub.v2` / `vocabhub.v1` key-তে data থাকলেও সেটি guest view-তে পড়া হয়। Visitor যখন Create account বা Sign in করে এবং Supabase account session তৈরি হয়, তখন guest ও legacy data cloud row-এর সঙ্গে merge করে save করা হয়। একই word progress-এ বেশি অর্জিত counters রাখা হয়; sessions, favorites, achievements, custom words ও word edits merge হয়।

Cloud save সফল হলেই guest/legacy keys মুছে যায়। Import ব্যর্থ হলে browser copy রেখে দেওয়া হয়, যাতে পরেরবার আবার চেষ্টা করা যায়।

## ৪. অন্য device-এ ব্যবহার

প্রতিটি device-এ একই email/password দিয়ে sign in করো। Profile, XP, practice history এবং preferences Supabase থেকে আসবে। দুই device একসঙ্গে পরিবর্তন করলে revision check concurrent update merge করার চেষ্টা করবে; background refresh সাধারণত সর্বশেষ revision এনে দেবে।

## Storage note

পুরোনো `assets/script.js` ছিল একটি অব্যবহৃত local-first কপি; নতুন app এটি লোড করত না।

সাইন-ইন করা account-এর personal progress/profile Supabase-এ থাকে। Guest অবস্থায় শুধু ঐ browser-এ progress `vocabhub.guest.v1` key-তে থাকে; sign up/sign in সফলভাবে account data load ও import হলে guest/legacy keys মুছে যায়। Supabase Auth session token browser storage-এ থাকে। অন্য device-এ cloud progress পেতে একই account দিয়ে sign in করতে হবে.

## Manual verification

1. একই account দিয়ে Desktop-এ Sign in করে profile name বা daily goal বদলাও।
2. 1–2 সেকেন্ডের মধ্যে cloud save হবে।
3. অন্য device/browser-এ একই email দিয়ে Sign in করো; একই profile/goal/progress দেখা উচিত।
4. Supabase → Table Editor → `user_app_data`-এ নিজের `user_id`, `account_email`, `revision` ও `updated_at` দেখো। `data` JSON ব্যক্তিগত; অন্য user-এর row RLS দিয়ে অদৃশ্য থাকবে।
5. পুরোনো `localStorage` migration সফল হলে `vocabhub.v2` এবং `vocabhub.v1` আর থাকবে না।
