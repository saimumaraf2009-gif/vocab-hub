# Update 3.04 — Profile পেজ গোছানো

- Hero কার্ড আর নিচের আলাদা "Personal details" কার্ড মিলিয়ে **একটাই প্রোফাইল কার্ড**।
- **Edit profile** বাটন নামের ঠিক পাশে, উপরে। চাপলে ফর্ম ওই কার্ডের ভেতরেই নামের নিচে খোলে (নিচে স্ক্রল করতে হয় না)। ফিল্ড বদলালে পেজ রিলোড হয় না, ফর্ম খোলা থাকে।
- ছবি বদলাতে অ্যাভাটারে ট্যাপ করলেই হয়; Remove photo এডিটরের ভেতরে।
- Level/XP একবারই দেখানো হয়। অ্যাকাউন্ট কার্ডের জায়গায় কার্ডের নিচে এক লাইনের ইমেইল + Sign out (guest-দের জন্য আগের sign-in ফর্ম থাকে)।
- বাদ: ৪+২ ট্যাগ/স্ট্যাট (sessions, study time), Activity (৭ দিন), Today's target, Learning focus, Preferences বাটন, Profile % complete — এগুলো Analytics/Dashboard/Settings-এ আছে।
- থাকল: ৪টি স্ট্যাট (streak, words explored, mastered, accuracy), Achievements ও Recent learning।

পরিবর্তিত: script.js, style.css, supabase-auth.js, index.html, sw.js (cache v3.04)
