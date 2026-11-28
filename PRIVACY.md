# Privacy policy / سياسة الخصوصية

**Scope:** Top-or-Bottom — local Chromium extension. Draft for owner approval before public release.

The extension stores UI preferences and the origins explicitly enabled by the user in `chrome.storage.local`. `activeTab` and `scripting` support the current page; optional HTTP/HTTPS host access is requested on opt-in. Scroll dimensions and positions are processed in the page, not its text, form entries or cookies. Disabling or revoking access removes the matching site preference and registration. Host patterns may cover multiple ports, so the content script also checks exact origin.

No accounts, advertising, telemetry, remote analytics, or application network uploads. The extension does not sell or share stored data. Removing the extension clears its local extension storage subject to browser behavior. Browser/OS notification settings and browser-managed permissions remain under user control.

Questions or corrections: open an issue in the project repository after publication. Avoid posting private settings or browsing data.

---

تعمل الإضافة محليًا؛ لا تتطلب حسابًا ولا ترسل البيانات إلى خادم للمشروع. تُستخدم الصلاحيات لتشغيل الوظائف الموضحة أعلاه فقط. يمكن حذف بيانات الإضافة بإزالتها، ويمكن إلغاء صلاحيات المواقع من إعدادات المتصفح. هذه مسودة للمراجعة قبل النشر العام.
