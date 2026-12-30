<img src="public/logo.svg" alt="A shield with a face pressing a barbell overhead" width="150">

# Swole Operations Center

24/7 threat monitoring for your gains. It reads your [Hevy](https://www.hevyapp.com) workouts the way a security operations center reads logs, then opens tickets against you.

![The console](docs/1-console.png)

- **Security score.** One number out of 10. Every open ticket shows how many points it takes off. Green is good, yellow needs work, red is bad.
- **Body map.** Muscles without work for 8 days turn red. Indirect work counts, so a barbell squat keeps your core off the list. Tap a muscle to see its parts named.
- **Strength clearance.** All-time bests and today's estimated max for bench, squat, deadlift and overhead press, and an access level from Guest to Root. Levels are based on [809,986 powerlifting competition entries](https://pubmed.ncbi.nlm.nih.gov/39060209/). Bodyweight, age and comparison group stay in the browser.
- **Missions.** Three small goals built from the lifter's own habits, new every Monday, plus a bigger monthly challenge. They earn Bronze badges that trade up through Silver, Gold, Plated, Jacked, Beast and Titan to Fully Swole, about 5 years away. Backfilled workouts don't count: Hevy says when each one was saved. None of it changes the score.
- **Milestones.** Badges for plates on the bar, streaks, Big 3 total (best squat, bench and deadlift added up) and workouts logged.
- **Year in review.** An annual security audit for every year with 5 or more workouts, plus one for the whole log: lift upgrades, workouts by month, streaks, outages and a picture to share.
- **Share my score.** Sends your score and top ticket. The link opens a separate page with your results, which travel inside the link itself. That page never loads the visitor's own data. On phones the browser's own Share button sends the same link.
- **18 detection rules.** Leg day outage, brute-force attack (same weight, no progress), curl flood, impossible travel (16 sets in 9 minutes) and more. Every ticket says what is wrong in plain English, what to do about it, what the security term means and when the rule is wrong.
- **Credit where it's due.** A steady weekly split, balanced training, records and long streaks are praised, not flagged.
- **You can't close a ticket.** Only lifting closes it. You can file an excuse. It will be noted. The ticket remains open.
- **Incident report.** One image to send to whoever will judge you, excuses included.

Built for Hevy Labs 2026, category Funniest idea. It is an independent companion, not operated or endorsed by Hevy.

## Try it

Open the site: sample data loads at once, with no account. Press **Connect Hevy** to use your own log. Access is read-only.

## How it works

| Part | Job |
| --- | --- |
| `public/engine.js` | The rules. Pure functions, run in the browser |
| `public/console.js`, `public/body.js` | The interface and the muscle map. No framework, no build step |
| `public/review.js`, `public/audit.js` | Year in review: the sums and the page |
| `public/friend.js`, `public/friend.html` | Shared links: writing, checking and showing them |
| `src/app.js` | Hevy OAuth and the data routes |
| `src/worker.js`, `src/node-server.js` | Thin wrappers for Cloudflare Workers and for Node |

- There is no database. Hevy's tokens sit in the lifter's own cookie, encrypted with AES-GCM. The client secret never leaves the server.
- The server removes notes, descriptions and photos before passing workouts on. Analysis happens on the lifter's device. No AI service is involved.
- It reads the last 180 days, 300 workouts at most, plus the full history of the four big lifts for all-time bests. That is at most 47 requests per visit, with a 5 minute cache in the browser tab. Hevy's limit is 1,000 requests per 5 minutes per server IP address.
- Year in review reads the whole log, 100 workouts per request, when its tab is opened and once per device to count badges.
- There are no runtime dependencies.

## Deploy to Cloudflare Workers (free plan)

1. Put your contact email in `public/privacy.html`.
2. `npx wrangler@4 login`, then `npm run deploy`. Note the address it prints.
   If your address differs, change it in the `og:` lines of `public/index.html` too.
3. At [developers.hevy.com/apps](https://developers.hevy.com/apps), create an OAuth app with redirect URI `https://YOUR-ADDRESS/oauth/callback` and scopes `read-workout` and `read-exercise` only.
4. Set three secrets. Each command prompts for the value:

```
npx wrangler@4 secret put HEVY_CLIENT_ID
npx wrangler@4 secret put HEVY_CLIENT_SECRET
npx wrangler@4 secret put SESSION_SECRET      # paste the output of: openssl rand -hex 32
```

To run it on your own machine: copy `.env.example` to `.env`, fill it in, add `http://localhost:3000/oauth/callback` as a second redirect URI, then `npm run dev`. Behind a reverse proxy, set `APP_URL` to the public address.

## Test

`npm test` runs 41 tests with Node's own runner, including sign-in, token rotation, rate limits and a forged state against a stand-in for Hevy.

## License

Code: MIT. Barlow typeface: SIL Open Font License, in `public/fonts/LICENSE.txt`.
