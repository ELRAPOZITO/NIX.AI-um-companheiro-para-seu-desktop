# Guia Definitivo de Publicação na Microsoft Store (Custo R$ 0) — Nix Amber BETA (NIX LABS)

O pacote oficial da **Nix Amber BETA** já está compilado, validado sob o Package Family Name oficial **`NIXLABS.NixAmberBETA_cetxg9466d9ej`** e aprovado no **Windows App Certification Kit (`OVERALL_RESULT: PASS`)**.

---

## 1. Pacote definitivo para upload no Microsoft Partner Center
Selecione **EXATAMENTE** este arquivo (não assinado — a Microsoft Store assina gratuitamente no ato da publicação):

```text
C:\Projects\NIX-Amber\Microsoft-Store-Submission\packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix
```

> **Atenção:** **NÃO** faça upload de `Nix-Amber-BETA-1.0.0.0-x64-LocalTest.msix` (esse arquivo existe apenas para testes locais de sideload e WACK no NASA).

---

## 2. Publicar gratuitamente a Política de Privacidade + Código-Fonte GPL-3.0 no GitHub (R$ 0)

O repositório público GPL-3.0 **`https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop`** já existe na sua conta GitHub e já está configurado como remote `upstream-nix-ai` em `C:\Projects\NIX-Amber`.

Como a licença **GNU GPL-3.0** exige disponibilizar o código-fonte correspondente à versão publicada na Microsoft Store (e como a branch `main` não deve ser modificada automaticamente sem sua revisão), basta publicar a branch `feature/microsoft-store-edition` quando você estiver pronto:

```powershell
# 1. Autenticar no GitHub (caso ainda não esteja logado neste terminal)
gh auth login

# 2. Publicar a branch com o código-fonte GPL-3.0 correspondente + política de privacidade (sem alterar main)
git -C C:\Projects\NIX-Amber push upstream-nix-ai feature/microsoft-store-edition
```

Após esse `git push`, a **URL pública HTTPS** da Política de Privacidade (custo R$ 0) ficará imediatamente acessível em:
- PT-BR: `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/Microsoft-Store-Submission/PRIVACY-POLICY-pt-BR.md`
- EN-US: `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/Microsoft-Store-Submission/PRIVACY-POLICY-en-US.md`

*(Opcional — página web dedicada via GitHub Pages em `ELRAPOZITO/nix-ai-website`):* copie `Microsoft-Store-Submission/github-pages/privacy-policy.html` para o repositório público `nix-ai-website` e ative o **GitHub Pages** (gratuito) em Settings → Pages para obter `https://elrapozito.github.io/nix-ai-website/privacy-policy.html`.

---

## 3. Preenchimento no Microsoft Partner Center (Produto `NIXLABS.NixAmberBETA`)
1. **Preços e disponibilidade:** Gratuito (R$ 0); selecione os mercados desejados.
2. **Propriedades:**
   - Categoria: **Produtividade** ou **Ferramentas de desenvolvedor**.
   - Requisitos mínimos/recomendados: copie de `store-listing-pt-BR.md` / `store-listing-en-US.md`.
   - URL da Política de Privacidade: cole a URL pública HTTPS do Passo 2.
3. **Classificação etária (IARC):** responda o questionário gratuito no Partner Center.
4. **Pacotes:** faça upload de `packages\Nix-Amber-BETA-1.0.0.0-x64-StoreSubmission.msix` (Windows 10/11 Desktop x64).
5. **Listagens da Loja (pt-BR e en-US):**
   - Copie os textos de `store-listing-pt-BR.md` e `store-listing-en-US.md`.
   - Envie as 3 capturas reais em `screenshots/` (`01-nix-amber-home.png`, `02-nix-ai-mode.png`, `03-nix-amber-hardware-gguf.png`).
   - Envie os assets oficiais em `assets/` (`Store-Icon-300x300.png`, `Store-BoxArt-1080x1080.png`, `Store-Hero-1920x1080-PTBR.png`, `Store-Hero-1920x1080-EN.png`, `Store-Promo-2400x1200.png`).
6. **Opções de envio → Notas para certificação:** cole o bloco **Notes for Certification** de `store-listing-en-US.md`.
7. Revise e clique em **Enviar para a Loja** (*Submit to the Store*).

---

## 4. Limpeza opcional do certificado local de teste no NASA
Depois de encerrar testes locais no NASA, você pode remover o certificado autoassinado de teste local:

```powershell
# Executar como Administrador
Get-ChildItem Cert:\LocalMachine\TrustedPeople | Where-Object { $_.Subject -eq 'CN=132C3E66-A4A2-45E7-BEA8-200D4B1A2EE1' } | Remove-Item
Get-ChildItem Cert:\CurrentUser\My             | Where-Object { $_.Subject -eq 'CN=132C3E66-A4A2-45E7-BEA8-200D4B1A2EE1' } | Remove-Item
```
