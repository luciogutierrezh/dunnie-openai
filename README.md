# Dunnie 2.0

Versión completa lista para GitHub, Render y Wix.

## Cambios principales

- Inicio más breve y claro para jóvenes.
- Nombre o apodo reducido a una sola palabra.
- Avatar del usuario basado en la primera letra del nombre.
- Input bloqueado cuando el usuario debe elegir opciones.
- Corrección de duplicación visual en Beck y EBIPQ.
- Sin teléfonos, sin servicios externos, sin municipalidades, sin clínicas.
- Sin diagnósticos visibles ni conclusiones clínicas.
- Escalas usadas solo como decisión interna.
- Derivación única a psicologosdunalastair@gmail.com.
- Respuestas más breves.
- Prompt de sistema ajustado para lenguaje adolescente.

## Estructura

- server.js
- package.json
- render.yaml
- config/dunnie.config.json
- config/system-prompt.md
- public/index.html
- public/app.js
- public/styles.css
- public/dunnie-logo.jpg
- public/wix-embed-snippet.html

## Deploy en Render

Build Command:

```bash
npm install
```

Start Command:

```bash
npm start
```

Variables recomendadas:

```text
OPENAI_API_KEY=sk-...
OPENAI_MODEL_PRIMARY_CHAT=gpt-5.4-mini
OPENAI_MODEL_PRIMARY_CLINICAL=gpt-5.4-mini
OPENAI_MODEL_PRIMARY_UTILITY=gpt-5.4-nano
OPENAI_MODEL_FALLBACK_A=gpt-5.4-nano
OPENAI_MODEL_FALLBACK_B=gpt-4.1-mini
```

## Wix

Usa el contenido de:

```text
public/wix-embed-snippet.html
```

cambiando la URL por tu URL real de Render.
