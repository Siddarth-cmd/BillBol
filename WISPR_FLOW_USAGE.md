# Wispr Flow usage in BillBol

## Development record

On 28 November 2026 the developer confirmed they had not used Wispr Flow to build BillBol. There are no actual dictated development prompts, voice-planning sessions or voice-debugging iterations to report. The pasted briefs and Hinglish test phrases do not establish how the developer entered them. A later demonstration should be recorded separately from development usage.

## How to dictate

1. Install and configure Wispr Flow on a supported device. In Flow’s language preferences choose English, Hindi or the Hinglish variant available for your device. Mixed-language recognition and script vary with the selected language and device.
2. In a BillBol job card, focus **Repair update or clarification**. Use the shortcut shown in Flow settings. The documented Windows default is Ctrl + Win. Release it and wait for the text to appear at the cursor. Review spelling, numbers and quantities in the field. You can also dictate into the customer complaint, job notes, and ordinary text fields.
3. Choose **Review update**. BillBol uses its existing garage parser or, when explicitly enabled and configured, its server-side Gemini extractor. Answer each missing-price question in the same field. Correct the proposal and choose **Confirm and save** when it is accurate.
4. Native push-to-talk and manual typing remain available. BillBol’s audio visualizer receives a stream only from its own authorized microphone session. Flow can use its own microphone independently. External text insertion supplies no stream, author identity or recognition confidence to BillBol.

This compatibility uses standard editable browser controls. BillBol has no Flow account connection and makes no direct Flow API calls. Browser paste or dictation input is recorded as text-originated. No event identifies Flow reliably. Flow’s own provider and history settings govern information sent to Flow. Use synthetic workshop details in competition recordings.

Official documentation: [First dictation](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation) and [languages and variants](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages).

## Competition recording

Demonstrate on an HTTPS staging workspace or localhost with synthetic records. Show the focused field, use the installed Flow shortcut and dictate “Engine oil ek litre daala, labour teen sau.” Release, correct the inserted wording, and pause to show that nothing has been billed. Submit for review. When BillBol asks for the oil unit price, dictate “Chaar sau pachaas.” Review the two lines and confirm ₹750. Separately hold BillBol’s native mic button and show its listening indicator. Identify which microphone path is in use during each clip.

Record the date, OS, browser, Flow version, language setting, exact dictated wording, received text, edits and resulting bill. If the device cannot dictate into that browser, demonstrate manual or native capture with its correct label. Actual Flow insertion on a developer device and real garage-noise performance remain unverified.
