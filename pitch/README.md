# Pitch

- `MidsemRadar_Pitch.pptx`: the deck, 15 slides with Morph transitions and 277 animations. Each slide's speaker notes hold the spoken script with absolute timings (about 4:55 in total).
- `MidsemRadar_Pitch.pdf`: the PDF the hackathon rules require (exported from PowerPoint).
- `PITCH_SCRIPT.md`: the same script in one file, plus the demo run-sheet, fallbacks and likely judge questions.
- `deck/`: how the deck is built. Run `node build_deck.js` (pptxgenjs), then `python animate.py` (adds the transitions and animations). `capture_screens.py` takes the app screenshots.

The demo (slides 6–10) is meant to be shown live in the app; the slides are the backup.
