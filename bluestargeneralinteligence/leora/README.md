# Leora — Blue Star General Intelligence

Application path: `/bluestargeneralinteligence/leora/`

Leora is the operational agent. Blue Star General Intelligence is the governing intelligence and authorization layer.

## Included
- Mobile-first, installable PWA shell.
- The saved blue plasma-star artwork.
- Explicit browser permission for optional front-camera presence and microphone use.
- Browser speech recognition and spoken responses.
- A same-origin server endpoint contract at `/api/voice/turn`.

## Runtime boundary
The static GitHub Pages site can serve the interface, but GitHub Pages does not execute the Cloudflare Pages Function in `functions/api/voice/turn.js`. The Gemini endpoint becomes live only after the function is deployed on a compatible Cloudflare Pages project and the `GEMINI_API_KEY` secret is configured there. Do not put provider credentials in browser code.

The interface deliberately reports an unavailable reasoning service rather than simulating a successful AI response or claiming a device action occurred. This PWA does not directly control the phone. Any future device action must pass through the user-enabled Android Voice Access bridge and a separate verification step.

## Local verification
Serve this folder over HTTPS or localhost. Camera and microphone permissions require a secure context. Speech recognition support depends on the browser.
