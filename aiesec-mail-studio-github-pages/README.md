# AIESEC Mail Studio (Versão Limpa para GitHub Pages)

Disparador de e-mails individualizados (**To: único**, sem cópia oculta / BCC) via Gmail API com higienização de planilha, prévia e controle de levas.

## O que foi limpo nesta versão
- A planilha de leads (`blue-november-leads.csv`) foi **removida** por privacidade (LGPD). Cada usuário importa ou cola a própria planilha no app.
- As artes/imagens anteriores foram **removidas**. Você pode subir uma nova arte direto na aba **Mensagem & Arte**.
- A lista permanente de **22 e-mails bloqueados** foi **mantida** em `src/utils/contacts.ts`.

## Como publicar grátis no GitHub Pages (5 minutos)
1. Crie um novo repositório público no GitHub (ex.: `aiesec-mail-studio`).
2. Faça o upload de todos os arquivos desta pasta para a branch principal (`main`) — **incluindo a pasta `.github/workflows/deploy.yml`**.
3. No repositório do GitHub, vá em **Settings → Pages**.
4. Em **Build and deployment → Source**, selecione **GitHub Actions**.
5. Aguarde ~1 minuto na aba **Actions**. O site ficará no ar em:
   `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`

## Liberar o login Google no novo endereço (passo obrigatório)
Para o botão **Conectar Gmail** funcionar no endereço do GitHub Pages:
1. **Firebase Console** → seu projeto → **Authentication → Settings → Authorized domains** → adicione `SEU-USUARIO.github.io`.
2. **Google Cloud Console** → **APIs e Serviços → Credenciais** → abra seu OAuth 2.0 Client ID → em **Origens JavaScript autorizadas**, adicione `https://SEU-USUARIO.github.io`.
3. Em **Tela de permissão OAuth**, confirme que os e-mails do time estão adicionados como **Usuários de teste** (ou configurado como **Interno** para o Workspace `@aiesec.org.br`).

## Rodar localmente (opcional)
```bash
npm install
npm run dev
```
