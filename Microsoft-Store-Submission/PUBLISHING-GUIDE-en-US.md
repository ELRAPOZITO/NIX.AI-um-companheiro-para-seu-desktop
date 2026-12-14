# Official Microsoft Store Publishing Guide ($0 Cost) — Nix Amber BETA (NIX LABS)

The official **Nix Amber BETA** package is built, validated under the official Package Family Name **`NIXLABS.NixAmberBETA_cetxg9466d9ej`**, and certified locally with **Windows App Certification Kit (`OVERALL_RESULT: PASS`)**.

---

## 1. Official MSIX Package to Upload in Partner Center
Select **this exact unsigned file** (Microsoft Store signs free submissions automatically):

```text
C:\Projects\NIX-Amber\Microsoft-Store-Submission\packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix
```

> **Important:** Do **NOT** upload `Nix-Amber-BETA-1.0.0.0-x64-LocalTest.msix` (for local sideloading and WACK testing on NASA only).

---

## 2. Publish Free Privacy Policy + GPL-3.0 Corresponding Source Code on GitHub ($0)
Your public GPL-3.0 repository **`https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop`** is already configured as remote `upstream-nix-ai`. When ready to publish (without touching `main`):

```powershell
gh auth login
git -C C:\Projects\NIX-Amber push upstream-nix-ai feature/microsoft-store-edition
```

Public HTTPS Privacy Policy URLs immediately available after push:
- EN-US: `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/Microsoft-Store-Submission/PRIVACY-POLICY-en-US.md`
- PT-BR: `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/Microsoft-Store-Submission/PRIVACY-POLICY-pt-BR.md`

*(Optional static HTML page ready for free GitHub Pages in `ELRAPOZITO/nix-ai-website`: `github-pages/privacy-policy.html`.)*

---

## 3. Partner Center Submission Checklist (`NIXLABS.NixAmberBETA`)
1. **Pricing and availability:** Free ($0).
2. **Properties:** Category *Productivity* or *Developer tools*; minimum/recommended specs from `store-listing-en-US.md`; Privacy Policy HTTPS URL from Step 2.
3. **Age ratings:** Complete the free IARC questionnaire.
4. **Packages:** Upload `packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix` (Windows 10/11 Desktop x64).
5. **Store listings (en-US & pt-BR):** Copy texts from `store-listing-en-US.md` / `store-listing-pt-BR.md`, upload real screenshots from `screenshots/`, and official icons/banners from `assets/`.
6. **Submission options → Notes for certification:** Paste the `Notes for Certification` section from `store-listing-en-US.md`.
7. Review and click **Submit to the Store**.
