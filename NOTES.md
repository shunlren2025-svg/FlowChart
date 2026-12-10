# FlowChart notes

## Run it
- SDK: 58 (the project dependency set and the available Expo Go target are SDK 58; change only if Expo Go on the phone changes.)
- Install: `pnpm install`
- Start the AI helper: `pnpm helper`
- Start Expo: `pnpm start`
- Start the web version: `npx expo start --web` (or `pnpm web`)
- The helper uses `getKey()` on the computer. The phone app never contains the key.
- For local AI answers, put the real key in `flowchart-app/.env` as `OPENAI_API_KEY=...` or set `OPENAI_API_KEY` in the computer environment. Never commit `.env` or paste the key into chat.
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
- The schedule now shows the full six-week date grid, starts repeated assignments on their selected start date, and resets the entry form after saving.
- Added homework photos through the camera/photo picker; the AI is instructed to teach with hints and similar examples instead of giving final answers.
- Fixed the local web AI “Unexpected token” path by using the local helper during development and safely parsing responses.
- Added a first-use chicken guide that explains assignments, Calendar, AI helper, and message app selection.
- Added light/dark theme support using the device or browser color scheme.
- Added separate AI helper modes for planning a student’s day and teaching homework with hints/examples, with safer parsing for Vercel and local AI responses.
- Added draggable hour and minute wheels using 1–24 hours and 1–60 minutes; the week calendar now displays all 24 hours.
- Reworked Messages into an account-connection flow: users choose apps, open each provider’s official sign-in inside FlowChart, and see the sign-in handoff status without storing passwords.
- Added online/offline status. Online mode enables AI, web search, maps, and provider sign-in; offline mode keeps saved schedules and the local planning/homework guide available.
- Added a web service worker and offline page so the published web build can reuse cached pages when the connection drops.
- Added shared AI safety checks for online and local helpers: input/image limits, risky-topic responses, prompt-injection refusal, homework teaching rules, and a required schedule disclaimer.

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
- The message hub lets someone choose accounts and open TeamSnap, Instagram, Gmail, Outlook, or Google Calendar inside FlowChart tabs. No passwords or private messages are copied by the app.
- Current connection status means that the provider sign-in page was opened; it is not yet proof that FlowChart has an OAuth token. Real inbox/message syncing requires a server-side OAuth adapter, secure token storage, provider client credentials, redirect URLs, and approval rules for each service. Instagram messaging is limited to eligible professional accounts, and TeamSnap/Messages need their own supported APIs.
- The phone-only Messages option is intentionally a placeholder until a safe native phone integration is added.
- Offline mode cannot sign in to providers or fetch live AI, holiday, map, or message data; those return when the device reconnects.
- The AI helper safety smoke test passed locally: the helper health endpoint responded and a weapon request returned a safe refusal without calling the model.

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
- Vercel can import the repository at its default root now: the root `vercel.json` installs and exports the Expo app from `flowchart-app`, copies the offline web assets into `dist`, publishes `flowchart-app/dist`, and exposes the server function through the root `api` folder. Add `KEYGEN_URL` and `KEYGEN_TOKEN` in Vercel Project Settings.
