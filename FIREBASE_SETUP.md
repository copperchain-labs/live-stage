# Configurar Cuenta de Google + Nube Gratis en Live Stage (3 minutos)

**Live Stage** funciona 100% offline desde el minuto 1, y para activar **Login con Google + Amigos + Grupos en tiempo real + Moderación del Catálogo Principal** con toda tu banda de alabanza (gratis con Firebase Spark):

1. Entrá a **https://console.firebase.google.com/** con tu cuenta de Google y tocá **Crear un proyecto** → nombre `live-stage` (podés desactivar Analytics).
2. En el menú izquierdo:
   - **Compilación → Authentication → Comenzar → Proveedores → Google → Habilitar** (elegí tu mail de soporte y Guardar).
   - **Compilación → Firestore Database → Crear base de datos → Modo producción → Elegir región `southamerica-east1` (São Paulo)**.
   - En la pestaña **Reglas** de Firestore, pegá el contenido de `firestore.rules` y tocá **Publicar**.
3. En **Configuración del proyecto (rueda dentada arriba a la izquierda) → Tus apps → Ícono Web `</>`** → poné `Live Stage Web` → copiá el objeto `firebaseConfig` (`apiKey`, `authDomain`, `projectId`, etc.).
4. Pegá ese JSON en **Live Stage → Perfil → Conectar Nube (Firebase)** (o guardalo en `web/cloud-sync.js` en `DEFAULT_FIREBASE_CONFIG` antes de compilar el APK para que toda tu banda ya entre directo con Google sin configurar nada).
5. Para ser **Administrador del Catálogo Principal** (aprobar canciones propuestas por tus compañeros), en Firestore entrá a `users/{tu_uid}` y cambiá `role` de `"member"` a `"admin"`.
