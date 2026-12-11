# Voice Barks — Recordings

The game ships with formant-synth fallback, so it works out of the box.
To add real recorded voices:

1. Record 4–8 clips per category, 0.5–2s each, mono 24kHz 96kbps MP3
2. Name: `assets/barks/<category>/<category>_01.mp3`, etc.
3. Register in `assets/barks/manifest.json`:

```json
{
  "greet": [ { "key": "greet_01", "file": "assets/barks/greet/greet_01.mp3" } ],
  "farewell": [ ... ]
}
```

Categories the game uses: `greet`, `farewell`, `buy`, `refuse`, `surprised`, `angry`, `laugh`, `pain`, `warn`, `police`, `celebrate`.

Reference phrases (Sierra Leonean flavour):

- Greet: "Good morning", "How di body?", "We dey", "Hello-o"
- Farewell: "Okay, later", "See you", "Take care"
- Buy: "Thank you, God bless", "Come again", "Small small"
- Refuse: "No, sorry-o", "I no get", "Not today"
- Surprised: "Ah!", "Wetin happen?", "Oh-o!"
