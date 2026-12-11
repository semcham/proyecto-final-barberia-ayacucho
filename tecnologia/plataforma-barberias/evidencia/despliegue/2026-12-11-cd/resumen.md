# Despliegue continuo por extracción en la EC2 (009, fase 7): corridas 133 a 135

- **Fecha:** 2026-12-11.
- **Fuente:** el registro `publicaciones.jsonl` del actualizador de la EC2. El responsable copió aquí las tres líneas,
  que no contienen rutas, IPs ni tokens:
  [`publicaciones-extracto.jsonl`](publicaciones-extracto.jsonl).
- **Qué mide (SC-010):** el tiempo desde el fin de la corrida verde de la CI (`finCi`) hasta que el `version.json`
  servido muestra el nuevo SHA (`publicado`). **Umbral:** menos de 15 minutos (900 s).

## Resultado

| N.º | Corrida de la CI                                                                                         | Commit    | Resultado                                                                          | Desde el fin de la CI | Cumple SC-010 |
| --- | -------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------- | --------------------- | ------------- |
| 133 | [48818412391](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/runs/48818412391) | `fa14d88` | **fallido**, etapa `desplegar`: `desplegar.sh` terminó con 23 (`rsync`)            | —                     | —             |
| 134 | [48830831097](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/runs/48830831097) | `67a2a8d` | publicado, después de devolver `backend/dist` al usuario a mano                    | 267 s                 | Sí            |
| 135 | [48861611886](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/runs/48861611886) | `ea7d7b0` | publicado **sin intervención**, con la corrección T145c (`e8276b7`)                | 291 s                 | Sí            |

## Por qué falló la 133

`preparar-backend` corre como root, monta `./backend` y su `npm run build` deja `backend/dist` con dueño root.
`rsync --delete`, que corre como `ubuntu`, no puede borrarlo y termina con código 23. Se corrigió en T145c:
`desplegar.sh` excluye `/backend/dist` del `rsync`, y `despliegue-aws/test/configuracion.test.mjs` lo vigila.

## Límites

- Son 2 mediciones de tiempo. La 134 se publicó después de un arreglo manual de permisos; su tiempo sí es el del
  actualizador.
- "Una corrida roja o de otra rama no se publica" lo cubren las pruebas de `despliegue-aws/test/actualizador.test.mjs`,
  pero no se observó en la EC2.
- En producción, la IP real en Nginx y `PUBLICO_LIMITE_POR_MINUTO=120`: comprobación manual del 2026-12-11, sin archivo
  de evidencia.
