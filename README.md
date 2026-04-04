# Dunnie optimized

Versión optimizada para pruebas con arquitectura híbrida de modelos.

## Qué incluye

- widget visual con logo integrado
- backend seguro con OpenAI API
- routing de modelos por tipo de tarea
- fallback automático entre modelos
- fallback local seguro si no hay cuota o falla la API
- estructura lista para crecer

## Modelos

- conversación libre: OPENAI_MODEL_PRIMARY_CHAT
- impresiones delicadas: OPENAI_MODEL_PRIMARY_CLINICAL
- correos y tareas utilitarias: OPENAI_MODEL_PRIMARY_UTILITY
- fallback A y B automáticos

## Recomendación para pruebas

- OPENAI_MODEL_PRIMARY_CHAT=gpt-5.4-mini
- OPENAI_MODEL_PRIMARY_CLINICAL=gpt-5.4
- OPENAI_MODEL_PRIMARY_UTILITY=gpt-5.4-nano
- OPENAI_MODEL_FALLBACK_A=gpt-5.4-nano
- OPENAI_MODEL_FALLBACK_B=gpt-4.1-mini

Si quieres gastar todavía menos, deja el clínico también en gpt-5.4-mini.

## Cómo correr

1. Copia .env.example a .env
2. Agrega OPENAI_API_KEY
3. npm install
4. npm start

## Archivos clave

- server.js
- config/dunnie.config.json
- config/system-prompt.md
- public/index.html
- public/app.js
- public/styles.css

## Wix

Usa el archivo public/wix-embed-snippet.html como base para incrustarlo por iframe.
