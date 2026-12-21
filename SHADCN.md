# Componentes de interface

O frontend usa Vue 3 e TypeScript. Os componentes foram adicionados pelo CLI oficial **shadcn-vue**, a implementação para Vue do shadcn/ui. O código fica em `src/components/ui` e pode ser editado no projeto. Quasar não é necessário.

## Componentes aplicados

- Button: ações, paginação e formulários. `src/components/ui/Button.vue` preserva a API existente, traduz as variantes e acrescenta carregamento ao Button gerado.
- Card: painéis da visão geral, tabelas e cartões de integração.
- Input e Label: buscas, identificação da conta e credenciais.
- Table: tabelas de pedidos e equivalências, com cabeçalhos e legendas semânticas.
- Badge: situações dos pedidos.
- Dialog: assistente de integração, com foco contido e fechamento por teclado.
- Sheet: detalhes laterais do pedido.
- Textarea: anotações, preservando os rascunhos.
- Skeleton: carregamento de dados e páginas.
- Tooltip: explicação do botão de copiar o identificador.

Select, Tabs e Separator também estão disponíveis para composições futuras. Os filtros atuais mantêm seletores nativos e botões de alternância, com seus rótulos e estados acessíveis.

## Tema e personalização

`components.json` configura o estilo New York, a biblioteca Lucide e os aliases de importação. `src/styles.css` registra as cores semânticas no Tailwind CSS 4. `src/theme.css` define a paleta verde do Orderly, a densidade, os estados de foco e os ajustes responsivos dos componentes. As animações respeitam a preferência de redução de movimento.

Para adicionar um componente:

```powershell
npm run ui:add -- accordion
```

Revise os imports após gerar componentes: a função `cn` pertence a `@/lib/utils` e os ícones a `lucide-vue-next`. Não use `--overwrite` sem revisar as personalizações existentes. Depois execute `npm run build`.

## Executar e validar

```powershell
npm run dev
```

Abre o frontend de desenvolvimento em http://127.0.0.1:5173 e a API em http://127.0.0.1:3001. Para compilar e abrir a interface com o servidor local da prévia:

```powershell
npm run preview:app
```

Acesse http://127.0.0.1:4173. `preview:offline` entrega o Vue compilado quando `dist/index.html` existe; sem build, entrega a prévia independente em HTML. Somente a aplicação Vue utiliza os componentes shadcn-vue. Reinicie o servidor após alterar o backend e compile novamente após alterar a interface da prévia.

`npm test` valida as regras e os serviços. `npm run test:e2e` compila e executa os cenários Playwright em desktop e celular, usando a interface de produção na porta 4181. Os testes de cadastro interceptam a API e não salvam credenciais de teste nas contas reais.

A adoção dos componentes não habilita coletores nem altera os estados de validação das integrações.

## Dependências de desenvolvimento

A auditoria desta instalação não encontrou alertas em dependências de produção (`npm audit --omit=dev`). A auditoria completa apontou 14 alertas em ferramentas de desenvolvimento, incluindo dependências transitivas do CLI shadcn-vue. A maioria não oferece correção automática nesta versão; o CLI não é incluído no frontend compilado. Reavalie a auditoria nas próximas atualizações e evite aplicar `npm audit fix --force` sem revisar as mudanças de versão.
