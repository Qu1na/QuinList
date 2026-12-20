# Tickets de aplicación → issues

Cada aplicación de QuinList puede recibir tickets desde su propio software. El ticket llega como **issue** en triage, dentro de esa aplicación, con el icono de aplicación.

## Activación

1. Ejecuta `docs/SQL-DESARROLLO-COMPLETO.sql` en MatuDB.
2. Reinicia el servidor para cargar `POST /api/dev/tickets`.
3. En QuinList abre **Aplicaciones**, copia la clave `qla_…` de la aplicación.

## Enviar un ticket

```bash
curl -X POST https://quinlist.matubyte.com/api/dev/tickets \
  -H "Content-Type: application/json" \
  -d '{
    "key": "qla_…",
    "title": "No carga el inicio",
    "message": "Al abrir la app se queda en blanco.",
    "name": "Ana",
    "email": "ana@cliente.com",
    "priority": "high",
    "pageUrl": "https://app.ejemplo.com/inicio"
  }'
```

También puedes mandar la clave en `Authorization: Bearer qla_…`.

La clave solo permite crear tickets. No abre el resto de QuinList.
