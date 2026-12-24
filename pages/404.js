import Head from 'next/head';

/* Endereço digitado errado: leva de volta pro site. */
export default function NaoAchei() {
  return (
    <>
      <Head>
        <title>Página não encontrada | Equipe G Jet Ski</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="stylesheet" href="/estilo.css" />
        <link rel="stylesheet" href="/painel.css" />
      </Head>
      <main className="entrada" id="painel">
        <img className="jet" src="/img/jet.webp" width="1500" height="547" alt="" style={{ width: 'min(480px, 88vw)', marginBottom: 32 }} />
        <h1 style={{ textAlign: 'center' }}>Essa página não existe</h1>
        <p style={{ margin: '14px 0 28px', textAlign: 'center' }}>O endereço pode ter sido digitado errado.</p>
        <a className="botao" href="/" style={{ width: 'auto' }}><span>Ir pro site</span></a>
      </main>
    </>
  );
}
