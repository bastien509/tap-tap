# Devpost submission — Tap-Tap (draft)

> Draft for the Reddit Game of the Day hackathon. Fill the links in before submitting
> (deadline Tue Dec 8, 2026, 6:00 pm PT). Do not run `devvit publish`.

## Links to fill in

- App listing: https://developers.reddit.com/apps/tap-tap-daily
- Demo subreddit (public, < 200 members): r/________
- Demo post: https://www.reddit.com/r/________/comments/________
- Video (YouTube, public, < 1 min): ________
- Code: https://github.com/bastien509/________

## Tagline

A daily route puzzle: drive a hand-painted Haitian tap-tap, bring everyone home, and see how the whole community drove the same city.

## Inspiration

In Haiti, tap-taps are shared buses painted in bright colours and hand-lettered signs. The driver knows the city, decides who to pick up first, and never wastes a drop of fuel. We turned that daily skill into a bite-sized puzzle you can play in a Reddit post.

## What it does

Every day the subreddit gets a new city. You drive the tap-tap through the streets, pick up riders, drop each one at their stop (the market, the school, the harbour…), and return to the garage in as few moves as possible.

- **The twist is the seats.** Riders board automatically, and a full bus leaves people waiting, so the order of your route is the puzzle.
- **Fuel adds tension.** The tank holds par plus a little room. Undo moves the bus back, but burned fuel stays burned. Run dry and you stall, refill and try again.
- **Par is exact.** A solver proves every city is solvable and computes the best possible score.
- **A theme for every weekday**: Market Day stalls, One-Way Wednesday, Rainy Season mud, Carnival Night, Big Haul, and the Sunday Grand Tour.

## How it brings the community together

- **City heat map.** When you finish, you see where every driver went today, updating live as others finish. Your solo puzzle becomes a picture of the whole subreddit.
- **Community stats**: rank, how many found par, first-try rate, how many tap-taps ran dry, and a move histogram.
- **Comments.** One button shares a spoiler-free result card in the thread, so the discussion fills with routes and streaks.
- **Streaks and flair.** Daily play builds a streak; perfect routes earn titles (Passenger → Driver → Captain → Road King) shown as user flair.
- **Community Sunday.** Players build their own neighbourhoods in the route builder. The builder proves each map is solvable and computes its par. The most upvoted route of the week becomes Sunday's puzzle for everyone, credited to its maker.

## How we built it

- Devvit Web: React 19, Tailwind 4, Vite on the client; Hono on the server.
- Redis for results, streaks, heat maps, histograms and leaderboards; Realtime for the live heat map; Scheduler for the daily post; a trigger posts on install; moderator menu items; user actions only on a button press.
- The puzzle engine is shared by client and server. Each city is generated from the date, then a Dijkstra search over (position × every rider's state) proves it is solvable, finds the exact par, and picks the candidate where the seat limit matters most.
- The server replays every submitted route with the same rules, so scores cannot be faked; only the first finished route counts.
- 13 automated tests: 28 consecutive days generated and checked, random play never beats par, cheating routes are refused, fuel limits, streaks, community map validation.
- No external requests and no AI at runtime.

## Challenges

- Making a generated puzzle feel hand-made: we generate several candidate cities per day and keep the one where the seat limit forces the most interesting ordering.
- Adding tension without frustration: fuel with free undo (but no refund) keeps mistakes meaningful while restarts stay instant.
- Fitting a full game into the inline feed rules: taps only, no scrolling, fast first paint, expanded mode only on a tap.

## Accomplishments

- Every daily city is proven fair, with an exact par.
- A collective layer (heat map, stats, Community Sunday) that grows with the community instead of needing new content from us.
- An identity people remember: painted tin roofs, Kreyòl signs, the tap-tap itself.

## Accessibility

Colour plus symbol for every rider and stop, full keyboard play, light and dark themes, reduced-motion support, and sound off by default with a mute button.

## What's next

Seasonal events (Kanaval week), weekly leagues, and more vehicles with different seats and fuel.

## Testing instructions for judges

1. Open the demo post and tap **Start driving**.
2. Drag the tap-tap (or use arrow keys). Pick up riders, drop them at their colour stop, return to the GARAJ.
3. Finish to see your result card and the city heat map. Try **Drive it again (practice)** to replay.
4. Moderators: the subreddit menu has **Tap-Tap: post the route builder** to try Community Sunday maps.

---

## Video script (under 60 seconds)

| Time | Picture | Voice |
|---|---|---|
| 0–5 s | Reddit feed scrolls; the Tap-Tap post with today's painted city | “Every day, your subreddit gets a new city.” |
| 5–15 s | Tap Start; drag the tap-tap; riders hop on; “Full!” message | “Pick up riders, but your tap-tap only has two seats.” |
| 15–23 s | Drop-off at MACHE with a pop; fuel gauge drops | “Drop everyone at their stop, and watch the fuel.” |
| 23–28 s | Tank runs dry: “Out of fuel!” → Fill up and try again | “Run dry, and you try again.” |
| 28–40 s | Perfect route ★★★, then the city heat map lights up | “Then see how the whole community drove the same city.” |
| 40–48 s | Share result → comment appears in the thread; streak flair | “Share your result, keep your streak, earn your title.” |
| 48–56 s | Route builder → a player's map becomes Community Sunday | “And the best player-made route becomes Sunday's puzzle.” |
| 56–60 s | Logo + “A new route every day on Reddit” | “Tap-Tap. A new route every day.” |
