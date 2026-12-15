# Relatos de erros e sugestões de leitores

Leitores podem avisar sobre erros ou sugerir melhorias em qualquer artigo; o administrador
modera tudo em **Ferramentas especiais → Relatos** (`/special/reports`).

## Para o leitor

- No artigo: link **Relatar erro** na barra de ações e no rodapé.
- Tipos: Erro factual, Link quebrado, Formatação, Sugestão de conteúdo, Outro.
- Campos: mensagem (10–4000 caracteres), sugestão de correção (opcional, até 4000) e
  contato (opcional, até 200).
- Proteções: isca anti-spam invisível (se preenchida, nada é gravado) e intervalo de 1
  minuto entre envios no mesmo navegador (`localStorage`).

## Documento no Firestore (`reports/{reportId}`)

```js
{
  articleId, articleTitle, articleCode,
  type,            // 'factual' | 'broken-link' | 'formatting' | 'suggestion' | 'other'
  message, suggestion, contact,
  status: 'open',  // 'open' | 'resolved' | 'archived'
  createdAt,       // serverTimestamp()
  // Preenchidos só pelo admin:
  adminNote, resolvedAt, resolvedBy
}
```

## Permissões (`firestore.rules`)

- `create`: aberto ao público, com validação estrita (campos exatos, tamanhos, tipo válido,
  `status == 'open'`, `createdAt == request.time`).
- `read`, `update`, `delete`: somente `dev.lucas.rafael@gmail.com` (admin).
- Os limites espelham `shared/reports.js` (`REPORT_LIMITS`) — altere os dois juntos.

> **Importante:** as regras são publicadas manualmente no Firebase Console
> (Firestore Database → Rules). Sem publicar o bloco `match /reports/...`, os envios
> falham com `permission-denied` e o admin não consegue abrir a fila.

## Administração (`/special/reports`)

- Abas com contadores: Abertos, Resolvidos, Arquivados, Todos.
- Filtro por tipo e busca por artigo/código/texto do relato.
- Nota interna editável, marcar como resolvido, reabrir, arquivar e excluir.
- Contador de relatos abertos na barra lateral (admin).
- Link direto para o artigo relatado.

## Testes

```bash
node scripts/test-reports.mjs
```

Cobrem validação/normalização, limites, tipos/status e a correspondência com as regras do
Firestore.
