# ComicChooser

Aplicativo desktop Windows para descoberta, catalogação e recomendação de quadrinhos.

Fonte de dados: [Grand Comics Database (GCD)](https://www.comics.org/) via API pública `https://www.comics.org/api/`.

As chamadas HTTP ao GCD passam pelo processo principal do Electron (proxy IPC), evitando CORS no renderer.

Dados do usuário ficam apenas no dispositivo (`electron-store`). Sem autenticação e sem backend remoto.

## Stack

- Electron
- React
- TypeScript
- Vite
- TailwindCSS
- shadcn/ui
- Framer Motion
- Lucide React
- Recharts
- Axios
- electron-store
- electron-builder

## Fluxo do Randomizador

1. Criar perfil local
2. Escolher editora (Marvel, DC, Image, Dark Horse, Boom, IDW, Dynamite, Archie, Vertigo ou Todas)
3. Escolher tipo (HQ, Graphic Novel ou Mangá)
4. Escolher gênero ou Surpreenda-me
5. Receber recomendação aleatória do GCD
6. Evitar títulos recentes do histórico
7. Registrar automaticamente no histórico

### Histórico

- todas as recomendações recebidas
- data da recomendação
- filtros por editora e gênero
- ações para marcar como lido ou rejeitar

### Biblioteca

Abas:

- Lidos
- Favoritos
- Rejeitados

Ações:

- remover
- editar nota (0.5–5)
- mover para favoritos

Persistência local via `electron-store`.

### Backlog de leitura

Organize a coleção pessoal além de marcar como lido. Status:

- Quero Ler (`wishlist`)
- Lendo (`reading`)
- Concluído (`completed`)
- Abandonado (`abandoned`)

Funcionalidades:

- adicionar, alterar status e remover
- filtrar por status
- ordenar por título, data adicionada, nota do usuário ou ano
- concluir/abandonar pode receber nota
- concluído sincroniza automaticamente com a Biblioteca (sem duplicar)

Persistência em `electron-store` via `src/services/backlog/` e hook `useBacklog`.

O `RecommendationEngine` usa o backlog como sinal de interesse (wishlist/reading elevam gêneros; concluído usa a nota; abandonado reduz peso).

```bash
npm run test:backlog
```

### Configurações

- `excludeReadComics`: quando ativo, o randomizador não recomenda quadrinhos já marcados como lidos
- Persistência via `electron-store`
- Interface em Configurações

```bash
npm run test:settings
npm run test:recommendation-settings
```

### Pesquisar HQs

Busca no GCD por:

- título
- personagem
- editora
- autor

Cada resultado mostra capa, descrição, ano, editora e gêneros.

Ações: marcar como lido, favoritar, adicionar ao backlog, avaliar e recomendar semelhante (via `RecommendationEngine`).

### Recomendação inteligente

Motor local em `src/services/recommendation/RecommendationEngine.ts`:

- notas de 0.5 a 5 com editora, gêneros e tipo persistidos
- pesos maiores para gêneros, editoras e tipos bem avaliados
- bônus para semelhantes às HQs favoritas e às melhores notas
- sinais do backlog de leitura (quero ler, lendo, concluído, abandonado)
- peso temporal (notas recentes valem mais)
- score global do usuário
- cold start para novos leitores
- penalidade para HQs parecidas com notas abaixo de 2
- 20% de aleatoriedade (mais alto no cold start)
- cache local das recomendações personalizadas

Ative `considerPreferences` em Configurações para o randomizador usar o motor.

```bash
npm run test:recommendation-engine
```

### Perfil

Dashboard local com:

- total de HQs recomendadas e lidas
- média das notas, editora e gênero favoritos
- atividade mensal e distribuição de notas (Recharts)
- top 10 HQs avaliadas
- conquistas com progresso
- estatísticas do backlog (total, concluídos, abandonados, taxa de conclusão, tempo médio, editoras e gêneros)

Snapshot de estatísticas, conquistas e perfil persistem em `electron-store` (com fallback em `localStorage`).

Navegação: Randomizador, Pesquisar HQs, Recomendações, Histórico, Biblioteca, Backlog, Perfil, Configurações.

## Setup

```bash
nvm use
npm install
cp .env.example .env
npm run electron:dev
```

Variáveis:

```env
VITE_GCD_BASE_URL=https://www.comics.org/api
```

## Logs

Em desenvolvimento, o arquivo de log fica em:

```text
ComicChooser/logs/comicchooser.log
```

Ele registra ciclo de vida do Electron, erros do renderer e chamadas HTTP ao GCD. Em build instalado, o arquivo vai para a pasta `userData` do app.

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run electron:dev` | App Electron + Vite em desenvolvimento |
| `npm run typecheck` | Verificação TypeScript |
| `npm run lint` | ESLint |
| `npm run build` | Build renderer + electron |
| `npm run dist` | Instalador Windows (NSIS) |

## Arquitetura

Estrutura espelhada do MovieChooser:

- `src/components` — telas e UI
- `src/context` — providers
- `src/hooks` — hooks da aplicação
- `src/services` — integrações e regras de domínio (`gcd.ts`, recommendation)
- `src/types` — contratos TypeScript
- `src/data` — dados estáticos
- `src/lib` — utilitários
- `electron` — main, preload e storage local

Navegação por estado (`AppSection` / `AppStep`), sem React Router.

Créditos de metadados e capas: Grand Comics Database (comics.org).
