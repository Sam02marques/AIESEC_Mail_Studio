# AIESEC Mail Studio

Aplicação web client-side para disparo individual de campanhas de e-mail (1-para-1 no campo `Para:`, sem CCO) via **Gmail API**, usando **Firebase Authentication** e React + Vite + TypeScript.

---

## ✨ Principais recursos

- **Disparo individual real (1-para-1):** cada contato recebe um e-mail próprio enviado diretamente pela conta Google conectada via Gmail API (`gmail.send`).
- **Importação de contatos no navegador:** carregue sua própria planilha/CSV sem precisar versionar dados pessoais no repositório.
- **Editor de campanha e preview:** personalize assunto, conteúdo e imagem da campanha antes de iniciar o envio.
- **Envio em lotes com controle de status:** acompanhe progresso, pausas e falhas durante os disparos.
- **Lista de bloqueio integrada:** mantém os endereços excluídos protegidos contra envios acidentais (`EXCLUDED_DISPATCH_EMAILS` em `src/utils/contacts.ts`).
- **100% client-side e gratuito para hospedar:** roda direto no **GitHub Pages**, sem servidor backend.

---

## 🔒 Privacidade e LGPD

Esta versão foi preparada para repositório público:

- **Não inclui** arquivos `.csv` de contatos/leads.
- **Não inclui** imagens/artes da campanha.
- **Não inclui** e-mails reais de exemplo nos formulários ou testes.
- **Atenção:** os e-mails importados ficam apenas no navegador de quem usa a ferramenta. **Nunca** faça upload de planilhas com dados reais de leads para um repositório público.
- Caso o repositório seja público, lembre-se de que qualquer endereço mantido na lista `EXCLUDED_DISPATCH_EMAILS` no código-fonte fica visível publicamente.

---

## 🚀 Como publicar no GitHub Pages

O repositório já possui o workflow `.github/workflows/deploy.yml` configurado para build e deploy automático com caminhos relativos (`base: './'`).

1. Suba os arquivos deste projeto para a branch `main` (ou `master`) do seu repositório no GitHub.
2. No repositório, acesse **Settings → Pages**.
3. Em **Build and deployment → Source**, selecione **GitHub Actions**.
4. Aguarde a execução do workflow na aba **Actions**.
5. Ao concluir, o app estará disponível em:
https://SEU-USUARIO.github.io/NOME-DO-REPO/
Code
---

## 🔑 Configuração obrigatória de Login Google e Gmail

Para que o login e o envio de e-mails funcionem fora do ambiente local, autorize o domínio do seu GitHub Pages:

### 1. Firebase Authentication
1. Acesse o **Firebase Console** do projeto configurado em `firebase-applet-config.json`.
2. Vá em **Authentication → Settings → Authorized domains**.
3. Clique em **Add domain** e adicione:
SEU-USUARIO.github.io
Code
### 2. Google Cloud OAuth
1. Acesse o **Google Cloud Console → APIs & Services → Credentials**.
2. Abra o **OAuth 2.0 Client ID** utilizado pela aplicação.
3. Em **Authorized JavaScript origins**, adicione:
https://SEU-USUARIO.github.io
Code
4. Verifique na **Tela de consentimento OAuth (OAuth consent screen)** se:
- O app permite usuários da organização (**Internal**) **ou**
- Os e-mails de quem vai usar a ferramenta estão adicionados em **Test users** (caso esteja em modo de teste).
5. Escopo necessário:
https://www.googleapis.com/auth/gmail.send
Code
---

## 💻 Rodar localmente

Pré-requisito: **Node.js 20+** (recomendado Node 22).

```bash
npm install
npm run dev
Para gerar o build de produção:
Bash
npm run build
📋 Como usar o app
Acesse a URL publicada no GitHub Pages.
Clique para conectar sua conta Google (e autorize o envio pelo Gmail).
Na aba de Contatos, importe seu arquivo .csv com os destinatários da campanha.
No Editor de Campanha, defina o assunto, o texto e (opcionalmente) a URL da arte da campanha.
Faça um e-mail de teste para conferir a formatação.
Inicie o disparo em lotes e acompanhe o progresso até o final.
⚠️ Limites e boas práticas
Respeite os limites diários de envio do Gmail/Google Workspace da sua conta.
Mantenha a aba aberta enquanto os lotes estiverem sendo enviados.
Como a autenticação fica na sessão do navegador, caso o token expire durante um envio longo, basta clicar em Reconectar Gmail para continuar.
🛠️ Tecnologias
React + TypeScript
Vite (base: './')
Tailwind CSS
Firebase Authentication
Gmail API (gmail.send)
GitHub Actions + GitHub Pages
