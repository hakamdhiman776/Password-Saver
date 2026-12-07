# Password Saver — Offline Chrome Extension

Save your passwords, company names, emails/mobiles and notes in Chrome's **right side panel**.
Everything is **100% offline** — no server, no account, no network requests.

| Light | Dark |
| --- | --- |
| ![Light preview](screenshots/preview-light.png) | ![Dark preview](screenshots/preview-dark.png) |

---

## Features

- **Company / App name, Email / Mobile, Password, Note** — all four fields are saved.
- **Right side panel** — opens next to the page you are browsing, from the toolbar icon or `Alt + Shift + P`.
- **Search** — type anything from the company, email or note.
- **Clean home list** — only the company name is shown; email, password and note stay hidden until you click.
- **Click a card → detail view** — Email/Mobile block, password **show/hide** + **copy**, note, and an **Edit** button at the bottom.
- **Add / Edit form** — company, email/mobile, password and note.
- **PIN lock (optional)** — setting a PIN encrypts the data with **AES-256-GCM**. The key is derived with `PBKDF2` (150,000 iterations, SHA-256).
- **Auto-lock** — lock the vault after 1 / 5 / 15 / 30 minutes of inactivity.
- **Backup: JSON + PDF** — import/export JSON, or use **Export PDF** for a clean A4 PDF (Unicode notes included).
- **8 interface styles** — Classic (clay), Mono, Material 3, Liquid Glass, Gradient, Minimal, Enterprise Dashboard and Memphis. Every style has a **light and a dark** version.
- **Custom icon set** — neon app logo, plus hand-picked lock, settings and theme icons.
- **Zero permissions beyond storage** — only `storage` and `sidePanel`. No website data is ever read.

---

## How to install (2 minutes)

1. Open Chrome and type `chrome://extensions` in the address bar.
2. Turn **Developer mode** ON in the top-right corner.
3. Click **Load unpacked**.
4. Select this folder: `password-saver` (the one that contains `manifest.json`).
5. The neon Password Saver icon appears in the toolbar. Click it — the **right side panel** opens.
   - To pin the icon: puzzle-piece (Extensions) icon → Password Saver → **Pin**.
6. The shortcut also works: **`Alt + Shift + P`**.

> **Important:** this is an unpacked extension and is not published on the Chrome Web Store. Do not delete or move the folder, or Chrome will not be able to load it.

---

## How to get a 70% / 30% split

The Chrome side panel width **cannot be changed by the extension** (that is Chrome's design — the user sets the width).

1. Open Facebook (or any site) in a normal tab.
2. Open the side panel from the extension icon (it opens on the right).
3. **Drag the left border** of the side panel to about 30% width — roughly 70% page on the left and 30% extension on the right.
4. Chrome remembers this width and opens it the same way next time.

The result is exactly what you want: Facebook on the left, Password Saver on the right.

---

## How to use

**Saving a new password:**

1. Click **+ Add**.
2. Fill in the company name (required), email/mobile, password and note.
3. Click **Save**.

**Home page:** each saved entry shows only the **company name** (email, password and note stay hidden). Click a card to see the details.

**Detail / show / copy / edit:** click a card to open the detail view:
- **Email / Mobile** block (with a copy icon)
- **Password** block — **eye** to show/hide, **copy** icon
- **Note** block
- **Edit** button at the bottom — opens the editing form (delete is available there too).

![Detail view](screenshots/preview-detail.png)

**Delete:** open a card → **Delete** → confirm.

**Backup:** Settings (gear icon) → **Export JSON** (for backup/import), **Export PDF** (A4 PDF for reading/printing), or **Import JSON** → select a file → confirm (the current list is replaced). Both JSON and PDF contain passwords in plain text — keep them somewhere safe.

**Theme:** use the **moon / light-bulb button** in the home header to switch light ↔ dark. Choose an interface style in Settings → **Appearance**: Classic, Mono, Material 3, Liquid Glass, Gradient, Minimal, Enterprise Dashboard or Memphis. Both choices are saved.

**Settings:** pick an interface style, manage the PIN and auto-lock, and export or import backups.

![Settings — interface styles and security](screenshots/preview-settings.png)

---

## PIN lock (recommended)

Settings → **Security** → **Set PIN**:

- At least 4 characters.
- As soon as a PIN is set, the data is encrypted (only ciphertext is stored).
- After closing and reopening the panel, or after an auto-lock, the PIN is required.
- **If you forget the PIN, the data cannot be recovered.** There is no reset option — write the PIN down somewhere safe and keep a backup. (Removing/reinstalling the extension is the only way to create a new vault, and the old data is deleted.)

**Turning it off** moves the data back to plain-text storage (still only inside your Chrome profile).

---

## Where is the data stored?

- In `chrome.storage.local` — inside your Chrome profile, on this computer only.
- It is **not** synced by Chrome and **never** sent to a server.
- Uninstalling the extension makes Chrome delete this data — so keep using **Export JSON** backups.
- With PIN on, the data is encrypted; with PIN off, it is plain text. For stronger security, keep PIN on and also keep your computer login password enabled.

**Privacy:** the extension makes no network requests, has no analytics and no remote code. All icons/CSS/JS are local files.

---

## Files

```
password-saver/
├─ manifest.json        # Manifest V3 + side panel config
├─ background.js        # opens the panel from the toolbar button / shortcut
├─ sidepanel.html       # UI markup (icon sprite, sheets, dialogs)
├─ sidepanel.css        # 8 interface styles, each with light + dark
├─ theme-init.js        # applies theme + UI before paint (no flash)
├─ pdf-export.js        # offline PDF generator (canvas → PDF)
├─ sidepanel.js         # storage, crypto, UI logic
├─ icons/               # 16/32/48/128 px extension icons
├─ padlock.png          # lock button icon
├─ gear.png             # settings button icon
├─ night.png            # moon icon (light mode)
├─ light-bulb.png       # light-bulb icon (dark mode)
├─ Neon Password Saver Icon.png   # source artwork for the logo
├─ screenshots/         # previews
└─ README.md
```

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| The toolbar icon is missing | Extensions (puzzle) icon → Password Saver → Pin |
| Clicking the icon does not open the panel | Is the extension enabled in `chrome://extensions`? Chrome 116+ is required. Try reloading the extension. |
| The shortcut does not work | Check/change `Alt+Shift+P` in `chrome://extensions/shortcuts` |
| "Manifest file is missing or unreadable" | The wrong folder was selected — choose the folder that contains `manifest.json` |
| Forgot the PIN | The data cannot be recovered (there is no reset option). Remove and reinstall the extension — a new empty vault is created. |
| Data seems to be missing | You may be in a different Chrome profile/window; data is profile-specific. Import your backup. |
| The extension was deleted | The data was deleted too. Import your backup file. |

---

## Note

This is a personal, offline password notebook — it does not do autofill or browser login integration (intentionally, so it never asks for extra permissions). For bank or very important accounts, a dedicated password manager (Bitwarden, 1Password, etc.) is a better choice; for daily use this one is lightweight and private.

**Version:** 1.0.0 · **Requires:** Chrome 116+ (side panel API)
