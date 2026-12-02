# Update 3.05 — Premium Sign in / Create account

- নতুন দুই-অংশের ডিজাইন: বাঁয়ে ব্র্যান্ড প্যানেল (গ্রেডিয়েন্ট, ভাসমান শব্দ, সুবিধার তালিকা), ডানে ফর্ম। মোবাইলে ব্র্যান্ড অংশ ছোট হেডার হয়ে যায়।
- Sign in / Create account স্লাইডিং ট্যাব, floating-label ইনপুট, পাসওয়ার্ড দেখা/লুকানোর বাটন, পাসওয়ার্ড স্ট্রেংথ মিটার, লোডিং স্পিনার।
- **সাইন-আপের সময়ই** নাম, **ছাত্র/ছাত্রী**, স্কুল/কলেজ ও ক্লাস নেওয়া হয় (সবগুলো বাধ্যতামূলক)। ক্লাসে সাজেশন তালিকা আছে, নিজে লিখতেও পারবে।
- ভুল হলে ফর্ম আর মুছে যায় না (ইমেইল ছাড়া পাসওয়ার্ড বাদে বাকি তথ্য মেমরিতে থাকে, localStorage-এ নয়)।
- তথ্যগুলো account-এর user_metadata-তে যায় (display_name, institution, class_level, gender)। প্রথমবার লগইনের পর Profile-এ ও leaderboard-এর public profile-এ নিজে থেকে বসে যায়। ইমেইল কনফার্মেশন চালু থাকলেও কাজ করে।
- ছাত্র/ছাত্রী তথ্য private; leaderboard-এ শুধু নাম, institution, class দেখায়। Profile → Edit profile থেকে পরে বদলানো যায়।
- নতুন SQL লাগবে না।

পরিবর্তিত: supabase-auth.js, script.js, style.css, index.html, sw.js (cache v3.05)
