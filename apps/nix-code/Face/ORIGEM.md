# Origem do rosto do NIX

Os arquivos de `android/` foram reaproveitados de `apps/nsh` na revisão `44ba10834149dbfa465e870ad017d32bfd5c1125`, branch `nix/1.20.0-cool-charm-v2`. Preserve a atribuição do NIX e Super-LOOI e a licença GPL-3.0 no repositório.

O build remove as anotações TypeScript e recorta apenas a montagem Canvas específica do NSH. `drawOrganicFaceFrame` e as funções Bezier, molas, controlador de sono, geometria e catálogo contextual continuam no código original. O adaptador Windows traduz eventos do agente para o motor e acrescenta o gradiente verde à interpolação. O host WebView2 aceita só os arquivos locais desta superfície e desabilita navegação externa.

Para atualizar o espelho, fixe a nova revisão e compare os arquivos listados antes de trazer mudanças do Android.
