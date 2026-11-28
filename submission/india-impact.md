# What changes for a neighbourhood garage?

The primary beneficiary is the motorcycle or scooter mechanic who moves between repairs and billing. The owner can review work before handing over the vehicle. Delivery riders, students and commuters benefit from an itemised receipt and a distinction between completed work and a suggested repair.

BillBol's design starts with the phrases a mechanic might already use, including “do sau assi” for ₹280. A large microphone control reduces the need to type. Visible questions and a text fallback give the mechanic another option when noise, a denied permission or a speech provider interrupts recording. INR amounts, Indian registrations, local mobile numbers and a prefilled WhatsApp message fit the handover workflow. The mechanic or customer chooses whether to send that message.

The garage can use an existing smartphone and browser. Test temporary connectivity loss after starting a job, then reconnect and verify the server acknowledgement. Cloud records require configured storage, and browser speech recognition may depend on a remote service. Measure data use and service costs on the garage's actual hardware before making affordability claims.

## Estimate potential monthly impact

Multiply **vehicles per day × average missed billable entries per vehicle × average value per missed entry × working days × assumed share recovered**. For example, **8 × 0.20 × ₹150 × 26 × 0.50 = ₹3,120 per month**. Every input here is an illustrative assumption. Record the workshop's own values during the baseline. An unbilled job in progress counts as work on hand and does not establish that a charge would have been missed.

## Pilot protocol

1. **Week zero.** With workshop and rider consent, observe equivalent morning and afternoon shifts. Give each observed job a study code. Record work completed, confirmed prices where available, handover time and final invoice lines. Count interruptions and corrections. Exclude goodwill work, refused suggestions, free warranty repairs and discounts explicitly agreed by the garage. Mark unknown prices separately.
2. **Weeks one to four.** Use the same shifts, eligibility rules and observation sheet. Record each mechanic's working days and the source of confirmed entries. Keep supplied prices, invoice lines and observer notes separate. Ask the owner to reconcile disputed matches after handover.
3. **Weekly comparison.** Report job and mechanic counts, vehicle mix, uncertainty and missing observations alongside the outcomes. Compare missed entries per 100 eligible completed items with week zero. Compare the value of confirmed omissions per job separately. Price changes and busier shifts can affect that value.
4. **Minimise personal data.** Use study codes in the analysis file. Collect timing and event counts without customer phone numbers, registration plates or raw audio. Set a deletion date and agree who can see the observation sheets before starting.

## Proposed targets

- **80% reduction in missed entries.** Compare the relative change in missed-entry rates across equivalent observed jobs. If the baseline rate is zero, report counts and the absolute rate difference.
- **Under 45 seconds per vehicle.** Measure active job-card recording time from opening a new card through confirmation, excluding repair and customer waiting time. Report median and 90th percentile.
- **75% daily voice adoption by week four.** Divide mechanic-days with at least one genuine confirmed voice update by scheduled mechanic-days. Separate simulated inputs.
- **Below 15% corrections by week four.** Divide confirmed voice-originated entries later corrected by all confirmed voice-originated entries in the week. Also report failed attempts and repeat recordings.

These targets are hypotheses for a future pilot. No participant data or measured pilot outcomes accompany this submission.
