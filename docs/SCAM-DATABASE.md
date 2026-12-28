# The scam database

What FraudShield knows is in four places. Each has its own way of staying current.

| What | Where | How it is updated |
|---|---|---|
| Scam types, honest message types, official sites | `fraudshield-backend/knowledge/scam-rules.json` | By hand, once a month (below) |
| Example messages that must stay right | `fraudshield-backend/tests/fixtures/messages.json` | Together with the scam types |
| Known scam sites | table `blocked_hosts` | By itself, every night: `/api/cron/feeds` |
| What each user said ("It is a scam") | table `user_hosts` | By the users. Counts only for that user |

## Update the scam types, once a month

1. Look for new scams at the sources below.
2. For each new one, write 2 invented example messages and 1 honest message that looks similar into `messages.json`. Never paste a real person's name, number or account.
3. Run `npm run check:scams`. The new examples show up as MISSED.
4. Add or change a rule in `scam-rules.json` until nothing is MISSED, WRONG or KIND.
5. Change `updated` at the top, run `npm test`, commit and push.

A rule:

```json
{ "id": "parcel", "name": "Fake parcel fee", "since": "2023", "source": "where you read about it",
  "what": "One sentence: what the message says.",
  "how": "One or two sentences: how the trick works.",
  "all": [["parcel", "courier"], ["address", "fee", "pay"]],
  "needs": "link", "weight": 0.5 }
```

- `all`: groups of words. The message needs one word from **every** group. `*` at the end allows any ending: `block*` is block, blocked, blocking.
- `needs`: leave it out, or `link`, or `contact` (a link or a phone number).
- `weight`: 0.3 to 0.6. From 30 of 100 the user reads "Be careful", from 65 "Likely scam". Links and other signs add to it.
- Write English, Hindi in Devanagari, and Hindi in Latin letters.

## Where to look

| Source | Use it for | Notes |
|---|---|---|
| https://i4c.mha.gov.in and https://cybercrime.gov.in | New scam types, official warnings | Indian government |
| https://www.cert-in.org.in | Fake apps, malware warnings | Indian government |
| https://pib.gov.in | Fact checks on fake schemes | Indian government |
| https://sancharsaathi.gov.in | Fraud calls and SMS (Chakshu) | Also for reporting |
| https://github.com/Phishing-Database/Phishing.Database | Scam sites | MIT licence. **Built in** |
| https://urlhaus.abuse.ch | Sites with harmful files | Free key needed. Read the fair use rules |
| https://openphish.com | Scam sites | Ask before you use the free list in a public app |
| https://phishtank.org | Scam sites, checked by people | Needs an account |
| https://data.mendeley.com/datasets/f45bkkt8pr | 5,971 labelled SMS | To test with, not to copy into the app |
| https://archive.ics.uci.edu/dataset/228/sms+spam+collection | 5,574 labelled SMS | Older, English |

Read the licence of a source before you build it in.

## Known scam sites

`lib/knowledge.js` downloads the list, takes only valid host names, leaves out official sites and shared platforms (bit.ly, t.me and so on), and keeps the old list if the new one is empty, broken or much shorter.

- Live: Vercel, Settings, Cron Jobs, `/api/cron/feeds`, Run. It needs `CRON_SECRET`, like the first job.
- On your computer: `npm run feeds`.
- To add another list of plain host names, add one line to `FEEDS`.
- The last result is in the table `feed_runs`.

## What the numbers mean

`npm run check:scams` tests with messages that were written for this project. It shows whether a change breaks something. It does not say how many real scams are caught. For that, collect wrong results from real use, make them anonymous and add them.
