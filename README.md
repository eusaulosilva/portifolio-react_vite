# 💻 Portfólio Pessoal - Saulo Silva

Este repositório contém o código-fonte do meu portfólio profissional (`eusaulosilva.com.br`), desenvolvido para centralizar minha trajetória acadêmica e profissional, competências técnicas, projetos em destaque, gerador dinâmico de currículo A4 em PDF e painel administrativo (CRUD) integrado ao Firebase.

## 🛠️ Tecnologias

- **React 19**: Interface modular em componentes com code-splitting (`lazy`/`Suspense`).
- **Vite 7**: Empacotamento, versionamento automático de imagens (hash) e servidor de desenvolvimento.
- **Firebase (Auth + Firestore Lite)**: Autenticação segura (E-mail/Senha e Google) e banco em nuvem para editar todo o site e currículo sem mexer no Git.
- **CSS Modular Nativo**: Design system dark glassmorphism, responsivo e `@page` nativo para impressão A4/PDF.
- **React Helmet Async + Vite Plugin Sitemap**: SEO, Open Graph, JSON-LD e `sitemap.xml`.
- **ESLint**: Padronização e qualidade de código.

## 📄 Rotas de Currículo & Painel Admin

### Rotas Públicas (sem login)

- `/cv` (ou `/cv/geral`) — Currículo público completo (todos os projetos, cursos e skills do site) em folha A4 fixa, com download direto em `.pdf` e opção separada de impressão.
- `/cv/dados` — Currículo focado em **Análise de Dados / BI**.
- `/cv/dev` (ou `/cv/fullstack`) — Currículo focado em **Full Stack & Mobile**.
- `/cv/<slug>` — Qualquer nova categoria cadastrada manualmente no painel `/admin`.
- `/cv/:id` — Links curtos personalizados gerados pelo montador.

### Páginas Privadas Dedicadas (exclusivamente mediante Login Firebase)

- `/admin` (ou `/login`) — Página dedicada do painel CRUD (desacoplada do currículo) para gerenciar Perfil, Sobre mim, Experiências, Formação, Cursos (com status dinâmico), Projetos, Skills e Categorias do CV.
- `/cv/criar` — Página protegida para montar versões personalizadas, copiar links diretos e baixar o PDF.

## 🔥 Configuração do Firebase

1. Crie um projeto gratuito (plano Spark) no [Firebase Console](https://console.firebase.google.com/) e adicione um **App Web**.
2. Em **Authentication**, ative **E-mail/senha** (e opcionalmente **Google**), crie seu usuário administrador e adicione `eusaulosilva.com.br` em _Settings → Authorized domains_.
3. Em **Firestore Database**, crie o banco em modo de produção e cole as regras de `firestore.rules` (conferindo seu e-mail admin).
4. Copie `.env.example` para `.env` localmente e preencha as variáveis `VITE_FIREBASE_*` e `VITE_ADMIN_EMAIL`.
5. No GitHub (`Settings → Secrets and variables → Actions`), cadastre os mesmos secrets `VITE_FIREBASE_*` e `VITE_ADMIN_EMAIL` para o deploy automático.
6. Ao acessar `/admin` pela primeira vez, clique em **Inicializar banco no Firebase** para enviar todos os dados atuais com 1 clique.

## 📁 Estrutura do Projeto

```text
├── .github/workflows/deploy.yml   # CI/CD (lint, build com secrets Firebase e deploy FTP)
├── .env.example                   # Modelo das variáveis de ambiente do Firebase
├── firestore.rules                # Regras de segurança do Firestore (leitura pública, escrita só admin)
├── public/
│   ├── .htaccess                  # Fallback SPA, Gzip, cache e headers de segurança
│   ├── img/og-cover.jpg           # Capa Open Graph (1200×630)
│   ├── logo.png                   # Favicon
│   └── robots.txt
└── src/
    ├── assets/                    # Fundo do Hero e previews WebP dos projetos (hash via Vite)
    ├── components/
    │   ├── admin/                 # AdminAuthGate (Login), AdminDashboard e editores CRUD
    │   ├── layout/                # Navbar, Footer e BackToTop
    │   ├── resume/                # ResumeModal, ResumeDocument, Pickers e TimelineItem
    │   └── ui/                    # Icons, ProjectCard, Reveal e SkillItem
    ├── context/                   # PortfolioDataContext (Firestore + cache local + fallback)
    ├── data/                      # Dados iniciais/fallback (profile, skills, projects, resume)
    ├── hooks/                     # Hooks customizados (useActiveSection, useMediaSrc)
    ├── sections/                  # Seções da página (Home, About, Skills, Projects, Resume, Contact)
    ├── services/                  # firebase.js, firebaseAuth.js, portfolioStore.js e mediaStore.js
    ├── styles/                    # Estilos modulares (base, layout, sections, resume-modal, admin)
    ├── utils/                     # Rotas/scroll (scroll.js) e codificação curta de CV (resumeCodec.js)
    ├── App.jsx
    └── main.jsx
```

## 🔧 Como Executar Localmente

```bash
git clone https://github.com/eusaulosilva/portifolio-react_vite.git
cd portifolio-react_vite
npm ci
cp .env.example .env
npm run dev
```

Para validar lint e gerar a build de produção:

```bash
npm run lint
npm run build
```
