# JamFest 🎸🥁🎤

Ett rytmspel i webbläsaren där man spelar låtar tillsammans, inspirerat av Fortnite Festival.

## Lägg upp på GitHub Pages
1. Skapa ett nytt repo på GitHub, till exempel `jamfest`.
2. Ladda upp alla filer i den här mappen (index.html, app.js, style.css och mappen songs/).
3. Gå till **Settings → Pages → Source: Deploy from a branch → main / (root)** och klicka på Save.
4. Efter ungefär en minut ligger sidan på `https://<ditt-namn>.github.io/jamfest/`.

## Spela
- **Solo**: välj instrument, svårighet och låt, och tryck sedan på STARTA.
- **Tillsammans**: en person klickar på *Skapa rum* och delar koden (eller länken). De andra skriver in koden under *Gå med*.
  Var och en väljer sitt eget instrument och sin egen svårighet. Värden väljer låt och startar.
- Tangenter: **D F J K** för noterna (håll in på långa noter) och **mellanslag** för Overdrive, som ger dubbla poäng.
  På mobil trycker man på banorna. Tryck högt upp på skärmen för Overdrive.
- Om noterna känns ur takt kan du ändra *Fördröjning (ms)* i lobbyn.

Multiplayer går peer-to-peer via PeerJS (gratis publik server för att hitta varandra). Därför behövs ingen egen server.

## Egna låtar
**I webbläsaren:** välj *+ Lägg upp egen låt*, välj en ljudfil och sedan ett av tre sätt att få noter:
- **Automatiskt**: noterna skapas genom att ljudet analyseras.
- **Spela in själv**: du trycker på D F J K i takt medan låten spelas.
- **Importera JSON**: du laddar in en färdig noter-fil.

Låten sparas i din webbläsare. När du spelar i ett rum skickas den automatiskt till de andra spelarna.

**För alla som besöker sidan:** exportera låten (⬇), lägg JSON-filen och ljudfilen i `songs/` och lägg till en rad i `songs/index.json`:
```json
[{ "file": "minlat.json", "title": "Min låt", "artist": "Jag" }]
```

### Format
```json
{
  "title": "Min låt", "artist": "Jag", "bpm": 120,
  "audio": "minlat.mp3",
  "tracks": {
    "guitar": [{ "t": 1.5, "l": 0, "d": 0 }],
    "bass":   [], "drums": [], "vocals": [{ "t": 2.0, "l": 2, "d": 1.2 }]
  }
}
```
`t` = tid i sekunder, `l` = bana 0–3, `d` = längd för håll-noter (0 = kort ton).
`audio` är valfri. Utan ljudfil syntas ljudet från noterna, och då måste noterna ha `m` (MIDI-tonhöjd, för trummor 0=kick, 1=virvel, 2=hi-hat, 3=cymbal). Se `songs/exempel.json`.

Lägg bara upp musik du har rätt att dela.
