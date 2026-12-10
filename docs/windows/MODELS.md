# Modelos do NIX Code

O catálogo inicial contém Qwen3 0.6B Q8, Qwen3 1.7B Q8 e Qwen3 4B Instruct Q4. A interface mostra os tamanhos de download. A origem, o commit e o SHA-256 são fixados no catálogo. Os pesos têm licença Apache-2.0 e ficam fora do instalador. O llama.cpp usa a licença MIT.

Os perfis baixa, média e alta associam modelos escolhidos pelo usuário. Com 8–12 GiB de RAM, comece pelos menores. Com 32 GiB, o diagnóstico recomenda experimentar outros tamanhos e medir o impacto no contexto e nas compilações. O fluxo mantém apenas um servidor de inferência gerenciado por janela. No NASA, o Qwen3 4B Instruct foi a melhor opção do catálogo para a tarefa de programação testada. Os modelos menores servem para experimentar conversa e tarefas simples.

Para usar a assinatura OpenCode Go como alternativa, configure o preset **OpenCode Go**, informe uma chave de API e escolha um ID de modelo oficial. A compatibilidade depende do plano, do endpoint, da região e das permissões da conta. A aprovação da tarefa informa quando o conteúdo pode ser enviado. [Documentação do OpenCode Go](https://opencode.ai/docs/console/go/)

A avaliação real de programação usa o mesmo bug de soma, o mesmo teste e o mesmo limite para os modelos. Consulte o [handoff](DEVELOPMENT_HANDOFF.md) para resultados observados.
