# MediaHub AT/DE

Alle öffentlich-rechtlichen Mediatheken aus Österreich und Deutschland (ORF, ARD, ZDF, 3sat, arte, BR, SWR, NDR, WDR, MDR, SRF u. a.) in einer App.
Die Daten kommen von [MediathekViewWeb](https://mediathekviewweb.de).

- **iPad:** `https://coco-loki.github.io/mediahub/` in Safari öffnen → Teilen → „Zum Home-Bildschirm“
- **Sony-Fernseher:** in der App „TV Bro“ `https://coco-loki.github.io/mediahub/tv.html` öffnen
- **LG-Fernseher:** im Player am iPad auf „AirPlay / Fernseher“ tippen

## Abgleich iPad ↔ Fernseher ↔ tägliche Mail (einmalig)

1. github.com → Profilbild → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. Name: `MediaHub`, Ablauf: **No expiration**
3. Repository access: **Only select repositories → mediahub**
4. Permissions → Repository permissions → **Contents: Read and write**
5. **Generate token**, den Schlüssel (`github_pat_…`) kopieren
6. In der App: Einstellungen → „GitHub-Schlüssel“ einfügen → Speichern

`config.json` enthält die Favoriten und ob die tägliche Mail ein- oder ausgeschaltet ist.
