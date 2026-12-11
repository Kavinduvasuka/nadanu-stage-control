# Nadanu Stage Control — browser adaptation

This adaptation retains the compiled React renderer, CSS and show engine recovered from the supplied NetchX Stage Control v1.2.0 installation archive. Original application author: NetchX Solutions; original package declares ISC. Nadanu branding replaces the original logos. This is an adapted compiled build, not the original editable React source tree.

## Run
Serve this folder through HTTPS (GitHub Pages) or localhost; opening index.html directly as a file will not work. On Windows, with Python installed: `py -m http.server 8080` then visit http://localhost:8080. Use a modern desktop Chromium browser. Import MP4 cues and audio tracks, choose Browser projector window in settings, open output, drag the popup to the projector, and use its Enable sound / fullscreen button. Run a rehearsal first. The cue engine and original player support agenda ordering, preview, GO, TAKE, blackout, branding, default backgrounds, video transitions, and music controls. Browser storage retains imported files and show metadata (subject to browser quota/eviction). No server or media uploads are used.

## Limitations
Static browser adaptation only. The original remote WebSocket relay, paired phones, remote file browsing, audience lights/QR relay, embedded external website projection, and native display selection cannot operate in this build. The original UI still contains their controls, but unsupported operations report an error. Output uses a same-browser popup rather than an Electron native window. Browser autoplay, popup restrictions, codecs and fullscreen permissions apply. Use one controller tab; simultaneous independent shows can share saved local metadata. No CS Connect authentication integration. Browser smoke test was blocked by the runtime's browser policy; syntax and engine logic checks only. Do not rely on it for a live event before a full rehearsal.

## Deployment
Copy all contents into the existing nadanu-stage-control repository (replace its old index.html), commit and push. Enable GitHub Pages from main / root. Only publish if you are authorized to distribute the supplied original application code and third-party assets.
