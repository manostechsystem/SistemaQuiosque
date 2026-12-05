# Guia de Acesso Remoto e Versão Mobile ADM — Rota do Forte

Este guia explica como o Administrador pode acompanhar o estoque, alertas de reposição e faturamento do quiosque pelo celular, de qualquer lugar do mundo, mantendo o computador do quiosque como central de vendas e impressões.

---

## 1. Como Funciona a Arquitetura

```mermaid
flowchart LR
    PC["Computador do Quiosque<br>(Frente de Caixa + Impressoras)"]
    Cloudflare["Nuvem Segura Cloudflare<br>(Criptografia HTTPS)"]
    Celular["Celular do Administrador<br>(Painel Mobile PWA)"]

    PC <-->|"Túnel Seguro Automático"| Cloudflare
    Cloudflare <-->|"Acesso em Tempo Real"| Celular
```

- **No Quiosque (Computador Principal)**:
  - Roda o PDV para os atendentes venderem e emitirem cupons e comandas nas impressoras térmicas.
  - O banco de dados local grava todas as movimentações.
- **No Celular do Dono/ADM**:
  - Acessa o link seguro do Cloudflare.
  - Abre a versão exclusiva **Mobile ADM (`/mobile.html`)**.
  - Visualiza estoque em tempo real, produtos que estão acabando e quanto o quiosque já faturou hoje.
  - Se o dono comprar mercadoria na rua, ele pode alterar o estoque direto pelo celular!

---

## 2. Passo a Passo para Ativar o Acesso via Cloudflare (Custo Zero)

### Passo 1: Instalar o Cloudflared (apenas na 1ª vez no PC do quiosque)
Abra o **PowerShell** ou Prompt de Comando do Windows e execute o comando oficial da Microsoft:
```bash
winget install Cloudflare.cloudflared
```
*(Ou baixe o instalador `.msi` direto do site da Cloudflare).*

### Passo 2: Iniciar o Túnel
Na pasta do sistema (`d:\Rota do forte`), dê dois cliques no arquivo:
👉 **`iniciar_tunnel_cloudflare.bat`**

O Cloudflare iniciará a conexão e exibirá na tela um link seguro exclusivo, parecido com:
```text
https://sua-loja-praia.trycloudflare.com
```

---

## 3. Como Abrir e Instalar no Celular como Aplicativo (PWA)

1. Pegue o link gerado pelo Cloudflare e adicione `/mobile.html` no final:
   `https://sua-loja-praia.trycloudflare.com/mobile.html`
2. Envie o link para o seu WhatsApp e abra no celular.
3. Digite sua senha de Administrador (padrão inicial: `admin` ou a que você cadastrou).

### No iPhone (iOS):
1. Abra no navegador Safari.
2. Toque no botão de **Compartilhar** (ícone do quadrado com a seta para cima no rodapé).
3. Selecione **"Adicionar à Tela de Início"**.
4. Pronto! O ícone do **Rota do Forte** ficará na tela inicial como um app nativo, sem barras de navegador.

### No Android:
1. Abra no Google Chrome.
2. Toque no menu de três pontinhos no canto superior direito.
3. Toque em **"Instalar aplicativo"** ou **"Adicionar à tela inicial"**.
4. Pronto! O app fica instalado e integrado ao sistema.

---

## 4. O que o Administrador Consegue Fazer no Celular

| Recurso | Descrição |
| :--- | :--- |
| **Consulta de Estoque** | Busca rápida por produto, filtros por categoria e contagem de itens em estoque. |
| **Ajuste Touch no Celular** | Botões `+1`, `+10`, `-1`, `-10` para atualizar estoque enquanto confere os engradados. |
| **Central de Alertas** | Lista prioritária com os produtos que atingiram o limite mínimo (água, cerveja, etc.). |
| **Faturamento em Tempo Real** | Total vendido hoje, ticket médio e quantidade de pedidos emitidos. |
| **Formas de Pagamento** | Quanto entrou em PIX, Cartão de Débito, Crédito e Dinheiro. |
| **Status do Caixa** | Identificação de quem abriu o caixa, hora de abertura e dinheiro esperado na gaveta. |
| **Sincronização Contínua** | Atualização automática a cada 30 segundos ou com 1 toque no botão de atualizar. |

---

## 5. Túnel fixo (recomendado, a partir da v2.5.27): o celular reconecta sozinho

### Por que mudar

O túnel automático das seções acima muda de endereço **a cada abertura** do programa (`...trycloudflare.com` novo toda vez). Quando o programa fecha, o endereço antigo morre — e o celular fica mostrando "offline" até alguém escanear o QR novo. Com o **túnel fixo**, o endereço é sempre o mesmo (`https://quiosque.manostech-system.com.br`): o celular reconecta sozinho em toda reabertura, sem escanear QR de novo e sem depender de mais nada.

### ⚠️ Atenção: o domínio está no Registro.br — NÃO trocar os nameservers

O domínio `manostech-system.com.br` é registrado no **Registro.br** e o DNS dele vive lá. **Não troque os nameservers do domínio** — o site principal não pode correr risco. O que vamos fazer é só criar um subdomínio (`quiosque`) apontando para o túnel, por CNAME, direto no painel do Registro.br. O resto do DNS continua exatamente como está.

### Passo a passo (feito UMA vez, no PC do quiosque)

**Pré-requisitos:** `cloudflared` instalado (Passo 1 da seção 2) e uma conta gratuita na Cloudflare.

**Passo 1 — Autorizar o `cloudflared` na conta Cloudflare:**
```bash
cloudflared tunnel login
```
Vai abrir o navegador para autorizar. Escolha o domínio `manostech-system.com.br` quando pedir.

**Passo 2 — Adicionar o domínio como zona na Cloudflare (fica pendente, sem trocar NS):**
No painel da Cloudflare: **Add site → `manostech-system.com.br`**. A zona vai ficar como **pendente** — isso é esperado e está certo. **NÃO troque os nameservers no Registro.br.** O site principal continua funcionando no Registro.br normalmente.

**Passo 3 — Criar o túnel nomeado:**
```bash
cloudflared tunnel create quiosque
```
Anote o **ID do túnel** (um código UUID) que aparece na saída. Ele será usado nos passos 6 e 7.

**Passo 4 — Configurar o endereço fixo dentro do túnel:**
No painel da Cloudflare: **Zero Trust → Networks → Tunnels → `quiosque` → Configure → Public Hostname → Add** e preencha:
- **Subdomain:** `quiosque`
- **Domain:** `manostech-system.com.br`
- **Service Type:** `HTTP`
- **URL:** `localhost:3000`

**Passo 5 — Alternativa por comando (se preferir o terminal):**
```bash
cloudflared tunnel route dns quiosque quiosque.manostech-system.com.br
```
> Se esse comando der erro dizendo que a zona não está ativa, ignore: com a zona pendente (Passo 2) isso é esperado. Nesse caso, faça o Passo 6 manualmente — é o caminho garantido.

**Passo 6 — Criar o CNAME no Registro.br (o DNS do domínio vive lá):**
No painel do Registro.br, abra o domínio `manostech-system.com.br` → **DNS** e crie um registro:
- **Tipo:** `CNAME`
- **Nome/Host:** `quiosque`
- **Destino/Valor:** `<id-do-tunel>.cfargotunnel.com` (troque `<id-do-tunel>` pelo ID anotado no Passo 3)

Exemplo: se o ID for `a1b2c3d4-...`, o destino fica `a1b2c3d4-....cfargotunnel.com`. A propagação do DNS pode levar de alguns minutos a poucas horas.

**Passo 7 — Salvar o token e o endereço fixo no programa:**
```bash
cloudflared tunnel token quiosque
```
Copie a saída do comando (um texto longo) para um arquivo chamado **`tunnel_token.txt`**. Depois crie o arquivo **`tunnel_url_fixa.txt`** com exatamente este conteúdo:
```text
https://quiosque.manostech-system.com.br
```
Salve os dois arquivos **na pasta do sistema** (a mesma pasta do programa) ou na pasta de dados do aplicativo. Nunca envie o token por chat ou e-mail e nunca suba esses arquivos para o repositório — eles já estão no `.gitignore`.

**Passo 8 — Reabrir o programa e conferir:**
Feche e abra o programa. O QR na tela do PC passa a mostrar o endereço fixo, e abrindo `http://localhost:3000/api/tunnel-status` no navegador do PC deve aparecer `"fixo": true`. A partir daí o link do celular **nunca mais muda**: instale o PWA com o endereço `https://quiosque.manostech-system.com.br/mobile.html` e ele reconecta sozinho a cada reabertura.

### E se o túnel fixo não estiver configurado?

O programa continua funcionando como antes (túnel automático + publicação do endereço no GitHub), com as melhorias de reconexão da v2.5.27. O `iniciar_tunnel_cloudflare.bat` continua existindo como alternativa manual, mas não é mais necessário para o aplicativo: o programa sobe o próprio túnel ao abrir.

---

## 6. Notificações push no iPhone (a partir da v2.5.28): venda e estoque baixo com o app fechado

A partir da v2.5.28 o celular recebe **push de verdade**: quando sai uma venda ou um produto atinge o estoque mínimo, o próprio PC envia a notificação — ela chega mesmo com o aplicativo fechado ou com a tela bloqueada. Não usa nenhum serviço pago: o PC é o servidor de push.

**Requisitos no iPhone:**
- iOS 16.4 ou mais novo.
- O aplicativo instalado na tela de início (PWA) — ver seção 3. Abrir o endereço no Safari sem instalar **não recebe push**.
- O PC do quiosque **ligado e com o programa aberto**: é ele quem envia o push. Com o PC desligado, nada chega (o aplicativo continua funcionando offline, mas sem push).

**Como ativar (uma vez, no iPhone):**
1. Abra o aplicativo e vá em **Configurações → Notificações com Tela Bloqueada**.
2. Toque em **Ativar notificações** e aceite a permissão que o iPhone pedir (o pedido só pode aparecer depois do seu toque — é regra da Apple).
3. O status passa a mostrar **"Ativada — chega mesmo com o app fechado"**.

**Para testar:** com o push ativado, toque em **Testar Notificação na Tela de Bloqueio** — a notificação de teste é enviada pelo PC e chega pelo sistema, como uma venda de verdade. Depois, feche o aplicativo e faça uma venda no PC: a notificação **"Nova venda — R$ X"** aparece na tela bloqueada.

**Se parar de chegar:** confira se o PC está ligado, se o aplicativo ainda mostra o push como "Ativada" e se a permissão continua liberada em **Ajustes do iPhone → ManosTech System → Notificações**. Desinstalar o aplicativo ou revogar a permissão cancela a inscrição sozinho — basta tocar em **Ativar notificações** de novo.

**Privacidade:** as chaves que identificam o quiosque (VAPID) são geradas no próprio PC na primeira execução e ficam guardadas só nele (`dados/vapid.json`, junto do banco de dados). Nenhuma chave é enviada para o repositório nem para terceiros.
