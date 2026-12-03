# Ensayo aislado de importación de participantes — 2026-12-03

Se creó el campeonato **900001**: `PRUEBA AISLADA - Importación JudoShiai 2026-12-03` (inscripciones cerradas). Es un registro de prueba en el mismo proyecto Supabase, separado de los campeonatos 1 y 2 por `campeonato_id`.

## Ejecutar desde PowerShell (Connector DETENIDO)

```powershell
cd "C:\Users\oscar\OneDrive\Documentos\GitHub\ShiaiManager-Connector"
git pull --ff-only origin feature/planificador-previo
node --check probar-importacion-judo.js
node probar-importacion-judo.js
```

El script verifica que el torneo 900001 exista y esté cerrado. Luego copia por SQLite backup el archivo de prueba `C:\Users\oscar\JudoShiai-Custom-Test\prueba-simulador-orden.shi` a `pruebas\ensayo-importacion-aislado-900001.shi`; cambia *Competition* y *Date* solo en esa copia. El original se abre solo para lectura y nunca se escribe. Una vez validada la copia, importa solo al campeonato ID 900001 con modo de ejecución única; no inicia WebSocket, no modifica `.env`, no toca el sorteo, no borra participantes, no crea usuarios de clubes y no modifica los campeonatos 1 y 2.

La importación es idempotente: al repetir el comando se conserva la misma copia y se usa la misma clave de fuente. Si se detectan errores, no habilitar un torneo real. La comprobación final compara activos en la copia frente a importados en la bandeja de prueba.

Panel del ensayo: https://plataforma-judo.vercel.app/admin/campeonatos/900001/inscritos

**Límite del ensayo:** Comprueba lectura/importación/listado con competidores de una copia de prueba, no el comportamiento de JudoShiai durante un evento real ni la deduplicación manual de todas las categorías. La aprobación y el agrupamiento de personas requieren validación administrativa en la página. No habilitar `SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI=1` en el `.env` de producción hasta terminar la prueba.
