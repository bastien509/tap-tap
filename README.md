# Tap-Tap 🚌 — a daily route puzzle for Reddit

Every day the city gets a new map. You drive a hand-painted **tap-tap** (the colourful shared buses of Haiti) through the streets, pick up riders, drop each one at the stop of their colour, and bring the bus back to the **GARAJ**, in as few moves as you can.

When you finish, you see **where every other driver in the community went today**, as a glowing heat map of the city.

## How to play

1. Tap **Start driving** on today's post.
2. **Drag the tap-tap** along the streets, or tap the next street. On a keyboard, use the arrow keys or WASD. **Undo** and **Restart** are free.
3. Drive past a rider to pick them up. **Your tap-tap has limited seats.** When it is full, riders wait.
4. Riders get off at the stop with their **colour and symbol** (● ▲ ■ ◆).
5. When everyone is home, drive back to the **GARAJ**. Fewer moves is better. **Par** is the best possible score.
6. **Watch the fuel.** The tank holds par plus a little room for mistakes. **Undo moves the bus back, but burned fuel stays burned.** If the tank runs dry before you are home, the tap-tap stalls and you fill up for a new try. Your number of tries is part of your result.

| Street | Meaning |
|---|---|
| Plain street | 1 move |
| Mud (×2) | 2 moves |
| Arrow | One way: you can only drive in the arrow's direction |
| Houses, palms, market stalls | Blocked |

## The week

| Day | Theme | What changes |
|---|---|---|
| Monday | Morning Run | Small city, 2 colours, easy start |
| Tuesday | Market Day | Market stalls block the streets |
| Wednesday | One-Way Wednesday | One-way streets |
| Thursday | Rainy Season | Mud costs 2 moves, 3 seats |
| Friday | Carnival Night | 4 colours, only 2 seats |
| Saturday | Big Haul | 6 riders |
| Sunday | Grand Tour / **Community Sunday** | The most upvoted player-made route of the week, or the hardest generated city |

## Made for Reddit communities

- **Daily posts**: the app posts the day's route automatically (scheduler, every day at 00:01 UTC).
- **City heat map**: after you finish, see every driver's route on the map. It updates live as others finish (Realtime).
- **Result card**: moves vs. par, stars, tries, your rank, a histogram of how the whole community drove, the community's average, first-try rate and how many tap-taps ran out of fuel, and a countdown to tomorrow's route.
- **Feed teaser**: the post in the feed shows today's city, how many drove, and how many found par. After you play, it shows the city heat map.
- **A small story every day**: riders have names, stops are real places with painted Kreyòl signs (MACHE, LEKÒL, PLAJ…), and each day opens with a dispatch line like “Jacques has a big day at the harbour.” Rainy Season has rain on the map; Carnival Night has bunting.
- **Share in the comments**: one button posts a spoiler-free result to the thread (for example `🚌 Tap-Tap #12 — 18 moves (par 18) ⭐⭐⭐`). It only posts when you press it.
- **Streaks and flair**: playing each day builds a streak. Perfect routes earn titles (Passenger → Driver → Captain → Road King) that show as your user flair.
- **Route builder (UGC)**: players paint their own neighbourhoods, place riders and stops, and post them. The builder proves every map can be solved and computes its par. The most upvoted route of the week becomes **Community Sunday** for everyone, credited to its maker.
- **Top drivers** for each day, with snoovatars.

## Fair play

- Every route is **replayed on the server** with the same engine the client uses. Impossible moves, unfinished routes and invented scores are rejected.
- Only your **first** finished route counts for the board. You can replay any day as practice.
- The heat map stays hidden until you finish, so nobody sees spoilers.
- Each day's city is generated from the date. A solver (Dijkstra over position + rider states) checks that it can be solved, computes the exact par, and picks the candidate where the seat limit matters most.

## Accessibility

- Riders and stops use **colour and a symbol**, so the game works for colour-blind players.
- Full keyboard play (arrows / WASD, Z to undo). Buttons are at least 40 px.
- Light and dark themes follow the system. Respects reduced motion.
- **Sound is off by default**, has a mute button, and stops when the page is hidden.

## Tech

- Devvit Web (`@devvit/web`), React 19, Tailwind 4, Vite, Hono server, TypeScript.
- Redis for results, streaks, heat maps, histograms and leaderboards. Realtime for the live city counter.
- Scheduler (daily post), trigger (post on install), menu items for moderators, user actions (comment and subscribe, only on a button press).
- No external HTTP requests and no AI calls at runtime.
- Font: [Bungee](https://github.com/djrrb/Bungee) by David Jonathan Ross, SIL Open Font License 1.1 (`public/fonts/OFL-Bungee.txt`).

## Fetch Domains

None. The app makes no external requests.

## For moderators

- **Tap-Tap: post today's route**: posts today's puzzle now (normally automatic).
- **Tap-Tap: post the route builder**: posts the builder so players can make routes for Community Sunday.

## Development

```bash
npm install
npm run test:unit   # engine + server tests
npm run mock        # local test server: http://localhost:8787/splash.html?mock
npm run dev         # playtest on Reddit
```

The local test server (`tools/mock-server.ts`) runs the real API with in-memory storage and fake drivers. It is not part of the app.

## Credits and licence

Tap-Tap is released under the MIT licence (see `LICENSE`).
The project started from Reddit's [devvit-template-react](https://github.com/reddit/devvit-template-react) (BSD-3-Clause, © Reddit Inc.); its build setup (Vite, TypeScript configs) remains. The Bungee font is under the SIL Open Font License 1.1.
