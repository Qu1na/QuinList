# Conectar cualquier IA a QuinList

Cursor y Claude no son los únicos. El mismo acceso `ql_…` sirve para OpenCode, ChatGPT, u otra API.

Crea el acceso en QuinList, en **Agentes**, con **Crear acceso**. Se muestra una sola vez.

## MCP

Si la herramienta acepta un servidor MCP remoto y un encabezado:

- URL: `https://quinlist.matubyte.com/api/dev/mcp`
- Encabezado: `Authorization: Bearer ql_…`

OpenCode:

```json
{
  "mcp": {
    "servers": {
      "quinlist": {
        "type": "remote",
        "url": "https://quinlist.matubyte.com/api/dev/mcp",
        "oauth": false,
        "headers": { "Authorization": "Bearer ql_…" }
      }
    }
  }
}
```

## ChatGPT

El conector MCP de ChatGPT no deja pegar un encabezado fijo. Usa una acción:

1. Crea un GPT y abre Actions.
2. Importa `https://quinlist.matubyte.com/api/dev/openapi.json`.
3. En autenticación elige API Key, tipo Bearer, y pega el acceso `ql_…`.

ChatGPT llama desde internet. Localhost no le sirve.

## API

```bash
curl https://quinlist.matubyte.com/api/dev/v1/summary \
  -H "Authorization: Bearer ql_…"
```

La misma clave lista aplicaciones, crea issues, comenta, mueve tarjetas y deja notas. Antes de crear un issue, lista las aplicaciones y usa el id de la que indicó la persona.
