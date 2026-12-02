# Update 3.03 — Leaderboard XP শুধু সাইন-আপের পরের, সার্ভার থেকে

**সমস্যা:** আগে ব্রাউজারের মোট XP (guest XP সহ) `submit_xp()` দিয়ে পাঠানো হতো, তাই সাইন-আপের আগের XP যোগ হয়ে যেত; আর নতুন XP সেই ফাংশনের সীমার কারণে আটকে যেত।

**এখন:**
- ডাটাবেস নিজেই `user_app_data.data.ses` থেকে XP হিসাব করে — শুধু account তৈরির সময়ের **পরের** session গোনা হয় (`vh_earned_xp`)।
- প্রতিটি cloud save-এ trigger `profiles.xp` আপডেট করে, তাই নতুন XP সাথে সাথে লিডারবোর্ডে যুক্ত হয়।
- `leaderboard.js` এখন নাম ও XP শুধু `profiles` টেবিল থেকে দেখায়; `localStorage`/guest data/`D.name`/`st().xp` কিছুই ব্যবহার করে না।
- ব্রাউজার থেকে আর XP সেট করা যায় না (`submit_xp` বন্ধ)।

## Deploy (ক্রম গুরুত্বপূর্ণ)
1. Supabase → SQL Editor-এ `supabase-leaderboard-xp.sql` চালাও (সবার XP নতুন নিয়মে আবার হিসাব হবে)।
2. `leaderboard.js`, `index.html`, `sw.js` deploy করো, তারপর `Ctrl + Shift + R`।
