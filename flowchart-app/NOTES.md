# FlowChart notes

## Run it
- SDK: 58 (the project dependency set and the available Expo Go target are SDK 58; change only if Expo Go on the phone changes.)
- Install: `pnpm install`
- Start the AI helper: `pnpm helper`
- Start Expo: `pnpm start`
- Start the web version: `npx expo start --web` (or `pnpm web`)
- The helper uses `getKey()` on the computer. The phone app never contains the key.
- For local AI answers, either put `OPENAI_API_KEY=...` in `flowchart-app/.env`, or put `KEYGEN_URL=...` and `KEYGEN_TOKEN=...` there so the helper can retrieve the AI key from Keygen. The same names can be set in the computer environment. Never commit `.env` or paste any secret into chat.
- `KEYGEN_URL` must be the Keygen JSON API endpoint that returns the AI key, not the service's normal web homepage. The helper accepts a key in `key`, `apiKey`, `value`, `secret`, or the same fields under `data`.
- The app connects to the helper at the computer's local Wi-Fi address. If using Expo Tunnel, set `EXPO_PUBLIC_HELPER_URL` to a reachable HTTPS/tunnel URL.

## Done
- Saved the project brief in BRIEF.md.
- Built the schedule-first FlowChart MVP with local phone storage.
- Added an AI Homework Helper screen with Thinking state, safe assumptions, choices, and the required disclaimer.
- Added a small Node helper that sends the brief's AI instructions with every request.
- Added Messages as a clear placeholder for the next integration.
- Added a Calendar tab with day sections, visible times, and repeating plans.
- Added Never / Every day / Every week choices when creating an assignment.
- Added desktop-friendly web typing and a browser voice recorder that transcribes into the AI question box.
- Added device-location detection with a country holiday lookup for the detected country.
- Added a mini date picker inside the assignment form.
- Added location suggestions while typing and Google Maps “Start map” links.
- Added a message-app connection hub for TeamSnap, Instagram, Messages, Gmail, and more.
- Updated the logo to an FC thunderbolt mark.
- Removed the extra “What makes FlowChart different” and AI intro cards.
- Added a Guide tab explaining assignments, Calendar, AI homework help, and message app selection.
- Added multi-date assignment selection and accepted both AM/PM and 24-hour time input.
- Added homework photos through the camera/photo picker; the AI is instructed to teach with hints and similar examples instead of giving final answers.
- Fixed the local web AI “Unexpected token” path by using the local helper during development and safely parsing responses.
- Added a first-use chicken guide that explains assignments, Calendar, AI helper, and message app selection.
- Added light/dark theme support using the device or browser color scheme.
- Added an Explore tab with a working DuckDuckGo handoff, official website links for TeamSnap, Instagram, Gmail, Outlook, and Google Calendar, and saved app selections.
- Added in-app browser tabs so DuckDuckGo and connected websites stay inside FlowChart. Expo Go uses `react-native-webview`; the web build uses an embedded frame when the destination permits embedding.
- Added a built-in 25-minute focus timer and kept progress visible on the My flow screen.
- Expo produces the web HTML and JavaScript bundle. C++ is not used in the browser because browsers cannot run native C++ directly; add it later only as a compiled Expo native module when a platform-specific feature truly needs it.
- Fixed GitHub Pages installs by removing the Windows-only pnpm store path from `.npmrc`; GitHub Actions now uses its own Linux package cache.
- Added the optional C++ source in `flowchart-app/native/flowchart_core`. It is for future native builds and does not affect Expo Go or web.

## Maybe Later
- Day Streak to keep people engaged.

## Web and Vercel
- Web uses the same SDK 58 and the Expo web packages: `react-dom`, `react-native-web`, and `@expo/metro-runtime`.
- On web, FlowChart stays inside a centered phone-sized frame about 400px wide. Expo Go keeps its original full-screen phone layout.
- Web AI requests go to `api/ai.mjs`. Expo Go continues to use the local computer helper.
- Vercel builds with `npx expo export -p web`, serves `dist`, and rewrites all routes to `/` using `vercel.json`.
- In Vercel Project Settings → Environment Variables, add `KEYGEN_URL` and `KEYGEN_TOKEN` for the Production environment (and Preview if needed). No other Vercel setting is required.
- The Vercel function reads those variables only on the server, calls `getKey()`, and sends the resulting key to OpenAI. Neither secret is in the app or repository.
- Deploy with `vercel` or connect the GitHub repository in Vercel. The saved export was verified locally with `npx expo export -p web`.

## Next
- Connect Messages to TeamSnap (or a similar service) after the core demo is tested.
- Test the helper with messy, incomplete notes and review AI answers before filming.
- For voice notes on a laptop or PC, use a current Chrome or Edge browser and allow microphone access when asked.
- Location and holiday lookup need location permission and an internet connection. If permission is declined, the calendar keeps the US preset.
- The message hub UI is ready, but real inbox imports require each provider's OAuth app credentials and permission flow; no passwords are stored by FlowChart.
- Message app selection is now a single picker instead of a list of connection cards. Actual provider sign-in/import still needs OAuth credentials for each service.

## Live run
- Expo is started in the background with live reload.
- Current Expo link: `exp://10.0.0.205:8081`
- Current helper address: `http://10.0.0.205:8787`
- Scan the saved QR page in `flowchart-app/flowchart-qr.html`.
- The helper health check passed. Metro is listening, but this restricted session returned a Metro `transformFile` error for the first bundle request; run `npx expo install --fix` and restart Expo from a normal Node/npm terminal if the phone shows a bundle error.

## Requested checks
- `npx create-expo-app@latest` could not run because this computer session does not expose npm/npx and the bundled one-off package runner is blocked by a Windows profile restriction.
- The project was created in place with the Expo blank-project files and the compatible SDK 58 dependency set.
- Run `npx expo install --fix` and `npx expo-doctor` from a normal Node/npm terminal on the computer before the first phone run if those commands are available there.
