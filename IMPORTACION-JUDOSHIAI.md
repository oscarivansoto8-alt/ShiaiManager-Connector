# Importación de competidores JudoShiai → Plataforma de Judo

La importación está **desactivada por defecto**. No modifica el archivo `.shi`, la programación de combates ni las inscripciones web. Los registros van a la tabla privada `inscripciones_judoshiai` y aparecen como *pendientes* de revisión por el administrador.

## Configuración del Connector (`.env`)

Con JudoShiai cerrado, confirma que el archivo `.shi` correcto exista y que la competición en el menú Torneo corresponda al campeonato de la web.

```dotenv
SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI=1
JUDOSHIAI_SHI_PATH=C:\\Ruta\\Del\\Campeonato\\mi-torneo.shi
JUDOSHIAI_CAMPEONATO_ID=1
JUDOSHIAI_TORNEO_ESPERADO=judo padre
```

**Importante:** un torneo de pruebas con nombre distinto NO se importa a `judo padre`, aunque indiques ID 1. El nombre debe coincidir tanto con Supabase como con el campo *Competition* del archivo `.shi`. No cambiar `JUDOSHIAI_SHI_PATH` a una ruta de un torneo distinto para forzar una importación.

Reinicia el Connector después de modificar el `.env`. Se ejecuta la lectura cada 30 segundos, con SQLite abierto solo para lectura. El modo de importación requiere el paquete `better-sqlite3` que ya figura en las dependencias.

## Validación

En la web, abre **Administrador → campeonato → Inscritos → Importados desde JudoShiai**.

1. Las fichas nuevas están en **pendiente** hasta comprobar nombre, apellido, club, categoría, año de nacimiento y género.
2. Si ya existe ese nombre y club entre inscritos web, usa **Vincular sin duplicar** (o corrige los datos y comprueba de nuevo).
3. Un registro independiente validado puede aprobarse como participación externa, sin crear usuario de club ni fila en `inscripciones` tradicional.
4. Si JudoShiai modifica un registro, el cambio lo devuelve a pendiente.
5. Si desaparece del archivo, se señala como retirado; conserva historial y no se aprueba.

La unidad importada es **una fila de la tabla competitors de JudoShiai** y su categoría. Si la misma persona figura dos veces para Sub18 y Sub21, ambas participaciones quedan representadas por separado; la identidad común no se presume solo por el nombre.

**Limitaciones actuales:** la categoría real se toma de `category` o, si falta, de `regcategory`. El sexo puede no estar en la tabla original y requerir revisión. El peso en kilogramos es el peso real (si existe), no el límite de categoría. No se realiza aprobación automática, ni inserción automática en `deportistas` o `inscripciones` con cuentas ficticias. La exportación CSV existente se mantiene limitada a inscripciones de la web para evitar reimportar duplicados.
