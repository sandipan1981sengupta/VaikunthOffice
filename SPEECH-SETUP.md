# Server speech (Whisper) for Vaikunth Desk

Dictation (Pages, Workbook, Slides), live subtitles and the presenter coach turn speech into text.
Chrome and Edge can do this themselves; Firefox and Safari cannot. With server speech turned on, every
browser works, and with `PreferServer` the voice never leaves your own server.

It uses Whisper.net (MIT) and whisper.cpp (MIT). The model files are the open Whisper models (MIT, by OpenAI).

## 1. Download a model (once)

From https://huggingface.co/ggerganov/whisper.cpp/tree/main download one file:

| File | Size | RAM | Good for |
|---|---|---|---|
| `ggml-base.bin` | 148 MB | ~0.5 GB | quick, decent English and Hindi |
| `ggml-small.bin` | 488 MB | ~1 GB | **recommended**, good for Indian English, Hindi and most languages |
| `ggml-medium.bin` | 1.5 GB | ~2.5 GB | best quality, needs a strong CPU |

Put it on the server, for example `D:\Vaikunth\models\ggml-small.bin`.

## 2. Tell Vaikunth Desk where it is

In `appsettings.json` (or `appsettings.Local.json`, or the environment variable `Speech__ModelPath`):

```json
"Speech": {
  "ModelPath": "D:\\Vaikunth\\models\\ggml-small.bin",
  "PreferServer": false,
  "MaxParallel": 2,
  "Threads": 4
}
```

Restart the site. The model loads on first use (a few seconds), then stays in memory.

* `PreferServer: true` uses the server even in Chrome and Edge (Chrome sends audio to Google; this keeps it in-house).
* `MaxParallel` is how many people are transcribed at the same time; more needs more CPU.
* `Threads` is CPU threads per transcription.

## 3. Check

Open `/speech/status` while signed in. It should say `{"server":true,...}`.

Text appears a second or two after each pause (the browser's own speech is a little quicker).
On a 4-core server, `ggml-small.bin` handles about two speakers at a time comfortably.

Linux servers need the usual C++ runtime (`libstdc++`), already present on Ubuntu and Debian.
