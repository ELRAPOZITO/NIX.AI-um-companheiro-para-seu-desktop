# Guia de Instalação — NIX.AI (NPU & Universal)

Este guia ajuda você a identificar qual edição do **NIX.AI** baixar, instalar o APK com segurança e configurar seus modelos locais.

---

## Qual versão do NIX.AI devo baixar?

O NIX.AI possui **duas edições independentes** para Android ARM64:

### NIX.AI NPU (`com.nixdesk.app.nora`)

Indicada para dispositivos com aceleradores neurais compatíveis com o backend Qualcomm Hexagon HTP v73 implementado pelo NIX (referência validada: Samsung Galaxy S23 Ultra com Snapdragon 8 Gen 2).

### NIX.AI Universal (`com.nixdesk.app.nora.universal`)

Indicada para dispositivos sem NPU compatível (Samsung Exynos, MediaTek, Google Tensor, outros Snapdragon não validados para HTP v73) ou para usuários que desejam executar modelos em CPU ARM64 otimizada sem depender de bibliotecas Qualcomm.

> **Coexistência:** como possuem identificadores de pacote diferentes, você pode instalar **as duas edições no mesmo aparelho** para comparar desempenho. Cada edição mantém seu próprio armazenamento isolado, histórico, memórias e permissões do Android — nenhum dado privado é compartilhado entre elas.

---

## Passo 1 — Descubra o processador do seu celular

1. Abra **Configurações → Sobre o telefone**.
2. Identifique o **modelo exato** do aparelho (por exemplo, `SM-S918B`).
3. Consulte as especificações oficiais do fabricante.
4. Se o sistema não mostrar o nome do chip, utilize aplicativos gratuitos como **CPU-Z** ou **AIDA64** e localize o campo referente a **SoC**, **Chipset** ou **Processador** (e confirme que a arquitetura é **ARM64 / aarch64**).

---

## Passo 2 — Consulte a tabela de compatibilidade

Verifique a lista atualizada em [COMPATIBILITY.md](./COMPATIBILITY.md):

- **Não considere todos os dispositivos Snapdragon automaticamente compatíveis.** A compatibilidade depende da versão exata do acelerador neural Hexagon, dos drivers FastRPC e do backend empacotado.
- Processadores **Exynos**, **MediaTek** e **Google Tensor** também possuem aceleradores de IA próprios, mas isso **não** significa que sejam compatíveis com o backend Qualcomm Hexagon do NIX.

---

## Passo 3 — Escolha a edição

- Se o seu dispositivo possuir **compatibilidade confirmada** com o backend NPU → baixe **NIX.AI NPU** (`NIX-AI-1.19.0-NPU-arm64.apk`).
- Se o seu dispositivo **não** possuir compatibilidade confirmada (ou em caso de dúvida) → baixe **NIX.AI Universal** (`NIX-AI-1.19.0-Universal-arm64.apk`), desde que atenda aos requisitos mínimos (Android 8.0+, ARM64, 4 GB+ de RAM física).

---

## Passo 4 — Instale o APK com segurança

1. Acesse **exclusivamente** a página oficial de Releases do repositório:
   `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases`
2. Escolha a versão desejada e baixe o APK correspondente (`NPU` ou `Universal`).
3. *(Opcional, recomendado)* Confira o hash **SHA-256** do arquivo baixado com o arquivo `SHA256SUMS.txt` da release.
4. Toque no APK baixado para iniciar a instalação.
5. Caso o Android solicite, autorize **temporariamente** a instalação de aplicativos desconhecidos para o navegador/gerenciador de arquivos utilizado.
6. Conclua a instalação do NIX.AI.
7. **Recomendação de segurança:** após instalar, volte às configurações do Android e **desative novamente** a permissão de instalar aplicativos por fontes externas. **Nunca desative o Google Play Protect.**
8. Abra o NIX.AI e aguarde a verificação automática de compatibilidade de hardware.
9. Siga o **Assistente Inicial** para escolher o modelo de IA recomendado para a RAM física do seu aparelho e configurar as permissões desejadas.

---

## Passo 5 — Baixar modelos GGUF e pacotes de audição, voz e visão (diretamente no celular)

Os modelos de linguagem (`.gguf`) e pacotes de áudio/voz **não vêm embutidos nos APKs** para respeitar licenças de terceiros e manter o download enxuto — **e você não precisa de computador, cabo USB ou ADB para baixá-los**:

1. No **Assistente Inicial** (Etapas 4, 5 e 6) — ou a qualquer momento em **Configurações → Inteligência Artificial → Downloads Offline**:
2. Toque em **Baixar** ao lado do modelo recomendado para a RAM física do seu celular (acompanhe o progresso em MB e `%`, podendo cancelar a qualquer instante).
3. *(Opcional)* Toque em **Baixar** nos pacotes de audição (**Silero VAD v5**, **Whisper Base INT8 PT-BR**, **Sherpa KWS**), voz offline (**Piper Faber**, **Piper Cadu**, **Kokoro INT8**) e visão (**Projetor mmproj Gemma 4 E4B**).
4. O próprio aplicativo baixa com segurança, valida o cabeçalho/SHA-256, extrai automaticamente no diretório oficial do app e libera o recurso na hora — sem precisar reiniciar.

*(Avançado — se desejar copiar manualmente via arquivo local: `Android/data/com.nixdesk.app.nora/files/models/` para NPU ou `Android/data/com.nixdesk.app.nora.universal/files/models/` para Universal.)*

### Modelos suportados e requisitos de RAM física (excluindo RAM Plus)

| Modelo | Tamanho | RAM física mínima | Espaço livre necessário | Licença |
| --- | --- | --- | --- | --- |
| `Qwen3-0.6B-Q8_0.gguf` | ~610 MB | 4 GB | 1,0 GB | Apache-2.0 |
| `Qwen3-4B-Instruct-2507-Q4_0.gguf` | ~2,2 GB | 8 GB | 3,2 GB | Apache-2.0 |
| `gemma-4-E4B-it-Q4_0.gguf` | ~4,3 GB | 12 GB | 5,8 GB | Gemma Terms of Use |
| `Qwen3-8B-Q4_0.gguf` | ~4,5 GB | 12 GB | 6,0 GB | Apache-2.0 |

### Componentes multimodais opcionais (funcionam em ambas as edições, sem exigir NPU)

- **Audição (`models/hearing/`):** Whisper Base INT8 (`whisper-int8/`), Silero VAD v5 (`silero_vad.onnx`), Sherpa ONNX KWS (`kws/`).
- **Voz (`models/voice/`):** Piper Faber (`vits-piper-pt_BR-faber-medium/`), Piper Cadu (`vits-piper-pt_BR-cadu-medium/`), Kokoro INT8 (`kokoro-int8-multi-lang-v1_0/`).
- **Visão (`models/`):** `mmproj-gemma-4-E4B-it-Q8_0.gguf` (para uso com Gemma 4 E4B).

Você pode verificar a integridade e o reconhecimento de todos os componentes em **Configurações → Avançado → Diagnóstico** ou em **Configurações → Sobre**.

---

## Passo 6 — Conectar sua conta Google (opcional)

O NIX.AI funciona **100% offline sem conta Google**. Caso deseje conectar sua conta (Android 14+ com Google Play Services):

1. Abra **Configurações → Conta**.
2. Toque em **Entrar com o Google** (ou em **Continuar sem conta** para manter o modo totalmente local).
3. Selecione sua conta Google no seletor oficial do Android (*Credential Manager*).
4. Após confirmar, seu nome, e-mail e foto de perfil aparecerão com o estado **Conectado com Google**.
5. A qualquer momento você pode **Trocar de conta** ou **Sair da conta** — seus modelos locais, conversas, memórias e configurações permanecem preservados no aparelho.
6. Em caso de erro (sem internet, Play Services ausente, sessão expirada ou configuração OAuth), toque em **Diagnóstico de autenticação** na própria tela de Conta para ver o motivo técnico sem expor credenciais.

> **Importante:** o login Google solicita apenas identificação básica (`openid`, `email`, `profile`), **não** ativa sincronização automática em nuvem e **não** concede acesso gratuito à API do Gemini.

---

## Atualização para usuários existentes (`1.18.23` → `1.19.0`)

Se você já possui o `NIX.AI NPU` (`com.nixdesk.app.nora`) ou `NIX.AI Universal` (`com.nixdesk.app.nora.universal`) instalado com o certificado oficial de produção (`CN=NIX.AI Official Release`), basta instalar o APK `1.19.0` diretamente por cima **sem desinstalar** (ou via `adb install -r`). Todos os seus modelos GGUF, pacotes de audição/voz/visão, memórias, histórico, conta Google e configurações permanecem intactos, e o assistente inicial não é reexibido.
