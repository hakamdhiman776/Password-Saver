# Password Saver — Offline Chrome Extension

Apne passwords, company name, email/mobile aur notes ko Chrome ke **right side panel** me save karo.
Sab kuch **100% offline** hai — koi server, koi account, koi network request nahi.

| Light | Dark |
| --- | --- |
| ![Light preview](screenshots/preview-light.png) | ![Dark preview](screenshots/preview-dark.png) |

---

## Features

- **Company / App name, Email / Mobile, Password, Note** — charon fields save hote hain.
- **Right side panel** me khulta hai (browser page ke bagal me), toolbar icon ya `Alt + Shift + P` se.
- **Search** — company, email ya note me se kuch bhi type karo.
- **Clean home list** — home page par sirf company name dikhta hai; email, password, note sab click ke baad.
- **Card par click → detail view** — Email/Mobile block, password **show/hide** + **copy**, note, aur niche **Edit** button.
- **Add / Edit form** — company, email/mobile, password, note.
- **PIN lock (optional)** — PIN set karne par data **AES-256-GCM** se encrypt hota hai. PIN `PBKDF2` (150,000 iterations, SHA-256) se derive hota hai.
- **Auto-lock** — 1 / 5 / 15 / 30 minute inactivity ke baad vault lock.
- **Backup: JSON + PDF** — JSON se import/export, aur **Export PDF** se saaf formatted A4 PDF (Hindi/Unicode notes bhi render hote hain).
- **Claymorphism UI + theme toggle** — soft 3D "clay" cards, buttons aur inputs. Header ke sun/moon button se light ↔ dark, ya Settings → Appearance me System / Light / Dark. Choice save rehti hai.
- **Zero permissions beyond storage** — `storage` aur `sidePanel` bas. Kisi website ka data read nahi karta.

---

## Install kaise kare (2 minute)

1. Chrome kholo aur address bar me `chrome://extensions` likho.
2. Top-right me **Developer mode** ON karo.
3. **Load unpacked** button dabao.
4. Is folder ko select karo: `password saver`
   (jisme `manifest.json` hai).
5. Toolbar me purple lock icon aa jayega. Us par click karo — **right side panel** khul jayega.
   - Icon pin karna ho to puzzle-piece (Extensions) icon → Password Saver → **Pin**.
6. Shortcut bhi kaam karta hai: **`Alt + Shift + P`**.

> **Zaroori:** ye unpacked extension hai, Chrome Web Store par publish nahi hai. Folder ko delete/move mat karo, warna extension load nahi hoga.

---

## 70% / 30% split kaise kare

Chrome side panel ki width **extension change nahi kar sakta** (ye Chrome ka design hai — user hi width set karta hai).

1. Facebook (ya koi bhi site) normal tab me kholo.
2. Extension icon se side panel kholo (right side me khulega).
3. Side panel ke **left border ko drag** karke ~30% width par le aao — left me ~70% page, right me ~30% extension.
4. Chrome ye width yaad rakhta hai, agli baar wahi khulega.

Ye bilkul wesa hi dikhega jesa aap chahte ho: left me Facebook login, right me Password Saver.

---

## Use kaise kare

**Naya password save karna:**

1. **+ Add** dabao.
2. Company name (compulsory), email/mobile, password, note bharo.
3. **Save**.

**Home page:** har saved entry ka sirf **company name** dikhta hai (email, password, note sab hidden). Detail dekhne ke liye card par click karo.

**Detail / show / copy / edit:** card par click karo — detail view khulega:
- **Email / Mobile** block (copy icon ke saath)
- **Password** block — **eye** se show/hide, **copy** icon
- **Note** block
- Niche **Edit** button — usse editing form khulta hai (delete bhi wahin se).

![Detail view](screenshots/preview-detail.png)

**Delete:** card kholo → **Delete** → confirm.

**Backup:** Settings (gear icon) → **Export JSON** (backup/import ke liye), **Export PDF** (padhne/print ke liye A4 PDF), ya **Import JSON** → file select → confirm (current list replace ho jayegi). JSON aur PDF dono me passwords plain text hote hain — safe jagah rakho.

**Theme:** header ke **moon/sun button** se light ↔ dark switch karo. Locked screen par bhi top-right me theme button hai. Settings → **Appearance** me **System / Light / Dark** choose kar sakte ho — choice save rehti hai.

---

## PIN lock (recommended)

Settings → **Security** → **Set PIN**:

- Kam se kam 4 characters.
- PIN set karte hi data encrypted ho jata hai (storage me sirf ciphertext rehta hai).
- Panel band karke dobara kholne par, ya auto-lock ke baad, PIN maangega.
- **PIN bhool gaye to data recover nahi hoga.** Koi reset option nahi hai — isliye PIN kahin safe note kar lo aur backup rakho. (Extension remove/reinstall karne par hi naya vault banega, purana data delete ho jayega.)

**Turn off** karne par data wapas plain text storage me chala jayega (phir bhi sirf aapke Chrome profile me).

---

## Data kahan store hota hai?

- `chrome.storage.local` me — yaani aapke Chrome profile ke andar, isi computer par.
- Chrome sync **nahi** hota, kisi server par **nahi** jata.
- Extension uninstall karne par Chrome ye data delete kar deta hai — isliye **Export JSON backup** use karte raho.
- PIN on hone par data encrypted hota hai; PIN off hone par plain text hota hai. Agar aapko strong security chahiye to PIN on rakho aur computer ka login password bhi rakho.

**Privacy:** extension koi network request nahi karti, koi analytics nahi, koi remote code nahi. Saare icons/CSS/JS local files hain.

---

## Files

```
password saver/
├─ manifest.json        # Manifest V3 + side panel config
├─ background.js        # toolbar click / shortcut se panel kholna
├─ sidepanel.html       # UI
├─ sidepanel.css        # claymorphism light + dark theme
├─ theme-init.js        # theme pre-paint (no flash)
├─ pdf-export.js        # offline PDF generator (canvas → PDF)
├─ sidepanel.js         # storage, crypto, UI logic
├─ icons/               # 16/32/48/128 px icons
├─ screenshots/         # previews
└─ README.md
```

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| Toolbar me icon nahi dikh raha | Extensions (puzzle) icon → Password Saver → Pin |
| Click karne par panel nahi khulta | `chrome://extensions` me extension enabled hai? Chrome 116+ chahiye. Ek baar extension reload karo. |
| Shortcut kaam nahi kar raha | `chrome://extensions/shortcuts` me `Alt+Shift+P` check/change karo |
| "Manifest file is missing or unreadable" | Galat folder select hua hai — wahi folder chuno jisme `manifest.json` hai |
| PIN bhool gaya | Data recover nahi ho sakta (reset option nahi hai). Extension remove karke reinstall karo — naya empty vault banega. |
| Data gayab lag raha hai | Alag Chrome profile/window me ho sakta hai; data profile-specific hai. Backup import karo. |
| Extension delete kar diya | Data bhi delete ho gaya. Backup file se import karo. |

---

## Note

Ye ek personal, offline password notebook hai — autofill ya browser login integration nahi karta (jaan-boojh kar, taaki koi extra permission na maange). Bank ya bahut important accounts ke liye ek dedicated password manager (Bitwarden, 1Password, etc.) zyada behtar hai; lekin daily use ke liye ye lightweight aur private hai.

**Version:** 1.0.0 · **Requires:** Chrome 116+ (side panel API)
