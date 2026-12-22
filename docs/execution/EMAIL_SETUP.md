# EMAIL_SETUP: turn on sign-up by email (for the owner)

Why: a new parent can add a child as soon as they open the link in the email we send. Without an email service on the server, nobody can check an email, so sign-up keeps asking a staff member to approve (the old way). Nothing is lost, it is just slower.

You type the key yourself on the server. Do not send it to anyone, and do not paste it in chat.

## 1. Choose a service (any one)
- Postmark or SendGrid: make an account, add the sender address `no-reply@kids.usamif.com` (they ask you to prove you own the domain), and copy the server token.
- Or your own mail relay behind a web address (a "webhook"): an HTTPS URL that takes the message and sends it.

## 2. Type it on the server
On the server named New_kids, open the settings file the app already uses:

```
sudo nano /opt/usam-new/.env
```

Add or fill these lines (use the service you chose). Type the real token yourself, then save with Ctrl+O, Enter, Ctrl+X:

```
EMAIL_PROVIDER=postmark
EMAIL_API_TOKEN=
EMAIL_FROM=no-reply@kids.usamif.com
```

For SendGrid write `EMAIL_PROVIDER=sendgrid`. For a webhook use `EMAIL_PROVIDER=webhook`, `EMAIL_WEBHOOK_URL=` (HTTPS only) and `EMAIL_WEBHOOK_TOKEN=`.

## 3. Restart and test in five minutes
```
cd /opt/usam-new && sudo docker compose up -d
```

1. Open `https://kids.usamif.com/signup` and make an account with an email you own.
2. You get a mail with a link. Open it and press "Verify email".
3. Open `/guardian`. You can add a child at once.

If no mail arrives: staff open the control center, section Integrations, and read "email" (configured or not, and the last 7 days of sends).

## 4. Turn it off again
Empty `EMAIL_PROVIDER` in the same file and run the same command. Sign-up goes back to staff approval. Nothing is deleted.

## Two flags that go with it (control center, all OFF by default except what is described)
- `GUARDIAN_MANUAL_APPROVAL` (OFF): when ON, a staff member must still approve every new parent, even after the email is checked.
- `CHILD_CONSENT_STEP` (OFF): when ON, the parent ticks a box and types the password again to add a child; the proof is kept in the audit log.
