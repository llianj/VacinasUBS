# Rede de Frio — Gestão de vacinas das UBSs de Santarém

Plataforma web para controlar o estoque e a distribuição de vacinas e imunobiológicos entre as
Unidades Básicas de Saúde (UBS) de Santarém-PA. Projeto do **PET-Saúde: Informação e Saúde Digital**
(IESPES / UEPA – Campus XII).

> Ferramenta de apoio à gestão. **Não substitui** os sistemas oficiais (SI-PNI, e-SUS APS) e seus dados
> não têm valor de registro oficial (RN015). O sistema **não** guarda dados de pacientes (RN014).

Documentos de origem: *Documento de Visão de Projeto* (v1.1) e *Levantamento de Requisitos* (v1.0).
Este README descreve o que **está implementado hoje** e o que falta.

## Para quem vai continuar o projeto

Leia nesta ordem:

1. Este README (visão geral, decisões e estado do projeto).
2. [docs/INSTALACAO.md](docs/INSTALACAO.md) — colocar o sistema para rodar do zero.
3. [docs/MODELO-DE-DADOS.md](docs/MODELO-DE-DADOS.md) — coleções do Firestore e como as operações funcionam.
4. [docs/SEGURANCA.md](docs/SEGURANCA.md) — regras de acesso (Firebase Security Rules) e limitações.
5. [docs/TESTES.md](docs/TESTES.md) — roteiro de testes manuais.

## Tecnologias

React 19 + TypeScript + Vite · Firebase Authentication · Firebase Firestore · React Router ·
lucide-react (ícones) · Vercel (hospedagem) · Git/GitHub.
Planos gratuitos: Firebase **Spark** e Vercel **Hobby** (prova de conceito, RNF012).

## Estrutura do código

```
src/
  components/    Layout.tsx (menu lateral + topo, menu muda conforme o perfil)
  contexts/      AuthContext.tsx (usuário logado e seu perfil)
  routes/        ProtectedRoute.tsx (bloqueia telas por login e por perfil)
  pages/         uma tela por arquivo (+ um .css por tela, quando precisa)
  services/      ÚNICA camada que fala com o Firestore (RNF014)
  utils/         regras de cálculo sem Firebase: estoque.ts (validade, alertas), movimentacao.ts (rótulos)
  types/         index.ts — modelos TypeScript das coleções
scripts/         seed-ubs.mjs + ubs-seed.json (carga única das 73 UBSs)
firestore.rules  regras de segurança (publicar no console do Firebase)
vercel.json      faz as rotas do React funcionarem ao recarregar a página
```

**Regra do projeto:** as páginas não importam `firebase/firestore`; só os `services` fazem isso.
Assim, trocar de banco no futuro significa reescrever apenas `services/`.
(Exceção conhecida: `AuthContext.tsx` usa `onAuthStateChanged` do Firebase Auth diretamente.)

## Perfis e o que cada um faz

| Perfil | Telas |
|---|---|
| **Profissional da UBS** | Dashboard e Estoque da sua UBS · Entrada de lote · Baixa de doses · Ajuste de estoque · Transferências (pedir, enviar, receber) · Histórico · consulta de UBSs e Vacinas |
| **Gestor** | Dashboard e Estoque de todas as UBSs (consolidado ou por UBS) · Ajuste de estoque · Transferências (acompanha todas) · Histórico geral · Vacinas (cadastro e edição) |
| **Administrador** | Usuários (criar, editar, desativar, redefinir senha) · Vacinas · acompanha Dashboard, Estoque, Transferências e Histórico. Não registra movimentações de estoque. |
| **Usuário público** | Fase 2 (mapa) — ainda não implementado |

## Decisões de projeto (diferenças em relação aos documentos)

| Tema | Decisão | Onde atualizar nos documentos |
|---|---|---|
| Transferências (RF013, RN007) | **Direta entre UBSs, sem autorização do gestor.** Fluxo: solicitada → enviada → recebida (também recusada e cancelada). O gestor apenas acompanha. | RF013, RN007 |
| Oferta de doses (RF012) | A UBS com sobra pode **enviar sem pedido prévio**; o destino confirma o recebimento. | RF012 |
| Cadastro de UBSs (RF004) | As 73 UBSs entram por **carga inicial** (`scripts/seed-ubs.mjs`). A tela de UBSs é **somente consulta** (os usuários são enfermeiros). Correções vão pelo console do Firebase. | RF004 |
| Linguagem (RNF002) | **TypeScript** | RNF002 (o `[confirmar]` está resolvido) |
| Remoção x inativação | Vacinas e usuários são **inativados**, nunca excluídos (RN010). | Escopo da Visão fala em "remoção (CRUD)" |
| Lotes nas transferências | O envio usa automaticamente os lotes **que vencem primeiro** (FEFO), nunca lote vencido. O lote chega ao destino com o mesmo número, fabricante e validade. | RN006 |
| Prazo do alerta de vencimento (RN012) | **30 dias**, fixo no código (`DIAS_ALERTA_VENCIMENTO` em `src/utils/estoque.ts`). Ainda precisa ser confirmado com a coordenação. | RN012 |

## Estado dos requisitos

**Legenda:** ✅ pronto · 🟡 parcial · ⬜ não feito

### Fase 1 — gestão interna

| Código | Requisito | Estado | Observação |
|---|---|---|---|
| RF001 | Login com e-mail e senha | ✅ | |
| RF002 | Acesso por perfil | ✅ | Telas (`ProtectedRoute`) e dados (Security Rules) |
| RF003 | Gerenciar usuários | ✅ | Tela de Usuários (admin) |
| RF004 | Gerenciar UBSs | 🟡 | Carga inicial + consulta; sem tela de cadastro/edição (decisão acima) |
| RF005 | Catálogo de vacinas | ✅ | Admin e gestor; profissional só consulta |
| RF006 | Entrada de lote | ✅ | Soma no lote existente se o número já existe na UBS |
| RF007 | Baixa por utilização | ✅ | |
| RF008 | Motivo da baixa | ✅ | Observação opcional |
| RF009 | Ajuste justificado | ✅ | Não altera o histórico; cria um registro de ajuste |
| RF010 | Estoque da UBS | ✅ | |
| RF011 | Estoque consolidado | 🟡 | Tela Estoque → "Todas as UBSs" mostra por vacina e lote; falta comparativo entre UBSs |
| RF012 | Solicitar/ofertar transferência | ✅ | |
| RF013 | Autorizar transferência | ➖ | Substituído: transferência direta |
| RF014 | Enviar e receber | ✅ | |
| RF015 | Consultar transferências | ✅ | |
| RF016 | Alerta de estoque baixo | 🟡 | Só no Dashboard; sem página própria |
| RF017 | Alerta de vencimento | 🟡 | Só no Dashboard |
| RF018 | Configurar mínimo e prazo | 🟡 | Mínimo é por vacina (cadastro da vacina); **falta** mínimo por UBS e prazo configurável |
| RF019 | Histórico | ✅ | Últimos 500 registros |
| RF020 | Pesquisa e filtros | 🟡 | Histórico (tipo, vacina, UBS, período) e Estoque (UBS, vacina). Faltam filtros por lote |
| RF021 | Relatórios e CSV | ⬜ | |

### Fase 2 — consulta pública

| Código | Estado | Observação |
|---|---|---|
| RF022–RF025 | ⬜ | Mapa com Leaflet/OpenStreetMap. As coordenadas já estão no Firestore (ver "Pendências") |

### Regras de negócio

RN001 ✅ · RN002 ✅ · RN003 ✅ · RN004 ✅ · RN005 ✅ · RN006 ✅ · RN007 ✅ (fluxo alterado) · RN008 ✅ ·
RN009 ✅ · RN010 ✅ · RN011 🟡 (por vacina, não por UBS) · RN012 🟡 (fixo em 30 dias) · RN013 ✅ ·
RN014 ✅ · RN015 🟡 (**falta exibir um aviso na interface**) · RN016–RN017 ⬜ (Fase 2) · RN018 ✅.

## Pendências e próximos passos

1. **Página de Alertas** (hoje o item do menu abre "Em construção") + configuração do estoque mínimo por UBS e do prazo de vencimento, guardados em `config/alertas` (a coleção já tem regras, mas não é usada).
2. **Relatórios e exportação CSV** (RF021): perdas por vencimento, consumo por período.
3. **Aviso RN015** na interface ("ferramenta de apoio, sem valor de registro oficial").
4. **Fase 2 (mapa público).** Sugestão: criar um documento resumo por UBS, p. ex. `disponibilidadePublica/{ubsId}` (vacinas disponíveis e data da última atualização), atualizado a cada movimentação. Assim o público lê só esse resumo e nunca as coleções internas. Isso também permitiria ao enfermeiro ver quais UBSs têm determinada vacina na hora de pedir uma transferência.
5. **Dados das UBSs a revisar** (origem: planilha + KML):
   - 11 UBSs têm `revisarCoordenada: true` em `scripts/ubs-seed.json` (coordenada ausente ou divergente entre as duas fontes). Conferir no mapa antes da Fase 2.
   - O CNES `7218265` aparece em duas UBSs (Ajamuri e Enf.ª Patrícia Coelho); o segundo registro ficou com id `7218265-2`. Confirmar o CNES correto.
   - "UBS da Conquista" aparece duas vezes, com CNES diferentes: possível duplicidade.
   - O **horário de funcionamento** de todas as UBSs está vazio (nenhuma fonte tinha). Necessário para o mapa.
6. **Catálogo de vacinas:** pedir à SEMSA/coordenação a lista oficial (nome, apresentação, estoque mínimo) e cadastrar (ou criar um script de carga como o das UBSs).
7. **Validar com a coordenação:** prazo do alerta de vencimento (30 dias?) e se o mapa mostrará quantidade ou só "disponível/indisponível" (RN017; recomendação: só disponível/indisponível).
8. **Correções nos documentos de origem:** "LianPath" (Visão, item 6) e "ExistTrace" (Requisitos, item 6) são nomes de outros projetos; atualizar RF013/RN007 e RNF002 conforme a tabela de decisões.

## Limitações conhecidas

- Exige internet; sem modo offline (RNF006, RN018).
- Não há backend próprio: toda a segurança depende das **Security Rules** (ver [docs/SEGURANCA.md](docs/SEGURANCA.md)).
- Após "Em trânsito", uma transferência não pode ser cancelada nem devolvida. Se chegar quantidade menor, o destino confirma o recebimento e depois faz um **ajuste** para menos com justificativa.
- Desativar um usuário bloqueia o acesso aos dados, mas a conta continua no Firebase Authentication (remover só pelo console).
- Limites do plano Spark do Firebase: 50 mil leituras e 20 mil gravações por dia. Algumas telas leem todos os lotes de uma UBS a cada abertura; se o uso crescer, vale criar documentos de resumo para economizar leituras.

## Comandos

```powershell
npm install        # instalar dependências
npm run dev        # servidor de desenvolvimento
npm run build      # build de produção (também verifica os tipos)
npm run lint       # análise de código
```
