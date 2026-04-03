# Dunnie · OpenAI secure app

Aplicación web con frontend embebible y backend seguro para OpenAI.

## Qué incluye

- widget visual con el logo integrado
- flujo Dunnie basado en tu guía
- backend seguro con OpenAI Responses API
- estructura separada para poder perfeccionarla más adelante
- archivos listos para Render + iframe en Wix

## Estructura

- `server.js` servidor Express y endpoint seguro `/api/respond`
- `config/dunnie.config.json` personal del colegio, niveles y escalas
- `config/system-prompt.md` instrucciones centrales de Dunnie
- `public/index.html` interfaz
- `public/app.js` lógica del frontend
- `public/styles.css` estilos
- `public/dunnie-logo.jpg` logo
- `public/wix-embed-snippet.html` ejemplo de iframe
- `.env.example` variables de entorno

## Cómo correr localmente

1. Instala Node 18 o superior
2. Duplica `.env.example` a `.env`
3. Pon tu clave de OpenAI en `OPENAI_API_KEY`
4. Instala dependencias:

```bash
npm install
```

5. Inicia:

```bash
npm start
```

6. Abre:

```bash
http://localhost:3000
```

## Cómo subir a Render

1. Sube esta carpeta a un repo de GitHub
2. En Render crea un `Web Service`
3. Usa:
   - Build Command: `npm install`
   - Start Command: `npm start`
4. En variables de entorno agrega:
   - `OPENAI_API_KEY`
   - `OPENAI_MODEL=gpt-5.4`
5. Deploy

## Cómo incrustar en Wix

Usa el contenido de `public/wix-embed-snippet.html` cambiando la URL por la de Render.

## Notas importantes

- La API key nunca debe ir en el frontend
- Esta app usa backend propio, porque OpenAI recomienda mantener la clave solo en servidor
- El comportamiento no es una copia literal de ChatGPT. Es una integración vía OpenAI API con instrucciones específicas para Dunnie
- La app no guarda conversaciones en base de datos
- Puedes perfeccionarla editando:
  - `config/system-prompt.md`
  - `config/dunnie.config.json`
  - `public/app.js`

## Próximas mejoras posibles

- panel de administración para actualizar STAFF
- analytics básicos
- streaming de respuestas
- logging seguro
- historial efímero por sesión
- selector español/inglés
- moderación adicional server-side
