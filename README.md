# SpaceMed

A health helper you talk to instead of type to. Two of us built it at HackMIT 2025, over one weekend in September, and it reached the semi-finals.

![The app: a starry background, a Listen button, an SOS button, and boxes for the question and the answer](pictures/app.png)

You press Listen and ask something like "I have a headache, what should I do?". It answers in a few short points and asks one question back. If things are bad, the SOS button texts or calls someone for you. We planned it for smart glasses, where you can't type.

## How it works

1. The browser records your voice and the server sends it to Deepgram, which turns it into text.
2. Five common topics, such as fever and dehydration, have a fixed answer in `server.js`. They work without any AI.
3. Everything else goes to Claude, with instructions to keep it to a few points and to say "call 911" when it sounds urgent.
4. SOS goes through Twilio. There's also `sos_voice.py`, which listens for "help" on a laptop and sends the message without any button.

Reminders and SOS history live in memory, so they're gone when the server stops.

## Run it

```bash
npm install
npm start        # http://localhost:3000
```

It starts without any keys. You can set reminders and type a question about one of the five fixed topics. For the rest, put these in a file called `.env`:

```bash
ANTHROPIC_API_KEY=
DEEPGRAM_API_KEY=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM=
TWILIO_TO=
```

The model name in `server.js` is from 2025. If Anthropic has retired it by now, change it in both places.

## What we'd do differently

This was a weekend, and it shows. Please don't use it for real health questions.

- The prompt tells the AI to introduce itself as a doctor. It helped the demo, and it's wrong. It should say it's a program.
- Nobody with medical training checked the answers.
- The server has no login. Anyone who can reach it can press SOS, so keep it on your own machine.

`public/healthcare-demo.html` is a separate page we made for showing appointments. It isn't connected to the server.
