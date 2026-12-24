# Equipe G Jet Ski

Site de agendamento de passeio de jet ski, com pedido pelo WhatsApp e painel da equipe.

No ar em https://equipegjetrio.vercel.app (painel em `/painel`).

## Como funciona

- `public/` é o site: textos, visual, fotos e o painel. Não precisa de montagem.
- `pages/api/site.js` é o servidor: recebe pedidos, confere horários e cuida do login.
- `lib/dados.js` guarda tudo num arquivo privado no Vercel Blob (aba Storage do projeto).
- `next.config.mjs` tem os atalhos `/painel` e `/admin` e as proteções do navegador.

Cada envio pra branch `main` publica o site sozinho.

## Configurações na Vercel

| Nome | Pra que serve |
| --- | --- |
| `ADMIN_EMAIL` | e-mail do painel |
| `ADMIN_SAL`, `ADMIN_HASH` | primeira senha do painel, embaralhada com scrypt |
| `BLOB_READ_WRITE_TOKEN` ou `BLOB_STORE_ID` | entram sozinhas ao ligar um Blob privado no projeto |

A senha se troca no painel, na aba Site. Se alguém esquecer, é só trocar `ADMIN_SAL` e `ADMIN_HASH` e publicar de novo.

Pra gerar os dois valores:

```bash
node -e "const c=require('crypto'),s=c.randomBytes(16);console.log(s.toString('hex'),c.scryptSync(process.argv[1],s,32,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'))" 'senha nova'
```

## Rodar no computador

```bash
npm install
npm run dev
```

Sem as configurações acima o site abre normal e o pedido vai pelo WhatsApp; só o painel não entra.
