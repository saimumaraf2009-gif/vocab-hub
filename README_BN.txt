VOCABHUB v3.06.1 — UPLOAD REQUIRED

এই ফোল্ডারের ৪টি ফাইল live hosting-এর project root-এ (যেখানে মূল index.html আছে) upload করে একই নামের পুরোনো ফাইল replace করুন:

1) index.html
2) style.css
3) script.js
4) sw.js

অন্য কোনো image/font/database asset আলাদাভাবে upload করতে হবে না। ZIP-এর পূর্ণ project folder-ও updated আছে।

Upload শেষ হলে browser-এ Ctrl+Shift+R দিয়ে hard refresh করুন। PWA install করা থাকলে service worker update সম্পন্ন হওয়ার পর প্রয়োজনে আরেকবার reload করুন।

সতর্কতা: UPLOAD_REQUIRED-এর ফাইলগুলো live site-এর `vocab-hub-main/` ফোল্ডারে সরাসরি বসাবেন; UPLOAD_REQUIRED নামে subfolder তৈরি করে live site-এ রাখবেন না।
