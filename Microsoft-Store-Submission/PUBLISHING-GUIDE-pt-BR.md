# Guia Definitivo de Publicação na Microsoft Store (Custo R$ 0) — Nix Amber BETA (NIX LABS)

Todos os pré-requisitos técnicos, legais (GNU GPL-3.0), de certificação local (WACK **`OVERALL_RESULT: PASS`**) e de hospedagem gratuita (**GitHub Pages HTTPS público**) já estão concluídos e verificados sem autenticação.

---

## 1. Pacote MSIX Definitivo para Upload no Microsoft Partner Center
Selecione **EXATAMENTE** este arquivo (não assinado — a Microsoft Store assina gratuitamente no ato da publicação):

```text
C:\Projects\NIX-Amber\Microsoft-Store-Submission\packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix
```

- **Tamanho:** `316,44 MB` (`331.811.217 bytes`)
- **SHA-256:** `fdc6ada8548624b636ad2927fa6f83d4f4f2cb6c94b1f18ef289510c187fd06c`
- **Identidade validada:** `NIXLABS.NixAmberBETA` · `CN=132C3E66-A4A2-45E7-BEA8-200D4B1A2EE1` · `NIX LABS` · `Nix Amber BETA` · PFN `NIXLABS.NixAmberBETA_cetxg9466d9ej`

> **Atenção:** **NÃO** faça upload de `Nix-Amber-BETA-1.0.0.0-x64-LocalTest.msix` (usado apenas para sideload local e WACK no NASA).

---

## 2. URLs Públicas Oficiais Já Ativas (Custo R$ 0 — Verificadas HTTP 200 sem Login)
- **Política de Privacidade (bilíngue PT-BR / EN-US — GitHub Pages):**  
  `https://elrapozito.github.io/nix-ai-website/privacy-policy.html`
- **Código-Fonte Correspondente (GNU GPL-3.0 — branch dedicada sem alterar `main`):**  
  `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition`
- **Licença GPL-3.0 pública:**  
  `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/LICENSE`
- **Página de Suporte (Issues):**  
  `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues`

---

## 3. Preenchimento no Microsoft Partner Center (`NIXLABS.NixAmberBETA`)
1. **Preços e disponibilidade:** Gratuito (R$ 0); selecione os mercados desejados.
2. **Propriedades:**
   - Categoria: **Produtividade** ou **Ferramentas de desenvolvedor**.
   - Requisitos mínimos/recomendados: copie de `store-listing-pt-BR.md` / `store-listing-en-US.md`.
   - **URL da Política de Privacidade:** `https://elrapozito.github.io/nix-ai-website/privacy-policy.html`
   - **URL de Suporte / Site:** `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues`
3. **Classificação etária (IARC):** responda o questionário gratuito no Partner Center.
4. **Pacotes:** faça upload de `packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix` (Windows 10/11 Desktop x64).
5. **Listagens da Loja (`pt-BR` e `en-US`):**
   - Copie os textos de `store-listing-pt-BR.md` e `store-listing-en-US.md`.
   - Envie as 3 capturas reais em `screenshots/` (`01-nix-amber-home.png`, `02-nix-ai-mode.png`, `03-nix-amber-hardware-gguf.png`).
   - Envie os assets oficiais em `assets/` (`Store-Icon-300x300.png`, `Store-BoxArt-1080x1080.png`, `Store-Hero-1920x1080-PTBR.png`, `Store-Hero-1920x1080-EN.png`, `Store-Promo-2400x1200.png`).
6. **Opções de envio → Notas para certificação:** cole o bloco **Notes for Certification** de `store-listing-en-US.md` (justificando `runFullTrust`, `llama.cpp` pré-empacotado, PowerShell e WSL sob aprovação explícita).
7. Revise tudo e clique em **Enviar para a Loja** (*Submit to the Store*) quando autorizar.
