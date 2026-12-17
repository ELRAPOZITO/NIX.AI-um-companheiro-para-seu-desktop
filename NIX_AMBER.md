# NIX & Amber · Android 1.21.1-beta.1

Um único APK ARM64 para os dois assistentes, com a escolha no primeiro acesso. Para trocar, toque no nome do assistente no topo. A beta 1.21.1 atualiza a 1.21.0 no mesmo pacote, com a mesma assinatura de teste. Pode ficar instalada junto da versão 1.20.0 e começa com dados próprios.

- **NIX** conversa e abre pesquisas na web pelo navegador. A consulta só sai do app quando você pede a pesquisa.
- **Amber** organiza tarefas, compromissos, passos, água e minutos de atividade. O resumo usa os registros do dia. As anotações locais são reiniciadas na virada do dia. A agenda nativa é preservada. O contador de passos depende da permissão e do sensor do aparelho e funciona com o app em primeiro plano.
- **Aparência** mantém o fundo translúcido animado. Ajuste tema, brilho, tamanho do rosto e cor da luz separadamente para cada assistente. Toque no círculo acima dos ajustes para abrir a conta Google. Sem foto, aparece o ícone do perfil.
- **Inteligência** abre pelo botão Local ou Ultra no topo. O padrão é local, com importação de um modelo GGUF. A instalação contém os motores, sem os pesos dos modelos. A seleção automática tenta Hexagon v73 em aparelhos compatíveis com o perfil Snapdragon 8 Gen 2 e FastRPC. Em outros aparelhos ou quando o carregamento falha, usa CPU ARM64.
- **NVIDIA** é opcional. Selecione Nemotron 3 Ultra, cadastre sua chave pessoal no diálogo Android e confirme em Usar Ultra. A chave protegida pelo Android Keystore serve aos dois assistentes nesta instalação. Em Chave da NVIDIA, use Remover para apagar a chave e retornar ao modo local. Neste modo remoto, a NVIDIA recebe sua pergunta e até três trocas anteriores da mesma conversa no Ultra. Evite enviar dados sensíveis. Os resumos locais e as respostas GGUF ficam fora desse histórico.

O login Google usa Credential Manager no Android 14 ou superior com Google Play Services. As configurações detalhadas reutilizam os formulários nativos do Android e abrem pelo menu Conta e ajustes. Esta beta não inclui o SDK Google Home. A conversa da interface nova fica na memória durante a sessão.

## Navegação Android

O Android monta a superfície Duo como única tela inicial. O palco, o chat, as boas-vindas e o índice de configurações da interface anterior ficam fora da árvore Android. As páginas de conta, integrações, permissões e modelos compartilham os serviços e os controles de formulário com as outras plataformas. O botão Voltar recupera a aba de origem. A agenda de compromissos usa o armazenamento do aplicativo e a sincronização configurada. O microfone abre uma tela de ditado com revisão antes do envio.

A janela usa modo imersivo em todas as páginas. Deslize a partir de uma borda para acessar temporariamente as barras do sistema. O fundo preenche a janela e os botões respeitam o recorte físico e a navegação por gestos.

## Para editar no Antigravity

Abra o repositório na tag desta versão. A interface fica em `apps/nsh/duo/`. Edite `index.html`, `amber.js`, `aparencia.css` e `luz.css`. Os arquivos de licença das fontes e dos ícones acompanham os recursos. A ponte entre o Android e a interface está em `apps/nsh/native/android/com/superlooi/nsh/NixDuo.java` e `apps/nsh/App.tsx`. O motor local roda em `NixNora.java`.

Gere a prévia portátil com `node scripts/release/preview-duo.mjs`. O HTML demonstra a interface e os registros locais. As integrações de conta, chave, modelos e sensores exigem o APK.

Com o ambiente de desenvolvimento NSH Android configurado, use `bash scripts/release/build-edition.sh --edition auto`. O script usa Linux, NDK, Python 3 e readelf. Informe os diretórios ARM64 dos dois motores llama.cpp b13045 por `NIX_UNIVERSAL_RUNTIME_DIR` e `NIX_NPU_RUNTIME_DIR`. A união preserva o runtime de CPU e separa os nomes das bibliotecas do acelerador. Aponte `NIX_GOOGLE_SERVICES_JSON` para a configuração privada do projeto. Para um JSON anterior ao cadastro, `NIX_FIREBASE_REGISTRATION` pode apontar para um registro local com projectId, packageId e sha1 verificados no console. Isso complementa o diagnóstico local. A autenticação real depende do Google. Mantenha a assinatura e as credenciais fora do Git.
