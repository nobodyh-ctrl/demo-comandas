# Comandas · Ferreyra & Hijos (demo)

Sistema de comandas para restaurantes: **una sola PWA** con dos experiencias.

- **Mozo (celular)** — abre la mesa, toma el pedido (buscador tolerante a errores + categorías), lo envía a cocina y recibe el aviso de "pedido listo". Funciona sin conexión: el pedido queda en cola y se envía solo, sin duplicarse.
- **Salón y cocina (PC)** — plano en vivo con el estado de cada mesa, tablero de pedidos con alerta sonora, notificación de escritorio y Wake Lock. El admin edita el plano, la carta y los mozos.

Stack: Next.js 15 (App Router, TS estricto) · Tailwind 4 · Supabase (Postgres, Auth, Realtime, Storage, RLS) · Zustand · Fuse.js · dnd-kit · Playwright.

---

## Usuarios de prueba

| Rol | Cómo entra | Usuario | Contraseña |
|---|---|---|---|
| Mozo | `/login` | código **101** (Carla Benítez) | `1234` |
| Mozo | `/login` | código **102** (Mateo Ruiz) | `1234` |
| Mozo | `/login` | código **103** (Lucía Sosa) | `1234` |
| Cocina | `/login/pc` | `cocina@demo.local` | `demo1234` |
| Admin | `/login/pc` | `admin@demo.local` | `demo1234` |

> El mozo escribe su PIN (`1234`); la app lo transforma a `cmd-1234` porque Supabase Auth exige ≥ 6 caracteres (ver *Decisiones*).

## Correr local

```bash
pnpm install
cp .env.example .env.local     # completar claves de Supabase
npx supabase db push --db-url "$SUPABASE_DB_URL"   # aplica supabase/migrations
pnpm seed                      # usuarios, carta con fotos, plano y mesas de ejemplo
pnpm dev                       # http://localhost:3000
```

Verificación:

```bash
pnpm typecheck && pnpm lint && pnpm build
pnpm verificar:rls             # 21 chequeos de seguridad contra la base real
pnpm test:e2e                  # flujo completo mozo → cocina → mozo + sesión persistente
```

`pnpm test:e2e` reinicia la demo antes y después. Para probar el deploy: `E2E_URL=https://... pnpm test:e2e`.

## Reiniciar demo

- Desde la PC: **Administración → Demo → Reiniciar demo** (solo admin).
- Desde la terminal: `pnpm seed`.

---

## Guion de demo (5 minutos)

1. **(0:00) El problema.** "Hoy el mozo anota en papel, camina a la cocina y la cocina grita cuando está listo." Mostrá la PC con el **plano**: 7 mesas ocupadas, colores + íconos, tiempo y total de cada mesa, el resumen arriba.
2. **(0:40) Iniciar turno.** En la PC tocá **Iniciar turno** (se escucha la campanita de prueba): arranca el registro del día y aparece **"● Turno activo"** también en los celulares. Pasá a la vista **Ambos** (tecla `3`).
3. **(1:00) El mozo abre una mesa.** Con el celular del mozo 101: tocá una mesa libre → **4** comensales. Ya está abierta a su nombre (en la PC aparece en el plano al instante).
4. **(1:30) Tomar el pedido en 15 segundos.** Escribí `mila` (+), `muzza` (+), `cafe` (+), tocá la categoría **Bebidas** → Coca (+). Tocá el nombre de un plato para mostrar la foto y la nota rápida "sin sal". **Revisar → Enviar a cocina** → "Enviado ✓".
5. **(2:15) La cocina lo recibe.** En la PC: suena la alerta, la card entra animada, el título de la pestaña parpadea y aparece la notificación. Señalá **las notas resaltadas** y el **reloj de demora** (ámbar a los 15 min, rojo a los 25: mostrá la mesa 7).
6. **(2:50) Listo → aviso al mozo.** Tocá **Empezar** y **Listo** (o arrastrá la card). El celular vibra, suena y muestra **"Pedido listo — Mesa X"**. El mozo toca **Entregado**.
7. **(3:20) Sin señal no se pierde nada.** Poné el celular en modo avión, cargá otro pedido y enviá: "Sin conexión · se envía solo". Sacá el modo avión → llega a cocina una sola vez.
8. **(4:00) La cuenta.** En el celular, pestaña **Cuenta**: lo consumido, total y por persona → **Pidió la cuenta**: en la PC suena el aviso, sale la notificación de Windows y la mesa aparece en "Pidieron la cuenta" → **Cerrar mesa**.
9. **(4:20) Cierre del turno.** En la PC, **Finalizar turno** → resumen (facturado, ticket promedio, por mozo, lo más pedido y todos los movimientos) → **Descargar PDF**.
10. **(4:40) El dueño.** Como admin: **Editar plano** (arrastrar una mesa, rotarla, guardar → se ve en el celular) y **Administración** (marcar un producto "Sin stock": en el celular aparece apagado).
11. **(5:00) Cierre.** "Se instala desde el navegador, no hay que bajar nada de un store, y el mozo no se desloguea nunca."

## Checklist del día de la presentación

- [ ] La noche anterior: **Reiniciar demo** y probar un pedido de punta a punta.
- [ ] Abrir la PC en `/pc`, loguear como `admin@demo.local`, tocar **Iniciar turno** y aceptar las notificaciones. Subir el volumen.
- [ ] Tener los celulares **instalados como app** (Android: "Instalar app"; iPhone: Compartir → Agregar a inicio) y **logueados dentro de la app** (mozos 101 y 102).
- [ ] En cada celular tocar **Activar notificaciones** y aceptar. Probar: bloquear el celular, marcar un pedido "Listo" en la PC → tiene que llegar la notificación del sistema.
- [ ] Probar la red del lugar: indicador **"En vivo"** en verde en PC y celulares.
- [ ] Tener **datos móviles de respaldo** (hotspot del celular para la PC).
- [ ] Grabar un **video de respaldo** del flujo completo (por si falla todo).
- [ ] Cargador para la PC y los celulares; brillo al máximo en los celulares.
- [ ] Desactivar el ahorro de energía en la PC (además del Wake Lock).

---

## Arquitectura y decisiones

- **Turnos y movimientos**: tabla `turnos` (un solo turno abierto, índice único parcial) y `eventos_turno` (lo llenan triggers y `enviar_pedido`: mesa abierta, pedido enviado con ítems, en preparación/listo/entregado con minutos, cuenta pedida, mesa cerrada con el total). `resumen_turno()` calcula el cierre desde los eventos; `finalizar_turno()` lo congela en `turnos.resumen`. Con turno abierto, entrar a la PC ya no bloquea: el sonido se activa con el primer toque. `pnpm verificar:turnos` lo prueba.
- **Estado de mesa derivado**: vista `v_mesas_estado` (`security_invoker`) calcula `libre / ocupada / en_cocina / pedido_listo / cuenta_pedida` desde cuentas y pedidos; nada duplicado.
- **Pedidos idempotentes**: el celular genera `client_id`; `enviar_pedido` (RPC) inserta pedido + ítems en una transacción y devuelve el mismo pedido si se reintenta. Precio siempre desde la carta (trigger), nunca desde el cliente.
- **Seguridad**: RLS en todas las tablas; el mozo ve todo pero solo edita sus cuentas; triggers impiden que un mozo cambie estados de cocina o mueva cuentas; solo admin edita plano, carta y usuarios; la clave secreta solo existe en el servidor (`server-only`); anon no lee nada; registro público deshabilitado; CSP y headers de seguridad. `pnpm verificar:rls` lo prueba.
- **Tiempo real**: un canal Realtime por cliente; cualquier cambio dispara una resincronización completa (debounce), más resync al reconectar, al volver a la pestaña y cada 30 s como red de seguridad.
- **Sesión que no se cierra**: `@supabase/ssr` con cookies de 400 días, `persistSession` + `autoRefreshToken`; el middleware refresca el token. Solo sale con "Cerrar sesión".
- **Offline**: service worker propio (interfaz cache-first, páginas network-first), última foto del local en el dispositivo y cola de pedidos persistente.
- **Notificaciones del celular (Web Push)**: el mozo toca "Activar notificaciones" y el celular se suscribe (`push_suscripciones`, RLS). Cuando la cocina marca "Listo", `POST /api/push/listo` verifica en el servidor que quien llama es cocina/admin y que el pedido está listo, y envía con VAPID a los celulares del mozo; el service worker muestra la notificación aunque la app esté cerrada. Android: Chrome, instalada o no. **iPhone: solo con la app instalada en inicio (iOS 16.4+)**. Al cerrar sesión se desuscribe el celular. Variables: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **PIN de mozo**: Supabase Auth exige ≥ 6 caracteres; el PIN se transforma de forma determinística (`cmd-<pin>`). No agrega ni quita seguridad respecto del PIN: la defensa contra fuerza bruta es el rate limit de Auth. Para producción real conviene PIN de 6 dígitos.
- **Build con webpack**: Turbopack no pudo bajar Google Fonts en la máquina de desarrollo; `dev` y `build` usan webpack.

## Créditos

Fotos de productos e identidad: generadas con Magnific (Freepik) en un estilo único de fotografía de bodegón. Local ficticio.
