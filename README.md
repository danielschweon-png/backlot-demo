# Backlot demo

A studio is about to sign a streamer deal. Backlot reads it against every deal already signed, finds two conflicts nobody noticed, shows the exact clauses, and helps fix them before anyone signs.

**[Open the live demo](https://danielschweon-png.github.io/backlot-demo/)** and take the guided tour.

![The deal room, showing that Vireo can withhold $480,000 because two signed deals conflict with the draft](docs/screenshot.png)

This is a demo with invented data. It is not legal advice. Backlot is a working name.

## How it works

The sample studio, Juniper Vale Studios, has five signed deals and one draft. Each deal is stored as plain data with the content, dates, territories, media and sponsor categories it covers. The engine in `src/engine/` compares the draft with every signed deal using three rules.

- **Exclusivity.** If one deal keeps content to itself, no other deal may cover the same content on a shared day, in a shared territory, in a medium the exclusivity covers.
- **Sponsor category.** If one deal bars a kind of sponsor, no other deal may promise that sponsor on the same content and dates.
- **Usage rights.** A planned post must fall inside the dates of the rights it relies on.

Each fix is a change to a deal that the other side has to agree to. Once they agree, the engine runs again on the changed deal.

## What is real and what is simulated

| Real | Simulated |
| --- | --- |
| The conflict check. It is plain rules, not AI, and runs in your browser | Reading the contracts. The fields and confidence scores were written ahead of time |
| The rights calendar, avails answers, planned post checks and deadlines | Replies from the other side, and signatures. Nothing is sent |
| The benchmark math and the collaborator statement | Every company, person, contract and number, including the 14 deals behind the benchmarks |

Uploads are off. State lives in memory, so a reload starts the demo over.

## Run it

There is nothing to install or build. You need Python 3 to serve the files and Node 20 or later to run the tests.

```bash
npm start
```

Then open `http://localhost:8000`. Opening `index.html` directly from disk will not work, because browsers block modules there.

```bash
npm test
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/engine/` | The rules. Data in, data out |
| `src/state.js` | Requests, agreements, signatures and the activity log |
| `src/views/` | One file per screen or group of screens |
| `data/seed.json` | The sample studio |
| `tests/` | Engine, story and repository checks |

## Credits

Daniel Schweon, from a team pitch at Columbia Business School. Code is under the MIT license. Space Grotesk and DM Sans are under the SIL Open Font License, included in `fonts/`.
