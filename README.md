# minimards

A minimalist flashcard web application for studying English vocabulary with spaced repetition. Built with TypeScript and Vite, with no runtime dependencies.

<img width="999" height="801" alt="image" src="https://github.com/user-attachments/assets/7f5ddcfb-6537-424c-94ba-c3bb4e19080f" />

<img width="1038" height="791" alt="image" src="https://github.com/user-attachments/assets/2b3b4617-52b7-4fae-bcea-435f8afa53a8" />


## Features

- Flashcards with word, translation, and optional example sentence and sentence translation
- Automatic translation and example sentence suggestions when creating or editing cards
- Spaced repetition based on a binary SM-2 algorithm
- Audio pronunciation with an audio-only training mode
- Keyboard shortcuts on desktop and swipe gestures on mobile
- Progress analytics including accuracy, mastery breakdown, 14-day activity, streaks, word lookup, and difficult cards
- Local browser persistence with optional private GitHub Gist sync

## Getting Started

Prerequisites: Node.js 18+.

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — start the Vite development server
- `npm run build` — run TypeScript type-checking and build for production
- `npm run preview` — preview the production build locally
- `npm run typecheck` — run TypeScript type-checking without emitting files

To enable the SM-2 debug panel and virtual clock during development:

```bash
VITE_DEBUG=true npm run dev
```

## Training Shortcuts

- `Space` or `A` — replay word audio
- `S` — replay example sentence audio (when revealed)
- `Enter` — reveal hidden word (in audio-only mode) or reveal answer
- `1` or `Left Arrow` — did not remember
- `2` or `Right Arrow` — remembered
- `Esc` — exit training

## Project Structure

```text
src/
  app/       Application state and controllers
  core/      SM-2 algorithm, analytics calculations, and localStorage persistence
  debug/     Optional SM-2 debug state and dock
  services/  GitHub Gist sync, translation, example sentences, speech, and audio feedback
  styles/    Modular CSS stylesheets
  types/     Shared TypeScript definitions
  ui/        Icons, reusable components, and modals
  utils/     DOM and general helpers
  views/     Home, training, and analytics screens
```

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
