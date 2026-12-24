# Adventskalender

Der ökumenisch Lebendige Adventskalender der Pfarrei St. Maria Magdalena und Christi Auferstehung und der evangelischen Trinitatis Gemeinde Endenich im Advent.

## Address Lookup
You can use [Nominatim](https://nominatim.openstreetmap.org/) to look up latitude and longitude for an address.

Example query for "Bonn":
```
https://nominatim.openstreetmap.org/search?limit=1&format=json&layer=address&q=Bonn
```

## Fotos hinzufügen
1. Die Originale in bester Qualität in den Ordner des Tages hochladen, z.B. `src/photos/2027-12-01/`. Erlaubt sind JPG, PNG, WebP und HEIC (iPhone). GitHub nimmt über die Webseite Dateien bis 25 MB an.
2. In `src/data.yaml` die Dateinamen eintragen und festlegen, welches Foto das Thumbnail ist:
```yaml
  - date: 2027-12-01
    thumbnail: IMG_1234.HEIC
    photos:
      - IMG_1234.HEIC
      - IMG_1235.jpg
```

Ohne `thumbnail` wird das erste Foto genommen. Ein eigenes, verkleinertes `_thumb.jpg` ist nicht mehr nötig, funktioniert aber weiterhin.

`generate_images.js` erstellt daraus die Web-Versionen als WebP: Fotos mit höchstens 1600px und Thumbnails mit höchstens 400px an der längsten Seite. Das passiert automatisch bei `yarn start` und `yarn build`. Nur diese Web-Versionen werden veröffentlicht. Sie liegen in `public/photos/` und werden nicht in Git gespeichert.

Die Originale sind nicht auf der Webseite, aber in diesem öffentlichen Repository sichtbar, inklusive der Metadaten wie z.B. dem Aufnahmeort.
