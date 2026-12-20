#!/usr/bin/env node
/**
 * Servidor MCP por stdio para Cursor y Claude Desktop.
 * Variables: QUINLIST_URL (ej. http://localhost:5173) y QUINLIST_TOKEN (ql_...).
 */
const base = (process.env.QUINLIST_URL || 'http://localhost:5173').replace(/\/$/, '')
const token = process.env.QUINLIST_TOKEN || ''

let buffer = Buffer.alloc(0)

function send(message) {
  const json = JSON.stringify(message)
  const payload = Buffer.from(json, 'utf8')
  process.stdout.write(`Content-Length: ${payload.length}\r\n\r\n`)
  process.stdout.write(payload)
}

async function forward(message) {
  const res = await fetch(`${base}/api/dev/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(message),
  })
  return res.json()
}

async function handle(message) {
  if (!message || message.jsonrpc !== '2.0') return
  if (message.method === 'notifications/initialized' || message.id == null) return
  try {
    const reply = await forward(message)
    send(reply)
  } catch (error) {
    send({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32000, message: error instanceof Error ? error.message : 'No se pudo hablar con QuinList' },
    })
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk])
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd === -1) break
    const header = buffer.slice(0, headerEnd).toString('utf8')
    const match = header.match(/Content-Length:\s*(\d+)/i)
    if (!match) {
      buffer = buffer.slice(headerEnd + 4)
      continue
    }
    const length = Number(match[1])
    const start = headerEnd + 4
    if (buffer.length < start + length) break
    const raw = buffer.slice(start, start + length).toString('utf8')
    buffer = buffer.slice(start + length)
    try {
      void handle(JSON.parse(raw))
    } catch {
      /* mensaje incompleto o inválido */
    }
  }
})
