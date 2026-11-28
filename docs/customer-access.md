# Customer links and WhatsApp

An authenticated owner opens a production job, enters the reason for any proposed work, and creates a customer link. The customer opens it on their own device, checks the estimate and confirms an approval or rejection for each repair. Approval leaves the repair incomplete until the garage records completion.

## Access and expiry

The private link contains a 256-bit random bearer token in its URL fragment. Anyone who receives the entire link can act as its holder. Send it to the customer’s verified contact privately. The fragment stays out of HTTP navigation URLs and referrers. The browser submits the token in a JSON body to a private, uncached endpoint. Keep request-body logging disabled for these routes.

PostgreSQL stores the SHA-256 digest and a snapshot of each proposed repair, quantity and price. Links expire after 72 hours. Creating a replacement link or clicking **Revoke access** invalidates the previous link. Changed quotes need a replacement link. Missing prices prevent approval. Decisions record the entry, quote, reason, link identity, decision and time. Only an active holder can decide. Repeating a decision is idempotent. A contradictory decision requires contacting the garage.

A link presents the current job, the customer's earlier visits for the same vehicle and garage, and the current issued invoice. Voided receipts are removed from the customer view. **Download invoice PDF** creates a PDF in the browser and supports Hindi text. **Print or save** uses the device print dialog.

## Click-to-chat

**Open WhatsApp draft** opens the recorded Indian mobile number with a private link and a prepared message. The garage checks the recipient and sends the message in WhatsApp. This mode needs no Meta credentials and has no delivery tracking in BillBol. The recipient's phone and link necessarily reach WhatsApp when the owner opens the draft.

## Optional WhatsApp Business Cloud API

1. Register the garage's sending number in a Meta WhatsApp Business account. Configure a Meta app and server token with WhatsApp messaging permission.
2. Obtain approval for a utility template containing **one positional body text parameter** for the complete customer URL. Configure the template's exact language code.
3. Set the following server environment variables in Vercel and redeploy.

- `BILLBOL_PUBLIC_ORIGIN` is the canonical HTTPS BillBol origin.
- `WHATSAPP_GARAGE_ID` identifies the one garage allowed to send from this deployment's configured number.
- `WHATSAPP_GRAPH_VERSION` is a supported version such as `v27.0`. Verify availability for your app in Meta.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` and `WHATSAPP_TEMPLATE_LANGUAGE` configure template submission.
- `SUPABASE_SERVICE_ROLE_KEY` authorizes delivery-status writes from the server. Keep this privileged key out of client bundles.
- `WHATSAPP_APP_SECRET` validates signed delivery webhooks. `WHATSAPP_WEBHOOK_VERIFY_TOKEN` is a separately generated random verification secret.

4. In Meta, configure the HTTPS callback path `/api/customer/webhook`, enter the same verification token and subscribe to message status events.
5. In the garage workspace, create a link, confirm the customer's opt-in and choose **Submit via WhatsApp Business**. Use **Refresh delivery status** to read the persisted status. Test using Meta's test recipient before connecting a garage's production number.

A provider message ID means submitted. A signed provider callback can report delivered, read or failed. A timeout leaves the result uncertain. Check Meta's message history before retrying. BillBol prevents a second automatic submission for the same link. A new link invalidates the earlier link. A submission without a verified status callback can remain submitted.

Meta documents template registration and the versioned messages endpoint. [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) and [template reference](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/).
