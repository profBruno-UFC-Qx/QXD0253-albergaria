# :package: Entrega Final

## :computer: Como executar o projeto

Descreva os pré-requisitos (linguagem/SDK e versão, ferramentas necessárias) e o passo a passo completo para compilar e rodar o projeto localmente.

### Como executar o projeto

#### Pré-requisitos

- Git.
- Node.js entre as versões 22 e 26 e npm.
- Python 3 ou a extensão Live Server do VS Code para servir o frontend estático.
- Navegador moderno e acesso à internet para os recursos externos (CDNs, mapas e serviços de localização).

#### Backend

1. Clone o repositório e entre na pasta do backend:

   ```bash
   git clone https://github.com/profBruno-UFC-Qx/QXD0253-albergaria.git
   cd QXD0253-albergaria/backend
   ```

2. Crie o arquivo local de ambiente e substitua os valores de exemplo por segredos aleatórios:

   ```bash
   cp .env.example .env
   ```

3. Instale as dependências e inicie o Strapi:

   ```bash
   npm ci
   npm run develop
   ```

   O backend fica disponível em `http://localhost:1337`; o painel administrativo fica em `http://localhost:1337/admin`. O banco SQLite fornecido pelo projeto é `backend/database/migrations/data.db`, caminho usado como padrão pela configuração atual. Se `DATABASE_FILENAME` estiver definido no `.env`, ele substitui esse caminho.

#### Frontend

Em outro terminal, a partir da raiz do repositório:

```bash
cd frontend
python3 -m http.server 5500
```

Abra `http://localhost:5500/index.html`. Também é possível servir a pasta `frontend` com o Live Server do VS Code. O frontend usa módulos JavaScript e deve ser servido por HTTP, em vez de aberto diretamente como arquivo. A URL da API está configurada como `http://localhost:1337/api` no código do frontend; em outro ambiente, essa configuração precisa ser ajustada.

## :key: Credenciais de acesso para teste

Informe login e senha (ou instrução equivalente) para cada papel de usuário da aplicação. Se o projeto não possui autenticação, indique explicitamente "Não se aplica" e explique por quê.

### Credenciais de acesso para teste

| Perfil | Acesso |
|---|---|
| Visitante | Não precisa de login; pode acessar as funcionalidades públicas. |
| Usuário comum | Cadastre uma conta em `frontend/cadastro.html`, selecione “Interessado” e entre com o e-mail ou usuário e a senha escolhida. |
| Anunciante | Cadastre uma conta em `frontend/cadastro.html`, selecione “Anunciante” e entre com as credenciais escolhidas. O banco de demonstração inclui esse role. |
| Administrador | Acesse `http://localhost:1337/admin`. A conta administrativa do Strapi é separada dos perfis da aplicação. |

O banco de demonstração contém contas de teste, mas o repositório não documenta logins e senhas para elas. As senhas ficam armazenadas como hashes e não podem ser recuperadas do banco. Para a entrega, a equipe deve fornecer credenciais de teste válidas por um canal apropriado ou criar novas contas. Não inclua senhas reais neste arquivo nem no Git.

## :robot: Uso de ferramentas de Inteligência Artificial

Você usou alguma ferramenta de IA (ex: ChatGPT, Claude, GitHub Copilot) no desenvolvimento deste projeto? Se sim, indique qual(is) ferramenta(s), explique como você a utilizou e como ela foi capaz de ajudá-lo. Se não usou, indique "Não utilizei".

Sim. Foi utilizado o GitHub Copilot, integrado ao VS Code, como apoio à investigação de erros, leitura e explicação do código, análise de fluxos de autenticação e permissões, e elaboração de documentação. As alterações e decisões do projeto devem ser revisadas e validadas pela equipe. Foi utilizado também o Claude, para dúvidas sobre o Boostrap, o Gemini, para dúvidas sobre JavaScript, o Leo, para dúvidas sobre JavaScript, e com menção honrosa o GPT porque ele foi fundamental para gerar o script para o Copilot para encontrar o erro principal da Autenticação não funcionar.
O Gemini também foi utilizado como suporte no uso do terminal e no fluxo de versionamento com Git e GitHub — auxiliando no gerenciamento de branches, sincronização de alterações com a equipe, commits e organização de Pull Requests. Além disso, apoiou na compreensão de como as configurações do painel administrativo do Strapi (como coleções, papéis e permissões) se conectam diretamente aos arquivos e controllers do backend.

## :construction: Maiores dificuldades encontradas

Descreva as principais dificuldades técnicas ou de organização enfrentadas pela equipe durante o desenvolvimento.

- Integrar o frontend estático em JavaScript ES Modules com a API REST do Strapi, incluindo autenticação, armazenamento da sessão e redirecionamentos após o login.
- Configurar e manter coerentes os papéis e permissões do Strapi, que são persistidos no banco, com os perfis e regras da aplicação.
- Implementar o fluxo de anunciante, relacionando conta, anunciante, imóvel, anúncio e permissões de gerenciamento.
- Trabalhar com o mapa interativo, coordenadas e localização, além de serviços externos de geocodificação e dados de municípios.
- Sincronizar os estados de imóveis, anúncios, contatos e solicitações de visita entre o backend e as telas do frontend.
- Compreender a conexão entre as configurações visuais do painel administrativo do Strapi (coleções, papéis e permissões) e a sobrescrita dos controllers em TypeScript (`contato.ts`, `visita.ts` e `favorito.ts`).
- Garantir regras de privacidade e validação no backend para que cada usuário (interessado ou anunciante) só consiga visualizar, criar, atualizar ou remover os próprios registros.

## :warning: Limitações conhecidas

Liste bugs conhecidos ou funcionalidades que não foram implementadas, se houver.

- A URL da API está fixa em `http://localhost:1337/api`; uma implantação em outro endereço requer configuração específica.
- O mapa depende de serviços externos, como os tiles do OpenStreetMap, e de permissão do navegador para acessar a localização atual. O agrupamento de marcadores por clusters previsto na proposta não está configurado na implementação atual.
- A proposta prevê funções administrativas de moderação e gerenciamento. O perfil `ADMINISTRADOR` não aparece no enum `tipo_perfil` da aplicação; o administrador do Strapi pertence ao sistema administrativo separado.
- O helper de logout em `frontend/js/auth.js` redireciona para `fachada.html`, arquivo que não está presente no frontend. Esse destino deve ser corrigido para uma página existente.
- O `backend/package.json` não define um comando de testes automatizados e não foi encontrada uma suíte de testes no repositório.
- Não há credenciais de teste em texto claro documentadas; elas precisam ser fornecidas pela equipe ou criadas durante os testes.

## :desktop_computer: Tecnologias e bibliotecas utilizadas

Liste as tecnologias, bibliotecas e serviços utilizados (ex: Jetpack Compose ou Views/XML, Room, Retrofit, Firebase, etc.).

- **Backend:** Strapi 5.61.0, plugin `@strapi/plugin-users-permissions` 5.61.0, Node.js, TypeScript e API REST.
- **Banco de dados:** SQLite, acessado pelo pacote `better-sqlite3`.
- **Frontend:** HTML, CSS e JavaScript com módulos ES.
- **Interface:** Bootstrap 5.3.9 e Font Awesome 6.5.2, carregados por CDN.
- **Mapas:** Leaflet 1.9.4 e tiles do OpenStreetMap.
- **Serviços externos:** Nominatim para geocodificação e API do IBGE para dados de estados e municípios.

